-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: jogo Roleta e ranking da semana.

alter table public.espadilha_apostas drop constraint espadilha_apostas_jogo_check,
  add constraint espadilha_apostas_jogo_check check (jogo in ('mines', 'aviaozinho', 'niquel', 'roleta', 'blackjack', 'poker', 'truco'));
insert into public.espadilha_conquistas (id, ordem, grupo, nome, texto, chave, meta, xp, contos) values
  ('podio',      29, 'salao',  'Pódio',               'Termine uma semana entre os 3 primeiros', 'podios',             1,    100, 150),
  ('croupier',   28, 'jogos',  'Bola na casa',        'Ganhe 10 giros na Roleta',                'vitorias-roleta',     10,  40,  30);

-- A missão da Roleta entra no rodízio sem trocar a missão do dia em que esta mudança for ao ar: a ordem só começa em outro ponto.
update public.espadilha_missoes set ordem = ordem + 100 where grupo = 'jogo';
update public.espadilha_missoes set ordem = case id when 'jogo-voo' then 0 when 'jogo-21' then 1 when 'jogo-niquel' then 3 when 'jogo-truco' then 4 when 'jogo-mines' then 5 when 'jogo-poker' then 6 end
  where grupo = 'jogo';
insert into public.espadilha_missoes (id, grupo, ordem, texto, chave, meta, xp, contos, pagina) values
  ('jogo-roleta',  'jogo',  2, 'Ganhe 3 giros na Roleta',               'vitorias-roleta',     3,  20, 25, 'roleta.html');

-- ---------- Funções que mudaram ----------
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
    when 'roleta' then 36         -- todas as fichas no número que saiu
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
as $$ select case p_jogo when 'truco' then 25 when 'poker' then 10 when 'roleta' then 3 when 'niquel' then 1 else 5 end $$;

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
      from unnest(array['mines', 'aviaozinho', 'niquel', 'roleta', 'blackjack', 'poker', 'truco']) j
    )
  );
$$;

-- ---------- Ranking (cópia de ranking.sql) ----------
-- ---------- Tabelas ----------
alter table public.espadilha_perfis add column nome_escondido boolean not null default false; -- a pessoa aparece no ranking como "Jogador"

create table public.espadilha_semanas (
  user_id   uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  semana    date not null, -- a segunda-feira em que ela começa
  xp        integer not null,
  chegou_em timestamptz not null default clock_timestamp(), -- no empate, fica na frente quem chegou primeiro
  pego      boolean not null default false,                 -- já pegou o prêmio desta semana
  primary key (user_id, semana)
);
create index espadilha_semanas_em_ordem on public.espadilha_semanas (semana, xp desc, chegou_em);

-- Sem nenhuma regra de acesso, a RLS bloqueia tudo que vem do site. Só as funções abaixo mexem aqui.
alter table public.espadilha_semanas enable row level security;
revoke all on public.espadilha_semanas from anon, authenticated;

-- ---------- Contas ----------
create function public.espadilha_semana() returns date
language sql stable set search_path = ''
as $$ select date_trunc('week', public.espadilha_hoje())::date $$;

-- Contos de cada posição: 500, 300, 200 e, do 4º ao 10º, 100.
create function public.espadilha_premio_da_posicao(p_posicao bigint) returns integer
language sql immutable set search_path = ''
as $$ select case when p_posicao = 1 then 500 when p_posicao = 2 then 300 when p_posicao = 3 then 200 when p_posicao <= 10 then 100 else 0 end $$;

-- XP mínimo para ganhar o prêmio. Sem ele, uma rodada só já daria pódio em uma semana vazia.
create function public.espadilha_xp_para_premio() returns integer
language sql immutable set search_path = ''
as $$ select 100 $$;

create function public.espadilha_colocacao(p_semana date) returns table (user_id uuid, xp integer, pego boolean, posicao bigint)
language sql stable set search_path = ''
as $$
  select s.user_id, s.xp, s.pego, row_number() over (order by s.xp desc, s.chegou_em, s.user_id)
  from public.espadilha_semanas s where s.semana = p_semana;
$$;

-- O prêmio da semana passada que a pessoa ainda não pegou. Sem linha, não há nada para pegar.
create function public.espadilha_premio_do_ranking(p_user uuid) returns table (posicao bigint, xp integer, contos integer)
language sql stable set search_path = ''
as $$
  select c.posicao, c.xp, public.espadilha_premio_da_posicao(c.posicao)
  from public.espadilha_colocacao(public.espadilha_semana() - 7) c
  where c.user_id = p_user and not c.pego and c.xp >= public.espadilha_xp_para_premio() and public.espadilha_premio_da_posicao(c.posicao) > 0;
$$;

-- ---------- Somar o XP da semana ----------
-- Roda sozinho sempre que o XP sobe, venha ele de uma rodada, de uma missão ou de uma conquista.
create function public.espadilha_somar_na_semana() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  esta date := public.espadilha_semana();
begin
  update public.espadilha_semanas set xp = xp + new.xp - old.xp, chegou_em = clock_timestamp()
    where user_id = new.user_id and semana = esta;
  if not found then -- primeira vez na semana: abre a conta nova e apaga as que já não valem prêmio
    insert into public.espadilha_semanas (user_id, semana, xp) values (new.user_id, esta, new.xp - old.xp);
    delete from public.espadilha_semanas where user_id = new.user_id and semana < esta - 7;
  end if;
  return new;
