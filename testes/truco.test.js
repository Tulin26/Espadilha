import test from 'node:test';
import assert from 'node:assert/strict';
import { criarBaralho } from '../js/regras/baralho.js';
import {
  ORDEM, decidirMaoDeOnze, forcaDaCarta, jogarCarta, novaMao, novoJogo, pedirAumento, podePedir,
  responderPedido, valorDaManilha, vencedorDaMao, vencedorDaVaza,
} from '../js/regras/truco.js';
import { escolherCarta, querJogarMaoDeOnze, querPedir, responder } from '../js/regras/truco-bot.js';

const carta = (valor, naipe = 'copas') => ({ valor, naipe });

/** Monta uma mão com cartas escolhidas, para o teste não depender de sorte. */
function maoCom(cartas0, cartas1, { vira = carta('4'), placar = [0, 0] } = {}) {
  const jogo = novaMao({ placar, comeca: 1, vencedor: null, mao: null });
  return { ...jogo, mao: { ...jogo.mao, cartas: [cartas0, cartas1], vira, manilha: valorDaManilha(vira) } };
}

test('o baralho do truco tem 40 cartas', () => {
  assert.equal(criarBaralho(ORDEM).length, 40);
});

test('a manilha é a carta seguinte à vira', () => {
  const casos = { 4: '5', 7: 'Q', Q: 'J', J: 'K', K: 'A', A: '2', 2: '3', 3: '4' };
  for (const [vira, manilha] of Object.entries(casos)) assert.equal(valorDaManilha(carta(vira)), manilha);
});

test('força das cartas comuns: 4 é a pior e 3 é a melhor', () => {
  const forcas = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'].map((v) => forcaDaCarta(carta(v), 'x'));
  assert.deepEqual(forcas, [...forcas].sort((a, b) => a - b));
  assert.equal(new Set(forcas).size, 10);
});

test('manilhas ganham de tudo e o naipe desempata: ouros < espadas < copas < paus', () => {
  const [ouros, espadas, copas, paus] = ['ouros', 'espadas', 'copas', 'paus'].map((n) => forcaDaCarta(carta('4', n), '4'));
  assert.ok(ouros > forcaDaCarta(carta('3'), '4'));
  assert.ok(ouros < espadas && espadas < copas && copas < paus);
});

test('vaza: carta comum igual empata, manilha igual não', () => {
  assert.equal(vencedorDaVaza(carta('3', 'paus'), carta('3', 'ouros'), '5'), 'empate');
  assert.equal(vencedorDaVaza(carta('5', 'paus'), carta('5', 'ouros'), '5'), 0);
  assert.equal(vencedorDaVaza(carta('4'), carta('A'), '5'), 1);
});

test('melhor de três, com todos os casos de empate', () => {
  const E = 'empate';
  const casos = [
    [[0], null], [[E], null], [[0, 1], null], [[E, E], null],
    [[0, 0], 0], [[1, 1], 1], [[0, 1, 0], 0], [[0, 1, 1], 1],
    [[E, 1], 1], [[0, E], 0], [[0, 1, E], 0], [[1, 0, E], 1],
    [[E, E, 1], 1], [[E, E, E], E],
  ];
  for (const [vazas, esperado] of casos) assert.equal(vencedorDaMao(vazas), esperado, vazas.join());
});

test('ganhar duas vazas vale um ponto', () => {
  let jogo = maoCom([carta('3'), carta('2'), carta('7')], [carta('4'), carta('6'), carta('7', 'ouros')]);
  jogo = jogarCarta(jogo, 0, 0);
  assert.equal(jogo.mao.vez, 1);
  jogo = jogarCarta(jogo, 1, 0);
  assert.equal(jogo.mao.vez, 0); // quem ganhou a vaza começa a próxima
  jogo = jogarCarta(jogarCarta(jogo, 0, 0), 1, 0);
  assert.deepEqual(jogo.placar, [1, 0]);
  assert.equal(jogo.mao.fim.vencedor, 0);
});

