-- Só para quem já tinha rodado o economia.sql antigo, com o cofre pagando por dia e o preço mudando a cada 5 minutos.
-- Rode uma vez. Em um banco novo, este arquivo não é usado: o economia.sql já traz tudo isto.
-- As funções abaixo são cópias das que estão em economia.sql. O teste em testes/economia.test.js confere se continuam iguais.

-- ---------- Tabelas ----------
-- Antes de mudar de dia para hora, paga os dias que ainda faltavam pela regra antiga.
update public.espadilha_perfis set guardado = guardado + least(round(guardado * 0.01, 2), 200) * (public.espadilha_hoje() - guardado_em)
  where guardado > 0 and guardado_em < public.espadilha_hoje();
alter table public.espadilha_perfis
  alter column guardado_em type timestamptz using case when guardado_em is not null then now() end,
  add column taxa_cofre numeric not null default 1 check (taxa_cofre between 1 and 3); -- quanto o cofre paga, em % por hora

update public.espadilha_acoes set agito = agito / 2; -- o preço muda mais vezes, então cada passo é menor
-- Os preços antigos eram de 5 em 5 minutos. Repete cada um nos minutos seguintes para o gráfico não ficar com buracos.
insert into public.espadilha_precos (acao, momento, preco)
  select a.id, minuto, (select p.preco from public.espadilha_precos p where p.acao = a.id and p.momento <= minuto order by p.momento desc limit 1)
  from public.espadilha_acoes a, generate_series(
    (select min(momento) from public.espadilha_precos), (select max(momento) from public.espadilha_precos), interval '1 minute') minuto
  on conflict do nothing;

-- ---------- Funções ----------
drop function public.espadilha_rendimento(numeric);

-- Quanto o cofre paga pelas horas que passaram. Cabe qualquer valor, mas só os primeiros 100.000 contos rendem:
-- sem esse limite, os juros sobre juros fariam o número crescer sem fim.
create or replace function public.espadilha_rendimento(p_guardado numeric, p_taxa numeric, p_horas numeric default 1) returns numeric
language sql immutable set search_path = ''
as $$ select round(least(p_guardado, 100000) * p_taxa / 100 * p_horas, 2) $$;

-- Horário de agora, arredondado para o começo do minuto.
create or replace function public.espadilha_pregao() returns timestamptz
language sql volatile set search_path = ''
as $$ select date_trunc('minute', clock_timestamp()) $$;

-- Anda com os preços até agora. Não precisa de tarefa agendada: quem abre o banco faz o mercado andar,
-- e o sorteio acontece nesta hora, dentro do servidor. Ninguém consegue saber o próximo preço antes.
create or replace function public.espadilha_mover_precos() returns void
language plpgsql set search_path = ''
as $$
declare
  passo constant interval := '1 minute';
  agora timestamptz := public.espadilha_pregao();
  ultimo timestamptz;
  acao record;
  momento timestamptz;
  novo double precision;
begin
  select max(p.momento) into ultimo from public.espadilha_precos p;
  if ultimo >= agora then return; end if;

  perform pg_advisory_xact_lock(hashtext('espadilha_precos')); -- um de cada vez
  select max(p.momento) into ultimo from public.espadilha_precos p; -- outra pessoa pode ter andado enquanto esperávamos
  if ultimo >= agora then return; end if;
  -- Ficou muito tempo parado: refaz só o último dia, que é o que aparece no gráfico.
  ultimo := greatest(coalesce(ultimo, '-infinity'), agora - interval '1 day');

  for acao in select * from public.espadilha_acoes loop
    novo := acao.preco;
    momento := ultimo + passo;
    while momento <= agora loop
      -- Sorteio com distribuição normal, mais um empurrãozinho de volta para o preço de base.
      novo := novo * exp(acao.agito * sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random()) + 0.0004 * ln(acao.base / novo));
      novo := least(greatest(novo, acao.base / 8), acao.base * 8);
      insert into public.espadilha_precos (acao, momento, preco) values (acao.id, momento, round(novo::numeric, 2));
      momento := momento + passo;
    end loop;
    update public.espadilha_acoes set preco = round(novo::numeric, 2) where id = acao.id;
  end loop;

  -- Fecha os palpites que venceram. Quem apostou recebe quando abrir o banco.
  update public.espadilha_palpites p set preco_final = (
    select x.preco from public.espadilha_precos x where x.acao = p.acao and x.momento >= p.vence_em order by x.momento limit 1
  ) where p.preco_final is null and p.vence_em <= agora;
  delete from public.espadilha_precos p where p.momento < agora - interval '25 hours';
