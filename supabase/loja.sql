-- Presente do dia e loja do Espadilha. Rode depois de banco.sql e mesas.sql.
-- Tudo é pago com fichas de mentira, e os itens só mudam o visual: nenhum aumenta a chance de ganhar.

-- ---------- Tabelas ----------
alter table public.espadilha_perfis
  add column dias_seguidos   integer not null default 0,
  add column ultimo_presente date; -- dia em que a pessoa pegou o último presente

-- Catálogo. O desenho de cada item fica em css/itens.css, em uma classe com o mesmo nome do id.
create table public.espadilha_itens (
  id     text primary key,
  tipo   text not null check (tipo in ('verso', 'mesa', 'aviao')),
  nome   text not null,
  preco  numeric,  -- 0 é o visual que todo mundo já tem; vazio é item que não se vende
  dia    integer,  -- ganha o item quem chegar a este número de dias seguidos
  -- A recarga grátis vai até 1.000 fichas. Acima disso, só dá para comprar jogando ou voltando todo dia.
  check (preco = 0 or preco > 1000 or (preco is null and dia is not null))
);

insert into public.espadilha_itens (id, tipo, nome, preco, dia) values
  ('verso-classico', 'verso', 'Losangos',          0,     null),
  ('verso-ondas',    'verso', 'Ondas',             2000,  null),
  ('verso-toldo',    'verso', 'Toldo de feira',    3500,  null),
  ('verso-noite',    'verso', 'Noite estrelada',   6000,  null),
  ('verso-zap',      'verso', 'Só zap',            10000, null),
  ('verso-semana',   'verso', 'Semana cheia',      null,  7),
  ('mesa-classica',  'mesa',  'Azul da casa',      0,     null),
  ('mesa-feltro',    'mesa',  'Feltro verde',      2500,  null),
  ('mesa-vinho',     'mesa',  'Vinho tinto',       4000,  null),
  ('mesa-boteco',    'mesa',  'Xadrez de boteco',  8000,  null),
  ('mesa-calcadao',  'mesa',  'Calçadão',          15000, null),
  ('mesa-ouro',      'mesa',  'Mesa de ouro',      null,  30),
  ('aviao-classico', 'aviao', 'Papel de pão',      0,     null),
  ('aviao-hortela',  'aviao', 'Papel hortelã',     2000,  null),
  ('aviao-seda',     'aviao', 'Papel de seda',     3500,  null),
  ('aviao-dourado',  'aviao', 'Papel dourado',     12000, null);

-- Itens de cada pessoa. Quem não tem nenhum em uso vê o visual clássico.
create table public.espadilha_compras (
  user_id    uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  item       text not null references public.espadilha_itens(id),
  em_uso     boolean not null default false,
  criado_em  timestamptz not null default now(),
  primary key (user_id, item)
);

-- Sem nenhuma regra de acesso, a RLS bloqueia tudo que vem do site. Só as funções abaixo mexem aqui.
alter table public.espadilha_itens   enable row level security;
alter table public.espadilha_compras enable row level security;
revoke all on public.espadilha_itens, public.espadilha_compras from anon, authenticated;

-- ---------- Presente do dia ----------
-- O dia vem do relógio do banco, no horário de Brasília. Mudar a hora do celular não adianta.
create function public.espadilha_hoje() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- Quanto vale cada dia seguido: 200, 400, 600, 800...
create function public.espadilha_valor_do_dia(p_dia integer) returns integer
language sql immutable set search_path = ''
as $$ select 200 * p_dia $$;

-- Mesma função de banco.sql, agora com o presente do dia e o visual em uso.
create or replace function public.espadilha_carteira() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  perfil public.espadilha_perfis;
  dia_atual integer;
  comeco integer;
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

  return jsonb_build_object(
    'saldo', perfil.saldo,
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
          'item', (select i.nome from public.espadilha_itens i where i.dia = d)
        ) order by d)
        from generate_series(comeco, comeco + 6) d
      )
    ),
    'visual', coalesce((
      select jsonb_object_agg(i.tipo, i.id)
      from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
      where c.user_id = eu and c.em_uso
    ), '{}'::jsonb)
  );
