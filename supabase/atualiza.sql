-- A última mudança dos outros arquivos, para o banco que já está no ar. Rode uma vez.
-- Em um banco novo, este arquivo não é usado: os outros já trazem tudo isto.
-- As funções abaixo são cópias. O teste em testes/economia.test.js confere se continuam iguais.
-- Mudança: a taxa do cofre depende só do nível dele, de 65% a 105% do CDI do jogo.

-- Quanto cada nível paga, em % por hora. O CDI do jogo é 3% por hora, e cada nível paga uma parte dele: de 65% no primeiro a 105% no último.
create or replace function public.espadilha_taxa_do_cofre(p_nivel integer) returns numeric
language sql immutable set search_path = ''
as $$ select round((array[65, 70, 75, 80, 85, 90, 95, 100, 105])[p_nivel] * 3 / 100.0, 2) $$;

-- Quanto o cofre rendeu na hora que está correndo, até um momento: o que já foi contado mais o que passou desde então.
create or replace function public.espadilha_rendido_ate(p_perfil public.espadilha_perfis, p_momento timestamptz) returns numeric
language sql immutable set search_path = ''
as $$
  select p_perfil.rendido + public.espadilha_rendimento(p_perfil.guardado, public.espadilha_taxa_do_cofre(p_perfil.cofre_nivel),
    public.espadilha_limite_do_cofre(p_perfil.cofre_nivel), extract(epoch from p_momento - p_perfil.contado_em) / 3600)
$$;

-- Todo pedido do banco começa por aqui: anda com o mercado, trava a conta, rende o cofre, paga os dividendos e os palpites vencidos.
create or replace function public.espadilha_abrir_banco() returns public.espadilha_perfis
language plpgsql set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  agora timestamptz;
  horas integer;
  hora_cheia timestamptz;
  dividendos numeric;
  perfil public.espadilha_perfis;
  rendeu numeric := 0;
  volta numeric;
  p record;
begin
  perform public.espadilha_mover_precos(); -- sempre antes de travar a conta, para dois pedidos não travarem um ao outro
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;

  agora := clock_timestamp(); -- depois da trava: outro pedido pode ter mexido no cofre enquanto este esperava
  if perfil.guardado > 0 then -- paga as horas inteiras que passaram; os minutos que sobram ficam para a próxima
    horas := floor(extract(epoch from agora - perfil.guardado_em) / 3600);
    if horas > 0 then
      rendeu := public.espadilha_proximo_do_cofre(perfil); -- a primeira hora pode ter tido depósitos no meio
      for i in 2 .. least(horas, 8760) loop -- o que rendeu fica no cofre e também rende
        rendeu := rendeu + public.espadilha_rendimento(perfil.guardado + rendeu, public.espadilha_taxa_do_cofre(perfil.cofre_nivel), public.espadilha_limite_do_cofre(perfil.cofre_nivel));
      end loop;
      perfil.guardado_em := perfil.guardado_em + horas * interval '1 hour';
      perfil.contado_em := perfil.guardado_em;
      perfil.rendido := 0;
    end if;
    if rendeu > 0 then
      perfil.guardado := perfil.guardado + rendeu;
      perform public.espadilha_recorde(eu, 'guardado', perfil.guardado);
      perform public.espadilha_anotar(null, eu, 'O cofre rendeu ' || horas || case when horas = 1 then ' hora' else ' horas' end || ' (ficou no cofre)', rendeu);
    end if;
  else
    perfil.guardado_em := agora;
    perfil.contado_em := agora;
    perfil.rendido := 0;
  end if;

  -- Dividendos: recebe quem tem a ação na hora cheia. As ações não mudaram desde a última vez, porque comprar e vender também passam por aqui.
  hora_cheia := date_trunc('hour', agora);
  if perfil.dividendos_em < hora_cheia then
    horas := extract(epoch from hora_cheia - perfil.dividendos_em) / 3600;
    select sum(public.espadilha_dividendos(eu, h)) into dividendos
      from generate_series(greatest(perfil.dividendos_em + interval '1 hour', hora_cheia - interval '8759 hours'), hora_cheia, interval '1 hour') h;
    if dividendos > 0 then
      perfil.dinheiro := least(perfil.dinheiro + dividendos, 999999999999);
      perform public.espadilha_anotar(null, eu, 'Dividendos de ' || horas || case when horas = 1 then ' hora: ' else ' horas: ' end
        || (select string_agg(o.acao, ', ' order by o.acao) from public.espadilha_posicoes o where o.user_id = eu), dividendos);
    end if;
    perfil.dividendos_em := hora_cheia;
  end if;

  for p in select * from public.espadilha_palpites where user_id = eu and preco_final is not null and retorno is null order by criado_em loop
    volta := case
      when p.preco_final = p.preco_antes then p.valor
      when (p.preco_final > p.preco_antes) = (p.direcao = 'sobe') then round(p.valor * 1.9, 2)
      else 0
    end;
    update public.espadilha_palpites set retorno = volta where id = p.id;
    if volta > p.valor then perform public.espadilha_contar(eu, 'palpites-certos'); end if;
    if volta > 0 then
      perfil.dinheiro := perfil.dinheiro + volta;
      perform public.espadilha_anotar(null, eu, 'Palpite em ' || p.acao || case when volta = p.valor then ': empatou' else ': acertou' end, volta);
    end if;
  end loop;

  update public.espadilha_perfis set guardado = perfil.guardado, guardado_em = perfil.guardado_em, contado_em = perfil.contado_em, rendido = perfil.rendido,
    dinheiro = perfil.dinheiro, dividendos_em = perfil.dividendos_em where user_id = eu;
  return perfil;
