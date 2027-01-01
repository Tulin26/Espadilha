-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: jogos Dominó e Bingo e o Meu Boteco.

alter table public.espadilha_apostas drop constraint espadilha_apostas_jogo_check,
  add constraint espadilha_apostas_jogo_check check (jogo in ('mines', 'aviaozinho', 'niquel', 'roleta', 'blackjack', 'poker', 'truco', 'domino', 'bingo'));
insert into public.espadilha_conquistas (id, ordem, grupo, nome, texto, chave, meta, xp, contos) values
  ('bate-pedra', 30, 'jogos',  'Bate-pedra',          'Ganhe 5 partidas de Dominó',              'vitorias-domino',     5,   70,  50),
  ('bingou',     31, 'jogos',  'Bingou!',             'Saia no lucro em 5 rodadas de Bingo',     'vitorias-bingo',      5,   50,  40),
  ('dono-de-bar', 32, 'banco', 'Dono de bar',        'Compre a primeira peça do seu boteco',    'melhorias',           1,   30,  20),
  ('point',      33, 'banco',  'Point da cidade',     'Deixe todas as peças do boteco no nível 4', 'melhorias',         24,  400, 500),
  ('bom-de-copo', 34, 'online', 'Amigo do peito',     'Deixe 5 brindes em botecos de amigos',    'brindes',             5,   60,  40);

-- As missões dos jogos novos entram no rodízio sem trocar a missão do dia em que esta mudança for ao ar: a ordem só começa em outro ponto.
update public.espadilha_missoes set ordem = ordem + 100 where grupo = 'jogo';
update public.espadilha_missoes set ordem = case id when 'jogo-mines' then 1 when 'jogo-poker' then 2 when 'jogo-voo' then 4 when 'jogo-21' then 5 when 'jogo-roleta' then 6 when 'jogo-niquel' then 7 when 'jogo-truco' then 8 end
  where grupo = 'jogo';
insert into public.espadilha_missoes (id, grupo, ordem, texto, chave, meta, xp, contos, pagina) values
  ('jogo-domino',  'jogo',  0, 'Ganhe 1 partida de Dominó',             'vitorias-domino',     1,  25, 35, 'domino.html'),
  ('jogo-bingo',   'jogo',  3, 'Jogue 2 rodadas de Bingo',              'rodadas-bingo',       2,  20, 25, 'bingo.html');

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
    when 'domino' then 2
    when 'bingo' then 10          -- uma cartela contra nove dos outros três lugares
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
as $$ select case p_jogo when 'truco' then 25 when 'domino' then 20 when 'poker' then 10 when 'roleta' then 3 when 'bingo' then 8 when 'niquel' then 1 else 5 end $$;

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
      from unnest(array['mines', 'aviaozinho', 'niquel', 'roleta', 'blackjack', 'poker', 'truco', 'domino', 'bingo']) j
    )
  );
$$;

-- ---------- Meu Boteco (cópia de boteco.sql) ----------
-- ---------- Tabelas ----------
-- Cada peça tem quatro níveis, comprados em ordem. Os desenhos estão em js/boteco.js.
create table public.espadilha_pecas (
  peca  text not null,
  nivel integer not null check (nivel between 1 and 4),
  ordem integer not null,
  nome  text not null,
  preco numeric not null check (preco > 0), -- em contos
  primary key (peca, nivel)
);
insert into public.espadilha_pecas (peca, nivel, ordem, nome, preco) values
  ('letreiro', 1, 1, 'Placa de giz',           60),
  ('letreiro', 2, 1, 'Placa pintada à mão',    200),
  ('letreiro', 3, 1, 'Letreiro de lâmpadas',   700),
  ('letreiro', 4, 1, 'Letreiro de neon',       2500),
  ('balcao',   1, 2, 'Balcão de madeira',      80),
  ('balcao',   2, 2, 'Estufa de salgados',     260),
  ('balcao',   3, 2, 'Chopeira gelada',        900),
  ('balcao',   4, 2, 'Balcão de mármore',      3000),
  ('mesas',    1, 3, 'Mesinha de lata',        80),
  ('mesas',    2, 3, 'Duas mesas de lata',     260),
  ('mesas',    3, 3, 'Mesas de madeira',       900),
  ('mesas',    4, 3, 'Mesas com toalha',       3000),
  ('jukebox',  1, 4, 'Radinho de pilha',       100),
  ('jukebox',  2, 4, 'Vitrola',                350),
  ('jukebox',  3, 4, 'Jukebox',                1200),
  ('jukebox',  4, 4, 'Jukebox de neon',        4000),
  ('diversao', 1, 5, 'Alvo de dardos',         120),
  ('diversao', 2, 5, 'Pebolim',                450),
  ('diversao', 3, 5, 'Mesa de sinuca',         1500),
  ('diversao', 4, 5, 'Sinuca com luminária',   4500),
  ('luzes',    1, 6, 'Bandeirinhas',           50),
  ('luzes',    2, 6, 'Varal de lâmpadas',      160),
  ('luzes',    3, 6, 'Lustres de latão',       500),
  ('luzes',    4, 6, 'Globo espelhado',        1800);

