import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { atender } from '../supabase/functions/espadilha-mesa/atender.js';
import { iniciarRodada, jogarNaMesa } from '../js/regras/blackjack-mesa.js';
import { TEMPOS, andar, criarMesa, entrar, jogar, marcarPronto, sair, tirarSumidos, trocarDeLugar, visaoDe } from '../js/regras/mesa.js';
import { iniciarMao } from '../js/regras/poker.js';
import { jogarCarta, novaMao, pedirAumento, responderPedido } from '../js/regras/truco.js';

const carta = (valor, naipe = 'ouros') => ({ valor, naipe });

/** Mesa de teste com carteiras de mentira. Confere cada cobrança como o banco faria. */
function montar(opcoes, nomes = ['ana', 'bia']) {
  const mesa = criarMesa({ robos: true, publica: true, ...opcoes });
  const carteira = Object.fromEntries(nomes.map((nome) => [nome, 1000]));
  const apostas = new Map();
  const ctx = { agora: 1000, saldos: { ...carteira }, movimentos: new Map(), novoId: randomUUID };
  const salvar = () => {
    for (const m of ctx.movimentos.values()) {
      const antiga = apostas.get(m.aposta) ?? { apostado: 0, fechada: false };
      assert.equal(antiga.fechada, false, 'aposta fechada não pode mudar');
      carteira[m.user_id] -= m.apostado - antiga.apostado;
      if (m.retorno !== null) carteira[m.user_id] += m.retorno;
      apostas.set(m.aposta, { apostado: m.apostado, fechada: m.retorno !== null, retorno: m.retorno });
      assert.ok(carteira[m.user_id] >= 0, 'saldo negativo');
    }
    ctx.movimentos.clear();
    assert.deepEqual(ctx.saldos, carteira);
  };
  for (const nome of nomes) entrar(mesa, { id: nome, nome });
  return { mesa, ctx, carteira, apostas, salvar };
}

/** Jogada qualquer, mas válida, feita só com o que a pessoa enxerga. */
function jogadaQualquer(v, saldo = Infinity) {
  const sorte = Math.random();
  const p = v.partida;
  if (v.jogo === 'poker') {
    if (sorte < 0.1) return { tipo: 'desistir' };
    if (sorte < 0.35 && p.opcoes.podeAumentar) return { tipo: 'aumentar', valor: sorte < 0.15 ? p.opcoes.aumentoMaximo : p.opcoes.aumentoMinimo };
    return { tipo: p.opcoes.podePassar ? 'passar' : 'pagar' };
  }
  if (v.jogo === 'blackjack') return { tipo: sorte < 0.2 && p.podeDobrar && saldo >= v.aposta ? 'dobrar' : sorte < 0.6 ? 'pedir' : 'parar' };
  if (v.jogo === 'domino') {
    const servem = p.lados.flatMap((lados, indice) => lados.map((lado) => ({ tipo: 'pedra', indice, lado })));
    return servem[Math.floor(Math.random() * servem.length)];
  }
  if (p.esperandoOnze !== null) return { tipo: 'onze', joga: sorte < 0.7 };
  if (p.pedido) return { tipo: 'responder', resposta: sorte < 0.2 && p.seguinte ? 'aumentar' : sorte < 0.7 ? 'aceitar' : 'correr' };
  return p.podePedir && sorte < 0.15 ? { tipo: 'pedir' } : { tipo: 'carta', indice: 0 };
}