end $$;

-- Tudo que a página do banco mostra. Usada só pelas funções abaixo, depois de abrir o banco.
create or replace function public.espadilha_ver_banco() returns jsonb
language sql volatile set search_path = ''
as $$
  select jsonb_build_object(
    'saldo', f.saldo, 'dinheiro', f.dinheiro, 'guardado', f.guardado,
    'taxa', public.espadilha_taxa_do_cofre(f.cofre_nivel), -- em % por hora
    'rende', public.espadilha_proximo_do_cofre(f), -- quanto cai no cofre no próximo pagamento
    'paga_em', greatest(extract(epoch from f.guardado_em + interval '1 hour' - clock_timestamp())::integer, 0), -- segundos até o cofre pagar
    'proximo', extract(epoch from public.espadilha_pregao() + interval '1 minute' - clock_timestamp())::integer, -- segundos até o preço mudar
    'dividendos', public.espadilha_dividendos(f.user_id, clock_timestamp()), -- quanto as ações pagariam agora
    'dividendos_em', extract(epoch from date_trunc('hour', clock_timestamp()) + interval '1 hour' - clock_timestamp())::integer, -- segundos até a hora cheia
    'cofre', jsonb_build_object( -- "proximo" e "custo" ficam vazios no último nível
      'nivel', f.cofre_nivel, 'limite', public.espadilha_limite_do_cofre(f.cofre_nivel),
      'proximo', public.espadilha_limite_do_cofre(f.cofre_nivel + 1), 'custo', public.espadilha_custo_do_cofre(f.cofre_nivel + 1)
    ),
    'conquistas', public.espadilha_conquistas_prontas(f.user_id),
    'missoes', public.espadilha_missoes_prontas(f.user_id),
    'acoes', (
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'frase', a.frase, 'preco', a.preco,
        'quantidade', coalesce(o.quantidade, 0), 'custo', coalesce(o.custo, 0),
        'taxa', a.dividendo, 'dividendo', public.espadilha_dividendo(a.preco, a.dividendo),
        'serie', ( -- as últimas 24 horas, de 15 em 15 minutos, e o preço de agora
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 day'
            and (extract(epoch from public.espadilha_pregao() - x.momento)::integer % 900) = 0
        ),
        'hora', ( -- a última hora, minuto a minuto
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 hour'
        )
      ) order by a.agito)
      from public.espadilha_acoes a left join public.espadilha_posicoes o on o.acao = a.id and o.user_id = f.user_id
    ),
    'palpites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'acao', p.acao, 'direcao', p.direcao, 'valor', p.valor, 'antes', p.preco_antes, 'final', p.preco_final, 'retorno', p.retorno,
        'falta', greatest(extract(epoch from p.vence_em - clock_timestamp())::integer, 0)
      ) order by p.criado_em desc)
      from (select * from public.espadilha_palpites where user_id = f.user_id order by criado_em desc limit 8) p
    ), '[]'::jsonb),
    'extrato', coalesce((
      select jsonb_agg(jsonb_build_object('texto', e.texto, 'valor', e.valor, 'data', e.data) order by e.data desc)
      from (select * from public.espadilha_extrato where user_id = f.user_id order by data desc limit 30) e
    ), '[]'::jsonb)
  )
  from public.espadilha_perfis f where f.user_id = auth.uid();