create table public.espadilha_botecos (
  user_id uuid primary key references public.espadilha_perfis(user_id) on delete cascade,
  codigo  text not null unique, -- vai no link que a pessoa manda para os amigos
  pecas   jsonb not null default '{}' -- { "mesas": 2 }: o nível de cada peça que já tem
);

-- Quem já foi ao boteco de quem. "brindou_em" é o último dia em que a visita deixou um brinde.
create table public.espadilha_visitas (
  dono       uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  visitante  uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  visto_em   timestamptz not null default now(),
  brindou_em date,
  brindes    integer not null default 0,
  primary key (dono, visitante),
  check (dono <> visitante)
);
create index espadilha_visitas_do_visitante on public.espadilha_visitas (visitante, visto_em desc);

alter table public.espadilha_pecas   enable row level security;
alter table public.espadilha_botecos enable row level security;
alter table public.espadilha_visitas enable row level security;
revoke all on public.espadilha_pecas, public.espadilha_botecos, public.espadilha_visitas from anon, authenticated;

-- ---------- Contas ----------
-- Quanto o dono ganha por brinde, e quantos brindes por dia pagam.
create function public.espadilha_valor_do_brinde() returns numeric language sql immutable set search_path = '' as $$ select 5 $$;
create function public.espadilha_brindes_pagos() returns integer language sql immutable set search_path = '' as $$ select 10 $$;

