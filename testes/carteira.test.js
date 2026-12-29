import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SALDO_INICIAL, abrirAposta, aumentarAposta, criarCarteira, encerrarAposta, erroDaAposta, recarregar, resumir,
} from '../js/regras/carteira.js';

const abrir = (carteira, valor, id = 'a1') => abrirAposta(carteira, { id, jogo: 'mines', valor, data: '2026-01-01T12:00:00.000Z' });

test('a carteira nova começa com o saldo inicial e sem histórico', () => {
  assert.deepEqual(criarCarteira(), { saldo: SALDO_INICIAL, historico: [] });
});

test('apostar tira do saldo e vencer devolve o retorno', () => {
  let carteira = abrir(criarCarteira(), 100);
  assert.equal(carteira.saldo, 900);
  carteira = encerrarAposta(carteira, 'a1', 250);
  assert.equal(carteira.saldo, 1150);
  assert.equal(carteira.historico[0].situacao, 'encerrada');
});

test('não aceita apostar mais do que o saldo', () => {
  assert.throws(() => abrir(criarCarteira(), SALDO_INICIAL + 0.01), /fichas suficientes/);
});

test('não aceita aposta zerada, negativa, vazia ou infinita', () => {
  for (const valor of [0, -50, NaN, Infinity, undefined, '10']) {
    assert.notEqual(erroDaAposta(valor, 1000), null, `deveria recusar ${valor}`);
  }
  assert.equal(erroDaAposta(1000, 1000), null);
});

test('não dá para dobrar a aposta sem saldo', () => {
  const carteira = abrir(criarCarteira(), 600);
  assert.throws(() => aumentarAposta(carteira, 'a1', 600), /fichas suficientes/);
  assert.equal(carteira.saldo, 400);
});

test('a mesma aposta não pode ser paga duas vezes', () => {
  const carteira = encerrarAposta(abrir(criarCarteira(), 100), 'a1', 200);
  assert.throws(() => encerrarAposta(carteira, 'a1', 200), /já foi encerrada/);
});

test('retorno negativo é recusado', () => {
  assert.throws(() => encerrarAposta(abrir(criarCarteira(), 100), 'a1', -10), /inválido/);
});

test('o saldo nunca fica negativo em 5.000 operações sorteadas', () => {
  let carteira = criarCarteira();
  for (let i = 0; i < 5000; i++) {
    const id = `aposta-${i}`;
    try {
      carteira = abrir(carteira, Math.random() * 700, id);
      if (Math.random() < 0.3) carteira = aumentarAposta(carteira, id, Math.random() * 700);
    } catch {
      // aposta recusada: a carteira continua como estava
    }
    assert.ok(carteira.saldo >= 0, `saldo ficou ${carteira.saldo}`);
    if (carteira.historico[0]?.id === id) {
      carteira = encerrarAposta(carteira, id, Math.random() < 0.4 ? carteira.historico[0].apostado * 2 : 0);
    }
    if (carteira.saldo < 1) carteira = recarregar(carteira);
  }
});

test('contas com centavos não acumulam erro', () => {
  const carteira = encerrarAposta(abrir(criarCarteira(), 0.1 + 0.2 + 1), 'a1', 1.1 * 3);
  assert.equal(carteira.saldo, 1002);
});

test('recarregar completa até o saldo inicial, sem diminuir quem tem mais', () => {
  assert.equal(recarregar({ saldo: 12, historico: [] }).saldo, SALDO_INICIAL);
  assert.equal(recarregar({ saldo: 5000, historico: [] }).saldo, 5000);
});

test('o resumo ignora apostas ainda abertas', () => {
  let carteira = encerrarAposta(abrir(criarCarteira(), 100, 'x'), 'x', 150);
  carteira = abrir(carteira, 40, 'y');
  assert.deepEqual(resumir(carteira.historico), { rodadas: 1, apostado: 100, retorno: 150, resultado: 50 });
});
