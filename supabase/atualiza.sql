-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: o cofre paga de 101% a 105% do CDI do jogo, e todas as ações pagam dividendos, sem limite de valor.

-- Quanto cada nível paga, em % por hora. O CDI do jogo é 3% por hora, e cada nível paga um pouco mais: de 101% dele no primeiro a 105% no último.
create or replace function public.espadilha_taxa_do_cofre(p_nivel integer) returns numeric
language sql immutable set search_path = ''
as $$ select round((array[101, 101.5, 102, 102.5, 103, 103.5, 104, 104.5, 105])[p_nivel] * 3 / 100.0, 3) $$;

-- Quanto as ações da pessoa pagam em uma hora cheia, com o preço daquela hora. Toda ação paga.
-- O que impede o número de crescer sem fim é o limite de 100.000 ações de cada empresa.
create or replace function public.espadilha_dividendos(p_user uuid, p_hora timestamptz) returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(sum(o.quantidade * public.espadilha_dividendo(x.preco, a.dividendo)), 0)
  from public.espadilha_posicoes o
    join public.espadilha_acoes a on a.id = o.acao
    -- Os preços ficam guardados por um dia. Para uma hora mais antiga, vale o primeiro que ainda existe.
    cross join lateral (select coalesce(
      (select p.preco from public.espadilha_precos p where p.acao = a.id and p.momento <= p_hora order by p.momento desc limit 1),
      (select p.preco from public.espadilha_precos p where p.acao = a.id order by p.momento limit 1), a.preco) as preco) x
  where o.user_id = p_user;
$$;
