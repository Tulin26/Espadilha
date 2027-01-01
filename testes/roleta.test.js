import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GRUPOS, PAGA_NO_NUMERO, RODA, conferir, corDoNumero, girar, quantoPaga, totalApostado } from '../js/regras/roleta.js';

const NUMEROS = Array.from({ length: 37 }, (_, i) => i);

test('a roda tem os 37 números uma vez, e as cores se alternam', () => {
  assert.deepEqual([...RODA].sort((a, b) => a - b), NUMEROS);
  RODA.slice(1).forEach((numero, i) => assert.equal(corDoNumero(numero), i % 2 ? 'preto' : 'vermelho', String(numero)));
  assert.equal(corDoNumero(0), 'verde');
});

test('todo lugar da mesa devolve 36 de cada 37 fichas, em média', () => {
  for (const lugar of [...NUMEROS.map(String), ...GRUPOS.map((grupo) => grupo.id)]) {
    assert.equal(NUMEROS.reduce((soma, numero) => soma + quantoPaga(lugar, numero), 0), 36, lugar);
  }
});

test('confere várias apostas de uma vez', () => {
  const apostas = { 17: 10, preto: 50, 'duzia-2': 20, par: 5 };
  assert.equal(totalApostado(apostas), 85);
  assert.deepEqual(conferir(apostas, 17), { certos: ['17', 'preto', 'duzia-2'], premio: 360 + 100 + 60 });
  assert.deepEqual(conferir(apostas, 0), { certos: [], premio: 0 });
  assert.deepEqual(conferir({ 0: 10 }, 0), { certos: ['0'], premio: 360 });
});

test('o sorteio alcança do primeiro ao último número', () => {
  assert.equal(girar(() => 0), 0);
  assert.equal(girar(() => 0.9999), 36);
});

test('o maior prêmio do jogo é o limite que o banco aceita', () => {
  const sql = readFileSync(new URL('../supabase/banco.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`when 'roleta' then ${PAGA_NO_NUMERO} `));
});
