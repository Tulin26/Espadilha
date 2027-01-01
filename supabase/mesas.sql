-- Mesas online do Espadilha. Rode depois de banco.sql.
-- Quem joga e quem ganha é decidido pela função do servidor (supabase/functions/espadilha-mesa).

-- ---------- Tabelas ----------
-- "estado" tem o baralho e as cartas de todos, por isso ninguém lê esta tabela pelo site.
create table public.espadilha_mesas (
  id         uuid primary key,
  codigo     text not null unique,
  versao     integer not null default 1,
  estado     jsonb not null,
  mudou_em   timestamptz not null default now()
);

-- Quem está sentado e o que essa pessoa pode ver. A chave é a pessoa: uma mesa de cada vez.
create table public.espadilha_lugares (
  user_id   uuid primary key references public.espadilha_perfis(user_id) on delete cascade,
  mesa_id   uuid not null references public.espadilha_mesas(id) on delete cascade,
  visao     jsonb not null,
  visto_em  timestamptz not null default now()
);
create index espadilha_lugares_da_mesa on public.espadilha_lugares (mesa_id);

-- Sem nenhuma regra de acesso, a RLS bloqueia tudo que vem do site.
alter table public.espadilha_mesas   enable row level security;
alter table public.espadilha_lugares enable row level security;
revoke all on public.espadilha_mesas, public.espadilha_lugares from anon, authenticated;

-- ---------- Funções chamadas pelo site ----------

-- A pessoa pergunta se a mesa mudou. Só manda a visão se houver novidade.
-- Também marca que ela continua com a página aberta.
create function public.espadilha_minha_mesa(p_versao integer) returns jsonb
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

-- Mesas públicas com lugar livre e alguém com a página aberta.
create function public.espadilha_mesas_abertas(p_jogo text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pessoas desc, x.codigo), '[]'::jsonb) from (
    select m.codigo, (m.estado->>'lugares')::int as lugares, (m.estado->>'aposta')::numeric as aposta,
      (m.estado->>'robos')::boolean as robos, m.estado->>'fase' as fase, count(*) as pessoas
    from public.espadilha_mesas m join public.espadilha_lugares l on l.mesa_id = m.id
    where m.estado->>'jogo' = p_jogo and (m.estado->>'publica')::boolean
    group by m.id
    having count(*) < (m.estado->>'lugares')::int and max(l.visto_em) > now() - interval '40 seconds'
    limit 30
  ) x
$$;

-- ---------- Funções só do servidor ----------

create function public.espadilha_ler_mesa(p_codigo text, p_pessoa uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('id', m.id, 'codigo', m.codigo, 'versao', m.versao, 'estado', m.estado,
    'vistos', (select coalesce(jsonb_object_agg(user_id, floor(extract(epoch from visto_em) * 1000)), '{}'::jsonb)
               from public.espadilha_lugares where mesa_id = m.id))
  from public.espadilha_mesas m
  where m.codigo = p_codigo or m.id = (select mesa_id from public.espadilha_lugares where user_id = p_pessoa)
  limit 1
$$;

-- Mesas que ninguém abre há 5 minutos.
create function public.espadilha_mesas_abandonadas() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select m.id, m.codigo, m.versao, m.estado from public.espadilha_mesas m
    where not exists (select 1 from public.espadilha_lugares l where l.mesa_id = m.id and l.visto_em > now() - interval '5 minutes')
    order by m.mudou_em limit 5
  ) x
$$;

-- Grava a mesa, as visões e as fichas de uma vez só: ou tudo dá certo, ou nada muda.
-- Devolve false se outra pessoa gravou antes (a versão já não é a mesma).
create function public.espadilha_salvar_mesa(
  p_id uuid, p_codigo text, p_versao integer, p_estado jsonb, p_visoes jsonb, p_movimentos jsonb
) returns boolean
language plpgsql set search_path = ''
as $$
declare
  m record;
  antiga public.espadilha_apostas;
  atual numeric;
begin
  if p_versao = 0 then
    insert into public.espadilha_mesas (id, codigo, estado) values (p_id, p_codigo, p_estado);
  else
    update public.espadilha_mesas set estado = p_estado, versao = versao + 1, mudou_em = now()
    where id = p_id and versao = p_versao;
    if not found then return false; end if;
  end if;

  -- Sempre na mesma ordem, para duas mesas não travarem uma à outra.
  for m in
    select * from jsonb_to_recordset(p_movimentos) as x(aposta uuid, user_id uuid, apostado numeric, retorno numeric)
    order by user_id, aposta
  loop
    select saldo into atual from public.espadilha_perfis where user_id = m.user_id for update;
    select * into antiga from public.espadilha_apostas where id = m.aposta;
    if antiga.situacao = 'encerrada' then raise exception 'Esta aposta já foi encerrada.'; end if;
    atual := atual - (m.apostado - coalesce(antiga.apostado, 0));
    if atual is null or atual < 0 then raise exception 'Você não tem fichas suficientes para esta jogada.'; end if;

    insert into public.espadilha_apostas (id, user_id, jogo, apostado, retorno, situacao, online)
    values (m.aposta, m.user_id, p_estado->>'jogo', m.apostado, coalesce(m.retorno, 0),
      case when m.retorno is null then 'aberta' else 'encerrada' end, true)
    on conflict (id) do update set apostado = excluded.apostado, retorno = excluded.retorno, situacao = excluded.situacao;
    update public.espadilha_perfis set saldo = least(atual + coalesce(m.retorno, 0), 999999999999) where user_id = m.user_id;

    -- Guarda só as últimas 200 apostas de cada pessoa.
    delete from public.espadilha_apostas where user_id = m.user_id and situacao = 'encerrada' and id in (
      select id from public.espadilha_apostas where user_id = m.user_id order by data desc offset 200
    );
  end loop;

  -- Quem saiu perde o lugar. Sem ninguém sentado, a mesa é apagada.
  delete from public.espadilha_lugares l where l.mesa_id = p_id
    and not exists (select 1 from jsonb_array_elements(p_visoes) v where (v->>'user_id')::uuid = l.user_id);
  if jsonb_array_length(p_visoes) = 0 then
    delete from public.espadilha_mesas where id = p_id;
    return true;
  end if;
  if exists (
    select 1 from public.espadilha_lugares l join jsonb_array_elements(p_visoes) v on (v->>'user_id')::uuid = l.user_id
    where l.mesa_id <> p_id
  ) then raise exception 'Você já está em outra mesa.'; end if;
  insert into public.espadilha_lugares (user_id, mesa_id, visao)
  select (v->>'user_id')::uuid, p_id, v->'visao' from jsonb_array_elements(p_visoes) v
  on conflict (user_id) do update set visao = excluded.visao;
  return true;
end $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_minha_mesa(integer), public.espadilha_mesas_abertas(text) from public, anon;
grant execute on function public.espadilha_minha_mesa(integer), public.espadilha_mesas_abertas(text) to authenticated;
revoke execute on function public.espadilha_ler_mesa(text, uuid), public.espadilha_mesas_abandonadas(),
  public.espadilha_salvar_mesa(uuid, text, integer, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.espadilha_ler_mesa(text, uuid), public.espadilha_mesas_abandonadas(),
  public.espadilha_salvar_mesa(uuid, text, integer, jsonb, jsonb, jsonb) to service_role;
