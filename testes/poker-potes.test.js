// Confere o pagamento do poker com uma conta feita de outro jeito: ficha por ficha.
// Se as duas contas discordarem em qualquer mão, há erro no pagamento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { avaliarMao, compararMaos } from '../js/regras/poker-maos.js';
import { abandonar, acoesPossiveis, agir, iniciarMao } from '../js/regras/poker.js';

/**
 * Cada "camada" é uma ficha de cada pessoa que chegou até ali. Quem não desistiu e chegou na camada disputa essas fichas.
 * Se todos que chegaram lá desistiram, a camada vai para quem ganhou a de baixo.
 */
function contaFichaPorFicha(jogadores, mesa) {
  const ganhos = jogadores.map(() => 0);
  const maos = jogadores.map((j) => (j.desistiu || mesa.length < 5 ? null : avaliarMao([...j.cartas, ...mesa])));
  let vencedores = jogadores.flatMap((j, i) => (j.desistiu ? [] : [i])); // sobrou só um, mesmo sem ter posto fichas
  for (let camada = 1; jogadores.some((j) => j.total >= camada); camada++) {
    const fichas = jogadores.filter((j) => j.total >= camada).length;
    const disputam = jogadores.flatMap((j, i) => (!j.desistiu && j.total >= camada ? [i] : []));
    if (disputam.length > 0) {
      vencedores = disputam.length === 1 ? disputam : disputam.filter((i) => disputam.every((k) => compararMaos(maos[i], maos[k]) >= 0));
    }
    for (const i of vencedores) ganhos[i] += fichas / vencedores.length;
  }
  return ganhos;
}

/** Joga uma mão com jogadas sorteadas. "saidas" é a chance de alguém largar a mesa fora da vez. */
function maoSorteada(n, saidas) {
  const pessoas = 2 + (n % 5);
  const pilhas = Array.from({ length: pessoas }, () => 20 + Math.floor(Math.random() * (n % 3 ? 300 : 40)));
  const botao = n % pessoas;
  let estado = iniciarMao({ jogadores: pilhas.map((pilha, i) => ({ nome: `J${i}`, pilha })), botao, blind: 20 });
  while (estado.vez !== null) {
    if (Math.random() < saidas) {
      estado = abandonar(estado, Math.floor(Math.random() * pessoas));
      continue;
    }
    const opcoes = acoesPossiveis(estado);
    const sorte = Math.random();
    let acao = { tipo: opcoes.podePassar ? 'passar' : 'pagar' };
    if (sorte < 0.12) acao = { tipo: 'desistir' };
    else if (sorte < 0.45 && opcoes.podeAumentar) {
      const valor = sorte < 0.25 ? opcoes.aumentoMaximo : opcoes.aumentoMinimo + Math.floor(Math.random() * (opcoes.aumentoMaximo - opcoes.aumentoMinimo + 1));
      acao = { tipo: 'aumentar', valor };
    }
    estado = agir(estado, acao);
  }
  return { estado, pilhas };
}

for (const [nome, saidas] of [['sem ninguém sair', 0], ['com gente largando a mesa', 0.08]]) {
  test(`3.000 mãos ${nome}: o pagamento bate com a conta ficha por ficha`, () => {
    for (let n = 0; n < 3000; n++) {
      const { estado, pilhas } = maoSorteada(n, saidas);
      const { jogadores, resultado } = estado;
      const soma = (lista) => lista.reduce((a, b) => a + b, 0);
      const pote = soma(jogadores.map((j) => j.total));

      assert.equal(soma(resultado.ganhos), pote, 'o pote inteiro foi pago');
      assert.equal(soma(jogadores.map((j) => j.pilha)), soma(pilhas), 'nenhuma ficha sumiu nem apareceu');
      jogadores.forEach((j, i) => assert.equal(j.pilha, pilhas[i] - j.total + resultado.ganhos[i], 'a pilha é o que tinha, menos o que pôs, mais o que ganhou'));
      const esperado = contaFichaPorFicha(jogadores, estado.mesa);
      const divisoes = resultado.potes.length; // cada pote dividido pode deixar no máximo uma ficha a mais para alguém
      resultado.ganhos.forEach((ganho, i) => assert.ok(Math.abs(ganho - esperado[i]) <= divisoes, `J${i} recebeu ${ganho}, esperado ${esperado[i]}`));
      assert.equal(soma(resultado.potes.map((p) => p.valor)), pote, 'os potes somam o total');
    }
  });
}

