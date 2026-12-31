-- Só para o banco que já rodava o economia.sql antes de as ações pagarem dividendos. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: o economia.sql já traz tudo isto.
-- As funções abaixo são cópias das que estão em economia.sql. O teste em testes/economia.test.js confere se continuam iguais.

-- ---------- Tabelas ----------
-- Quem já tem ações começa a receber na próxima hora cheia.
alter table public.espadilha_perfis
  add column dividendos_em timestamptz not null default date_trunc('hour', now()); -- última hora cheia em que as ações já pagaram

alter table public.espadilha_acoes add column dividendo numeric check (dividendo > 0 and dividendo < 1);
update public.espadilha_acoes a set dividendo = v.dividendo
  from (values ('PAOQ', 0.95), ('BOTE', 0.92), ('CAJU', 0.85), ('SAMB', 0.75), ('JEGU', 0.6), ('FOGU', 0.5)) v (id, dividendo) where v.id = a.id;
alter table public.espadilha_acoes alter column dividendo set not null;

-- ---------- Funções ----------
-- Dividendo de uma ação em uma hora, em contos. Arredonda para baixo, mas paga pelo menos 1 centavo.
create or replace function public.espadilha_dividendo(p_preco numeric, p_taxa numeric) returns numeric
language sql immutable set search_path = ''
as $$ select greatest(trunc(p_preco * p_taxa / 100, 2), 0.01) $$;

-- Quanto as ações da pessoa pagam em uma hora cheia, com o preço daquela hora. Só os primeiros 100.000 contos em ações pagam:
-- quem tem mais recebe a parte proporcional, como no cofre.
create or replace function public.espadilha_dividendos(p_user uuid, p_hora timestamptz) returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(round(sum(o.quantidade * public.espadilha_dividendo(x.preco, a.dividendo)) * least(1, 100000 / sum(o.quantidade * x.preco)), 2), 0)
  from public.espadilha_posicoes o
    join public.espadilha_acoes a on a.id = o.acao
    -- Os preços ficam guardados por um dia. Para uma hora mais antiga, vale o primeiro que ainda existe.
    cross join lateral (select coalesce(
      (select p.preco from public.espadilha_precos p where p.acao = a.id and p.momento <= p_hora order by p.momento desc limit 1),
      (select p.preco from public.espadilha_precos p where p.acao = a.id order by p.momento limit 1), a.preco) as preco) x
  where o.user_id = p_user;
$$;

-- Todo pedido do banco começa por aqui: anda com o mercado, trava a conta, rende o cofre, paga os dividendos e os palpites vencidos.
create or replace function public.espadilha_abrir_banco() returns public.espadilha_perfis
language plpgsql set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  agora timestamptz;
  horas integer;
  hora_cheia timestamptz;
  dividendos numeric;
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

  -- Dividendos: recebe quem tem a ação na hora cheia. As ações não mudaram desde a última vez, porque comprar e vender também passam por aqui.
  hora_cheia := date_trunc('hour', agora);
  if perfil.dividendos_em < hora_cheia then
    horas := extract(epoch from hora_cheia - perfil.dividendos_em) / 3600;
    select sum(public.espadilha_dividendos(eu, h)) into dividendos
      from generate_series(greatest(perfil.dividendos_em + interval '1 hour', hora_cheia - interval '8759 hours'), hora_cheia, interval '1 hour') h;
    if dividendos > 0 then
      perfil.dinheiro := least(perfil.dinheiro + dividendos, 999999999999);
      perform public.espadilha_anotar(null, eu, 'Dividendos de ' || horas || case when horas = 1 then ' hora: ' else ' horas: ' end
        || (select string_agg(o.acao, ', ' order by o.acao) from public.espadilha_posicoes o where o.user_id = eu), dividendos);
    end if;
    perfil.dividendos_em := hora_cheia;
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

  update public.espadilha_perfis set guardado = perfil.guardado, guardado_em = perfil.guardado_em, dinheiro = perfil.dinheiro,
    dividendos_em = perfil.dividendos_em where user_id = eu;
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
    'dividendos', public.espadilha_dividendos(f.user_id, clock_timestamp()), -- quanto as ações pagariam agora
    'dividendos_em', extract(epoch from date_trunc('hour', clock_timestamp()) + interval '1 hour' - clock_timestamp())::integer, -- segundos até a hora cheia
    'conquistas', public.espadilha_conquistas_prontas(f.user_id),
    'acoes', (
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'frase', a.frase, 'preco', a.preco,
        'quantidade', coalesce(o.quantidade, 0), 'custo', coalesce(o.custo, 0),
        'taxa', a.dividendo, 'dividendo', public.espadilha_dividendo(a.preco, a.dividendo),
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

revoke execute on function public.espadilha_dividendo(numeric, numeric), public.espadilha_dividendos(uuid, timestamptz) from public, anon, authenticated;
