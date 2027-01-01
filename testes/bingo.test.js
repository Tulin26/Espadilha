import assert from 'node:assert/strict';
import test from 'node:test';
import { LINHAS, criarCartela, faltamNaCartela, letraDaBola, novaRodada, premioDe, tirarBola } from '../js/regras/bingo.js';

test('cada coluna da cartela tem cinco números da sua letra, e o meio é livre', () => {
  for (let n = 0; n < 50; n++) {
    const cartela = criarCartela();
    assert.equal(cartela.length, 25);
    assert.equal(cartela[12], 0);
    assert.equal(new Set(cartela).size, 25);
    cartela.forEach((numero, i) => { if (i !== 12) assert.equal(letraDaBola(numero), 'BINGO'[i % 5]); });
  }
  assert.deepEqual([1, 15, 16, 75].map(letraDaBola), ['B', 'B', 'I', 'O']);
});

test('são doze linhas, cada uma com cinco casas', () => {
  assert.equal(LINHAS.length, 12);
  for (const linha of LINHAS) assert.equal(new Set(linha).size, 5);
  assert.deepEqual(LINHAS[10], [0, 6, 12, 18, 24]);
  assert.deepEqual(LINHAS[11], [4, 8, 12, 16, 20]);
});

test('a quina sai uma vez, o bingo encerra, e os prêmios somam o bolo', () => {
  for (let n = 0; n < 200; n++) {
    let rodada = novaRodada([1, 2, 3, 1], 50);
    assert.equal(rodada.bolo, 350);
    while (rodada.fase !== 'fim') rodada = tirarBola(rodada);
    assert.ok(rodada.quina && rodada.bingo);
    for (const { quem, cartela } of rodada.bingo.ganhadores) assert.equal(faltamNaCartela(rodada.cartelas[quem][cartela], rodada.bolas.slice(0, rodada.saiu)), 0);
    const pago = [0, 1, 2, 3].reduce((soma, quem) => soma + premioDe(rodada, quem), 0);
    assert.ok(pago <= 350 + 1e-9 && pago > 349.8, `pagou ${pago}`); // só centavos da divisão se perdem
  }
});

test('quem completa na mesma bola divide o prêmio', () => {
  const rodada = novaRodada([1, 1, 1], 10);
  rodada.cartelas[1] = rodada.cartelas[0]; // duas pessoas com a mesma cartela
  let atual = rodada;
  const doPrimeiro = rodada.cartelas[0][0].filter((numero) => numero > 0);
  atual.bolas = [...doPrimeiro, ...rodada.bolas.filter((bola) => !doPrimeiro.includes(bola))];
  while (atual.fase !== 'fim') atual = tirarBola(atual);
  assert.equal(atual.saiu, 24);
  assert.deepEqual(atual.bingo.ganhadores.map((g) => g.quem), [0, 1]);
  assert.equal(atual.bingo.premio, 10.5);
  assert.throws(() => tirarBola(atual), /acabou/);
});
