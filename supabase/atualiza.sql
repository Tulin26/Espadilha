-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: jogo Caça-níquel, cofre com níveis e missões do dia.

alter table public.espadilha_apostas drop constraint espadilha_apostas_jogo_check,
  add constraint espadilha_apostas_jogo_check check (jogo in ('mines', 'aviaozinho', 'niquel', 'blackjack', 'poker', 'truco'));
alter table public.espadilha_perfis add column cofre_nivel integer not null default 1 check (cofre_nivel between 1 and 9);
insert into public.espadilha_conquistas (id, ordem, grupo, nome, texto, chave, meta, xp, contos) values
  ('girador',    27, 'jogos',  'Três iguais',         'Ganhe 10 giros no Caça-níquel',           'vitorias-niquel',     10,  40,  30);

-- ---------- Missões do dia ----------
-- Todo dia aparecem três missões, uma de cada grupo, iguais para todo mundo. O grupo 'bonus' é o prêmio de quem completa as três.
-- As contagens de hoje ficam à parte das outras, que somam desde o começo. "dia" diz a que dia o valor se refere.
create table public.espadilha_contagens_do_dia (
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  chave   text not null,
  dia     date not null,
  valor   numeric not null,
  primary key (user_id, chave)
);
create table public.espadilha_missoes (
  id     text primary key,
  grupo  text not null check (grupo in ('salao', 'jogo', 'banco', 'bonus')),
  ordem  integer not null, -- os dias passam por esta ordem e depois recomeçam
  texto  text not null,
  chave  text not null, -- qual contagem ela olha
  meta   numeric not null,
  xp     integer not null,
  contos numeric not null,
  pagina text, -- para onde o botão leva
  unique (grupo, ordem)
);
insert into public.espadilha_missoes (id, grupo, ordem, texto, chave, meta, xp, contos, pagina) values
  ('salao-5',      'salao', 0, 'Termine 5 rodadas de qualquer jogo',    'rodadas',             5,  15, 15, 'index.html#jogos'),
  ('salao-vence',  'salao', 1, 'Ganhe 3 rodadas de qualquer jogo',      'vitorias',            3,  20, 20, 'index.html#jogos'),
  ('salao-10',     'salao', 2, 'Termine 10 rodadas de qualquer jogo',   'rodadas',             10, 25, 25, 'index.html#jogos'),
  ('jogo-niquel',  'jogo',  0, 'Gire o Caça-níquel 10 vezes',           'rodadas-niquel',      10, 20, 20, 'niquel.html'),
  ('jogo-truco',   'jogo',  1, 'Ganhe 1 partida de Truco',              'vitorias-truco',      1,  30, 40, 'truco.html'),
  ('jogo-mines',   'jogo',  2, 'Ganhe 2 rodadas de Mines',              'vitorias-mines',      2,  20, 25, 'mines.html'),
  ('jogo-poker',   'jogo',  3, 'Ganhe 2 mãos de Poker',                 'vitorias-poker',      2,  30, 35, 'poker.html'),
  ('jogo-voo',     'jogo',  4, 'Ganhe 2 voos no Aviãozinho',            'vitorias-aviaozinho', 2,  20, 25, 'aviaozinho.html'),
  ('jogo-21',      'jogo',  5, 'Ganhe 2 rodadas de Blackjack',          'vitorias-blackjack',  2,  20, 25, 'blackjack.html'),
  ('banco-cofre',  'banco', 0, 'Guarde 10 contos ou mais no cofre',     'depositos',           1,  15, 20, 'banco.html#cofre'),
  ('banco-online', 'banco', 1, 'Termine 1 rodada em uma mesa online',   'rodadas-online',      1,  25, 30, 'online.html'),
  ('banco-acao',   'banco', 2, 'Compre ações de qualquer empresa',      'compras-de-acoes',    1,  15, 20, 'banco.html#acoes'),
  ('banco-palpite', 'banco', 3, 'Acerte 1 palpite no mercado',           'palpites-certos',     1,  20, 25, 'banco.html#acoes'),
  ('todas',        'bonus', 0, 'Pegue o prêmio das 3 missões de hoje',  'missoes',             3,  30, 40, null);

create table public.espadilha_missoes_pegas (
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  dia     date not null,
  missao  text not null references public.espadilha_missoes(id),
  primary key (user_id, dia, missao)
);