end $$;

-- Todo pedido do banco começa por aqui: anda com o mercado, trava a conta, rende o cofre e paga os palpites vencidos.
create or replace function public.espadilha_abrir_banco() returns public.espadilha_perfis
language plpgsql set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  agora timestamptz;
  horas integer;
  perfil public.espadilha_perfis;
  rendeu numeric := 0;
  volta numeric;
  p record;
begin
  perform public.espadilha_mover_precos(); -- sempre antes de travar a conta, para dois pedidos não travarem um ao outro
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;

  agora := clock_timestamp(); -- depois da trava: outro pedido pode ter mexido no cofre enquanto este esperava
  if perfil.guardado > 0 then -- paga as horas inteiras que passaram; os minutos que sobram ficam para a próxima
    horas := floor(extract(epoch from agora - perfil.guardado_em) / 3600);
    for i in 1 .. least(horas, 8760) loop
      rendeu := rendeu + public.espadilha_rendimento(perfil.guardado + rendeu, perfil.taxa_cofre);
    end loop;
    perfil.guardado_em := perfil.guardado_em + horas * interval '1 hour';
    if rendeu > 0 then
      perfil.guardado := perfil.guardado + rendeu;
      perform public.espadilha_recorde(eu, 'guardado', perfil.guardado);
      perform public.espadilha_anotar(null, eu, 'O cofre rendeu ' || horas || case when horas = 1 then ' hora' else ' horas' end || ' (ficou no cofre)', rendeu);
    end if;
  else
    perfil.guardado_em := agora;
  end if;

  for p in select * from public.espadilha_palpites where user_id = eu and preco_final is not null and retorno is null order by criado_em loop
    volta := case
      when p.preco_final = p.preco_antes then p.valor
      when (p.preco_final > p.preco_antes) = (p.direcao = 'sobe') then round(p.valor * 1.9, 2)
      else 0
    end;
    update public.espadilha_palpites set retorno = volta where id = p.id;
    if volta > p.valor then perform public.espadilha_contar(eu, 'palpites-certos'); end if;
    if volta > 0 then
      perfil.dinheiro := perfil.dinheiro + volta;
      perform public.espadilha_anotar(null, eu, 'Palpite em ' || p.acao || case when volta = p.valor then ': empatou' else ': acertou' end, volta);
    end if;
  end loop;

  update public.espadilha_perfis set guardado = perfil.guardado, guardado_em = perfil.guardado_em, dinheiro = perfil.dinheiro where user_id = eu;
  return perfil;
end $$;

-- Tudo que a página do banco mostra. Usada só pelas funções abaixo, depois de abrir o banco.
create or replace function public.espadilha_ver_banco() returns jsonb
language sql volatile set search_path = ''
as $$
  select jsonb_build_object(
    'saldo', f.saldo, 'dinheiro', f.dinheiro, 'guardado', f.guardado,
    'taxa', f.taxa_cofre,
    'rende', public.espadilha_rendimento(f.guardado, f.taxa_cofre),
    'paga_em', greatest(extract(epoch from f.guardado_em + interval '1 hour' - clock_timestamp())::integer, 0), -- segundos até o cofre pagar
    'proximo', extract(epoch from public.espadilha_pregao() + interval '1 minute' - clock_timestamp())::integer, -- segundos até o preço mudar
    'conquistas', public.espadilha_conquistas_prontas(f.user_id),
    'acoes', (
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'frase', a.frase, 'preco', a.preco,
        'quantidade', coalesce(o.quantidade, 0), 'custo', coalesce(o.custo, 0),
        'serie', ( -- as últimas 24 horas, de 15 em 15 minutos, e o preço de agora
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 day'
            and (extract(epoch from public.espadilha_pregao() - x.momento)::integer % 900) = 0
        ),
        'hora', ( -- a última hora, minuto a minuto
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 hour'
        )
      ) order by a.agito)
      from public.espadilha_acoes a left join public.espadilha_posicoes o on o.acao = a.id and o.user_id = f.user_id
    ),
    'palpites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'acao', p.acao, 'direcao', p.direcao, 'valor', p.valor, 'antes', p.preco_antes, 'final', p.preco_final, 'retorno', p.retorno,
        'falta', greatest(extract(epoch from p.vence_em - clock_timestamp())::integer, 0)
      ) order by p.criado_em desc)
      from (select * from public.espadilha_palpites where user_id = f.user_id order by criado_em desc limit 8) p
    ), '[]'::jsonb),
    'extrato', coalesce((
      select jsonb_agg(jsonb_build_object('texto', e.texto, 'valor', e.valor, 'data', e.data) order by e.data desc)
      from (select * from public.espadilha_extrato where user_id = f.user_id order by data desc limit 30) e
    ), '[]'::jsonb)
  )
  from public.espadilha_perfis f where f.user_id = auth.uid();
