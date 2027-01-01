-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: subir o cofre custa sempre o dobro do que rende no nível novo.

-- Preço para chegar em cada nível: o dobro do que rende nele. Vazio quando o nível não existe.
create or replace function public.espadilha_custo_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select case when p_nivel = 1 then 0 else public.espadilha_limite_do_cofre(p_nivel) * 2 end $$;
