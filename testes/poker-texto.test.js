import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarMao } from '../js/regras/poker-maos.js';
import { GUIA, cartasDaMao, contarResultado, desempatou, descreverMao, faltaUma, mao, maoAtual } from '../js/regras/poker-texto.js';
import { agir, iniciarMao } from '../js/regras/poker.js';

const NAIPE = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
const c = (texto) => texto.split(' ').map((t) => ({ valor: t.slice(0, -1), naipe: NAIPE[t.at(-1)] }));
const dizer = (texto) => mao(maoAtual(c(texto)));
const acesas = (texto) => cartasDaMao(maoAtual(c(texto))).map((x) => x.valor + x.naipe[0]).sort().join(' ');

test('diz a mão completa', () => {
  assert.equal(dizer('Ke Kc'), 'par de reis');
  assert.equal(dizer('7e Ac'), 'carta alta (ás)');
  assert.equal(dizer('Ke Kc 7o 7p 2e'), 'dois pares (reis e 7)');
  assert.equal(dizer('Qe Qc Qo 7p 2e'), 'trinca de damas');
  assert.equal(dizer('Ae 2c 3o 4p 5e'), 'sequência do ás ao 5');
  assert.equal(dizer('8e 9c 10o Jp Qe'), 'sequência do 8 à dama');
  assert.equal(dizer('Ac Kc 7c 4c 2c 9e Ko'), 'flush de copas, até o ás');
  assert.equal(dizer('Ke Kc Ko Ap Ae'), 'full house (reis com ases)');
  assert.equal(dizer('Ae Ac Ao Ap 5e'), 'quadra de ases');
  assert.equal(dizer('5e 6e 7e 8e 9e'), 'straight flush de espadas, até o 9');
  assert.equal(dizer('10o Jo Qo Ko Ao'), 'royal flush de ouros');
});

test('acende só as cartas que formam a mão', () => {
  assert.equal(acesas('Ke 7c Ko 2p 9e'), 'Ke Ko');
  assert.equal(acesas('Ke 7c Ko 7p 9e 2c 3o'), '7c 7p Ke Ko');
  assert.equal(acesas('Ae 9c 7o 4p 2e'), 'Ae');
  assert.equal(acesas('9e 9c 9o 9p 2e Ac Ko').length, '9c 9e 9o 9p'.length);
  assert.equal(acesas('5e 6c 7p 8o 9e Ac Ko'), '5e 6c 7p 8o 9e');
});

test('avisa quando falta uma carta para sequência ou flush', () => {
  assert.deepEqual(faltaUma(c('Ac 9c 5c 2c Ke')), [{ nome: 'Flush', cartas: 9 }]);
  assert.deepEqual(faltaUma(c('5e 6c 7p 8o Ke')), [{ nome: 'Sequência', cartas: 8 }]);
  assert.deepEqual(faltaUma(c('5e 6c 7p 8o 9e')), []); // já tem
  assert.deepEqual(faltaUma(c('Ke 8c 2o 7p 4e')), []);
  assert.deepEqual(faltaUma(c('5e 6c 7p 8o Ke 2c 3c')), []); // não vem mais carta
});

test('cada exemplo do guia é mesmo a mão que ele ensina', () => {
  assert.deepEqual(GUIA.map((g) => g.categoria), [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  for (const { categoria, cartas } of GUIA) assert.equal(avaliarMao(cartas).categoria, categoria);
  assert.equal(descreverMao(avaliarMao(GUIA[0].cartas)).titulo, 'Royal flush');
});

test('explica o desempate', () => {
  const a = avaliarMao(c('Ke Kc Ao 7p 2e'));
  const b = avaliarMao(c('Ko Kp Qo 7e 2c'));
  assert.equal(desempatou(a, [b]), ', no desempate pela carta ás');
  assert.equal(desempatou(a, [avaliarMao(c('Qe Qc Ao 7p 2e'))]), '');
});

test('a frase do fim traz quanto pôs, quanto recebeu e o lucro', () => {
  const baralho = c('Ae Ac Ke Kc Qe Qc 2o 7p 9o 3c 4p');
  let estado = iniciarMao({ jogadores: [100, 500, 500].map((pilha, i) => ({ nome: ['Você', 'Ana', 'Bia'][i], pilha })), botao: 0, blind: 20, baralho });
  estado = agir(estado, { tipo: 'aumentar', valor: 100 });
  estado = agir(estado, { tipo: 'aumentar', valor: 500 });
  estado = agir(estado, { tipo: 'pagar' });
  assert.equal(contarResultado(estado, 0, String).texto, 'Você levou uma parte do pote com par de ases. Pôs 100 e recebeu 300: lucro de 200.');
  assert.equal(contarResultado(estado, 1, String).texto, 'Você levou uma parte do pote com par de reis. Pôs 500 e recebeu 800: lucro de 300.');
  assert.equal(contarResultado(estado, 2, String).texto, 'Você ganhou com par de ases, e Ana levou o pote paralelo. Você perdeu 500.');
});
