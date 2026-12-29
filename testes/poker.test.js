import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarMao, compararMaos } from '../js/regras/poker-maos.js';
import { acoesPossiveis, agir, iniciarMao, separarPotes, somarPote } from '../js/regras/poker.js';
import { decidirAcao, estimarChance } from '../js/regras/poker-bot.js';

// c('Ae 10c') vira ás de espadas e 10 de copas.
const NAIPE = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
const c = (texto) => texto.split(' ').map((t) => ({ valor: t.slice(0, -1), naipe: NAIPE[t.at(-1)] }));
const nome = (texto) => avaliarMao(c(texto)).nome;
const comparar = (a, b) => Math.sign(compararMaos(avaliarMao(c(a)), avaliarMao(c(b))));

test('reconhece todas as mãos', () => {
  assert.equal(nome('Ae Ke Qe Je 10e'), 'Royal flush');
  assert.equal(nome('9e Ke Qe Je 10e'), 'Straight flush');
  assert.equal(nome('5c 4c 3c 2c Ac'), 'Straight flush');
  assert.equal(nome('9e 9c 9o 9p 2e'), 'Quadra');
  assert.equal(nome('9e 9c 9o 2p 2e'), 'Full house');
  assert.equal(nome('Ae 9e 7e 4e 2e'), 'Flush');
  assert.equal(nome('9e 8c 7o 6p 5e'), 'Sequência');
  assert.equal(nome('Ae 2c 3o 4p 5e'), 'Sequência');
  assert.equal(nome('Ae Kc Qo Jp 10e'), 'Sequência');
  assert.equal(nome('9e 9c 9o 4p 2e'), 'Trinca');
  assert.equal(nome('9e 9c 4o 4p 2e'), 'Dois pares');
  assert.equal(nome('9e 9c 5o 4p 2e'), 'Par');
  assert.equal(nome('Ae 9c 5o 4p 2e'), 'Carta alta');
});

test('a sequência não dá a volta (Q K A 2 3 não vale)', () => {
  assert.equal(nome('Qe Kc Ao 2p 3e'), 'Carta alta');
});

test('desempates', () => {
  assert.equal(comparar('Ae Ac 5o 4p 2e', 'Ke Kc Qo Jp 9e'), 1);
  assert.equal(comparar('9e 9c Ao 4p 2e', '9o 9p Ko Qp Je'), 1); // mesmo par, decide a carta mais alta
  assert.equal(comparar('9e 9c 4o 4p 2e', '8e 8c 7o 7p Ae'), 1); // decide o par maior
  assert.equal(comparar('3e 3c 3o Ap Ae', '4e 4c 4o 2p 2e'), -1); // no full house decide a trinca
  assert.equal(comparar('Ae 2c 3o 4p 5e', '2e 3c 4o 5p 6e'), -1); // com o ás embaixo é a menor sequência
  assert.equal(comparar('Ae Kc 9o 5p 3e', 'Ao Kp 9e 5c 3c'), 0); // naipe não desempata
});

test('escolhe a melhor mão entre sete cartas', () => {
  assert.equal(nome('Ae Ac Ke Kc 7o 7p 2e'), 'Dois pares');
  assert.deepEqual(avaliarMao(c('Ae Ac Ke Kc 7o 7p 2e')).desempate, [14, 13, 7]);
  assert.equal(nome('9e 9c 9o 5p 5e 5c 2e'), 'Full house');
  assert.equal(nome('2e 4e 6e 8e Ke 9c 10c'), 'Flush');
  assert.equal(comparar('2e 3c Ao Ko Qo Jo 10o', '9e 9c Ao Ko Qo Jo 10o'), 0); // o jogo está na mesa
});

const mesaCom = (...pilhas) => pilhas.map((pilha, i) => ({ nome: `J${i}`, pilha }));

test('os blinds são cobrados e a vez começa depois do big blind', () => {
  const estado = iniciarMao({ jogadores: mesaCom(1000, 1000, 1000, 1000), botao: 0, blind: 20 });
  assert.deepEqual(estado.jogadores.map((j) => j.total), [0, 10, 20, 0]);
  assert.equal(estado.vez, 3);
  assert.equal(somarPote(estado), 30);
});

test('se todos desistem, o big blind leva o pote', () => {
  let estado = iniciarMao({ jogadores: mesaCom(1000, 1000, 1000), botao: 0, blind: 20 });
  estado = agir(agir(estado, { tipo: 'desistir' }), { tipo: 'desistir' });
  assert.equal(estado.fase, 'fim');
  assert.deepEqual(estado.jogadores.map((j) => j.pilha), [1000, 990, 1010]);
  assert.equal(estado.resultado.mostrar, false);
});