const NAIPE = { o: 'ouros', e: 'espadas', c: 'copas', p: 'paus' };
const c = (texto) => texto.split(' ').map((t) => ({ valor: t.slice(0, -1), naipe: NAIPE[t.at(-1)] }));
const mesaCom = (...pilhas) => pilhas.map((pilha, i) => ({ nome: `J${i}`, pilha }));

test('quem sai recebe de volta o que ninguém pagou, e o resto fica no pote', () => {
  // J0 entra com tudo (100). J1 e J2 põem 300 cada. No flop, J1 aposta mais 100 e larga a mesa.
  const baralho = c('Ae Ac 2e 3c 4o 5p Ko Kp 9e 8c 7o');
  let estado = iniciarMao({ jogadores: mesaCom(100, 1000, 1000), botao: 0, blind: 20, baralho });
  estado = agir(estado, { tipo: 'aumentar', valor: 100 });
  estado = agir(estado, { tipo: 'aumentar', valor: 300 });
  estado = agir(estado, { tipo: 'pagar' }); // flop
  estado = agir(estado, { tipo: 'aumentar', valor: 100 });
  estado = abandonar(estado, 1);
  // J2 não precisa pagar a aposta de quem saiu, e a mão vai até o fim: J0 ganha 300, e J2 leva os 400 do pote paralelo.
  assert.equal(estado.fase, 'fim');
  assert.deepEqual(estado.jogadores.map((j) => j.pilha), [300, 700, 1100]);
});

test('se todos os que apostaram mais saem, quem sobrou leva tudo', () => {
  let estado = iniciarMao({ jogadores: mesaCom(100, 1000, 1000, 1000), botao: 0, blind: 20 });
  estado = agir(estado, { tipo: 'aumentar', valor: 300 }); // J3
  estado = agir(estado, { tipo: 'pagar' }); // J0, com tudo
  estado = agir(estado, { tipo: 'pagar' }); // J1
  estado = abandonar(estado, 3); // J2 ainda não falou
  estado = agir(estado, { tipo: 'desistir' }); // J2
  assert.equal(estado.fase, 'fim'); // J1 não tem mais contra quem apostar
  assert.equal(estado.jogadores.reduce((soma, j) => soma + j.pilha, 0), 3100);
  assert.equal(estado.resultado.ganhos[0] + estado.resultado.ganhos[1], 100 + 300 + 20 + 300);
});

test('quando sobra só um com fichas, ele não precisa mais falar', () => {
  let estado = iniciarMao({ jogadores: mesaCom(100, 1000, 1000), botao: 0, blind: 20 });
  estado = agir(estado, { tipo: 'aumentar', valor: 100 });
  estado = agir(estado, { tipo: 'pagar' });
  estado = agir(estado, { tipo: 'pagar' }); // flop: a vez é de J1
  assert.equal(estado.vez, 1);
  estado = abandonar(estado, 2);
  assert.equal(estado.fase, 'fim'); // as cartas que faltavam são abertas direto
  assert.equal(estado.mesa.length, 5);
});

test('no empate, a ficha que sobra vai para quem fala primeiro depois do botão', () => {
  // A mesa é a melhor mão de todos: J0 e J1 dividem 45 (20 de cada um e 5 de J2, que desistiu).
  const baralho = c('2e 3c 2o 3p 2c 3e Ao Ko Qo Jo 10o');
  let estado = iniciarMao({ jogadores: mesaCom(20, 20, 500), botao: 1, blind: 10, baralho });
  // Botão J1: J2 paga 5 e J0 paga 10.
  estado = agir(estado, { tipo: 'aumentar', valor: 20 }); // J1
  estado = agir(estado, { tipo: 'desistir' }); // J2
  estado = agir(estado, { tipo: 'pagar' }); // J0
  assert.equal(estado.fase, 'fim');
  assert.deepEqual(estado.resultado.ganhos, [23, 22, 0]);
  assert.deepEqual(estado.resultado.potes, [{ valor: 45, vencedores: [0, 1] }]);

  const outro = c('2e 3c 2o 3p 2c 3e Ao Ko Qo Jo 10o');
  let virado = iniciarMao({ jogadores: mesaCom(500, 20, 20), botao: 2, blind: 10, baralho: outro });
  virado = agir(virado, { tipo: 'aumentar', valor: 20 }); // J2, no botão
  virado = agir(virado, { tipo: 'desistir' }); // J0
  virado = agir(virado, { tipo: 'pagar' }); // J1
  assert.deepEqual(virado.resultado.ganhos, [0, 23, 22]);
});