end $$;
create trigger espadilha_somar_na_semana after update of xp on public.espadilha_perfis
  for each row when (new.xp > old.xp) execute function public.espadilha_somar_na_semana();

-- Quem já jogou nesta semana começa com o XP das rodadas que estão no histórico.
insert into public.espadilha_semanas (user_id, semana, xp, chegou_em)
  select user_id, public.espadilha_semana(), sum(public.espadilha_xp_do_jogo(jogo)), max(data) from public.espadilha_apostas
  where situacao = 'encerrada' and (data at time zone 'America/Sao_Paulo')::date >= public.espadilha_semana() group by user_id;

-- ---------- Funções que o site chama ----------
-- O que os outros veem de cada pessoa: o primeiro nome (o mesmo das mesas online), o nível e o retrato. A foto fica só nas mesas.
create function public.espadilha_no_ranking(p_user uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'nome', case when f.nome_escondido then 'Jogador' else coalesce(nullif(left(split_part(btrim(regexp_replace(u.raw_user_meta_data->>'nome', '\s+', ' ', 'g')), ' ', 1), 16), ''), 'Jogador') end,
    'nivel', public.espadilha_nivel(f.xp),
    'visual', coalesce((
      select jsonb_object_agg(i.tipo, i.id) from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
      where c.user_id = p_user and c.em_uso and i.tipo in ('retrato', 'moldura', 'cabeca', 'rosto', 'pescoco')
    ), '{}'::jsonb)
  )
  from public.espadilha_perfis f join auth.users u on u.id = f.user_id where f.user_id = p_user;
$$;

create function public.espadilha_ranking() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with esta as materialized (select * from public.espadilha_colocacao(public.espadilha_semana()))
  select jsonb_build_object(
    'acaba_em', extract(epoch from ((public.espadilha_semana() + 7)::timestamp at time zone 'America/Sao_Paulo') - now())::integer,
    'minimo', public.espadilha_xp_para_premio(),
    'pessoas', (select count(*) from esta),
    'escondido', (select f.nome_escondido from public.espadilha_perfis f where f.user_id = auth.uid()),
    'lista', coalesce((
      select jsonb_agg(public.espadilha_no_ranking(e.user_id) || jsonb_build_object(
        'posicao', e.posicao, 'xp', e.xp, 'contos', public.espadilha_premio_da_posicao(e.posicao), 'eu', e.user_id = auth.uid()
      ) order by e.posicao)
      from esta e where e.posicao <= 20
    ), '[]'::jsonb),
    'eu', ( -- vazio para quem ainda não ganhou XP nesta semana
      select public.espadilha_no_ranking(e.user_id) || jsonb_build_object(
        'posicao', e.posicao, 'xp', e.xp, 'contos', public.espadilha_premio_da_posicao(e.posicao), 'eu', true,
        'falta', (select c.xp - e.xp + 1 from esta c where c.posicao = e.posicao - 1) -- XP para passar quem está logo na frente
      )
      from esta e where e.user_id = auth.uid()
    ),
    'campeoes', coalesce(( -- os três primeiros da semana passada
      select jsonb_agg(public.espadilha_no_ranking(c.user_id) || jsonb_build_object('posicao', c.posicao, 'xp', c.xp, 'eu', c.user_id = auth.uid()) order by c.posicao)
      from public.espadilha_colocacao(public.espadilha_semana() - 7) c where c.posicao <= 3
    ), '[]'::jsonb),
    'premio', (select to_jsonb(p) from public.espadilha_premio_do_ranking(auth.uid()) p)
  );
$$;

-- Entrega o prêmio da semana passada. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_ranking() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  premio record;
begin
  perform 1 from public.espadilha_perfis where user_id = eu for update;
  if not found then raise exception 'Entre na sua conta para jogar.'; end if;

  select * into premio from public.espadilha_premio_do_ranking(eu);
  if premio.contos is not null then
    update public.espadilha_semanas set pego = true where user_id = eu and semana = public.espadilha_semana() - 7;
    update public.espadilha_perfis set dinheiro = least(dinheiro + premio.contos, 999999999999) where user_id = eu;
    if premio.posicao <= 3 then perform public.espadilha_contar(eu, 'podios'); end if;
    perform public.espadilha_anotar(null, eu, 'Ranking da semana: ' || premio.posicao || 'º lugar', premio.contos);
  end if;
  return public.espadilha_carteira();
end $$;

-- Esconde ou mostra o nome da pessoa no ranking.
create function public.espadilha_esconder_nome(p_esconder boolean) returns void
language sql security definer set search_path = ''
as $$ update public.espadilha_perfis set nome_escondido = coalesce(p_esconder, false) where user_id = auth.uid() $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_semana(), public.espadilha_premio_da_posicao(bigint), public.espadilha_xp_para_premio(), public.espadilha_colocacao(date),
  public.espadilha_premio_do_ranking(uuid), public.espadilha_somar_na_semana(), public.espadilha_no_ranking(uuid) from public, anon, authenticated;
revoke execute on function public.espadilha_ranking(), public.espadilha_pegar_ranking(), public.espadilha_esconder_nome(boolean) from public, anon;
grant execute on function public.espadilha_ranking(), public.espadilha_pegar_ranking(), public.espadilha_esconder_nome(boolean) to authenticated;

-- ---------- Carteira ----------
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
    'ranking', coalesce((select p.contos from public.espadilha_premio_do_ranking(eu) p), 0), -- contos da semana passada que esperam (ranking.sql)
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