test('o big blind ainda pode falar quando todos só pagam', () => {
  let estado = iniciarMao({ jogadores: mesaCom(1000, 1000, 1000), botao: 0, blind: 20 });
  estado = agir(agir(estado, { tipo: 'pagar' }), { tipo: 'pagar' });
  assert.equal(estado.fase, 'pre-flop');
  assert.equal(estado.vez, 2);
  estado = agir(estado, { tipo: 'passar' });
  assert.equal(estado.fase, 'flop');
  assert.equal(estado.mesa.length, 3);
  assert.equal(estado.vez, 1);
});

test('não aceita passar com aposta na mesa nem aumento abaixo do mínimo', () => {
  const estado = iniciarMao({ jogadores: mesaCom(1000, 1000, 1000), botao: 0, blind: 20 });
  assert.throws(() => agir(estado, { tipo: 'passar' }));
  assert.throws(() => agir(estado, { tipo: 'aumentar', valor: 30 }));
  assert.throws(() => agir(estado, { tipo: 'aumentar', valor: 1001 }));
  assert.equal(agir(estado, { tipo: 'aumentar', valor: 40 }).maiorAposta, 40);
});

test('separa o pote principal do paralelo', () => {
  const potes = separarPotes([
    { total: 50, desistiu: false },
    { total: 200, desistiu: false },
    { total: 200, desistiu: false },
    { total: 80, desistiu: true },
  ]);
  assert.deepEqual(potes, [
    { valor: 200, disputam: [0, 1, 2] },
    { valor: 330, disputam: [1, 2] },
  ]);
});

test('quem tem menos fichas ganha só o pote principal', () => {
  // Cartas na ordem: J0, J1, J2 e depois a mesa.
  const baralho = c('Ae Ac Ke Kc Qe Qc 2o 7p 9o 3c 4p');
  let estado = iniciarMao({ jogadores: mesaCom(100, 500, 500), botao: 0, blind: 20, baralho });
  estado = agir(estado, { tipo: 'aumentar', valor: 100 });
  estado = agir(estado, { tipo: 'aumentar', valor: 500 });
  estado = agir(estado, { tipo: 'pagar' });
  assert.equal(estado.fase, 'fim');
  assert.deepEqual(estado.jogadores.map((j) => j.pilha), [300, 800, 0]);
});

test('1.000 mãos sorteadas: nenhuma ficha some, aparece ou fica negativa', () => {
  for (let n = 0; n < 1000; n++) {
    const pilhas = Array.from({ length: 4 }, () => 20 + Math.floor(Math.random() * 1000));
    const total = pilhas.reduce((a, b) => a + b);
    let estado = iniciarMao({ jogadores: mesaCom(...pilhas), botao: n % 4, blind: 20 });
    let jogadas = 0;
    while (estado.vez !== null) {
      const opcoes = acoesPossiveis(estado);
      const sorte = Math.random();
      let acao = { tipo: opcoes.podePassar ? 'passar' : 'pagar' };
      if (sorte < 0.15) acao = { tipo: 'desistir' };
      else if (sorte < 0.4 && opcoes.podeAumentar) {
        const faixa = opcoes.aumentoMaximo - opcoes.aumentoMinimo;
        acao = { tipo: 'aumentar', valor: opcoes.aumentoMinimo + Math.floor(Math.random() * (faixa + 1)) };
      }
      estado = agir(estado, acao);
      assert.ok(estado.jogadores.every((j) => j.pilha >= 0));
      assert.ok(++jogadas < 200, 'a mão precisa terminar');
    }
    assert.equal(estado.jogadores.reduce((soma, j) => soma + j.pilha, 0), total);
  }
});

test('o robô sabe que par de ases é melhor que 7 e 2', () => {
  assert.ok(estimarChance(c('Ae Ac'), [], 1) > 0.7);
  assert.ok(estimarChance(c('7e 2c'), [], 1) < 0.5);
});

test('o robô só faz jogadas válidas até o fim da mão', () => {
  for (let n = 0; n < 15; n++) {
    let estado = iniciarMao({ jogadores: mesaCom(1000, 300, 1000, 60), botao: n % 4, blind: 20 });
    while (estado.vez !== null) estado = agir(estado, decidirAcao(estado));
    assert.equal(estado.fase, 'fim');
  }
});