for (const [jogo, lugares, aposta, robos] of [
  ['poker', 6, 20, true], ['poker', 2, 10, false], ['blackjack', 5, 50, true], ['blackjack', 2, 10, false], ['truco', 4, 50, true], ['truco', 2, 50, false],
  ['domino', 4, 50, true], ['domino', 2, 50, false], ['bingo', 4, 10, true], ['bingo', 6, 50, false],
]) {
  test(`${jogo} com ${lugares} lugares${robos ? ' e robôs' : ''}: as fichas sempre batem`, () => {
    const { mesa, ctx, carteira, apostas, salvar } = montar({ jogo, lugares, aposta, robos });
    let partidas = 0;
    for (let passo = 0; passo < 6000 && partidas < 25; passo++) {
      const antes = mesa.fase;
      if (mesa.fase === 'espera') {
        for (const nome of ['ana', 'bia']) {
          if (carteira[nome] < aposta) { carteira[nome] = 1000; ctx.saldos[nome] = 1000; }
          if (mesa.fase === 'espera' && !mesa.pessoas.find((p) => p.id === nome).pronto) marcarPronto(mesa, ctx, nome, true);
        }
      }
      const daVez = ['ana', 'bia'].find((nome) => visaoDe(mesa, nome).partida?.minhaVez);
      if (daVez) jogar(mesa, ctx, daVez, jogadaQualquer(visaoDe(mesa, daVez), ctx.saldos[daVez]));
      else { ctx.agora = mesa.prazo ?? ctx.agora; andar(mesa, ctx); }
      salvar();
      if (antes === 'jogando' && mesa.fase === 'espera') {
        partidas++;
        assert.ok([...apostas.values()].every((a) => a.fechada), 'toda aposta foi encerrada');
        if (jogo === 'poker') {
          const { jogadores, resultado } = mesa.partida.estado;
          assert.equal(jogadores.reduce((s, j) => s + j.total, 0), resultado.ganhos.reduce((s, g) => s + g, 0));
        }
      }
    }
    assert.ok(partidas >= (['truco', 'domino'].includes(jogo) ? 5 : 25), `só ${partidas} partidas terminaram`);
  });
}

test('ninguém recebe o baralho nem as cartas escondidas dos outros', () => {
  for (const jogo of ['poker', 'truco', 'blackjack']) {
    const { mesa, ctx } = montar({ jogo, lugares: 4, aposta: jogo === 'poker' ? 20 : 50 });
    marcarPronto(mesa, ctx, 'ana', true);
    marcarPronto(mesa, ctx, 'bia', true);
    if (mesa.fase !== 'jogando') continue; // blackjack da banca logo de cara
    const visao = visaoDe(mesa, 'ana').partida;
    assert.ok(!JSON.stringify(visao).includes('baralho'));
    if (jogo === 'poker') assert.deepEqual(visao.jogadores.map((j) => j.cartas !== null), [true, false, false, false]);
    if (jogo === 'truco') assert.deepEqual(visao.cartas.map((c) => c.every(Boolean)), [true, false, false, false]);
    if (jogo === 'blackjack') assert.equal(visao.banca[1], null);
  }
});

test('truco em dupla: a melhor carta do time ganha a vaza e o parceiro pode responder', () => {
  let jogo = novaMao({ jogadores: 4, placar: [0, 0], comeca: 3, vencedor: null, mao: null });
  Object.assign(jogo.mao, { vira: carta('4'), manilha: '5', cartas: [[carta('4'), carta('6')], [carta('2'), carta('7')], [carta('3'), carta('Q')], [carta('7'), carta('J')]] });
  for (const jogador of [0, 1, 2, 3]) jogo = jogarCarta(jogo, jogador, 0);
  assert.equal(jogo.mao.vazas[0].vencedor, 0);
  assert.equal(jogo.mao.vez, 2, 'quem ganhou a vaza abre a próxima');
  const pedido = pedirAumento(jogo, 2);
  assert.throws(() => responderPedido(pedido, 0, 'aceitar'), /Não há pedido/);
  assert.equal(responderPedido(pedido, 1, 'aceitar').mao.valor, 3);
  assert.equal(responderPedido(pedido, 3, 'aceitar').mao.valor, 3);
});

test('truco em dupla: cartas iguais em times diferentes empatam', () => {
  let jogo = novaMao({ jogadores: 4, placar: [0, 0], comeca: 3, vencedor: null, mao: null });
  Object.assign(jogo.mao, { vira: carta('4'), manilha: '5', cartas: [[carta('3')], [carta('3', 'paus')], [carta('6')], [carta('7')]] });
  for (const jogador of [0, 1, 2, 3]) jogo = jogarCarta(jogo, jogador, 0);
  assert.equal(jogo.mao.vazas[0].vencedor, 'empate');
  assert.equal(jogo.mao.vez, 0, 'no empate, abre quem tinha aberto');
});

test('poker com duas pessoas: quem dá as cartas paga o blind menor e fala primeiro', () => {
  const mao = iniciarMao({ jogadores: [{ nome: 'a', pilha: 100 }, { nome: 'b', pilha: 100 }], botao: 0, blind: 10 });
  assert.deepEqual(mao.jogadores.map((j) => j.total), [5, 10]);
  assert.equal(mao.vez, 0);
});