alter table public.espadilha_contagens_do_dia enable row level security;
alter table public.espadilha_missoes          enable row level security;
alter table public.espadilha_missoes_pegas    enable row level security;
revoke all on public.espadilha_contagens_do_dia, public.espadilha_missoes, public.espadilha_missoes_pegas from anon, authenticated;

-- ---------- Funções ----------
drop function public.espadilha_rendimento(numeric, numeric, numeric); -- a nova recebe também o limite

-- ---------- Contagens ----------
-- Soma no total de sempre e no de hoje.
create or replace function public.espadilha_contar(p_user uuid, p_chave text, p_quanto numeric default 1) returns void
language sql set search_path = ''
as $$
  insert into public.espadilha_contagens as c (user_id, chave, valor) values (p_user, p_chave, p_quanto)
  on conflict (user_id, chave) do update set valor = c.valor + excluded.valor;
  insert into public.espadilha_contagens_do_dia as c (user_id, chave, dia, valor) values (p_user, p_chave, public.espadilha_hoje(), p_quanto)
  on conflict (user_id, chave) do update set dia = excluded.dia, valor = excluded.valor + case when c.dia = excluded.dia then c.valor else 0 end;
$$;

-- Roda sozinho quando uma aposta é encerrada, junto com o gatilho do XP (passe.sql).
create or replace function public.espadilha_contar_aposta() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  seguidas numeric;
begin
  perform public.espadilha_contar(new.user_id, 'rodadas');
  perform public.espadilha_contar(new.user_id, 'rodadas-' || new.jogo);
  if new.online then perform public.espadilha_contar(new.user_id, 'rodadas-online'); end if;

  if new.retorno > new.apostado then
    perform public.espadilha_contar(new.user_id, 'vitorias');
    perform public.espadilha_contar(new.user_id, 'vitorias-' || new.jogo);
    if new.online then perform public.espadilha_contar(new.user_id, 'vitorias-online'); end if;
    perform public.espadilha_contar(new.user_id, 'sequencia');
    select valor into seguidas from public.espadilha_contagens where user_id = new.user_id and chave = 'sequencia';
    perform public.espadilha_recorde(new.user_id, 'melhor-sequencia', seguidas);
  elsif new.retorno < new.apostado then -- empate não quebra a sequência
    update public.espadilha_contagens set valor = 0 where user_id = new.user_id and chave = 'sequencia';
  end if;
  return new;
end $$;

-- ---------- Missões ----------
-- As missões de um dia: em cada grupo, uma por dia, na ordem da tabela.
create or replace function public.espadilha_missoes_de(p_dia date) returns setof public.espadilha_missoes
language sql stable set search_path = ''
as $$
  select m.* from public.espadilha_missoes m
  where m.ordem = (p_dia - date '2026-01-01') % (select count(*) from public.espadilha_missoes g where g.grupo = m.grupo);
$$;

-- Quanto a pessoa já andou hoje em cada missão e se já pegou o prêmio.
create or replace function public.espadilha_andamento(p_user uuid) returns table (id text, valor numeric, pega boolean)
language sql stable set search_path = ''
as $$
  select m.id,
    coalesce((select c.valor from public.espadilha_contagens_do_dia c
      where c.user_id = p_user and c.chave = m.chave and c.dia = public.espadilha_hoje()), 0),
    exists (select 1 from public.espadilha_missoes_pegas g where g.user_id = p_user and g.dia = public.espadilha_hoje() and g.missao = m.id)
  from public.espadilha_missoes_de(public.espadilha_hoje()) m;
$$;

create or replace function public.espadilha_missoes_prontas(p_user uuid) returns integer
language sql stable set search_path = ''
as $$
  select count(*)::integer from public.espadilha_andamento(p_user) a
  join public.espadilha_missoes m on m.id = a.id where a.valor >= m.meta and not a.pega;
$$;

-- As missões de hoje e quantos segundos faltam para trocarem, à meia-noite de Brasília.
create or replace function public.espadilha_missoes_do_dia() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'acaba_em', extract(epoch from ((public.espadilha_hoje() + 1)::timestamp at time zone 'America/Sao_Paulo') - now())::integer,
    'lista', (
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'grupo', m.grupo, 'texto', m.texto, 'meta', m.meta, 'xp', m.xp, 'contos', m.contos, 'pagina', m.pagina,
        'valor', least(a.valor, m.meta), 'pega', a.pega
      ) order by array_position(array['salao', 'jogo', 'banco', 'bonus'], m.grupo))
      from public.espadilha_missoes m join public.espadilha_andamento(auth.uid()) a on a.id = m.id
    )
  );
