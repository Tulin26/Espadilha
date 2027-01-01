-- Nível e passe do mês do Espadilha. Rode depois de loja.sql.
-- Cada rodada terminada dá XP, e o mesmo XP conta para o nível (que nunca zera) e para o passe (que zera todo mês).
-- O XP não depende do valor da aposta nem de ganhar: apostar mais alto não faz subir mais rápido.

alter table public.espadilha_perfis
  add column xp         integer not null default 0, -- total, usado no nível
  add column nivel_pego integer not null default 1, -- último nível com o prêmio já pego; o nível 1 não tem prêmio
  add column passe_mes  date,                       -- mês a que os dois campos abaixo se referem
  add column passe_xp   integer not null default 0, -- XP ganho nesse mês
  add column passe_pego integer not null default 0; -- última etapa com a recompensa já pega

-- ---------- Contas ----------
-- XP por rodada, de acordo com o tempo que cada jogo costuma levar.
create function public.espadilha_xp_do_jogo(p_jogo text) returns integer
language sql immutable set search_path = ''
as $$ select case p_jogo when 'truco' then 25 when 'domino' then 20 when 'poker' then 10 when 'roleta' then 3 when 'bingo' then 8 when 'niquel' then 1 when 'plinko' then 1 else 5 end $$;

-- XP em que cada nível começa: 0, 100, 300, 600, 1.000... Cada nível pede 100 a mais que o anterior.
create function public.espadilha_xp_do_nivel(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select 50 * p_nivel * (p_nivel - 1) $$;

-- Conta inversa da função acima: em que nível está quem tem este XP.
create function public.espadilha_nivel(p_xp integer) returns integer
language sql immutable set search_path = ''
as $$ select floor((1 + sqrt(1 + p_xp * 0.08)) / 2)::integer $$;

-- Fichas ganhas ao chegar em cada nível: 400 no nível 2, 600 no 3, 800 no 4...
create function public.espadilha_fichas_do_nivel(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select 200 * p_nivel $$;

-- O passe tem 20 etapas de 100 XP.
create function public.espadilha_etapa(p_xp integer) returns integer
language sql immutable set search_path = ''
as $$ select least(p_xp / 100, 20) $$;

-- Fichas de cada etapa: 300, 400, 500... até 2.200.
create function public.espadilha_fichas_da_etapa(p_etapa integer) returns integer
language sql immutable set search_path = ''
as $$ select 200 + 100 * p_etapa $$;

create function public.espadilha_mes() returns date
language sql stable set search_path = ''
as $$ select date_trunc('month', public.espadilha_hoje())::date $$;

-- ---------- Ganhar XP ----------
-- O gatilho roda sozinho quando uma aposta é encerrada, nos jogos contra o computador e nas mesas online.
create function public.espadilha_dar_xp() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  ganho integer := public.espadilha_xp_do_jogo(new.jogo);
  mes date := public.espadilha_mes();
begin
  update public.espadilha_perfis set
    xp = xp + ganho,
    passe_xp = case when passe_mes = mes then passe_xp else 0 end + ganho,
    passe_pego = case when passe_mes = mes then passe_pego else 0 end, -- mês novo, passe novo
    passe_mes = mes
  where user_id = new.user_id;
  return new;
end $$;

create trigger espadilha_xp_ao_inserir after insert on public.espadilha_apostas
  for each row when (new.situacao = 'encerrada') execute function public.espadilha_dar_xp();
create trigger espadilha_xp_ao_encerrar after update on public.espadilha_apostas
  for each row when (old.situacao = 'aberta' and new.situacao = 'encerrada') execute function public.espadilha_dar_xp();

-- ---------- Prêmio de nível ----------
-- Entrega de uma vez o prêmio de todos os níveis já alcançados. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_nivel() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  perfil public.espadilha_perfis;
  nivel_atual integer;
begin
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;
  nivel_atual := public.espadilha_nivel(perfil.xp);

  if nivel_atual > perfil.nivel_pego then
    update public.espadilha_perfis set
      saldo = least(saldo + (
        select sum(public.espadilha_fichas_do_nivel(n)) from generate_series(perfil.nivel_pego + 1, nivel_atual) n
      ), 999999999999),
      nivel_pego = nivel_atual
    where user_id = eu;
    insert into public.espadilha_compras (user_id, item)
      select eu, id from public.espadilha_itens where nivel between perfil.nivel_pego + 1 and nivel_atual
      on conflict do nothing;
  end if;
  return public.espadilha_carteira();
end $$;

-- ---------- Passe ----------
-- Lista das etapas e dos itens de nível para a página do passe, e quanto XP cada jogo dá.
create function public.espadilha_passe() returns jsonb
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

-- Entrega de uma vez todas as etapas já alcançadas. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_passe() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  perfil public.espadilha_perfis;
  etapa_atual integer;
begin
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;
  etapa_atual := public.espadilha_etapa(perfil.passe_xp);

  if perfil.passe_mes = public.espadilha_mes() and etapa_atual > perfil.passe_pego then
    update public.espadilha_perfis set
      saldo = least(saldo + (
        select sum(public.espadilha_fichas_da_etapa(e)) from generate_series(perfil.passe_pego + 1, etapa_atual) e
      ), 999999999999),
      passe_pego = etapa_atual
    where user_id = eu;
    insert into public.espadilha_compras (user_id, item)
      select eu, id from public.espadilha_itens where etapa between perfil.passe_pego + 1 and etapa_atual
      on conflict do nothing; -- em outro mês, quem já tem o item recebe só as fichas
  end if;
  return public.espadilha_carteira();
end $$;

-- As funções de apoio são usadas só pelas outras. Quem entrou na conta chama só as três que entregam ou listam prêmios.
revoke execute on function public.espadilha_xp_do_jogo(text), public.espadilha_xp_do_nivel(integer), public.espadilha_nivel(integer),
  public.espadilha_fichas_do_nivel(integer), public.espadilha_etapa(integer), public.espadilha_fichas_da_etapa(integer), public.espadilha_mes(), public.espadilha_dar_xp()
  from public, anon, authenticated;
revoke execute on function public.espadilha_passe(), public.espadilha_pegar_passe(), public.espadilha_pegar_nivel() from public, anon;
grant execute on function public.espadilha_passe(), public.espadilha_pegar_passe(), public.espadilha_pegar_nivel() to authenticated;
