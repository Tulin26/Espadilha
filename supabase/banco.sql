-- Banco do Espadilha no Supabase.
-- Fica no mesmo projeto do Canto do Cupim, por isso tudo aqui começa com "espadilha_".
-- O login usa a tabela auth.users, que é do próprio Supabase. A senha nunca passa por estas tabelas.

-- ---------- Tabelas ----------
create table public.espadilha_perfis (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  saldo     numeric not null default 1000 check (saldo >= 0),
  criado_em timestamptz not null default now()
);

create table public.espadilha_apostas (
  id        uuid primary key,
  user_id   uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  jogo      text not null check (jogo in ('mines', 'aviaozinho', 'blackjack', 'poker', 'truco')),
  apostado  numeric not null check (apostado >= 1),
  retorno   numeric not null default 0 check (retorno >= 0),
  situacao  text not null default 'aberta' check (situacao in ('aberta', 'encerrada')),
  data      timestamptz not null default clock_timestamp(),
  online    boolean not null default false -- aposta de mesa online (ver mesas.sql)
);
create index espadilha_apostas_do_usuario on public.espadilha_apostas (user_id, data desc);

-- ---------- Segurança ----------
-- Cada pessoa lê só os próprios dados, e ninguém grava direto nas tabelas.
alter table public.espadilha_perfis  enable row level security;
alter table public.espadilha_apostas enable row level security;
revoke all on public.espadilha_perfis, public.espadilha_apostas from anon, authenticated;
grant select on public.espadilha_perfis, public.espadilha_apostas to authenticated;

create policy "cada um ve o proprio perfil" on public.espadilha_perfis
  for select to authenticated using (user_id = (select auth.uid()));
create policy "cada um ve as proprias apostas" on public.espadilha_apostas
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Funções ----------
-- São o único jeito de mudar o saldo. "security definer" deixa a função gravar nas tabelas,
-- e auth.uid() garante que ela só mexe na conta de quem chamou.
-- "for update" trava a carteira durante a conta, para duas abas não gastarem as mesmas fichas.

-- Devolve saldo e histórico. No primeiro acesso, cria a carteira com 1.000 fichas.
-- loja.sql troca esta função por uma que devolve também o presente do dia e o visual em uso.
create function public.espadilha_carteira() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta para jogar.'; end if;
  insert into public.espadilha_perfis (user_id) values (eu) on conflict do nothing;

  return jsonb_build_object(
    'saldo', (select saldo from public.espadilha_perfis where user_id = eu),
    'historico', coalesce((
      select jsonb_agg(to_jsonb(a) - 'user_id' order by a.data desc)
      from (select * from public.espadilha_apostas where user_id = eu order by data desc limit 200) a
    ), '[]'::jsonb)
  );
end $$;

-- Tira as fichas do saldo e abre a aposta. Devolve o novo saldo.
-- O id vem do site: se a internet cair e o pedido for repetido, a aposta não é cobrada duas vezes.
create function public.espadilha_apostar(p_id uuid, p_jogo text, p_valor numeric) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  atual numeric;
  valor numeric := round(p_valor, 2);
begin
  select saldo into atual from public.espadilha_perfis where user_id = eu for update;
  if atual is null then raise exception 'Entre na sua conta para jogar.'; end if;
  if exists (select 1 from public.espadilha_apostas where id = p_id and user_id = eu) then return atual; end if;
  if valor is null or valor < 1 then raise exception 'A aposta mínima é 1 ficha.'; end if;
  if valor > atual then raise exception 'Você não tem fichas suficientes. Diminua a aposta ou recarregue na carteira.'; end if;

  insert into public.espadilha_apostas (id, user_id, jogo, apostado) values (p_id, eu, p_jogo, valor);
  update public.espadilha_perfis set saldo = saldo - valor where user_id = eu returning saldo into atual;

  -- Guarda só as últimas 200 apostas de cada pessoa.
  delete from public.espadilha_apostas where user_id = eu and id in (
    select id from public.espadilha_apostas where user_id = eu order by data desc offset 200
  );
  return atual;
end $$;

-- Coloca mais fichas em uma aposta aberta (dobrar no blackjack, pagar no poker).
-- p_total é quanto a aposta passa a valer, e não o acréscimo. Assim, repetir o pedido não cobra de novo.
create function public.espadilha_aumentar(p_id uuid, p_total numeric) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  atual numeric;
  aposta public.espadilha_apostas;
  extra numeric;
begin
  select saldo into atual from public.espadilha_perfis where user_id = eu for update;
  select * into aposta from public.espadilha_apostas where id = p_id and user_id = eu;
  if aposta.id is null then raise exception 'Aposta não encontrada.'; end if;
  if aposta.online then raise exception 'Só o servidor muda apostas de mesas online.'; end if;
  if aposta.situacao <> 'aberta' then raise exception 'Esta aposta já foi encerrada.'; end if;

  extra := round(p_total, 2) - aposta.apostado;
  if extra is null or extra < 0 then raise exception 'A aposta não pode diminuir.'; end if;
  if extra > atual then raise exception 'Você não tem fichas suficientes. Diminua a aposta ou recarregue na carteira.'; end if;

  update public.espadilha_apostas set apostado = apostado + extra where id = p_id;
  update public.espadilha_perfis set saldo = saldo - extra where user_id = eu returning saldo into atual;
  return atual;
end $$;

-- Encerra a aposta e soma o prêmio. Os jogos rodam no navegador, então o banco não sabe quem ganhou,
-- mas recusa prêmio maior do que o jogo poderia pagar.
create function public.espadilha_pagar(p_id uuid, p_retorno numeric) returns numeric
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
    when 'blackjack' then 2.5
    when 'poker' then 4           -- quatro pessoas na mesa
    when 'truco' then 2
  end;
  if premio is null or premio < 0 or premio > maximo + 0.01 then raise exception 'Retorno inválido.'; end if;

  update public.espadilha_apostas set retorno = premio, situacao = 'encerrada' where id = p_id;
  update public.espadilha_perfis set saldo = least(saldo + premio, 999999999999) where user_id = eu returning saldo into atual;
  return atual;
end $$;

-- Recarga grátis: completa o saldo até 1.000 fichas.
create function public.espadilha_recarregar() returns numeric
language sql security definer set search_path = ''
as $$
  update public.espadilha_perfis set saldo = greatest(saldo, 1000) where user_id = auth.uid() returning saldo;
$$;

-- Só quem entrou na conta pode chamar as funções.
revoke execute on function public.espadilha_carteira(), public.espadilha_apostar(uuid, text, numeric),
  public.espadilha_aumentar(uuid, numeric), public.espadilha_pagar(uuid, numeric), public.espadilha_recarregar() from public, anon;
grant execute on function public.espadilha_carteira(), public.espadilha_apostar(uuid, text, numeric),
  public.espadilha_aumentar(uuid, numeric), public.espadilha_pagar(uuid, numeric), public.espadilha_recarregar() to authenticated;
