import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGAMENTOS, calcularResultado, dobrar, ehBlackjack, novaRodada, novoBaralho, parar, pedir, podeDobrar, somarMao,
} from '../js/regras/blackjack.js';

// c('A K 7') vira três cartas. O naipe não importa no blackjack.
const c = (texto) => texto.split(' ').map((valor) => ({ valor, naipe: 'copas' }));

test('soma da mão com e sem ás', () => {
  const casos = [
    ['K 7', 17, false],
    ['A 6', 17, true],
    ['A K', 21, true],
    ['A A', 12, true],
    ['A 6 K', 17, false],
    ['A A 9', 21, true],
    ['A A A A', 14, true],
    ['K Q 5', 25, false],
    ['A 5 5 K', 21, false],
  ];
  for (const [mao, total, suave] of casos) assert.deepEqual(somarMao(c(mao)), { total, suave }, mao);
});

test('blackjack é só com duas cartas', () => {
  assert.equal(ehBlackjack(c('A J')), true);
  assert.equal(ehBlackjack(c('7 7 7')), false);
});

test('resultados', () => {
  assert.equal(calcularResultado(c('A K'), c('9 9')), 'blackjack');
  assert.equal(calcularResultado(c('A K'), c('A Q')), 'empate');
  assert.equal(calcularResultado(c('7 7 7'), c('A Q')), 'derrota');
  assert.equal(calcularResultado(c('K 9'), c('K 8')), 'vitoria');
  assert.equal(calcularResultado(c('K 5 9'), c('K 6 9')), 'derrota'); // quem estoura primeiro perde
  assert.equal(calcularResultado(c('K 2'), c('K 6 9')), 'vitoria');
});

test('o blackjack paga 3 para 2', () => {
  // Apostou 100: recebe as 100 de volta mais 150 de lucro.
  assert.equal(100 * PAGAMENTOS.blackjack, 250);
});

// Ordem das cartas dadas: jogador, banca, jogador, banca e depois as compras.
test('a banca compra até 17 e para', () => {
  const fim = parar(novaRodada(c('K 6 9 6 4 5 K')));
  assert.deepEqual(fim.banca, c('6 6 4 5'));
  assert.equal(fim.resultado, 'derrota');
});

test('a banca para no 17 com ás', () => {
  const fim = parar(novaRodada(c('K A 8 6 5')));
  assert.equal(fim.banca.length, 2);
  assert.equal(fim.resultado, 'vitoria');
});

test('estourar perde na hora, sem a banca jogar', () => {
  const fim = pedir(novaRodada(c('K 6 6 6 K 5')));
  assert.equal(fim.resultado, 'derrota');
  assert.equal(fim.banca.length, 2);
});

test('dobrar recebe só uma carta e passa a vez', () => {
  const rodada = novaRodada(c('6 K 5 7 4 K'));
  assert.equal(podeDobrar(rodada), true);
  const fim = dobrar(rodada);
  assert.equal(fim.jogador.length, 3);
  assert.equal(fim.dobrou, true);
  assert.equal(fim.fase, 'fim');
});

test('depois de pedir não dá mais para dobrar', () => {
  assert.equal(podeDobrar(pedir(novaRodada(c('2 K 3 7 4 K')))), false);
});

test('se a banca tem blackjack, a rodada termina antes de o jogador poder dobrar', () => {
  const rodada = novaRodada(c('6 A 5 K 4'));
  assert.equal(rodada.fase, 'fim');
  assert.equal(rodada.resultado, 'derrota');
});

test('são usados seis baralhos completos', () => {
  assert.equal(novoBaralho().length, 312);
});
