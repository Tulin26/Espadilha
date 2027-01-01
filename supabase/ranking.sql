-- Ranking da semana do Espadilha. Rode depois de economia.sql e antes de carteira.sql.
-- Vale o XP ganho de segunda a domingo, no horário de Brasília. Ele não depende do valor da aposta: quem aposta alto não passa na frente.
-- Os prêmios são em contos, que são de mentira.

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
-- O primeiro nome da pessoa, igual ao das mesas online.
create function public.espadilha_nome(p_user uuid) returns text
language sql stable set search_path = ''
as $$
  select coalesce(nullif(left(split_part(btrim(regexp_replace(u.raw_user_meta_data->>'nome', '\s+', ' ', 'g')), ' ', 1), 16), ''), 'Jogador')
  from auth.users u where u.id = p_user;
$$;

-- O que os outros veem de cada pessoa: o primeiro nome (o mesmo das mesas online), o nível e o retrato. A foto fica só nas mesas.
create function public.espadilha_no_ranking(p_user uuid) returns jsonb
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
  public.espadilha_premio_do_ranking(uuid), public.espadilha_somar_na_semana(), public.espadilha_nome(uuid), public.espadilha_no_ranking(uuid) from public, anon, authenticated;
revoke execute on function public.espadilha_ranking(), public.espadilha_pegar_ranking(), public.espadilha_esconder_nome(boolean) from public, anon;
grant execute on function public.espadilha_ranking(), public.espadilha_pegar_ranking(), public.espadilha_esconder_nome(boolean) to authenticated;