-- O que qualquer visita vê: o nome do dono (o mesmo do ranking) e as peças.
create function public.espadilha_fachada(p_dono uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select public.espadilha_no_ranking(b.user_id) || jsonb_build_object(
    'codigo', b.codigo,
    'total', (select coalesce(sum(valor::integer), 0) from jsonb_each_text(b.pecas) x(peca, valor)), -- soma dos níveis, de 0 a 24
    'pecas', (
      select jsonb_agg(jsonb_build_object(
        'id', p.peca, 'nivel', n.nivel, 'nome', (select a.nome from public.espadilha_pecas a where a.peca = p.peca and a.nivel = n.nivel)
      ) order by p.ordem)
      from public.espadilha_pecas p cross join lateral (select coalesce((b.pecas->>p.peca)::integer, 0) as nivel) n
      where p.nivel = 1
    )
  )
  from public.espadilha_botecos b where b.user_id = p_dono;
$$;

-- ---------- Funções que o site chama ----------
-- Sem código, abre o próprio boteco. Com código, visita o de outra pessoa.
create function public.espadilha_boteco(p_codigo text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  dono_dele uuid;
begin
  if not exists (select 1 from public.espadilha_perfis where user_id = eu) then raise exception 'Entre na sua conta para jogar.'; end if;
  insert into public.espadilha_botecos (user_id, codigo) values (eu, upper(left(md5(gen_random_uuid()::text), 8))) on conflict (user_id) do nothing;

  if p_codigo is not null then
    select user_id into dono_dele from public.espadilha_botecos where codigo = upper(btrim(p_codigo));
    if dono_dele is null then raise exception 'Não achamos este boteco. Confira o código com seu amigo.'; end if;
  end if;
  if dono_dele <> eu then
    insert into public.espadilha_visitas (dono, visitante) values (dono_dele, eu) on conflict (dono, visitante) do update set visto_em = now();
    return public.espadilha_fachada(dono_dele) || jsonb_build_object(
      'meu', false,
      'brindou', (select brindou_em = hoje from public.espadilha_visitas where dono = dono_dele and visitante = eu) is true,
      'brinde', public.espadilha_valor_do_brinde()
    );
  end if;

  return public.espadilha_fachada(eu) || jsonb_build_object(
    'meu', true,
    'dinheiro', (select dinheiro from public.espadilha_perfis where user_id = eu),
    'brinde', public.espadilha_valor_do_brinde(),
    'pagos', public.espadilha_brindes_pagos(),
    'brindes_hoje', (select count(*) from public.espadilha_visitas where dono = eu and brindou_em = hoje),
    'precos', (select jsonb_object_agg(p.peca, jsonb_build_object('nivel', p.nivel, 'nome', p.nome, 'preco', p.preco)) -- o próximo nível de cada peça
      from public.espadilha_pecas p join public.espadilha_botecos b on b.user_id = eu where p.nivel = coalesce((b.pecas->>p.peca)::integer, 0) + 1),
    'visitas', coalesce((
      select jsonb_agg(public.espadilha_no_ranking(v.visitante) || jsonb_build_object('brindes', v.brindes, 'hoje', v.brindou_em is not distinct from hoje) order by v.visto_em desc)
      from (select * from public.espadilha_visitas where dono = eu order by visto_em desc limit 12) v
    ), '[]'::jsonb),
    'amigos', coalesce((
      select jsonb_agg(public.espadilha_fachada(v.dono) - 'pecas' || jsonb_build_object('brindou', v.brindou_em is not distinct from hoje) order by v.visto_em desc)
      from (select * from public.espadilha_visitas where visitante = eu order by visto_em desc limit 12) v
    ), '[]'::jsonb)
  );
end $$;

-- Compra o próximo nível de uma peça. A tela diz qual nível espera: pedido repetido não compra duas vezes.
create function public.espadilha_melhorar_boteco(p_peca text, p_nivel integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  carteira numeric;
  atual integer;
  escolhida public.espadilha_pecas;
begin
  select dinheiro into carteira from public.espadilha_perfis where user_id = eu for update;
  if carteira is null then raise exception 'Entre na sua conta para jogar.'; end if;
  select coalesce((pecas->>p_peca)::integer, 0) into atual from public.espadilha_botecos where user_id = eu;
  select * into escolhida from public.espadilha_pecas where peca = p_peca and nivel = p_nivel;
  if atual is null or escolhida.peca is null or p_nivel > atual + 1 then raise exception 'Esta melhoria não está à venda.'; end if;

  if p_nivel = atual + 1 then
    if escolhida.preco > carteira then raise exception 'Faltam contos na mão para esta melhoria.'; end if;
    update public.espadilha_perfis set dinheiro = dinheiro - escolhida.preco where user_id = eu;
    update public.espadilha_botecos set pecas = pecas || jsonb_build_object(p_peca, p_nivel) where user_id = eu;
    perform public.espadilha_contar(eu, 'melhorias');
    perform public.espadilha_anotar(null, eu, 'Boteco: ' || escolhida.nome, -escolhida.preco);
  end if;
  return public.espadilha_boteco();
end $$;

-- Deixa um brinde no boteco de outra pessoa, um por dia em cada boteco. Os contos do dono são um presente da casa: não saem da visita.
create function public.espadilha_brindar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  dono_dele uuid;
begin
  select user_id into dono_dele from public.espadilha_botecos where codigo = upper(btrim(p_codigo));
  if dono_dele is null or eu is null or dono_dele = eu then raise exception 'O brinde é no boteco dos amigos.'; end if;
  perform 1 from public.espadilha_perfis where user_id = dono_dele for update; -- dois brindes juntos são contados um de cada vez

  update public.espadilha_visitas set brindou_em = hoje, brindes = brindes + 1
    where dono = dono_dele and visitante = eu and brindou_em is distinct from hoje;
  if found then
    perform public.espadilha_contar(eu, 'brindes');
    if (select count(*) from public.espadilha_visitas where dono = dono_dele and brindou_em = hoje) <= public.espadilha_brindes_pagos() then
      update public.espadilha_perfis set dinheiro = least(dinheiro + public.espadilha_valor_do_brinde(), 999999999999) where user_id = dono_dele;
      perform public.espadilha_anotar(null, dono_dele, 'Brinde no seu boteco', public.espadilha_valor_do_brinde());
    end if;
  end if;
  return public.espadilha_boteco(p_codigo);
end $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_valor_do_brinde(), public.espadilha_brindes_pagos(), public.espadilha_fachada(uuid) from public, anon, authenticated;
revoke execute on function public.espadilha_boteco(text), public.espadilha_melhorar_boteco(text, integer), public.espadilha_brindar(text) from public, anon;
grant execute on function public.espadilha_boteco(text), public.espadilha_melhorar_boteco(text, integer), public.espadilha_brindar(text) to authenticated;
