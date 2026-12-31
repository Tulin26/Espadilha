import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  COFRE, DIVIDENDOS_ATE, FICHAS_POR_CONTO, PALPITE_MAXIMO, PALPITE_PAGA, custoDaCompra, fichasParaTrocar, lucroDaPosicao, pontosDoGrafico, rendePorHora, taxaDepois,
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

test('o cofre rende por hora só até o limite', () => {
  assert.equal(rendePorHora(1000, 1.1), 11);
  assert.equal(rendePorHora(COFRE.rendeAte, 3), 3000);
  assert.equal(rendePorHora(COFRE.rendeAte * 5, 3), 3000);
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
  assert.ok(sql.includes(`least(p_guardado, ${COFRE.rendeAte})`));
  assert.ok(sql.includes(`check (taxa_cofre between ${COFRE.minima} and ${COFRE.maxima})`));
  assert.ok(sql.includes(`when valor < 0 then greatest(taxa_cofre - ${COFRE.passo}, ${COFRE.minima})`));
  assert.ok(sql.includes(`when valor >= ${COFRE.deposito} then least(taxa_cofre + ${COFRE.passo}, ${COFRE.maxima})`));
});

test('a atualização do banco tem as mesmas funções do economia.sql', () => {
  const atualiza = readFileSync(new URL('../supabase/atualiza-dividendos.sql', import.meta.url), 'utf8');
  const funcoes = atualiza.split('create or replace function ').slice(1).map((texto) => texto.split(/\n\n(?=--|create|revoke)/)[0].trim());
  assert.equal(funcoes.length, 4);
  for (const funcao of funcoes) assert.ok(sql.includes(funcao), funcao.slice(0, 60));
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
