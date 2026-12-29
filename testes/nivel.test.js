import assert from 'node:assert/strict';
import test from 'node:test';
import { PATENTES, patenteDoNivel } from '../js/regras/nivel.js';
import { forcaDaCarta } from '../js/regras/truco.js';

test('a patente muda exatamente no nível marcado', () => {
  const nomes = [1, 4, 5, 9, 10, 14, 15, 99].map((nivel) => patenteDoNivel(nivel).nome);
  assert.deepEqual(nomes, ['Pica-fumo', 'Pica-fumo', 'Espadilha', 'Espadilha', 'Copeta', 'Copeta', 'Zap', 'Zap']);
});

test('as patentes seguem a força das manilhas no truco', () => {
  const forcas = PATENTES.map((patente) => forcaDaCarta({ valor: '4', naipe: patente.naipe }, '4'));
  assert.deepEqual(forcas, [...forcas].sort((a, b) => a - b));
});
