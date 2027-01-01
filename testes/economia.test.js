import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  COFRE, DIVIDENDOS_ATE, FICHAS_POR_CONTO, NIVEIS_DO_COFRE, PALPITE_MAXIMO, PALPITE_PAGA, custoDaCompra, dividendosPorEmpresa, fichasParaTrocar, lucroDaPosicao, pontosDoGrafico, rendePorHora, taxaDepois,
  valorDaVenda, variacao,
} from '../js/regras/economia.js';

const sql = readFileSync(new URL('../supabase/economia.sql', import.meta.url), 'utf8');

test('só troca o que passa da recarga grátis, de 10 em 10', () => {
  assert.deepEqual([0, 1000, 1009.99, 1010, 1234.5].map(fichasParaTrocar), [0, 0, 0, 10, 230]);
});

test('comprar e vender pelo mesmo preço perde só a parte da corretora', () => {
  assert.equal(custoDaCompra(40, 10), 400);
  assert.equal(valorDaVenda(40, 10), 396);
  assert.equal(lucroDaPosicao({ preco: 40, quantidade: 10, custo: 400 }), -4);
  assert.equal(lucroDaPosicao({ preco: 0, quantidade: 0, custo: 0 }), 0);
});

test('vender só uma parte conta só a parte do custo', () => {
  assert.equal(lucroDaPosicao({ preco: 50, quantidade: 10, custo: 400 }, 5), 47.5);
});

test('a taxa do cofre sobe 0,1 por depósito, desce 0,1 por retirada e fica entre 1% e 3%', () => {
  assert.equal(taxaDepois(1, 10, 10), 1.1);
  assert.equal(taxaDepois(1.2, 9.99, 500), 1.2); // depósito pequeno não conta
  assert.equal(taxaDepois(3, 1000, 2000), 3);
  assert.equal(taxaDepois(1.5, -100, 400), 1.4);
  assert.equal(taxaDepois(1, -100, 400), 1);
  assert.equal(taxaDepois(2.5, -400, 0), 1); // esvaziou
  assert.equal(taxaDepois(taxaDepois(1.5, -50, 1), 50, 51), 1.5); // tirar e pôr de novo não adianta
});

test('o cofre rende por hora só até o limite do nível', () => {
  assert.equal(rendePorHora(1000, 1.1, 2000), 11);
  assert.equal(rendePorHora(2000, 3, 2000), 60);
  assert.equal(rendePorHora(9000, 3, 2000), 60);
  assert.equal(rendePorHora(9000, 3, 10000), 270);
});

test('cada nível do cofre rende mais, custa mais e se paga em menos de dez dias na taxa máxima', () => {
  NIVEIS_DO_COFRE.slice(1).forEach((nivel, i) => {
    const antes = NIVEIS_DO_COFRE[i];
    assert.ok(nivel.limite > antes.limite && nivel.custo > antes.custo);
    const horas = nivel.custo / (rendePorHora(nivel.limite, COFRE.maxima, nivel.limite) - rendePorHora(antes.limite, COFRE.maxima, antes.limite));
    assert.ok(horas < 240, `${nivel.limite}: ${horas} horas`);
  });
});

test('a variação compara o último preço com o primeiro', () => {
  assert.equal(variacao([50, 80, 55]), 10);
  assert.equal(variacao([50, 40]), -20);
  assert.equal(variacao([]), 0);
  assert.equal(variacao(null), 0);
});

test('o gráfico ocupa o quadro todo e não quebra com preço parado', () => {
  assert.deepEqual(pontosDoGrafico([10, 30, 20], 100, 50), [[0, 50], [50, 0], [100, 25]]);
  assert.deepEqual(pontosDoGrafico([7, 7], 100, 50), [[0, 25], [100, 25]]);
  assert.deepEqual(pontosDoGrafico([7], 100, 50), [[100, 25]]);
});

test('os números da tela são os mesmos do banco', () => {
  assert.ok(sql.includes(`p_fichas % ${FICHAS_POR_CONTO} <> 0`) && sql.includes(`p_fichas / ${FICHAS_POR_CONTO}.0`));
  assert.ok(sql.includes(`round(p.valor * ${PALPITE_PAGA}, 2)`));
  assert.ok(sql.includes(`valor > ${PALPITE_MAXIMO} then`));
  assert.ok(sql.includes('* 0.99, 2)'));
  assert.ok(sql.includes(`least(1, ${DIVIDENDOS_ATE} / sum(o.quantidade * x.preco))`));
  for (const campo of ['limite', 'custo']) assert.ok(sql.includes(`(array[${NIVEIS_DO_COFRE.map((nivel) => nivel[campo]).join(', ')}])[p_nivel]`));
  assert.ok(sql.includes(`check (cofre_nivel between 1 and ${NIVEIS_DO_COFRE.length})`));
  assert.ok(sql.includes(`check (taxa_cofre between ${COFRE.minima} and ${COFRE.maxima})`));
  assert.ok(sql.includes(`when valor < 0 then greatest(taxa_cofre - ${COFRE.passo}, ${COFRE.minima})`));
  assert.ok(sql.includes(`when valor >= ${COFRE.deposito} then least(taxa_cofre + ${COFRE.passo}, ${COFRE.maxima})`));
});