$$;

-- Entrega o prêmio de uma missão de hoje. Repetir o pedido não dá nada a mais.
create or replace function public.espadilha_pegar_missao(p_missao text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  mes date := public.espadilha_mes();
  missao public.espadilha_missoes;
begin
  perform 1 from public.espadilha_perfis where user_id = eu for update;
  if not found then raise exception 'Entre na sua conta para jogar.'; end if;

  select m.* into missao from public.espadilha_missoes m join public.espadilha_andamento(eu) a on a.id = m.id
    where m.id = p_missao and a.valor >= m.meta and not a.pega;
  if missao.id is not null then
    delete from public.espadilha_missoes_pegas where user_id = eu and dia < hoje; -- só o dia de hoje importa
    insert into public.espadilha_missoes_pegas (user_id, dia, missao) values (eu, hoje, missao.id);
    if missao.grupo <> 'bonus' then perform public.espadilha_contar(eu, 'missoes'); end if;
    update public.espadilha_perfis set
      dinheiro = least(dinheiro + missao.contos, 999999999999),
      xp = xp + missao.xp,
      passe_xp = case when passe_mes = mes then passe_xp else 0 end + missao.xp,
      passe_pego = case when passe_mes = mes then passe_pego else 0 end,
      passe_mes = mes
    where user_id = eu;
    perform public.espadilha_anotar(null, eu, 'Missão: ' || missao.texto, missao.contos);
  end if;
  return public.espadilha_carteira();
end $$;

-- Níveis do cofre. Cabe qualquer valor, mas só uma parte rende: sem esse limite, os juros sobre juros fariam o número crescer sem fim.
-- Ampliar custa contos, e é isso que dá uso para eles.
create or replace function public.espadilha_limite_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[2000, 3500, 6000, 10000, 16000, 25000, 40000, 60000, 100000])[p_nivel] $$;

-- Preço para chegar em cada nível. Vazio quando o nível não existe.
create or replace function public.espadilha_custo_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[0, 1500, 3500, 7000, 14000, 28000, 50000, 90000, 150000])[p_nivel] $$;

-- Quanto o cofre paga pelas horas que passaram.
create or replace function public.espadilha_rendimento(p_guardado numeric, p_taxa numeric, p_limite numeric, p_horas numeric default 1) returns numeric
language sql immutable set search_path = ''
as $$ select round(least(p_guardado, p_limite) * p_taxa / 100 * p_horas, 2) $$;

-- Quanto o cofre rendeu na hora que está correndo, até um momento: o que já foi contado mais o que passou desde então.
create or replace function public.espadilha_rendido_ate(p_perfil public.espadilha_perfis, p_momento timestamptz) returns numeric
language sql immutable set search_path = ''
as $$
  select p_perfil.rendido + public.espadilha_rendimento(p_perfil.guardado, p_perfil.taxa_cofre,
    public.espadilha_limite_do_cofre(p_perfil.cofre_nivel), extract(epoch from p_momento - p_perfil.contado_em) / 3600)
$$;