end $$;

-- Dá o presente de hoje e devolve a carteira. Repetir o pedido no mesmo dia não dá nada a mais.
create function public.espadilha_pegar_presente() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  perfil public.espadilha_perfis;
  dia_atual integer;
begin
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;

  if perfil.ultimo_presente is distinct from hoje then
    dia_atual := case when perfil.ultimo_presente = hoje - 1 then perfil.dias_seguidos + 1 else 1 end;
    update public.espadilha_perfis
      set saldo = least(saldo + public.espadilha_valor_do_dia(dia_atual), 999999999999),
          dias_seguidos = dia_atual, ultimo_presente = hoje
      where user_id = eu;
    insert into public.espadilha_compras (user_id, item)
      select eu, id from public.espadilha_itens where dia = dia_atual
      on conflict do nothing;
  end if;
  return public.espadilha_carteira();
end $$;

-- ---------- Loja ----------
-- Todos os itens, dizendo quais a pessoa já tem.
create function public.espadilha_loja() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
    'id', i.id, 'tipo', i.tipo, 'nome', i.nome, 'preco', i.preco, 'dia', i.dia,
    'tem', i.preco is not distinct from 0 or c.item is not null
  ) order by i.preco nulls last, i.dia)
  from public.espadilha_itens i
  left join public.espadilha_compras c on c.item = i.id and c.user_id = auth.uid();
$$;

-- Põe em uso um item que a pessoa já tem e tira o outro do mesmo tipo.
create function public.espadilha_usar(p_item text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  escolhido public.espadilha_itens;
begin
  select * into escolhido from public.espadilha_itens where id = p_item;
  if escolhido.id is null then raise exception 'Este item não existe.'; end if;
  if escolhido.preco is distinct from 0
    and not exists (select 1 from public.espadilha_compras where user_id = eu and item = p_item)
  then raise exception 'Você ainda não tem este item.'; end if;

  -- O clássico não fica em espadilha_compras: basta tirar os outros de uso.
  update public.espadilha_compras c set em_uso = (c.item = p_item)
    from public.espadilha_itens i
    where i.id = c.item and i.tipo = escolhido.tipo and c.user_id = eu;
  return public.espadilha_carteira();
end $$;

-- Compra com fichas e já põe em uso. Repetir o pedido não cobra de novo.
create function public.espadilha_comprar(p_item text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  atual numeric;
  escolhido public.espadilha_itens;
begin
  select saldo into atual from public.espadilha_perfis where user_id = eu for update;
  if atual is null then raise exception 'Entre na sua conta para jogar.'; end if;
  select * into escolhido from public.espadilha_itens where id = p_item;

  if escolhido.preco > 0 and not exists (select 1 from public.espadilha_compras where user_id = eu and item = p_item) then
    if escolhido.preco > atual then raise exception 'Você não tem fichas suficientes para este item.'; end if;
    update public.espadilha_perfis set saldo = saldo - escolhido.preco where user_id = eu;
    insert into public.espadilha_compras (user_id, item) values (eu, p_item);
  end if;
  return public.espadilha_usar(p_item); -- recusa item que não existe ou que só vem no presente do dia
end $$;

-- Só quem entrou na conta pode chamar as funções. As duas de apoio são usadas só pelas outras.
revoke execute on function public.espadilha_hoje(), public.espadilha_valor_do_dia(integer) from public, anon, authenticated;
revoke execute on function public.espadilha_pegar_presente(), public.espadilha_loja(),
  public.espadilha_usar(text), public.espadilha_comprar(text) from public, anon;
grant execute on function public.espadilha_pegar_presente(), public.espadilha_loja(),
  public.espadilha_usar(text), public.espadilha_comprar(text) to authenticated;