test('blackjack com várias pessoas: cada uma joga na sua vez e a banca fica por último', () => {
  const baralho = ['10', '5', '10', '6', '9', '8', '7', 'K', '3'].map((v) => carta(v)); // mãos 15 e 16, banca 17
  let rodada = iniciarRodada(2, baralho);
  rodada = jogarNaMesa(rodada, 'pedir'); // 15 + 7 = 22
  assert.equal(rodada.vez, 1);
  rodada = jogarNaMesa(rodada, 'parar');
  assert.deepEqual(rodada.maos.map((m) => m.resultado), ['derrota', 'derrota']);
  assert.equal(rodada.banca.length, 2);
});

test('quem não joga no tempo passa a vez e, na segunda falta, sai da mesa', () => {
  const { mesa, ctx, salvar } = montar({ jogo: 'truco', lugares: 2, aposta: 50, robos: false });
  marcarPronto(mesa, ctx, 'ana', true);
  marcarPronto(mesa, ctx, 'bia', true);
  assert.equal(andar(mesa, ctx), false, 'antes do prazo nada acontece');
  for (let i = 0; i < 40 && mesa.pessoas.length === 2; i++) { ctx.agora = mesa.prazo; andar(mesa, ctx); salvar(); }
  assert.equal(mesa.pessoas.length, 1);
});

test('sair no meio perde a aposta, e o robô termina a partida', () => {
  const { mesa, ctx, carteira, apostas, salvar } = montar({ jogo: 'truco', lugares: 4, aposta: 50 });
  marcarPronto(mesa, ctx, 'ana', true);
  marcarPronto(mesa, ctx, 'bia', true);
  sair(mesa, ctx, 'ana');
  salvar();
  assert.equal(carteira.ana, 950);
  assert.equal([...apostas.values()].filter((a) => a.fechada).length, 1);
  assert.equal(mesa.partida.participantes[0].id, null);
  assert.equal(mesa.fase, 'jogando');
});

test('a mesa só começa com gente suficiente e respeita lugar ocupado, mesa cheia e saldo', () => {
  const { mesa, ctx } = montar({ jogo: 'truco', lugares: 4, aposta: 200, robos: false });
  marcarPronto(mesa, ctx, 'ana', true);
  marcarPronto(mesa, ctx, 'bia', true);
  assert.equal(mesa.fase, 'espera', 'sem robôs, a dupla precisa de quatro pessoas');
  assert.throws(() => trocarDeLugar(mesa, 'ana', 1), /ocupado/);
  trocarDeLugar(mesa, 'bia', 2);
  entrar(mesa, { id: 'caio', nome: 'caio' });
  entrar(mesa, { id: 'davi', nome: 'davi' });
  assert.throws(() => entrar(mesa, { id: 'eva', nome: 'eva' }), /cheia/);
  ctx.saldos.caio = 10;
  assert.throws(() => marcarPronto(mesa, ctx, 'caio', true), /fichas/);
});

test('com alguém ainda pensando, a mesa espera um tempo; se todos ficam prontos, começa na hora', () => {
  const { mesa, ctx } = montar({ jogo: 'poker', lugares: 4, aposta: 10 });
  marcarPronto(mesa, ctx, 'ana', true);
  assert.equal(mesa.fase, 'espera');
  assert.equal(mesa.prazo, ctx.agora + TEMPOS.espera);
  marcarPronto(mesa, ctx, 'bia', true);
  assert.equal(mesa.fase, 'jogando');
});

test('quem fechou a página sai da mesa parada', () => {
  const { mesa, ctx } = montar({ jogo: 'blackjack', lugares: 3, aposta: 10 });
  tirarSumidos(mesa, ctx, { ana: ctx.agora, bia: ctx.agora - TEMPOS.sumiu - 1 });
  assert.deepEqual(mesa.pessoas.map((p) => p.id), ['ana']);
});

test('jogada fora da vez ou inventada é recusada', () => {
  const { mesa, ctx } = montar({ jogo: 'truco', lugares: 2, aposta: 50, robos: false });
  marcarPronto(mesa, ctx, 'ana', true);
  marcarPronto(mesa, ctx, 'bia', true);
  assert.throws(() => jogar(mesa, ctx, 'bia', { tipo: 'carta', indice: 0 }), /vez/);
  assert.throws(() => jogar(mesa, ctx, 'eva', { tipo: 'carta', indice: 0 }), /vez/);
  for (const acao of [null, {}, { tipo: 'carta', indice: 'length' }, { tipo: 'carta', indice: 9 }, { tipo: 'responder', resposta: 'x' }]) {
    assert.throws(() => jogar(mesa, ctx, 'ana', acao), /inválida/);
  }
  assert.throws(() => criarMesa({ jogo: 'toString', lugares: 2, aposta: 10 }), /não tem mesa/);
  assert.throws(() => criarMesa({ jogo: 'poker', lugares: 99, aposta: 10 }), /lugares/);
});

