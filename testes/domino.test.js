import assert from 'node:assert/strict';
import test from 'node:test';
import { escolherPedra } from '../js/regras/domino-bot.js';
import { META, comprarOuPassar, criarPedras, jogarPedra, ladosDaPedra, novaPartida, pontas, proximaRodada, semJogada, somarPedras } from '../js/regras/domino.js';

/** Partida de teste com as mãos e a mesa escolhidas. A linha é uma lista de pedras já viradas. */
function montar({ maos, linha = [], monte = [], vez = 0, placar = [0, 0] }) {
  const partida = novaPartida(maos.length);
  return { ...partida, placar, rodada: { ...partida.rodada, maos, monte, vez, comecou: vez, saida: null, linha: linha.map((pedra) => ({ pedra, quem: 0 })) } };
}

test('são 28 pedras diferentes, sete para cada um', () => {
  const pedras = criarPedras();
  assert.equal(new Set(pedras.map(String)).size, 28);
  assert.equal(somarPedras(pedras), 168);
  assert.deepEqual(novaPartida(4).rodada.maos.map((m) => m.length), [7, 7, 7, 7]);
  assert.equal(novaPartida(4).rodada.monte.length, 0);
  assert.equal(novaPartida(2).rodada.monte.length, 14);
});

test('a maior carroça abre a primeira rodada, e só ela pode sair', () => {
  for (let n = 0; n < 30; n++) {
    const { rodada } = novaPartida(4);
    assert.deepEqual(rodada.saida, [6, 6]);
    assert.equal(rodada.maos[rodada.vez].filter((pedra) => ladosDaPedra(rodada, pedra).length > 0).length, 1);
  }
});

test('a pedra vira para encaixar nos dois lados', () => {
  let p = montar({ maos: [[[3, 5], [2, 6], [0, 0]], [[1, 3], [5, 6], [4, 4]]], linha: [[3, 3]] });
  p = jogarPedra(p, 0, 0, 'direita');
  assert.deepEqual(pontas(p.rodada), [3, 5]);
  p = jogarPedra(p, 1, 0, 'esquerda');
  assert.deepEqual(p.rodada.linha.map((x) => x.pedra), [[1, 3], [3, 3], [3, 5]]);
  assert.equal(p.rodada.inicio, 1);
  assert.throws(() => jogarPedra(p, 0, 0, 'direita'), /não serve/);
  assert.throws(() => jogarPedra(p, 1, 0, 'direita'), /sua vez/);
});

test('cada jeito de bater vale os seus pontos', () => {
  const bater = (pedra, linha) => jogarPedra(montar({ maos: [[pedra], [[0, 0]]], linha }), 0, 0, 'direita');
  assert.deepEqual([bater([2, 5], [[1, 5]]), bater([5, 5], [[1, 5]]), bater([1, 5], [[1, 5]]), bater([5, 5], [[5, 1], [1, 5]])].map((p) => [p.rodada.fim.tipo, p.placar[0]]),
    [['simples', 1], ['carroca', 2], ['laelo', 3], ['cruzada', 4]]);
});

test('jogo fechado: ganha quem tem menos pontos na mão, e empate não vale nada', () => {
  const fechar = (outro) => jogarPedra(montar({ maos: [[[1, 2], [3, 3]], outro], linha: [[1, 1]] }), 0, 0, 'direita');
  assert.equal(fechar([[4, 4]]).rodada.fim.vencedor, 0);
  assert.equal(fechar([[4, 4]]).rodada.fim.pontos, 1);
  assert.equal(fechar([[0, 4]]).rodada.fim.vencedor, 1);
  assert.deepEqual(fechar([[0, 6]]).rodada.fim, { vencedor: null, pontos: 0, tipo: 'fechado', quem: null, somas: [6, 6] });
});

test('sem pedra: compra até servir ou, sem monte, passa a vez', () => {
  const comMonte = montar({ maos: [[[0, 0]], [[6, 6]]], linha: [[1, 2]], monte: [[3, 3], [2, 4], [5, 5]] });
  assert.ok(semJogada(comMonte));
  const { partida, compradas } = comprarOuPassar(comMonte);
  assert.equal(compradas, 2);
  assert.equal(partida.rodada.vez, 0);
  assert.deepEqual(partida.rodada.monte, [[5, 5]]);
  const semMonte = comprarOuPassar(montar({ maos: [[[0, 0]], [[2, 6]]], linha: [[1, 2]] }));
  assert.deepEqual([semMonte.compradas, semMonte.partida.rodada.vez, semMonte.partida.rodada.passou[0]], [0, 1, [1, 2]]);
  assert.throws(() => comprarOuPassar(semMonte.partida), /tem pedra/);
  const travou = comprarOuPassar(montar({ maos: [[[0, 0]], [[6, 6]]], linha: [[1, 2]], monte: [[3, 3]] })).partida; // a compra acabou com o monte
  assert.equal(travou.rodada.fim.tipo, 'fechado');
});

for (const jogadores of [2, 4]) {
  test(`os robôs terminam partidas inteiras com ${jogadores} lugares, e nenhuma pedra some`, () => {
    for (let n = 0; n < 60; n++) {
      let p = novaPartida(jogadores);
      for (let passo = 0; p.vencedor === null; passo++) {
        assert.ok(passo < 3000, 'partida sem fim');
        if (p.rodada.fim) p = proximaRodada(p);
        else if (semJogada(p)) p = comprarOuPassar(p).partida;
        else { const { indice, lado } = escolherPedra(p); p = jogarPedra(p, p.rodada.vez, indice, lado); }
        const { linha, maos, monte } = p.rodada;
        const todas = [...linha.map((x) => x.pedra), ...maos.flat(), ...monte].map(([a, b]) => [Math.min(a, b), Math.max(a, b)].join());
        assert.equal(new Set(todas).size, 28);
        linha.slice(1).forEach((x, i) => assert.equal(x.pedra[0], linha[i].pedra[1]));
      }
      assert.ok(p.placar[p.vencedor] >= META && p.placar[1 - p.vencedor] < META);
    }
  });
}