-- Quanto o cofre paga quando a hora que está correndo acabar.
create or replace function public.espadilha_proximo_do_cofre(p_perfil public.espadilha_perfis) returns numeric
language sql immutable set search_path = ''
as $$
  select case when p_perfil.guardado > 0 then public.espadilha_rendido_ate(p_perfil, p_perfil.guardado_em + interval '1 hour') else 0 end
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
    if horas > 0 then
      rendeu := public.espadilha_proximo_do_cofre(perfil); -- a primeira hora pode ter tido depósitos no meio
      for i in 2 .. least(horas, 8760) loop -- o que rendeu fica no cofre e também rende
        rendeu := rendeu + public.espadilha_rendimento(perfil.guardado + rendeu, perfil.taxa_cofre, public.espadilha_limite_do_cofre(perfil.cofre_nivel));
      end loop;
      perfil.guardado_em := perfil.guardado_em + horas * interval '1 hour';
      perfil.contado_em := perfil.guardado_em;
      perfil.rendido := 0;
    end if;
    if rendeu > 0 then
      perfil.guardado := perfil.guardado + rendeu;
      perform public.espadilha_recorde(eu, 'guardado', perfil.guardado);
      perform public.espadilha_anotar(null, eu, 'O cofre rendeu ' || horas || case when horas = 1 then ' hora' else ' horas' end || ' (ficou no cofre)', rendeu);
    end if;
  else
    perfil.guardado_em := agora;
    perfil.contado_em := agora;
    perfil.rendido := 0;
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

  update public.espadilha_perfis set guardado = perfil.guardado, guardado_em = perfil.guardado_em, contado_em = perfil.contado_em, rendido = perfil.rendido,
    dinheiro = perfil.dinheiro, dividendos_em = perfil.dividendos_em where user_id = eu;
  return perfil;
end $$;

-- Tudo que a página do banco mostra. Usada só pelas funções abaixo, depois de abrir o banco.
create or replace function public.espadilha_ver_banco() returns jsonb
language sql volatile set search_path = ''
as $$
  select jsonb_build_object(
    'saldo', f.saldo, 'dinheiro', f.dinheiro, 'guardado', f.guardado,
    'taxa', f.taxa_cofre,
    'rende', public.espadilha_proximo_do_cofre(f), -- quanto cai no cofre no próximo pagamento
    'paga_em', greatest(extract(epoch from f.guardado_em + interval '1 hour' - clock_timestamp())::integer, 0), -- segundos até o cofre pagar
    'proximo', extract(epoch from public.espadilha_pregao() + interval '1 minute' - clock_timestamp())::integer, -- segundos até o preço mudar
    'dividendos', public.espadilha_dividendos(f.user_id, clock_timestamp()), -- quanto as ações pagariam agora
    'dividendos_em', extract(epoch from date_trunc('hour', clock_timestamp()) + interval '1 hour' - clock_timestamp())::integer, -- segundos até a hora cheia
    'cofre', jsonb_build_object( -- "proximo" e "custo" ficam vazios no último nível
      'nivel', f.cofre_nivel, 'limite', public.espadilha_limite_do_cofre(f.cofre_nivel),
      'proximo', public.espadilha_limite_do_cofre(f.cofre_nivel + 1), 'custo', public.espadilha_custo_do_cofre(f.cofre_nivel + 1)
    ),
    'conquistas', public.espadilha_conquistas_prontas(f.user_id),
    'missoes', public.espadilha_missoes_prontas(f.user_id),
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
  novo_rendido numeric; -- o que o cofre rendeu nos minutos desta hora que ainda não acabou
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if valor is null or valor = 0 then raise exception 'Digite um valor em contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if -valor > perfil.guardado then raise exception 'Não tem tudo isso no cofre.'; end if;

  -- A contagem da hora continua a mesma. Os minutos que passaram ficam contados com o valor antigo, e os que faltam rendem com o novo:
  -- assim ninguém perde por mexer no meio da hora nem ganha a hora toda guardando no último minuto.
  novo_rendido := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
  if -valor = perfil.guardado then -- tirou tudo: leva junto o que já rendeu, e a próxima hora começa no próximo depósito
    if novo_rendido > 0 then perform public.espadilha_anotar(null, perfil.user_id, 'O cofre rendeu até agora', novo_rendido); end if;
    perfil.guardado := perfil.guardado + novo_rendido;
    valor := -perfil.guardado;
    novo_rendido := 0;
  end if;

  update public.espadilha_perfis set
    dinheiro = dinheiro - valor,
    guardado = perfil.guardado + valor,
    contado_em = agora,
    rendido = novo_rendido,
    taxa_cofre = case
      when perfil.guardado + valor = 0 then 1
      when valor < 0 then greatest(taxa_cofre - 0.1, 1)
      when valor >= 10 then least(taxa_cofre + 0.1, 3)
      else taxa_cofre
    end
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, case when valor > 0 then 'Guardou no cofre' else 'Tirou do cofre' end, -valor);
  perform public.espadilha_recorde(perfil.user_id, 'guardado', perfil.guardado + valor);
  if valor >= 10 then perform public.espadilha_contar(perfil.user_id, 'depositos'); end if;
  return public.espadilha_ver_banco();
