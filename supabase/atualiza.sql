-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: jogo Plinko, vitrine do dia, amigos, reações nas mesas e presente do convite.

alter table public.espadilha_apostas drop constraint espadilha_apostas_jogo_check,
  add constraint espadilha_apostas_jogo_check check (jogo in ('mines', 'aviaozinho', 'niquel', 'roleta', 'plinko', 'blackjack', 'poker', 'truco', 'domino', 'bingo'));
insert into public.espadilha_conquistas (id, ordem, grupo, nome, texto, chave, meta, xp, contos) values
  ('bolinha',    35, 'jogos',  'Bolinha de ouro',     'Saia no lucro em 15 bolinhas do Plinko',  'vitorias-plinko',     15,  40,  30),
  ('chama-o-povo', 36, 'online', 'Chama o povo',      'Traga 3 amigos novos com o seu link',     'convites',            3,   150, 150);

-- A missão nova entra no fim do rodízio.
insert into public.espadilha_missoes (id, grupo, ordem, texto, chave, meta, xp, contos, pagina) values
  ('jogo-plinko',  'jogo',  9, 'Solte 10 bolinhas no Plinko',           'rodadas-plinko',      10, 20, 20, 'plinko.html');

alter table public.espadilha_itens
  add column raro    boolean not null default false,
  add column convite boolean not null default false,
  drop constraint espadilha_itens_check,
  add constraint espadilha_itens_check check (
    preco = 0 or preco > 1000 or (moeda = 'contos' and preco > 0)
    or (preco is null and (dia is not null or etapa is not null or nivel is not null or conquista is not null or convite))
  );
insert into public.espadilha_itens (id, tipo, nome, preco, moeda, raro) values
  ('retrato-capivara',   'retrato', 'Capivara',            1200, 'contos', true),
  ('retrato-tucano',     'retrato', 'Tucano',              1000, 'contos', true),
  ('moldura-diamante',   'moldura', 'Diamantes',           2200, 'contos', true),
  ('moldura-arcoiris',   'moldura', 'Arco-íris',           900,  'contos', true),
  ('cadeira-nuvem',      'cadeira', 'Nuvem',               1400, 'contos', true),
  ('cabeca-rei',         'cabeca',  'Coroa de rei',        1600, 'contos', true),
  ('rosto-coracao',      'rosto',   'Óculos de coração',   600,  'contos', true),
  ('pescoco-medalha',    'pescoco', 'Medalha de ouro',     700,  'contos', true);
insert into public.espadilha_itens (id, tipo, nome, moeda, convite) values
  ('moldura-amizade',    'moldura', 'Bons amigos',         'contos', true);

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
    when 'plinko' then 150        -- a casa da ponta, no risco alto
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
as $$ select case p_jogo when 'truco' then 25 when 'domino' then 20 when 'poker' then 10 when 'roleta' then 3 when 'bingo' then 8 when 'niquel' then 1 when 'plinko' then 1 else 5 end $$;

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
      from unnest(array['mines', 'aviaozinho', 'niquel', 'roleta', 'plinko', 'blackjack', 'poker', 'truco', 'domino', 'bingo']) j
    )
  );
$$;

-- ---------- Loja ----------
-- A vitrine de um dia: um item raro, pelo preço cheio, e dois da loja com 30% de desconto. É igual para todo mundo.
-- A ordem é embaralhada pelo id e anda um pouco por dia, então nada se repete antes de passarem todos.
create or replace function public.espadilha_vitrine(p_dia date) returns table (item text, preco numeric)
language sql stable set search_path = ''
as $$
  select x.id, case when x.raro then x.preco else round(x.preco * 0.7) end
  from (
    select i.id, i.raro, i.preco, row_number() over (partition by i.raro order by md5(i.id) collate "C") - 1 as posicao, count(*) over (partition by i.raro) as total
    from public.espadilha_itens i where i.preco > 0
  ) x
  cross join lateral (select p_dia - date '2026-01-01' as n) d
  where case when x.raro then x.posicao = d.n % x.total else x.posicao in (d.n * 2 % x.total, (d.n * 2 + 1) % x.total) end;
