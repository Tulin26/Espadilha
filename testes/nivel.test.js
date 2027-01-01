import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { RANKS, faixaDoRank, nivelComRank, proximoRank, rankDoNivel } from '../js/regras/nivel.js';

test('o rank muda exatamente no nível marcado', () => {
  const nomes = [1, 4, 5, 9, 10, 14, 15, 19, 20, 29, 30, 99].map((nivel) => rankDoNivel(nivel).nome);
  assert.deepEqual(nomes, ['Bronze', 'Bronze', 'Prata', 'Prata', 'Ouro', 'Ouro', 'Platina', 'Platina', 'Diamante', 'Diamante', 'Lenda', 'Lenda']);
  assert.equal(nivelComRank(7), 'Nível 7 · Prata');
});

test('as faixas de nível se encaixam, sem buraco entre um rank e outro', () => {
  assert.deepEqual(RANKS.map(faixaDoRank), ['Níveis 1 a 4', 'Níveis 5 a 9', 'Níveis 10 a 14', 'Níveis 15 a 19', 'Níveis 20 a 29', 'Nível 30 em diante']);
  assert.equal(proximoRank(RANKS.at(-1)), undefined);
});

test('todo item de nível do banco é ganho no começo de um rank', () => {
  const loja = readFileSync(new URL('../supabase/loja.sql', import.meta.url), 'utf8');
  const lista = loja.split('(id, tipo, nome, nivel) values')[1].split(';')[0];
  const niveis = [...lista.matchAll(/, *(\d+)\)/g)].map((achado) => Number(achado[1]));
  assert.equal(niveis.length, 4);
  for (const nivel of niveis) assert.ok(RANKS.some((rank) => rank.desde === nivel), String(nivel));
});
