-- Carteira do Espadilha. Rode por último: junta o que os outros arquivos criaram.
-- Devolve em um pedido só tudo que as páginas mostram: saldo, histórico, presente do dia, visual em uso, nível, passe, contos e conquistas.
-- No primeiro acesso, cria a carteira com 1.000 fichas.
create or replace function public.espadilha_carteira() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  perfil public.espadilha_perfis;
  dia_atual integer;
  comeco integer;
  nivel_atual integer;
begin
  if eu is null then raise exception 'Entre na sua conta para jogar.'; end if;
  insert into public.espadilha_perfis (user_id) values (eu) on conflict do nothing;
  update public.espadilha_perfis set visto_em = now() where user_id = eu and (visto_em is null or visto_em < now() - interval '1 minute'); -- os amigos veem quem está no site (amigos.sql)
  select * into perfil from public.espadilha_perfis where user_id = eu;

  dia_atual := case
    when perfil.ultimo_presente = hoje then perfil.dias_seguidos          -- já pegou o de hoje
    when perfil.ultimo_presente = hoje - 1 then perfil.dias_seguidos + 1  -- veio ontem: a sequência continua
    else 1                                                                -- pulou um dia: recomeça
  end;
  comeco := (dia_atual - 1) / 7 * 7 + 1; -- primeiro dia da semana que aparece na tela

  nivel_atual := public.espadilha_nivel(perfil.xp);
  if perfil.passe_mes is distinct from public.espadilha_mes() then -- mês novo, passe novo
    perfil.passe_xp := 0;
    perfil.passe_pego := 0;
  end if;

  return jsonb_build_object(
    'saldo', perfil.saldo,
    'dinheiro', perfil.dinheiro,                              -- contos na mão (economia.sql)
    'conquistas', public.espadilha_conquistas_prontas(eu),    -- quantas esperam para ser pegas
    'missoes', public.espadilha_missoes_prontas(eu),          -- o mesmo, para as missões de hoje
    'ranking', coalesce((select p.contos from public.espadilha_premio_do_ranking(eu) p), 0), -- contos da semana passada que esperam (ranking.sql)
    'codigo', public.espadilha_codigo_de(eu),                 -- vai nos links que a pessoa manda (amigos.sql)
    'amigos', public.espadilha_novidades_dos_amigos(eu),      -- pedidos de amizade e presentes de convite que esperam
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
          'item', (select i.nome from public.espadilha_itens i where i.dia = d),
          'desenho', (select jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) from public.espadilha_itens i where i.dia = d)
        ) order by d)
        from generate_series(comeco, comeco + 6) d
      )
    ),
    'visual', coalesce((
      select jsonb_object_agg(i.tipo, i.id)
      from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
      where c.user_id = eu and c.em_uso
    ), '{}'::jsonb),
    'nivel', jsonb_build_object(
      'numero', nivel_atual, 'xp', perfil.xp,
      'de', public.espadilha_xp_do_nivel(nivel_atual), 'ate', public.espadilha_xp_do_nivel(nivel_atual + 1),
      -- prêmio esperando para ser pego, somando todos os níveis que faltam
      'fichas', coalesce((select sum(public.espadilha_fichas_do_nivel(n)) from generate_series(perfil.nivel_pego + 1, nivel_atual) n), 0),
      'itens', coalesce((
        select jsonb_agg(jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) order by i.nivel)
        from public.espadilha_itens i where i.nivel between perfil.nivel_pego + 1 and nivel_atual
      ), '[]'::jsonb),
      'proximo', public.espadilha_fichas_do_nivel(nivel_atual + 1) -- fichas do nível seguinte
    ),
    'passe', jsonb_build_object(
      'xp', perfil.passe_xp, 'etapa', public.espadilha_etapa(perfil.passe_xp), 'pego', perfil.passe_pego,
      'fim', (public.espadilha_mes() + interval '1 month - 1 day')::date
    )
  );
end $$;

revoke execute on function public.espadilha_carteira() from public, anon;
grant execute on function public.espadilha_carteira() to authenticated;