test('atender: clique repetido vale uma vez e, se a mesa mudou, tenta de novo', async () => {
  let registro = null;
  let conflitos = 0;
  const banco = {
    lerMesa: async () => registro && structuredClone(registro),
    lerSaldos: async (ids) => Object.fromEntries(ids.map((id) => [id, 1000])),
    lerAbandonadas: async () => [],
    salvar: async (novo) => {
      if (conflitos-- > 0) return false;
      registro = { ...novo, versao: novo.versao + 1, vistos: {} };
      return true;
    },
  };
  const ana = { id: 'ana', nome: 'Ana' };
  await assert.rejects(atender(banco, ana, { acao: 'pronto', pronto: true }), /nenhuma mesa/);
  await atender(banco, ana, { acao: 'criar', jogo: 'truco', lugares: 2, aposta: 50, robos: true });
  assert.match(registro.codigo, /^[A-Z]{4}$/);
  conflitos = 2;
  const { visao } = await atender(banco, ana, { acao: 'pronto', pronto: true });
  assert.equal(visao.fase, 'jogando');
  const pedido = { acao: 'jogar', jogada: visao.jogada, jogar: { tipo: 'carta', indice: 0 } };
  await atender(banco, ana, pedido);
  const { visao: depois } = await atender(banco, ana, pedido);
  assert.equal(depois.partida.cartas[0].length, 2);
  assert.equal((await atender(banco, ana, { acao: 'sair' })).visao, null);
});

test('no poker só com gente, nenhuma ficha some nem aparece, mesmo com alguém largando a mesa', () => {
  const nomes = ['ana', 'bia', 'caio', 'davi'];
  for (let vez = 0; vez < 400; vez++) {
    const { mesa, ctx, carteira, salvar } = montar({ jogo: 'poker', lugares: 4, aposta: 20, robos: false }, nomes);
    for (const nome of nomes) marcarPronto(mesa, ctx, nome, true);
    while (mesa.fase === 'jogando') {
      if (Math.random() < 0.08 && mesa.pessoas.length > 1) sair(mesa, ctx, mesa.pessoas[Math.floor(Math.random() * mesa.pessoas.length)].id);
      else {
        const daVez = mesa.pessoas.find((pessoa) => visaoDe(mesa, pessoa.id).partida.minhaVez);
        jogar(mesa, ctx, daVez.id, jogadaQualquer(visaoDe(mesa, daVez.id)));
      }
      salvar();
    }
    assert.equal(nomes.reduce((soma, nome) => soma + carteira[nome], 0), 4000);
  }
});

test('quem aposta e larga a mesa antes de alguém pagar perde só o que os outros cobriram', () => {
  const { mesa, ctx, carteira, salvar } = montar({ jogo: 'poker', lugares: 3, aposta: 20, robos: false }, ['ana', 'bia', 'caio']);
  for (const nome of ['ana', 'bia', 'caio']) marcarPronto(mesa, ctx, nome, true);
  const daVez = mesa.pessoas.find((pessoa) => visaoDe(mesa, pessoa.id).partida.minhaVez).id;
  jogar(mesa, ctx, daVez, { tipo: 'aumentar', valor: 500 });
  sair(mesa, ctx, daVez);
  salvar();
  assert.equal(carteira[daVez], 980);
});

test('quem ganha o pote sem ter posto nada também recebe', () => {
  const nomes = ['ana', 'bia', 'caio'];
  const { mesa, ctx, carteira, salvar } = montar({ jogo: 'poker', lugares: 3, aposta: 20, robos: false }, nomes);
  for (const nome of nomes) marcarPronto(mesa, ctx, nome, true);
  const daVez = mesa.pessoas.find((pessoa) => visaoDe(mesa, pessoa.id).partida.minhaVez).id; // o botão, que não pôs blind
  for (const nome of nomes) if (nome !== daVez) sair(mesa, ctx, nome);
  salvar();
  assert.equal(mesa.fase, 'espera');
  assert.equal(carteira[daVez], 1030);
});