end $$;

-- Sobe o cofre um nível, para mais contos renderem. Gasta primeiro os contos da mão e completa com os do cofre.
-- Pagar com o cofre não é tirar: a taxa não desce e a contagem da hora continua.
create or replace function public.espadilha_ampliar_cofre(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  custo numeric := public.espadilha_custo_do_cofre(perfil.cofre_nivel + 1);
  do_cofre numeric := greatest(custo - perfil.dinheiro, 0);
  novo_rendido numeric := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if custo is null then raise exception 'O cofre já está no último nível.'; end if;
  if do_cofre > perfil.guardado then raise exception 'Você não tem contos suficientes para ampliar o cofre.'; end if;

  perfil.guardado := perfil.guardado - do_cofre;
  if perfil.guardado = 0 then -- gastou tudo: fica o que já tinha rendido nesta hora
    perfil.guardado := novo_rendido;
    novo_rendido := 0;
  end if;
  update public.espadilha_perfis set
    dinheiro = dinheiro - (custo - do_cofre),
    guardado = perfil.guardado,
    contado_em = agora,
    rendido = novo_rendido,
    cofre_nivel = cofre_nivel + 1
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, 'Ampliou o cofre para o nível ' || perfil.cofre_nivel + 1, -custo);
  return public.espadilha_ver_banco();
end $$;

-- Encerra a aposta e soma o prêmio. Os jogos rodam no navegador, então o banco não sabe quem ganhou,
-- mas recusa prêmio maior do que o jogo poderia pagar.
create or replace function public.espadilha_pagar(p_id uuid, p_retorno numeric) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  atual numeric;
  aposta public.espadilha_apostas;
  premio numeric := round(p_retorno, 2);
  maximo numeric;
begin
  select saldo into atual from public.espadilha_perfis where user_id = eu for update;
  select * into aposta from public.espadilha_apostas where id = p_id and user_id = eu;
  if aposta.id is null then raise exception 'Aposta não encontrada.'; end if;
  if aposta.online then raise exception 'Só o servidor muda apostas de mesas online.'; end if;
  if aposta.situacao = 'encerrada' then return atual; end if; -- pedido repetido: não paga de novo

  maximo := aposta.apostado * case aposta.jogo
    when 'mines' then 5044291     -- maior multiplicador possível no tabuleiro 5x5
    when 'aviaozinho' then 10000
    when 'niquel' then 250        -- o zap nas nove casas: 50 vezes em cada uma das 5 linhas
    when 'blackjack' then 2.5
    when 'poker' then 4           -- quatro pessoas na mesa
    when 'truco' then 2
  end;
  if premio is null or premio < 0 or premio > maximo + 0.01 then raise exception 'Retorno inválido.'; end if;

  update public.espadilha_apostas set retorno = premio, situacao = 'encerrada' where id = p_id;
  update public.espadilha_perfis set saldo = least(saldo + premio, 999999999999) where user_id = eu returning saldo into atual;
  return atual;
end $$;

-- ---------- Contas ----------
-- XP por rodada, de acordo com o tempo que cada jogo costuma levar.
create or replace function public.espadilha_xp_do_jogo(p_jogo text) returns integer
language sql immutable set search_path = ''
as $$ select case p_jogo when 'truco' then 25 when 'poker' then 10 when 'niquel' then 1 else 5 end $$;

-- ---------- Passe ----------
-- Lista das etapas e dos itens de nível para a página do passe, e quanto XP cada jogo dá.
create or replace function public.espadilha_passe() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'etapas', (
      select jsonb_agg(jsonb_build_object(
        'etapa', e, 'fichas', public.espadilha_fichas_da_etapa(e),
        'item', (select jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) from public.espadilha_itens i where i.etapa = e)
      ) order by e)
      from generate_series(1, 20) e
    ),
    'niveis', (
      select jsonb_agg(jsonb_build_object('nivel', i.nivel, 'item', jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome)) order by i.nivel)
      from public.espadilha_itens i where i.nivel is not null
    ),
    'xp', (
      select jsonb_object_agg(j, public.espadilha_xp_do_jogo(j))
      from unnest(array['mines', 'aviaozinho', 'niquel', 'blackjack', 'poker', 'truco']) j
    )
  );
$$;

