import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  FICHAS_POR_CONTO, PALPITE_MAXIMO, PALPITE_PAGA, custoDaCompra, fichasParaTrocar, lucroDaPosicao, pontosDoGrafico, valorDaVenda, variacao,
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
});

test('todo item novo do banco tem desenho, e todo desenho está no banco', () => {
  const desenhos = ['retratos', 'acessorios'].map((nome) => readFileSync(new URL(`../js/${nome}.js`, import.meta.url), 'utf8')).join('\n');
  const doBanco = [...sql.matchAll(/^ {2}\('((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)'/gm)].map((achado) => achado[1]);
  const desenhados = [...desenhos.matchAll(/^ {2}'((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)': (?!\{)/gm)].map((achado) => achado[1]);
  assert.deepEqual(desenhados.sort(), doBanco.sort());
  assert.ok(doBanco.length > 20);
});
