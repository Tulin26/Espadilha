-- Amigos, reações nas mesas e presente do convite. Rode depois de boteco.sql e antes de carteira.sql.
-- Cada pessoa tem um código (o mesmo do boteco), que vai nos links que ela manda. Quem abre o link escolhe se quer ser amigo.
-- Os amigos veem um do outro: o primeiro nome, o nível, o retrato, se está no site e em que mesa online está.

-- ---------- Tabelas ----------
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