$$;

-- Cofre: p_valor positivo guarda, negativo tira.
-- Cada depósito de 10 contos ou mais sobe a taxa em 0,1, até 3% por hora, e cada retirada desce 0,1. Cofre vazio volta para 1%.
-- Se tirar não descesse a taxa, bastava tirar e guardar o mesmo dinheiro várias vezes para chegar no máximo.
create or replace function public.espadilha_guardar(p_id uuid, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  valor numeric := round(p_valor, 2);
  parte numeric; -- o que o cofre rendeu nos minutos desta hora que ainda não acabou
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if valor is null or valor = 0 then raise exception 'Digite um valor em contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if -valor > perfil.guardado then raise exception 'Não tem tudo isso no cofre.'; end if;

  -- Paga os minutos que passaram com o valor antigo e começa uma hora nova. Assim ninguém perde nem ganha por mexer no meio da hora.
  parte := public.espadilha_rendimento(perfil.guardado, perfil.taxa_cofre, extract(epoch from agora - perfil.guardado_em) / 3600);
  if -valor = perfil.guardado then valor := valor - parte; end if; -- tirou tudo: leva os centavos junto
  if parte > 0 then perform public.espadilha_anotar(null, perfil.user_id, 'O cofre rendeu até agora', parte); end if;

  update public.espadilha_perfis set
    dinheiro = dinheiro - valor,
    guardado = guardado + parte + valor,
    guardado_em = agora,
    taxa_cofre = case
      when guardado + parte + valor = 0 then 1
      when valor < 0 then greatest(taxa_cofre - 0.1, 1)
      when valor >= 10 then least(taxa_cofre + 0.1, 3)
      else taxa_cofre
    end
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, case when valor > 0 then 'Guardou no cofre' else 'Tirou do cofre' end, -valor);
  perform public.espadilha_recorde(perfil.user_id, 'guardado', perfil.guardado + parte + valor);
  return public.espadilha_ver_banco();
end $$;

-- Palpite: acertou, recebe 1,9 vez o valor; preço igual devolve. Vale o segundo preço depois deste, de 1 a 2 minutos.
create or replace function public.espadilha_palpitar(p_id uuid, p_acao text, p_direcao text, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  empresa public.espadilha_acoes;
  valor numeric := round(p_valor, 2);
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  select * into empresa from public.espadilha_acoes where id = p_acao;
  if empresa.id is null then raise exception 'Esta ação não existe.'; end if;
  if p_direcao is null or p_direcao not in ('sobe', 'desce') then raise exception 'Escolha se o preço sobe ou desce.'; end if;
  if valor is null or valor < 1 or valor > 500 then raise exception 'O palpite vai de 1 a 500 contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if (select count(*) from public.espadilha_palpites where user_id = perfil.user_id and retorno is null) >= 5 then
    raise exception 'Você já tem 5 palpites abertos. Espere um deles fechar.';
  end if;

  insert into public.espadilha_palpites (id, user_id, acao, direcao, valor, preco_antes, vence_em)
    values (p_id, perfil.user_id, p_acao, p_direcao, valor, empresa.preco, public.espadilha_pregao() + interval '2 minutes');
  update public.espadilha_perfis set dinheiro = dinheiro - valor where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, 'Palpite: ' || p_acao || ' ' || p_direcao, -valor);
  delete from public.espadilha_palpites where user_id = perfil.user_id and retorno is not null and id in (
    select id from public.espadilha_palpites where user_id = perfil.user_id order by criado_em desc offset 30
  );
  return public.espadilha_ver_banco();
end $$;

revoke execute on function public.espadilha_rendimento(numeric, numeric, numeric) from public, anon, authenticated;