create or replace function public.espadilha_carteira() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  perfil public.espadilha_perfis;
  dia_atual integer;
  comeco integer;
  nivel_atual integer;
begin
  if eu is null then raise exception 'Entre na sua conta para jogar.'; end if;
  insert into public.espadilha_perfis (user_id) values (eu) on conflict do nothing;
  select * into perfil from public.espadilha_perfis where user_id = eu;

  dia_atual := case
    when perfil.ultimo_presente = hoje then perfil.dias_seguidos          -- já pegou o de hoje
    when perfil.ultimo_presente = hoje - 1 then perfil.dias_seguidos + 1  -- veio ontem: a sequência continua
    else 1                                                                -- pulou um dia: recomeça
  end;
  comeco := (dia_atual - 1) / 7 * 7 + 1; -- primeiro dia da semana que aparece na tela

  nivel_atual := public.espadilha_nivel(perfil.xp);
  if perfil.passe_mes is distinct from public.espadilha_mes() then -- mês novo, passe novo
    perfil.passe_xp := 0;
    perfil.passe_pego := 0;
  end if;

  return jsonb_build_object(
    'saldo', perfil.saldo,
    'dinheiro', perfil.dinheiro,                              -- contos na mão (economia.sql)
    'conquistas', public.espadilha_conquistas_prontas(eu),    -- quantas esperam para ser pegas
    'missoes', public.espadilha_missoes_prontas(eu),          -- o mesmo, para as missões de hoje
    'historico', coalesce((
      select jsonb_agg(to_jsonb(a) - 'user_id' order by a.data desc)
      from (select * from public.espadilha_apostas where user_id = eu order by data desc limit 200) a
    ), '[]'::jsonb),
    'presente', jsonb_build_object(
      'dia', dia_atual,
      'disponivel', perfil.ultimo_presente is distinct from hoje,
      'amanha', public.espadilha_valor_do_dia(dia_atual + 1),
      'semana', (
        select jsonb_agg(jsonb_build_object(
          'dia', d, 'fichas', public.espadilha_valor_do_dia(d),
          'item', (select i.nome from public.espadilha_itens i where i.dia = d),
          'desenho', (select jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) from public.espadilha_itens i where i.dia = d)
        ) order by d)
        from generate_series(comeco, comeco + 6) d
      )
    ),
    'visual', coalesce((
      select jsonb_object_agg(i.tipo, i.id)
      from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
      where c.user_id = eu and c.em_uso
    ), '{}'::jsonb),
    'nivel', jsonb_build_object(
      'numero', nivel_atual, 'xp', perfil.xp,
      'de', public.espadilha_xp_do_nivel(nivel_atual), 'ate', public.espadilha_xp_do_nivel(nivel_atual + 1),
      -- prêmio esperando para ser pego, somando todos os níveis que faltam
      'fichas', coalesce((select sum(public.espadilha_fichas_do_nivel(n)) from generate_series(perfil.nivel_pego + 1, nivel_atual) n), 0),
      'itens', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) order by i.nivel)
        from public.espadilha_itens i where i.nivel between perfil.nivel_pego + 1 and nivel_atual
      ), '[]'::jsonb),
      'proximo', public.espadilha_fichas_do_nivel(nivel_atual + 1) -- fichas do nível seguinte
    ),
    'passe', jsonb_build_object(
      'xp', perfil.passe_xp, 'etapa', public.espadilha_etapa(perfil.passe_xp), 'pego', perfil.passe_pego,
      'fim', (public.espadilha_mes() + interval '1 month - 1 day')::date
    )
  );
end $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_rendimento(numeric, numeric, numeric, numeric), public.espadilha_limite_do_cofre(integer), public.espadilha_custo_do_cofre(integer),
  public.espadilha_rendido_ate(public.espadilha_perfis, timestamptz), public.espadilha_missoes_de(date), public.espadilha_andamento(uuid), public.espadilha_missoes_prontas(uuid)
  from public, anon, authenticated;
revoke execute on function public.espadilha_missoes_do_dia(), public.espadilha_pegar_missao(text), public.espadilha_ampliar_cofre(uuid) from public, anon;
grant execute on function public.espadilha_missoes_do_dia(), public.espadilha_pegar_missao(text), public.espadilha_ampliar_cofre(uuid) to authenticated;
