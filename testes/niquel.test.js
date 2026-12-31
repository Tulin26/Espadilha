import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGURAS, LINHAS, girar, linhasPremiadas } from '../js/regras/niquel.js';

const grade = (texto) => texto.trim().split(/\s+/);

test('três iguais numa linha pagam, e o zap completa qualquer figura', () => {
  const uma = linhasPremiadas(grade('gema copas ficha  contos contos contos  aviao ficha copas'));
  assert.deepEqual(uma, [{ casas: [3, 4, 5], figura: 'contos', paga: 5 }]);
  const comZap = linhasPremiadas(grade('gema zap gema  contos copas ficha  aviao ficha copas'));
  assert.deepEqual(comZap, [{ casas: [0, 1, 2], figura: 'gema', paga: 10 }]);
  const doisZaps = linhasPremiadas(grade('zap ficha copas  gema zap contos  ficha copas aviao'));
  assert.deepEqual(doisZaps, [{ casas: [0, 4, 8], figura: 'aviao', paga: 3 }]);
});

test('duas figuras diferentes não pagam, mesmo com um zap no meio', () => {
  assert.deepEqual(linhasPremiadas(grade('gema zap copas  ficha copas gema  aviao ficha contos')), []);
});

test('de cada 100 fichas apostadas voltam quase 97, contando todas as combinações de uma linha', () => {
  const total = FIGURAS.reduce((soma, { quantas }) => soma + quantas, 0);
  let retorno = 0;
  for (const a of FIGURAS) for (const b of FIGURAS) for (const c of FIGURAS) {
    const [linha] = linhasPremiadas([a.id, b.id, c.id, 'x', 'y', 'z', 'k', 'w', 'q']); // só a linha de cima pode pagar
    if (linha) retorno += (a.quantas * b.quantas * c.quantas) / total ** 3 * linha.paga;
  }
  retorno *= LINHAS.length;
  assert.ok(retorno > 0.965 && retorno <= 0.97, String(retorno));
});

test('o giro usa o sorteio recebido e soma as linhas', () => {
  const tudoZap = girar(() => 0);
  assert.deepEqual([tudoZap.premiadas.length, tudoZap.paga], [5, 250]);
  const tudoCopas = girar(() => 0.999);
  assert.equal(tudoCopas.paga, 5);
});

test('o maior prêmio do jogo é o limite que o banco aceita', () => {
  const sql = readFileSync(new URL('../supabase/banco.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`when 'niquel' then ${LINHAS.length * Math.max(...FIGURAS.map(({ paga }) => paga))} `));
});
