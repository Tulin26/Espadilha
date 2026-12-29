import test from 'node:test';
import assert from 'node:assert/strict';
import { MULTIPLICADOR_MAXIMO, conferirVoo, erroDoAlvo, multiplicadorNoTempo, sortearPonto } from '../js/regras/aviaozinho.js';

test('o ponto de saída segue a fórmula 0,97 / (1 - sorteio)', () => {
  assert.equal(sortearPonto(() => 0), 1); // 0,97 vira o mínimo, 1,00x
  assert.equal(sortearPonto(() => 0.5), 1.94);
  assert.equal(sortearPonto(() => 0.9), 9.7);
  assert.equal(sortearPonto(() => 0.9999999999), MULTIPLICADOR_MAXIMO);
});

test('em sorteios igualmente espaçados, o retorno fica em 97% para qualquer alvo', () => {
  const total = 100000;
  const pontos = Array.from({ length: total }, (_, i) => sortearPonto(() => i / total));
  for (const alvo of [1.5, 2, 5, 10]) {
    const retorno = (pontos.filter((ponto) => ponto >= alvo).length / total) * alvo;
    assert.ok(Math.abs(retorno - 0.97) < 0.002, `alvo ${alvo}: retorno ${retorno}`);
  }
});

test('o multiplicador começa em 1 e só sobe', () => {
  assert.equal(multiplicadorNoTempo(0), 1);
  assert.equal(multiplicadorNoTempo(-10), 1);
  let anterior = 1;
  for (let ms = 0; ms < 60000; ms += 50) {
    const atual = multiplicadorNoTempo(ms);
    assert.ok(atual >= anterior);
    anterior = atual;
  }
});

test('o avião vai embora ao chegar no ponto', () => {
  assert.deepEqual(conferirVoo({ ponto: 2, atual: 1.99 }), { situacao: 'voando', multiplicador: 1.99 });
  assert.deepEqual(conferirVoo({ ponto: 2, atual: 2.3 }), { situacao: 'voou', multiplicador: 2 });
});

test('a retirada automática paga exatamente o alvo', () => {
  assert.deepEqual(conferirVoo({ ponto: 5, atual: 2.04, alvo: 2 }), { situacao: 'retirou', multiplicador: 2 });
  assert.deepEqual(conferirVoo({ ponto: 5, atual: 9, alvo: 2 }), { situacao: 'retirou', multiplicador: 2 });
  assert.deepEqual(conferirVoo({ ponto: 1.8, atual: 2.5, alvo: 2 }), { situacao: 'voou', multiplicador: 1.8 });
});

test('valida o alvo da retirada automática', () => {
  assert.equal(erroDoAlvo(2), null);
  for (const alvo of [1, 0, -3, NaN, 20000]) assert.ok(erroDoAlvo(alvo));
});
