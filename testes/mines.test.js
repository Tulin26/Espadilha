import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirCasa, chanceDaProxima, multiplicador, novaRodada, pagamento, retirar } from '../js/regras/mines.js';

test('multiplicadores conhecidos', () => {
  assert.equal(multiplicador(3, 0), 1);
  assert.equal(multiplicador(3, 1), 1.1); // 0,97 x 25/22 = 1,102
  assert.equal(multiplicador(3, 2), 1.25); // 0,97 x 25/22 x 24/21 = 1,2597 arredondado para baixo
  assert.equal(multiplicador(24, 1), 24.25); // 0,97 x 25
  assert.equal(multiplicador(1, 24), 24.25);
});

test('o multiplicador cresce a cada casa aberta, para qualquer número de minas', () => {
  for (let minas = 1; minas <= 24; minas++) {
    for (let abertas = 1; abertas <= 25 - minas; abertas++) {
      assert.ok(multiplicador(minas, abertas) >= multiplicador(minas, abertas - 1), `${minas} minas, ${abertas} abertas`);
    }
  }
});

test('o retorno médio nunca passa de 97%', () => {
  for (let minas = 1; minas <= 24; minas++) {
    let chance = 1;
    for (let abertas = 1; abertas <= 25 - minas; abertas++) {
      chance *= chanceDaProxima(minas, abertas - 1);
      assert.ok(chance * multiplicador(minas, abertas) <= 0.97 + 1e-9);
    }
  }
});

test('sorteia a quantidade certa de minas, sem repetir', () => {
  for (let minas = 1; minas <= 24; minas++) {
    const { posicoes } = novaRodada(minas);
    assert.equal(new Set(posicoes).size, minas);
    assert.ok(posicoes.every((casa) => casa >= 0 && casa < 25));
  }
  assert.throws(() => novaRodada(0));
  assert.throws(() => novaRodada(25));
});

const rodada = { minas: 2, posicoes: [0, 1], abertas: [], situacao: 'jogando' };

test('abrir uma mina encerra a rodada sem pagar', () => {
  const fim = abrirCasa(abrirCasa(rodada, 5), 0);
  assert.equal(fim.situacao, 'explodiu');
  assert.equal(pagamento(fim), 0);
  assert.equal(abrirCasa(fim, 6), fim);
});

test('retirar paga o multiplicador do momento e encerra', () => {
  const fim = retirar(abrirCasa(abrirCasa(rodada, 5), 6));
  assert.equal(fim.situacao, 'retirou');
  assert.equal(pagamento(fim), multiplicador(2, 2));
});

test('não dá para retirar sem abrir nada, nem abrir a mesma casa duas vezes', () => {
  assert.equal(retirar(rodada).situacao, 'jogando');
  assert.equal(abrirCasa(abrirCasa(rodada, 5), 5).abertas.length, 1);
});

test('abrir todas as casas seguras completa a rodada', () => {
  let atual = rodada;
  for (let casa = 2; casa < 25; casa++) atual = abrirCasa(atual, casa);
  assert.equal(atual.situacao, 'completou');
});