test('a atualização do banco tem as mesmas funções dos outros arquivos', () => {
  const outros = ['banco', 'mesas', 'passe', 'economia', 'ranking', 'amigos', 'carteira'].map((nome) => readFileSync(new URL(`../supabase/${nome}.sql`, import.meta.url), 'utf8')).join('\n');
  const atualiza = readFileSync(new URL('../supabase/atualiza.sql', import.meta.url), 'utf8');
  const amigos = outros.slice(outros.indexOf('alter table public.espadilha_perfis add column visto_em'), outros.lastIndexOf('espadilha_reagir(text) to authenticated;'));
  assert.ok(amigos.length > 5000 && atualiza.includes(amigos)); // o amigos.sql entra inteiro
  const funcoes = atualiza.split('create or replace function ').slice(1).map((texto) => texto.split(/\n\n(?=--|create|revoke)/)[0].trim());
  assert.equal(funcoes.length, 10);
  for (const funcao of funcoes) assert.ok(outros.includes(funcao), funcao.slice(0, 60));
});

test('todo dividendo fica abaixo da parte da corretora, para não compensar comprar só na hora do pagamento', () => {
  const taxas = [...sql.matchAll(/^ {2}\('[A-Z]{4}', .*, +([\d.]+)\)[,;]$/gm)].map((achado) => Number(achado[1]));
  assert.equal(taxas.length, 6);
  for (const taxa of taxas) assert.ok(taxa > 0 && taxa < 1, String(taxa));
});

test('todo item novo do banco tem desenho, e todo desenho está no banco', () => {
  const desenhos = ['retratos', 'acessorios'].map((nome) => readFileSync(new URL(`../js/${nome}.js`, import.meta.url), 'utf8')).join('\n');
  const doBanco = [...sql.matchAll(/^ {2}\('((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)'/gm)].map((achado) => achado[1]);
  const desenhados = [...desenhos.matchAll(/^ {2}'((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)': (?!\{)/gm)].map((achado) => achado[1]);
  assert.deepEqual(desenhados.sort(), doBanco.sort());
  assert.ok(doBanco.length > 20);
});

test('as missões: uma de cada grupo por dia, com a ordem sem buracos e uma página que existe', () => {
  const missoes = [...sql.matchAll(/^ {2}\('([a-z0-9-]+)', +'(salao|jogo|banco|bonus)', +(\d+), '.*', +'[a-z-]+', +(\d+), +(\d+), +(\d+), +(?:'([^'#]+)[^']*'|null)\)[,;]$/gm)];
  assert.equal(missoes.length, 18);
  for (const grupo of ['salao', 'jogo', 'banco', 'bonus']) {
    const ordens = missoes.filter((missao) => missao[2] === grupo).map((missao) => Number(missao[3]));
    assert.deepEqual(ordens, ordens.map((_, i) => i), grupo);
  }
  for (const [, id, , , meta, xp, contos, pagina] of missoes) {
    assert.ok(meta >= 1 && xp > 0 && contos > 0, id);
    if (pagina) assert.ok(existsSync(new URL(`../${pagina}`, import.meta.url)), pagina);
  }
});

test('as reações que a tela mostra são as que o banco aceita', async () => {
  const amigos = readFileSync(new URL('../supabase/amigos.sql', import.meta.url), 'utf8');
  const tela = readFileSync(new URL('../js/reacoes.js', import.meta.url), 'utf8');
  const doBanco = amigos.match(/p_reacao not in \((.*?)\)/)[1].match(/[a-z]+/g);
  assert.deepEqual([...tela.matchAll(/^ {2}\{ id: '([a-z]+)'/gm)].map((achado) => achado[1]), doBanco);
});

test('cada item raro custa contos e tem o seu dia na vitrine, e só um item é de convite', () => {
  const raros = [...sql.matchAll(/^ {2}\('[a-z-]+', +'[a-z]+', +'[^']+', +(\d+), +'contos', true\)[,;]$/gm)].map((achado) => Number(achado[1]));
  assert.ok(raros.length >= 7 && raros.every((preco) => preco > 0)); // pelo menos uma semana sem repetir
  assert.equal([...sql.matchAll(/^ {2}\('[a-z-]+', +'[a-z]+', +'[^']+', +'contos', true\)[,;]$/gm)].length, 1);
});

test('os dividendos de cada empresa somam o total do banco, também acima do limite', () => {
  const acoes = [
    { id: 'A', preco: 12, dividendo: 0.11, quantidade: 100 },
    { id: 'B', preco: 115.23, dividendo: 0.86, quantidade: 136 },
    { id: 'C', preco: 30, dividendo: 0.2, quantidade: 0 },
  ];
  const pouco = dividendosPorEmpresa(acoes, 127.96);
  assert.deepEqual(pouco.lista.map(({ id, paga }) => [id, paga]), [['B', 116.96], ['A', 11]]);
  assert.equal(pouco.passou, false);

  const muitas = acoes.map((acao) => ({ ...acao, quantidade: acao.quantidade * 1000 }));
  const bolsa = 12 * 100000 + 115.23 * 136000;
  const total = Math.round((127960 * 100000 / bolsa) * 100) / 100;
  const muito = dividendosPorEmpresa(muitas, total);
  assert.equal(muito.passou, true);
  assert.equal(Math.round(muito.lista.reduce((soma, { paga }) => soma + paga, 0) * 100) / 100, total);
  assert.deepEqual(dividendosPorEmpresa([], 0).lista, []);
});
