import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { IDS, desenharBoteco, linhasDoLetreiro } from '../js/boteco.js';

const sql = readFileSync(new URL('../supabase/boteco.sql', import.meta.url), 'utf8');
const pecas = [...sql.matchAll(/^ {2}\('([a-z]+)', +(\d), (\d), '([^']+)', +(\d+)\)[,;]$/gm)].map(([, id, nivel, ordem, nome, preco]) => ({ id, nivel: Number(nivel), ordem: Number(ordem), nome, preco: Number(preco) }));
const cena = (nivel, nome = 'Zé') => desenharBoteco({ nome, pecas: IDS.map((id) => ({ id, nivel, nome: id })) });

test('o banco vende as mesmas peças que o site desenha, e cada nível custa mais que o anterior', () => {
  assert.equal(pecas.length, 24);
  assert.deepEqual([...new Set(pecas.map(({ id }) => id))].sort(), [...IDS].sort());
  for (const id of IDS) {
    const niveis = pecas.filter((peca) => peca.id === id);
    assert.deepEqual(niveis.map(({ nivel }) => nivel), [1, 2, 3, 4], id);
    assert.equal(new Set(niveis.map(({ ordem }) => ordem)).size, 1, id);
    niveis.slice(1).forEach(({ preco }, i) => assert.ok(preco > niveis[i].preco, id));
  }
});

test('todo nível tem um desenho próprio, sem nada quebrado', () => {
  const cenas = [0, 1, 2, 3, 4].map((nivel) => cena(nivel));
  assert.equal(new Set(cenas).size, 5);
  for (const desenho of cenas) assert.doesNotMatch(desenho, /undefined|NaN|null/);
  assert.equal((cenas[0].match(/class="peca /g) ?? []).length, 0);
  assert.equal((cenas[4].match(/class="peca /g) ?? []).length, IDS.length);
});

test('o lugar vazio só aparece para o dono', () => {
  const vazio = { nome: 'Zé', pecas: IDS.map((id) => ({ id, nivel: 0, nome: null })) };
  assert.doesNotMatch(desenharBoteco(vazio), /stroke-dasharray/);
  assert.equal(desenharBoteco(vazio, { vagas: true }).match(/stroke-dasharray/g).length, IDS.length);
});

test('o nome não vira código dentro do desenho, e nome comprido fica menor', () => {
  assert.doesNotMatch(cena(1, '<img src=x onerror="alert(1)">'), /<img|onerror="/);
  assert.ok(linhasDoLetreiro('Maximiliano')[1][1] < linhasDoLetreiro('Zé')[1][1]);
});