$$;

-- Cofre: p_valor positivo guarda, negativo tira.
-- A taxa não muda aqui: ela depende só do nível do cofre.
create or replace function public.espadilha_guardar(p_id uuid, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  valor numeric := round(p_valor, 2);
  novo_rendido numeric; -- o que o cofre rendeu nos minutos desta hora que ainda não acabou
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if valor is null or valor = 0 then raise exception 'Digite um valor em contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if -valor > perfil.guardado then raise exception 'Não tem tudo isso no cofre.'; end if;

  -- A contagem da hora continua a mesma. Os minutos que passaram ficam contados com o valor antigo, e os que faltam rendem com o novo:
  -- assim ninguém perde por mexer no meio da hora nem ganha a hora toda guardando no último minuto.
  novo_rendido := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
  if -valor = perfil.guardado then -- tirou tudo: leva junto o que já rendeu, e a próxima hora começa no próximo depósito
    if novo_rendido > 0 then perform public.espadilha_anotar(null, perfil.user_id, 'O cofre rendeu até agora', novo_rendido); end if;
    perfil.guardado := perfil.guardado + novo_rendido;
    valor := -perfil.guardado;
    novo_rendido := 0;
  end if;

  update public.espadilha_perfis set
    dinheiro = dinheiro - valor,
    guardado = perfil.guardado + valor,
    contado_em = agora,
    rendido = novo_rendido
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, case when valor > 0 then 'Guardou no cofre' else 'Tirou do cofre' end, -valor);
  perform public.espadilha_recorde(perfil.user_id, 'guardado', perfil.guardado + valor);
  if valor >= 10 then perform public.espadilha_contar(perfil.user_id, 'depositos'); end if;
  return public.espadilha_ver_banco();
end $$;

-- Sobe o cofre um nível, que paga mais e faz mais contos renderem. Gasta primeiro os contos da mão e completa com os do cofre.
-- A contagem da hora continua: os minutos que passaram contam com a taxa do nível antigo, e os que faltam, com a do novo.
create or replace function public.espadilha_ampliar_cofre(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  custo numeric := public.espadilha_custo_do_cofre(perfil.cofre_nivel + 1);
  do_cofre numeric := greatest(custo - perfil.dinheiro, 0);
  novo_rendido numeric := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if custo is null then raise exception 'O cofre já está no último nível.'; end if;
  if do_cofre > perfil.guardado then raise exception 'Você não tem contos suficientes para ampliar o cofre.'; end if;

  perfil.guardado := perfil.guardado - do_cofre;
  if perfil.guardado = 0 then -- gastou tudo: fica o que já tinha rendido nesta hora
    perfil.guardado := novo_rendido;
    novo_rendido := 0;
  end if;
  update public.espadilha_perfis set
    dinheiro = dinheiro - (custo - do_cofre),
    guardado = perfil.guardado,
    contado_em = agora,
    rendido = novo_rendido,
    cofre_nivel = cofre_nivel + 1
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, 'Ampliou o cofre para o nível ' || perfil.cofre_nivel + 1, -custo);
  return public.espadilha_ver_banco();
end $$;

revoke execute on function public.espadilha_taxa_do_cofre(integer) from public, anon, authenticated;

-- A taxa não fica mais guardada na conta.
alter table public.espadilha_perfis drop column taxa_cofre;
