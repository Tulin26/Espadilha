-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: o cofre ganha os níveis 10 a 15, que fazem mais contos renderem com os mesmos 105% do CDI.

alter table public.espadilha_perfis drop constraint espadilha_perfis_cofre_nivel_check,
  add constraint espadilha_perfis_cofre_nivel_check check (cofre_nivel between 1 and 15);

-- Níveis do cofre. Cabe qualquer valor, mas só uma parte rende: sem esse limite, os juros sobre juros fariam o número crescer sem fim.
-- Ampliar custa contos, e é isso que dá uso para eles.
create or replace function public.espadilha_limite_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[2000, 3500, 6000, 10000, 16000, 25000, 40000, 60000, 100000, 150000, 250000, 400000, 600000, 1000000, 2000000])[p_nivel] $$;

-- Preço para chegar em cada nível. Vazio quando o nível não existe.
create or replace function public.espadilha_custo_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[0, 1500, 3500, 7000, 14000, 28000, 50000, 90000, 150000, 250000, 500000, 800000, 1200000, 2500000, 7000000])[p_nivel] $$;

-- Quanto cada nível paga, em % por hora. O CDI do jogo é 3% por hora, e cada nível paga um pouco mais: de 101% dele no primeiro a 105% do nono em diante.
create or replace function public.espadilha_taxa_do_cofre(p_nivel integer) returns numeric
language sql immutable set search_path = ''
as $$ select round((array[101, 101.5, 102, 102.5, 103, 103.5, 104, 104.5, 105, 105, 105, 105, 105, 105, 105])[p_nivel] * 3 / 100.0, 3) $$;