test('ninguém joga fora da vez', () => {
  const jogo = maoCom([carta('3')], [carta('4')]);
  assert.throws(() => jogarCarta(jogo, 1, 0));
});

test('truco aceito vale 3 e só o outro pode pedir seis', () => {
  let jogo = maoCom([carta('3'), carta('3', 'paus'), carta('4')], [carta('4'), carta('6'), carta('7')]);
  jogo = responderPedido(pedirAumento(jogo, 0), 1, 'aceitar');
  assert.equal(jogo.mao.valor, 3);
  assert.equal(podePedir(jogo, 0), false);
  jogo = jogarCarta(jogo, 0, 0);
  assert.equal(podePedir(jogo, 1), true);
});

test('truco, seis, nove e doze em sequência', () => {
  let jogo = pedirAumento(maoCom([carta('3')], [carta('2')]), 0);
  for (const [quem, valor] of [[1, 6], [0, 9], [1, 12]]) {
    jogo = responderPedido(jogo, quem, 'aumentar');
    assert.equal(jogo.mao.pedido.valor, valor);
  }
  assert.throws(() => responderPedido(jogo, 0, 'aumentar'), /máximo/);
  assert.equal(responderPedido(jogo, 0, 'aceitar').mao.valor, 12);
  assert.deepEqual(responderPedido(jogo, 0, 'correr').placar, [0, 9]);
});

test('correr do truco dá um ponto a quem pediu', () => {
  const jogo = responderPedido(pedirAumento(maoCom([carta('3')], [carta('2')]), 0), 1, 'correr');
  assert.deepEqual(jogo.placar, [1, 0]);
});

test('mão de 11: jogar vale 3, correr dá 1 ao outro e ninguém pede truco', () => {
  const jogo = maoCom([carta('3')], [carta('2')], { placar: [11, 5] });
  assert.equal(jogo.mao.esperandoOnze, 0);
  assert.throws(() => jogarCarta(jogo, 0, 0));
  assert.deepEqual(decidirMaoDeOnze(jogo, 0, false).placar, [11, 6]);
  const jogando = decidirMaoDeOnze(jogo, 0, true);
  assert.equal(jogando.mao.valor, 3);
  assert.equal(podePedir(jogando, 0), false);
});

test('com 11 a 11 é mão de ferro e quem ganhar vence o jogo', () => {
  let jogo = maoCom([carta('3'), carta('3')], [carta('6'), carta('6')], { placar: [11, 11] });
  assert.equal(jogo.mao.maoDeFerro, true);
  assert.equal(jogo.mao.esperandoOnze, null);
  for (const quem of [0, 1, 0, 1]) jogo = jogarCarta(jogo, quem, 0);
  assert.equal(jogo.vencedor, 0);
  assert.deepEqual(jogo.placar, [12, 11]);
});

test('300 partidas inteiras entre robôs terminam com um vencedor de 12 pontos', () => {
  for (let n = 0; n < 300; n++) {
    let jogo = novoJogo();
    let passos = 0;
    while (jogo.vencedor === null) {
      assert.ok(++passos < 2000, 'a partida precisa terminar');
      const { mao } = jogo;
      if (mao.fim) jogo = novaMao(jogo);
      else if (mao.esperandoOnze !== null) jogo = decidirMaoDeOnze(jogo, mao.esperandoOnze, querJogarMaoDeOnze(jogo, mao.esperandoOnze));
      else if (mao.pedido) jogo = responderPedido(jogo, 1 - mao.pedido.de, responder(jogo, 1 - mao.pedido.de));
      else if (querPedir(jogo, mao.vez)) jogo = pedirAumento(jogo, mao.vez);
      else jogo = jogarCarta(jogo, mao.vez, escolherCarta(jogo, mao.vez));
    }
    assert.equal(Math.max(...jogo.placar), 12);
    assert.ok(Math.min(...jogo.placar) < 12);
  }
});