$$;

-- Todos os itens, dizendo quais a pessoa já tem. "hoje" é o preço de quem está na vitrine, e "volta_em", em quantos dias o item raro aparece de novo.
create or replace function public.espadilha_loja() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
    'id', i.id, 'tipo', i.tipo, 'nome', i.nome, 'preco', i.preco, 'moeda', i.moeda, 'dia', i.dia, 'etapa', i.etapa, 'nivel', i.nivel,
    'conquista', (select q.nome from public.espadilha_conquistas q where q.id = i.conquista),
    'convite', i.convite, 'raro', i.raro, 'hoje', v.preco,
    'acaba_em', case when v.item is not null then extract(epoch from ((public.espadilha_hoje() + 1)::timestamp at time zone 'America/Sao_Paulo') - now())::integer end,
    'volta_em', case when i.raro then (select min(n) from generate_series(1, 30) n where exists (select 1 from public.espadilha_vitrine(public.espadilha_hoje() + n) f where f.item = i.id)) end,
    'tem', i.preco is not distinct from 0 or c.item is not null
  ) order by i.preco nulls last, i.dia, i.etapa, i.nivel, i.id)
  from public.espadilha_itens i
  left join public.espadilha_vitrine(public.espadilha_hoje()) v on v.item = i.id
  left join public.espadilha_compras c on c.item = i.id and c.user_id = auth.uid();
$$;

