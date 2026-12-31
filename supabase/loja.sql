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
  etapa  integer,  -- ganha o item quem chegar a esta etapa do passe (passe.sql)
  nivel  integer,  -- ganha o item quem chegar a este nível (passe.sql)
  -- A recarga grátis vai até 1.000 fichas. Acima disso, só dá para comprar jogando ou voltando todo dia.
  check (preco = 0 or preco > 1000 or (preco is null and (dia is not null or etapa is not null or nivel is not null)))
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

insert into public.espadilha_itens (id, tipo, nome, etapa) values
  ('aviao-jornal',   'aviao', 'Folha de jornal',   5),
  ('verso-espadas',  'verso', 'Noite de espadas',  10),
  ('mesa-tarde',     'mesa',  'Fim de tarde',      15),
  ('verso-confete',  'verso', 'Confete',           20);

insert into public.espadilha_itens (id, tipo, nome, nivel) values
  ('verso-azulejo',  'verso', 'Azulejo',           5),
  ('aviao-pipa',     'aviao', 'Pipa',              10),
  ('mesa-junina',    'mesa',  'Noite de São João', 15),
  ('verso-cordel',   'verso', 'Cordel',            20);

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

-- As funções da loja (listar, comprar e usar) ficam em economia.sql, porque ela aceita fichas e contos.

-- Só quem entrou na conta pode chamar a função do presente. As duas de apoio são usadas só pelas outras.
revoke execute on function public.espadilha_hoje(), public.espadilha_valor_do_dia(integer) from public, anon, authenticated;
revoke execute on function public.espadilha_pegar_presente() from public, anon;
grant execute on function public.espadilha_pegar_presente() to authenticated;
