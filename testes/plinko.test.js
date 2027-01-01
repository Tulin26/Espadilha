import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILEIRAS, RISCOS, casasDoRisco, soltar } from '../js/regras/plinko.js';

test('cada risco tem 13 casas, iguais dos dois lados e maiores nas pontas', () => {
  for (const { id } of RISCOS) {
    const casas = casasDoRisco(id);
    assert.equal(casas.length, FILEIRAS + 1);
    assert.deepEqual(casas, [...casas].reverse());
    for (let i = 1; i <= FILEIRAS / 2; i++) assert.ok(casas[i] < casas[i - 1]);
  }
});

test('de cada 100 fichas apostadas voltam quase 97, contando todos os caminhos', () => {
  for (const { id } of RISCOS) {
    const casas = casasDoRisco(id);
    let soma = 0;
    for (let n = 0; n < 2 ** FILEIRAS; n++) soma += casas[[...n.toString(2)].filter((lado) => lado === '1').length];
    const retorno = soma / 2 ** FILEIRAS;
    assert.ok(retorno > 0.965 && retorno <= 0.97, `${id}: ${retorno}`);
  }
});

test('a casa é quantas vezes a bolinha foi para a direita', () => {
  const ponta = soltar('alto', () => 0);
  assert.deepEqual([ponta.casa, ponta.paga], [0, 150]);
  assert.equal(soltar('alto', () => 0.999).casa, 12);
  let vez = 0;
  const meio = soltar('baixo', () => (vez++ % 2 ? 0.9 : 0.1));
  assert.deepEqual([meio.caminho.join(''), meio.casa, meio.paga], ['010101010101', 6, 0.5]);
});

test('o maior prêmio do jogo é o limite que o banco aceita', () => {
  const sql = readFileSync(new URL('../supabase/banco.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`when 'plinko' then ${Math.max(...RISCOS.flatMap(({ paga }) => paga))} `));
});