-- Comprar agora também recebe o preço que a tela mostrou.
drop function public.espadilha_comprar(text);
-- Compra com fichas ou contos e já põe em uso. Repetir o pedido não cobra de novo.
-- p_preco é o que a tela mostrou: se a vitrine trocou enquanto a pessoa pensava, a compra para e nada é cobrado.
create or replace function public.espadilha_comprar(p_item text, p_preco numeric default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  perfil public.espadilha_perfis;
  escolhido public.espadilha_itens;
  de_hoje numeric;
begin
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;
  select * into escolhido from public.espadilha_itens where id = p_item;

  if escolhido.preco > 0 and not exists (select 1 from public.espadilha_compras where user_id = eu and item = p_item) then
    select v.preco into de_hoje from public.espadilha_vitrine(public.espadilha_hoje()) v where v.item = p_item;
    if escolhido.raro and de_hoje is null then raise exception 'Este item é raro e só se compra no dia em que aparece na vitrine.'; end if;
    escolhido.preco := coalesce(de_hoje, escolhido.preco);
    if p_preco < escolhido.preco then raise exception 'A vitrine acabou de trocar, e o preço deste item mudou. Nada foi cobrado.'; end if;

    if escolhido.moeda = 'contos' then
      if escolhido.preco > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão para este item.'; end if;
      update public.espadilha_perfis set dinheiro = dinheiro - escolhido.preco where user_id = eu;
      perform public.espadilha_anotar(null, eu, 'Loja: ' || escolhido.nome, -escolhido.preco);
    else
      if escolhido.preco > perfil.saldo then raise exception 'Você não tem fichas suficientes para este item.'; end if;
      update public.espadilha_perfis set saldo = saldo - escolhido.preco where user_id = eu;
    end if;
    insert into public.espadilha_compras (user_id, item) values (eu, p_item);
  end if;
  return public.espadilha_usar(p_item); -- recusa item que não existe ou que não se vende
end $$;

-- ---------- Funções que o site chama ----------
-- O primeiro nome da pessoa, igual ao das mesas online.
create or replace function public.espadilha_nome(p_user uuid) returns text
language sql stable set search_path = ''
as $$
  select coalesce(nullif(left(split_part(btrim(regexp_replace(u.raw_user_meta_data->>'nome', '\s+', ' ', 'g')), ' ', 1), 16), ''), 'Jogador')
  from auth.users u where u.id = p_user;
$$;

-- O que os outros veem de cada pessoa: o primeiro nome (o mesmo das mesas online), o nível e o retrato. A foto fica só nas mesas.
create or replace function public.espadilha_no_ranking(p_user uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'nome', case when f.nome_escondido then 'Jogador' else public.espadilha_nome(f.user_id) end,
    'nivel', public.espadilha_nivel(f.xp),
    'visual', coalesce((
      select jsonb_object_agg(i.tipo, i.id) from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
      where c.user_id = p_user and c.em_uso and i.tipo in ('retrato', 'moldura', 'cabeca', 'rosto', 'pescoco')
    ), '{}'::jsonb)
  )
  from public.espadilha_perfis f where f.user_id = p_user;
$$;

revoke execute on function public.espadilha_vitrine(date), public.espadilha_nome(uuid) from public, anon, authenticated;
revoke execute on function public.espadilha_comprar(text, numeric) from public, anon;
grant execute on function public.espadilha_comprar(text, numeric) to authenticated;

-- ---------- Amigos (amigos.sql) ----------
alter table public.espadilha_perfis add column visto_em timestamptz; -- última vez que a pessoa abriu uma página ou terminou uma rodada

-- Uma linha para cada dupla. "a" é sempre o menor dos dois ids, para não existir a mesma dupla duas vezes.
create table public.espadilha_amizades (
  a        uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  b        uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  situacao text not null check (situacao in ('pedido', 'amigos', 'desfeita')),
  por      uuid not null, -- quem pediu ou quem desfez: só quem desfez pode começar de novo
  mudou_em timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  check (por in (a, b))
);
create index espadilha_amizades_do_segundo on public.espadilha_amizades (b);

-- Conta nova que chegou pelo link de alguém. Cada um dos dois pega o próprio presente.
create table public.espadilha_convites (
  convidado     uuid primary key references public.espadilha_perfis(user_id) on delete cascade, -- uma vez só por conta
  quem          uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  criado_em     timestamptz not null default clock_timestamp(),
  pego          boolean not null default false, -- o convidado já pegou
  pego_por_quem boolean not null default false, -- quem convidou já pegou
  check (convidado <> quem)
);
create index espadilha_convites_de_quem on public.espadilha_convites (quem, criado_em);

-- A última reação de quem está em uma mesa online. Sair da mesa apaga.
create table public.espadilha_reacoes (
  user_id uuid primary key references public.espadilha_lugares(user_id) on delete cascade,
  reacao  text not null,
  em      timestamptz not null default clock_timestamp()
);

-- Sem nenhuma regra de acesso, a RLS bloqueia tudo que vem do site. Só as funções abaixo mexem aqui.
alter table public.espadilha_amizades enable row level security;
alter table public.espadilha_convites enable row level security;
alter table public.espadilha_reacoes  enable row level security;
revoke all on public.espadilha_amizades, public.espadilha_convites, public.espadilha_reacoes from anon, authenticated;

-- ---------- Contas de apoio ----------
-- O convidado precisa terminar 5 rodadas. Cada um ganha 50 contos e, se ainda não tiver, o item de convite. Quem chama ganha por até 10 amigos.
create function public.espadilha_rodadas_do_convite() returns integer language sql immutable set search_path = '' as $$ select 5 $$;
create function public.espadilha_contos_do_convite() returns integer language sql immutable set search_path = '' as $$ select 50 $$;
create function public.espadilha_maximo_de_convites() returns integer language sql immutable set search_path = '' as $$ select 10 $$;

-- O código da pessoa. Cria o boteco dela, se ainda não existir, porque o código fica lá.
create function public.espadilha_codigo_de(p_user uuid) returns text
language plpgsql set search_path = ''
as $$
declare
  achado text;
begin
  select codigo into achado from public.espadilha_botecos where user_id = p_user;
  if achado is null then
    insert into public.espadilha_botecos (user_id, codigo) values (p_user, upper(left(md5(gen_random_uuid()::text), 8))) on conflict (user_id) do nothing;
    select codigo into achado from public.espadilha_botecos where user_id = p_user;
  end if;
  return achado;
end $$;

-- As duplas de uma pessoa, vistas do lado dela.
create function public.espadilha_duplas_de(p_user uuid) returns table (outro uuid, situacao text, por uuid)
language sql stable set search_path = ''
as $$
  select case when d.a = p_user then d.b else d.a end, d.situacao, d.por
  from public.espadilha_amizades d where p_user in (d.a, d.b);
$$;

-- Liga duas pessoas e devolve como elas ficaram. Com p_pedir, a outra ainda precisa aceitar; sem ele, ela já deu o código e vira amiga na hora.
create function public.espadilha_ligar(p_eu uuid, p_outro uuid, p_pedir boolean) returns text
language plpgsql set search_path = ''
as $$
declare
  dupla public.espadilha_amizades;
  nova text := case when p_pedir then 'pedido' else 'amigos' end;
begin
  if p_eu = p_outro then raise exception 'Este código é o seu. Mande para um amigo.'; end if;
  insert into public.espadilha_amizades (a, b, situacao, por) values (least(p_eu, p_outro), greatest(p_eu, p_outro), 'desfeita', p_eu) on conflict do nothing;
  select * into dupla from public.espadilha_amizades where a = least(p_eu, p_outro) and b = greatest(p_eu, p_outro) for update;

  if dupla.situacao = 'amigos' then return 'amigos'; end if;
  if dupla.situacao = 'desfeita' and dupla.por <> p_eu then -- a outra pessoa não quis
    if p_pedir then return 'pedido'; end if;
    raise exception 'Não deu para adicionar esta pessoa.';
  end if;
  if dupla.situacao = 'pedido' and dupla.por <> p_eu then nova := 'amigos'; end if; -- os dois pediram

  if nova = 'amigos' and (select count(*) from public.espadilha_duplas_de(p_eu) d where d.situacao = 'amigos') >= 100 then
    raise exception 'Sua lista está cheia, com 100 amigos. Tire alguém para adicionar outro.';
  end if;
  update public.espadilha_amizades set situacao = nova, por = p_eu, mudou_em = now() where a = dupla.a and b = dupla.b;
  return nova;
end $$;

-- Os convites de uma pessoa: o que ela aceitou e os que ela fez, só até o limite que dá presente.
create function public.espadilha_convites_de(p_user uuid) returns table (outro uuid, eu_chamei boolean, rodadas integer, pego boolean)
language sql stable set search_path = ''
as $$
  select x.outro, x.eu_chamei, least(coalesce(c.valor, 0), public.espadilha_rodadas_do_convite())::integer, x.pego
  from (
    select v.quem as outro, false as eu_chamei, v.convidado, v.pego from public.espadilha_convites v where v.convidado = p_user
    union all
    (select v.convidado, true, v.convidado, v.pego_por_quem from public.espadilha_convites v where v.quem = p_user
      order by v.criado_em limit public.espadilha_maximo_de_convites())
  ) x
  left join public.espadilha_contagens c on c.user_id = x.convidado and c.chave = 'rodadas';
$$;

-- Quanta coisa espera por uma resposta: pedidos de amizade e presentes de convite. Acende o aviso no menu.
create function public.espadilha_novidades_dos_amigos(p_user uuid) returns integer
language sql stable set search_path = ''
as $$
  select ((select count(*) from public.espadilha_duplas_de(p_user) d where d.situacao = 'pedido' and d.por <> p_user)
    + (select count(*) from public.espadilha_convites_de(p_user) v where v.rodadas >= public.espadilha_rodadas_do_convite() and not v.pego))::integer;
$$;

-- O que um amigo vê do outro. O código da mesa só vai junto quando ela aparece na lista para todos.
create function public.espadilha_cartao_do_amigo(p_user uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select public.espadilha_no_ranking(f.user_id) || jsonb_build_object(
    'nome', public.espadilha_nome(f.user_id),
    'codigo', (select b.codigo from public.espadilha_botecos b where b.user_id = f.user_id),
    'online', coalesce(f.visto_em > now() - interval '3 minutes', false),
    'mesa', (
      select jsonb_build_object('jogo', m.estado->>'jogo', 'lugares', (m.estado->>'lugares')::integer,
        'pessoas', (select count(*) from public.espadilha_lugares x where x.mesa_id = m.id),
        'codigo', case when (m.estado->>'publica')::boolean then m.codigo end)
      from public.espadilha_lugares l join public.espadilha_mesas m on m.id = l.mesa_id
      where l.user_id = f.user_id and l.visto_em > now() - interval '40 seconds'
    )
  )
  from public.espadilha_perfis f where f.user_id = p_user;
$$;

-- ---------- Funções que o site chama ----------
create function public.espadilha_amigos() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if not exists (select 1 from public.espadilha_perfis where user_id = eu) then raise exception 'Entre na sua conta para jogar.'; end if;
  return jsonb_build_object(
    'codigo', public.espadilha_codigo_de(eu),
    'pedidos', coalesce((
      select jsonb_agg(public.espadilha_cartao_do_amigo(d.outro) - 'mesa' - 'online') from public.espadilha_duplas_de(eu) d where d.situacao = 'pedido' and d.por <> eu
    ), '[]'::jsonb),
    'lista', coalesce((
      select jsonb_agg(x.c order by x.c->'mesa' = 'null'::jsonb, not (x.c->>'online')::boolean, x.c->>'nome', x.c->>'codigo')
      from (select public.espadilha_cartao_do_amigo(d.outro) as c from public.espadilha_duplas_de(eu) d where d.situacao = 'amigos') x
    ), '[]'::jsonb),
    'convite', jsonb_build_object(
      'rodadas', public.espadilha_rodadas_do_convite(), 'contos', public.espadilha_contos_do_convite(), 'maximo', public.espadilha_maximo_de_convites(),
      'item', (select jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome, 'tem', exists (select 1 from public.espadilha_compras c where c.user_id = eu and c.item = i.id))
        from public.espadilha_itens i where i.convite),
      'lista', coalesce((
        select jsonb_agg(jsonb_build_object('nome', public.espadilha_nome(v.outro), 'eu_chamei', v.eu_chamei, 'rodadas', v.rodadas, 'pego', v.pego) order by v.eu_chamei, v.pego, v.rodadas desc)
        from public.espadilha_convites_de(eu) v
      ), '[]'::jsonb),
      'prontos', (select count(*) from public.espadilha_convites_de(eu) v where v.rodadas >= public.espadilha_rodadas_do_convite() and not v.pego)
    )
  );
end $$;

-- Quem abriu o link de alguém. Primeiro o site pergunta de quem é e mostra; com p_aceitar, vira amigo.
-- Conta criada há menos de 3 dias também entra no presente do convite. Quem chamou precisa ter a conta há mais tempo.
create function public.espadilha_convite(p_codigo text, p_aceitar boolean default false) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  criada timestamptz;
  dele uuid;
  presente boolean;
begin
  select criado_em into criada from public.espadilha_perfis where user_id = eu;
  if criada is null then raise exception 'Entre na sua conta para jogar.'; end if;
  select b.user_id into dele from public.espadilha_botecos b where b.codigo = upper(btrim(p_codigo));
  if dele is null then raise exception 'Não achamos este código. Confira com seu amigo.'; end if;

  presente := criada > now() - interval '3 days' and dele <> eu
    and not exists (select 1 from public.espadilha_convites v where v.convidado = eu)
    and (select f.criado_em < criada from public.espadilha_perfis f where f.user_id = dele)
    and (select count(*) from public.espadilha_convites v where v.quem = dele) < public.espadilha_maximo_de_convites();
  if p_aceitar then
    perform public.espadilha_ligar(eu, dele, false);
    if presente then insert into public.espadilha_convites (convidado, quem) values (eu, dele) on conflict do nothing; end if;
  end if;
  return public.espadilha_no_ranking(dele) || jsonb_build_object(
    'nome', public.espadilha_nome(dele), 'eu', dele = eu, 'presente', presente,
    'rodadas', public.espadilha_rodadas_do_convite(), 'contos', public.espadilha_contos_do_convite(),
    'item', (select i.nome from public.espadilha_itens i where i.convite),
    'amigos', exists (select 1 from public.espadilha_duplas_de(eu) d where d.outro = dele and d.situacao = 'amigos')
  );
end $$;

-- Aceita um pedido ou, com false, recusa o pedido ou desfaz a amizade. O outro não fica sabendo e não consegue pedir de novo.
create function public.espadilha_responder_amigo(p_codigo text, p_aceitar boolean) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  dele uuid;
begin
  select b.user_id into dele from public.espadilha_botecos b join public.espadilha_duplas_de(eu) d on d.outro = b.user_id where b.codigo = upper(btrim(p_codigo));
  if dele is not null and p_aceitar and exists (select 1 from public.espadilha_duplas_de(eu) d where d.outro = dele and d.situacao = 'pedido' and d.por <> eu) then
    perform public.espadilha_ligar(eu, dele, false);
  elsif dele is not null and not p_aceitar then
    update public.espadilha_amizades set situacao = 'desfeita', por = eu, mudou_em = now()
      where a = least(eu, dele) and b = greatest(eu, dele) and situacao <> 'desfeita';
  end if;
  return public.espadilha_amigos();
end $$;

-- Pede amizade para quem está em um lugar da mesma mesa online.
create function public.espadilha_pedir_amizade(p_lugar integer) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  dele uuid;
begin
  select (p->>'id')::uuid into dele
    from public.espadilha_lugares l join public.espadilha_mesas m on m.id = l.mesa_id
    cross join jsonb_array_elements(m.estado->'pessoas') p
    where l.user_id = eu and (p->>'lugar')::integer = p_lugar;
  if dele is null then raise exception 'Esta pessoa já saiu da mesa.'; end if;
  return public.espadilha_ligar(eu, dele, true);
end $$;

-- Entrega os presentes de convite que estão prontos. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_convites() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  prontos integer;
  chamados integer;
begin
  perform 1 from public.espadilha_perfis where user_id = eu for update;
  if not found then raise exception 'Entre na sua conta para jogar.'; end if;

  select count(*), count(*) filter (where v.eu_chamei) into prontos, chamados
    from public.espadilha_convites_de(eu) v where v.rodadas >= public.espadilha_rodadas_do_convite() and not v.pego;
  if prontos > 0 then
    update public.espadilha_convites x set pego_por_quem = true
      from public.espadilha_convites_de(eu) v where v.eu_chamei and v.rodadas >= public.espadilha_rodadas_do_convite() and x.convidado = v.outro;
    update public.espadilha_convites x set pego = true
      from public.espadilha_convites_de(eu) v where not v.eu_chamei and v.rodadas >= public.espadilha_rodadas_do_convite() and x.convidado = eu;
    insert into public.espadilha_compras (user_id, item) select eu, id from public.espadilha_itens where convite on conflict do nothing;
    update public.espadilha_perfis set dinheiro = least(dinheiro + prontos * public.espadilha_contos_do_convite(), 999999999999) where user_id = eu;
    if chamados > 0 then perform public.espadilha_contar(eu, 'convites', chamados); end if;
    perform public.espadilha_anotar(null, eu, 'Presente de convite', prontos * public.espadilha_contos_do_convite());
  end if;
  return public.espadilha_carteira();
end $$;

-- Mostra uma reação para quem está na mesma mesa. As frases ficam em js/reacoes.js. Vale uma a cada 2 segundos; antes disso, é ignorada.
create function public.espadilha_reagir(p_reacao text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_reacao is null or p_reacao not in ('chora', 'truco', 'forte', 'boa', 'eita', 'sorte', 'risada', 'bora', 'valeu') then raise exception 'Esta reação não existe.'; end if;
  insert into public.espadilha_reacoes as r (user_id, reacao) select user_id, p_reacao from public.espadilha_lugares where user_id = auth.uid()
    on conflict (user_id) do update set reacao = excluded.reacao, em = excluded.em where r.em < clock_timestamp() - interval '2 seconds';
end $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_rodadas_do_convite(), public.espadilha_contos_do_convite(), public.espadilha_maximo_de_convites(),
  public.espadilha_codigo_de(uuid), public.espadilha_duplas_de(uuid), public.espadilha_ligar(uuid, uuid, boolean), public.espadilha_convites_de(uuid),
  public.espadilha_novidades_dos_amigos(uuid), public.espadilha_cartao_do_amigo(uuid) from public, anon, authenticated;
revoke execute on function public.espadilha_amigos(), public.espadilha_convite(text, boolean), public.espadilha_responder_amigo(text, boolean),
  public.espadilha_pedir_amizade(integer), public.espadilha_pegar_convites(), public.espadilha_reagir(text) from public, anon;
grant execute on function public.espadilha_amigos(), public.espadilha_convite(text, boolean), public.espadilha_responder_amigo(text, boolean),
  public.espadilha_pedir_amizade(integer), public.espadilha_pegar_convites(), public.espadilha_reagir(text) to authenticated;

-- A pessoa pergunta se a mesa mudou. Só manda a visão se houver novidade.
-- Também marca que ela continua com a página aberta.
create or replace function public.espadilha_minha_mesa(p_versao integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  resposta jsonb;
begin
  update public.espadilha_lugares set visto_em = now() where user_id = eu and visto_em < now() - interval '10 seconds';
  select jsonb_build_object(
    'codigo', m.codigo,
    'versao', m.versao,
    'agora', floor(extract(epoch from clock_timestamp()) * 1000),
    'visao', case when m.versao is distinct from p_versao then l.visao end,
    'niveis', ( -- nível de quem está em cada lugar (passe.sql)
      select jsonb_object_agg(p->>'lugar', public.espadilha_nivel(f.xp))
      from jsonb_array_elements(m.estado->'pessoas') p join public.espadilha_perfis f on f.user_id = (p->>'id')::uuid
    ),
    'reacoes', ( -- o que cada lugar acabou de dizer (amigos.sql). "em" diferencia duas reações iguais
      select jsonb_object_agg(p->>'lugar', jsonb_build_object('id', r.reacao, 'em', floor(extract(epoch from r.em) * 1000)))
      from jsonb_array_elements(m.estado->'pessoas') p join public.espadilha_reacoes r on r.user_id = (p->>'id')::uuid
      where r.em > now() - interval '5 seconds'
    ),
    'amizades', ( -- quem da mesa já é amigo ou já recebeu o pedido: nos outros aparece o botão
      select jsonb_object_agg(p->>'lugar', case when d.situacao = 'amigos' then 'amigos' when d.situacao = 'pedido' and d.por <> eu then 'recebido' else 'pedido' end)
      from jsonb_array_elements(m.estado->'pessoas') p join public.espadilha_duplas_de(eu) d on d.outro = (p->>'id')::uuid
      where d.situacao <> 'desfeita' or d.por <> eu
    )
  ) into resposta
  from public.espadilha_lugares l join public.espadilha_mesas m on m.id = l.mesa_id
  where l.user_id = eu;
  return resposta; -- nulo para quem não está em nenhuma mesa
end $$;

-- Junta tudo que as páginas mostram (carteira.sql).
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
  update public.espadilha_perfis set visto_em = now() where user_id = eu and (visto_em is null or visto_em < now() - interval '1 minute'); -- os amigos veem quem está no site (amigos.sql)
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
    'codigo', public.espadilha_codigo_de(eu),                 -- vai nos links que a pessoa manda (amigos.sql)
    'amigos', public.espadilha_novidades_dos_amigos(eu),      -- pedidos de amizade e presentes de convite que esperam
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