test('dominó: as pedras dos outros só aparecem no fim da rodada, e a mesa passa sozinha por quem não tem pedra', () => {
  const { mesa, ctx } = montar({ jogo: 'domino', lugares: 2, aposta: 10, robos: false });
  marcarPronto(mesa, ctx, 'ana', true);
  marcarPronto(mesa, ctx, 'bia', true);
  const dela = visaoDe(mesa, 'ana').partida;
  assert.ok(dela.maos[0].every(Boolean) && dela.maos[1].every((pedra) => pedra === null));
  const { rodada } = mesa.partida.estado;
  const vez = rodada.comecou;
  const nome = ['ana', 'bia'][vez];
  // Só a carroça de seis na mesa, e quem joga não tem nenhum seis nem monte para comprar.
  mesa.partida.estado = { ...mesa.partida.estado, rodada: { ...rodada, saida: null, monte: [], linha: [{ pedra: [6, 6], quem: 1 - vez }], maos: [0, 1].map((i) => (i === vez ? [[1, 2]] : [[6, 1], [0, 0]])) } };
  assert.equal(visaoDe(mesa, nome).partida.minhaVez, false);
  assert.throws(() => jogar(mesa, ctx, nome, { tipo: 'pedra', indice: 0, lado: 'direita' }), /sua vez/);
  ctx.agora = mesa.prazo;
  assert.ok(andar(mesa, ctx));
  assert.deepEqual(mesa.partida.fala, { quem: vez, texto: 'Passo!' });
  assert.equal(mesa.partida.estado.rodada.vez, 1 - vez);
  assert.throws(() => jogar(mesa, ctx, ['ana', 'bia'][1 - vez], { tipo: 'pedra', indice: 1, lado: 'direita' }), /não serve/);
  jogar(mesa, ctx, ['ana', 'bia'][1 - vez], { tipo: 'pedra', indice: 0, lado: 'direita' });
  assert.deepEqual(mesa.partida.estado.rodada.linha.at(-1).pedra, [6, 1]);
});

test('bingo: cada cartela tem preço, e ninguém vê as bolas que ainda vão sair nem as cartelas dos outros', () => {
  const { mesa, ctx, carteira, salvar } = montar({ jogo: 'bingo', lugares: 2, aposta: 100, robos: false });
  assert.throws(() => marcarPronto(mesa, ctx, 'ana', true, 4), /inválida/);
  assert.throws(() => marcarPronto(mesa, ctx, 'ana', true, '2'), /inválida/);
  marcarPronto(mesa, ctx, 'ana', true, 3);
  marcarPronto(mesa, ctx, 'bia', true);
  salvar();
  assert.deepEqual(carteira, { ana: 700, bia: 900 });
  const visao = visaoDe(mesa, 'ana');
  assert.equal(visao.partida.minhas.length, 3);
  assert.equal(visao.partida.bolo, 400);
  assert.deepEqual(visao.partida.sairam, []);
  assert.ok(!JSON.stringify(visao).includes('bolas'));
  assert.deepEqual(visao.partida.cartelas.map((c) => c.quantas), [3, 1]);
  assert.throws(() => jogar(mesa, ctx, 'ana', { tipo: 'bola' }), /inválida/);
  assert.throws(() => jogar(mesa, ctx, 'caio', { tipo: 'marcar', numeros: [[0, 1]] }), /sua vez/);
});

test('bingo: cada um marca a sua cartela, sem mexer no relógio das bolas', () => {
  const { mesa, ctx } = montar({ jogo: 'bingo', lugares: 2, aposta: 100, robos: false });
  marcarPronto(mesa, ctx, 'ana', true, 3);
  marcarPronto(mesa, ctx, 'bia', true);
  const vista = () => visaoDe(mesa, 'ana').partida;
  const naCartela = () => vista().minhas.findIndex((cartela) => cartela.includes(vista().sairam.at(-1)));
  do { ctx.agora = mesa.prazo; andar(mesa, ctx); } while (naCartela() === -1);
  const { prazo } = mesa;
  const numero = vista().sairam.at(-1);
  const cartela = naCartela();
  const antes = vista().cartelas[0].faltam;
  ctx.agora += 1000;
  jogar(mesa, ctx, 'ana', { tipo: 'marcar', numeros: [[cartela, numero]] });
  assert.equal(mesa.prazo, prazo);
  assert.deepEqual(vista().marcas[cartela], [numero]);
  assert.ok(vista().cartelas[0].faltam === antes - 1);
  assert.ok(!('marcas' in visaoDe(mesa, 'bia').partida.cartelas[0]));
  assert.deepEqual(visaoDe(mesa, 'bia').partida.marcas, [[]]);
  assert.equal(andar(mesa, ctx), false); // a próxima bola só sai no tempo dela
});
