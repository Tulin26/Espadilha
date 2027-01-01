import assert from 'node:assert/strict';
import test from 'node:test';
import { LINHAS, bolasQueSairam, bronhaDe, criarCartela, faltamNaCartela, letraDaBola, marcarNumeros, novaRodada, premioDe, tirarBola } from '../js/regras/bingo.js';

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

/** Marca tudo o que já saiu nas cartelas de uma pessoa, menos os números de "esquece". */
function marcarTudo(rodada, quem, esquece = []) {
  const sairam = bolasQueSairam(rodada);
  const numeros = rodada.cartelas[quem].flatMap((cartela, i) => cartela.filter((numero) => sairam.includes(numero) && !esquece.includes(numero)).map((numero) => [i, numero]));
  return numeros.length === 0 ? rodada : marcarNumeros(rodada, quem, numeros);
}
/** Rodada em que as primeiras bolas são as desta cartela. */
function comecarPor(rodada, cartela) {
  const primeiras = cartela.filter((numero) => numero > 0);
  return { ...rodada, bolas: [...primeiras, ...rodada.bolas.filter((bola) => !primeiras.includes(bola))] };
}

test('a quina sai uma vez, o bingo encerra, e os prêmios somam o bolo', () => {
  for (let n = 0; n < 200; n++) {
    let rodada = novaRodada([1, 2, 3, 1], 50);
    assert.equal(rodada.bolo, 350);
    while (rodada.fase !== 'fim') {
      rodada = tirarBola(rodada, [1, 2, 3]);
      if (rodada.fase !== 'fim') rodada = marcarTudo(rodada, 0);
    }
    assert.ok(rodada.quina && rodada.bingo);
    for (const { quem, cartela } of rodada.bingo.ganhadores) assert.equal(faltamNaCartela(rodada.cartelas[quem][cartela], bolasQueSairam(rodada)), 0);
    const pago = [0, 1, 2, 3].reduce((soma, quem) => soma + premioDe(rodada, quem), 0);
    assert.ok(pago <= 350 + 1e-9 && pago > 349.8, `pagou ${pago}`); // só centavos da divisão se perdem
  }
});

test('ninguém marca pela pessoa: sem tocar, a cartela dela não ganha nada', () => {
  let rodada = novaRodada([1, 1], 10);
  rodada = comecarPor(rodada, rodada.cartelas[0][0]);
  while (rodada.fase !== 'fim') rodada = tirarBola(rodada, [1]);
  assert.deepEqual(rodada.marcas[0], [[]]);
  assert.deepEqual(rodada.bingo.ganhadores.map((g) => g.quem), [1]);
  assert.equal(premioDe(rodada, 0), 0);
  assert.equal(bronhaDe({ ...rodada, sairam: bolasQueSairam(rodada) }, 0, rodada.cartelas[0]), 'bingo');
});

test('só dá para marcar número da própria cartela que já saiu', () => {
  let rodada = novaRodada([1, 1], 10);
  const [primeiro, segundo] = rodada.cartelas[0][0];
  rodada = tirarBola({ ...rodada, bolas: [primeiro, ...rodada.bolas.filter((bola) => bola !== primeiro)] });
  assert.throws(() => marcarNumeros(rodada, 0, [[0, segundo]]), /ainda não saiu/);
  const fora = Array.from({ length: 75 }, (_, i) => i + 1).find((numero) => !rodada.cartelas[0][0].includes(numero));
  for (const pedidos of [undefined, [], [[0, fora]], [[1, primeiro]], [[0, 0]], [['length', primeiro]], [null], [[0, String(primeiro)]]]) assert.throws(() => marcarNumeros(rodada, 0, pedidos), /Jogada inválida/);
  const marcada = marcarNumeros(marcarNumeros(rodada, 0, [[0, primeiro]]), 0, [[0, primeiro]]);
  assert.deepEqual(marcada.marcas, [[[primeiro]], [[]]]); // marcar de novo não muda nada
});

test('número que passou pode ser marcado depois, mas o prêmio já pode ter ido', () => {
  let rodada = novaRodada([1, 1], 10);
  rodada.cartelas[1] = rodada.cartelas[0]; // as duas pessoas com a mesma cartela
  rodada = comecarPor(rodada, rodada.cartelas[0][0]);
  const esquecido = rodada.bolas[1];
  for (let bola = 1; bola <= 5; bola++) {
    rodada = tirarBola(rodada);
    rodada = marcarTudo(marcarTudo(rodada, 0), 1, [esquecido]);
  }
  assert.deepEqual(rodada.quina.ganhadores.map((g) => g.quem), [0]); // a primeira linha
  rodada = marcarNumeros(rodada, 1, [[0, esquecido]]); // ainda na mesma bola: divide
  assert.deepEqual(rodada.quina.ganhadores.map((g) => g.quem), [0, 1]);
  while (rodada.saiu < 24) rodada = marcarTudo(marcarTudo(tirarBola(rodada), 0), 1, [rodada.bolas[20]]);
  assert.deepEqual(rodada.bingo.ganhadores.map((g) => g.quem), [0]);
  assert.equal(rodada.fase, 'jogando'); // a rodada só fecha na próxima bola
  rodada = tirarBola(rodada);
  assert.equal(rodada.fase, 'fim');
  assert.equal(rodada.saiu, 24);
  assert.throws(() => marcarNumeros(rodada, 1, [[0, rodada.bolas[20]]]), /acabou/);
  assert.equal(bronhaDe({ ...rodada, sairam: bolasQueSairam(rodada) }, 1, rodada.cartelas[1]), 'bingo');
  assert.equal(bronhaDe({ ...rodada, sairam: bolasQueSairam(rodada) }, 0, rodada.cartelas[0]), null);
});

test('quem completa na mesma bola divide o prêmio', () => {
  let rodada = novaRodada([1, 1, 1], 10);
  rodada.cartelas[1] = rodada.cartelas[0];
  rodada = comecarPor(rodada, rodada.cartelas[0][0]);
  while (rodada.fase !== 'fim') {
    rodada = tirarBola(rodada, [], () => 1);
    if (rodada.fase !== 'fim') rodada = marcarTudo(marcarTudo(rodada, 0), 1);
  }
  assert.equal(rodada.saiu, 24);
  assert.deepEqual(rodada.bingo.ganhadores.map((g) => g.quem), [0, 1]);
  assert.equal(rodada.bingo.premio, 10.5);
  assert.throws(() => tirarBola(rodada), /acabou/);
});

test('se ninguém marcar, a rodada acaba depois da última bola e o dinheiro volta', () => {
  let rodada = novaRodada([1, 3], 50);
  for (let passo = 0; passo < 76; passo++) rodada = tirarBola(rodada);
  assert.equal(rodada.fase, 'fim');
  assert.equal(rodada.bingo, null);
  assert.deepEqual([premioDe(rodada, 0), premioDe(rodada, 1)], [50, 150]);
});

test('o robô às vezes bobeia, e marca na bola seguinte', () => {
  let rodada = novaRodada([1, 1], 10);
  const primeiro = rodada.cartelas[1][0][0];
  rodada = { ...rodada, bolas: [primeiro, ...rodada.bolas.filter((bola) => bola !== primeiro)] };
  rodada = tirarBola(rodada, [1], () => 0);
  assert.deepEqual(rodada.marcas[1], [[]]);
  rodada = tirarBola(rodada, [1], () => 0);
  assert.deepEqual(rodada.marcas[1], [[primeiro]]);
});
