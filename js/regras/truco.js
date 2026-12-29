// Regras do truco paulista para duas pessoas (jogador 0 e jogador 1).
import { criarBaralho } from './baralho.js';
import { embaralhar, sortearSeguro } from './sorteio.js';

/** Da mais fraca para a mais forte. O truco não usa 8, 9 e 10. */
export const ORDEM = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];

/** Desempate entre manilhas: ouros é a mais fraca e paus (o zap) é a mais forte. */
const NAIPES_DAS_MANILHAS = ['ouros', 'espadas', 'copas', 'paus'];

export const PONTOS_PARA_VENCER = 12;
const PROXIMO_VALOR = { 1: 3, 3: 6, 6: 9, 9: 12 };
export const NOME_DO_PEDIDO = { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' };

/** A manilha é a carta seguinte à vira. Depois do 3, volta para o 4. */
export function valorDaManilha(vira) {
  return ORDEM[(ORDEM.indexOf(vira.valor) + 1) % ORDEM.length];
}

export function forcaDaCarta(carta, manilha) {
  if (carta.valor === manilha) return 100 + NAIPES_DAS_MANILHAS.indexOf(carta.naipe);
  return ORDEM.indexOf(carta.valor);
}

/** Quem ganha a vaza: 0, 1 ou 'empate'. */
export function vencedorDaVaza(carta0, carta1, manilha) {
  const diferenca = forcaDaCarta(carta0, manilha) - forcaDaCarta(carta1, manilha);
  if (diferenca === 0) return 'empate';
  return diferenca > 0 ? 0 : 1;
}

/**
 * Quem ganhou a mão, a partir dos resultados das vazas. Devolve null se ainda não acabou.
 * Quando há empate, vale quem ganhou a primeira vaza que não empatou.
 */
export function vencedorDaMao(resultados) {
  const [primeira, segunda, terceira] = resultados;
  if (segunda === undefined) return null;
  if (segunda === 'empate' && primeira !== 'empate') return primeira;
  if (segunda !== 'empate' && (primeira === 'empate' || primeira === segunda)) return segunda;
  if (terceira === undefined) return null;
  return terceira === 'empate' ? primeira : terceira; // três empates: ninguém pontua
}

export function novoJogo(sortear = sortearSeguro) {
  return novaMao({ placar: [0, 0], comeca: 1, vencedor: null, mao: null }, sortear);
}

/** Embaralha, dá três cartas para cada um e vira a carta que define a manilha. */
export function novaMao(jogo, sortear = sortearSeguro) {
  const cartas = embaralhar(criarBaralho(ORDEM), sortear);
  const comeca = 1 - jogo.comeca; // cada mão começa com uma pessoa diferente
  const [onze0, onze1] = jogo.placar.map((pontos) => pontos === PONTOS_PARA_VENCER - 1);
  const maoDeFerro = onze0 && onze1;
  const maoDeOnze = !maoDeFerro && (onze0 || onze1);
  const vira = cartas[6];

  return {
    ...jogo,
    comeca,
    mao: {
      cartas: [cartas.slice(0, 3), cartas.slice(3, 6)],
      vira,
      manilha: valorDaManilha(vira),
      valor: 1,
      vez: comeca,
      mesa: [null, null],
      vazas: [], // [{ cartas: [carta0, carta1], vencedor }]
      pedido: null, // { de, valor } enquanto alguém espera resposta
      ultimoPedido: null, // quem fez o último pedido aceito não pode pedir de novo
      maoDeFerro,
      esperandoOnze: maoDeOnze ? (onze0 ? 0 : 1) : null, // quem decide se joga a mão de 11
      fim: null, // { vencedor, pontos, motivo }
    },
  };
}

export function jogarCarta(jogoAtual, jogador, indice) {
  const jogo = structuredClone(jogoAtual);
  const { mao } = jogo;
  const livre = !mao.fim && !mao.pedido && mao.esperandoOnze === null;
  if (!livre || mao.vez !== jogador || !mao.cartas[jogador][indice]) throw new Error('Jogada inválida.');

  mao.mesa[jogador] = mao.cartas[jogador].splice(indice, 1)[0];
  const outro = 1 - jogador;
  if (!mao.mesa[outro]) {
    mao.vez = outro;
    return jogo;
  }

  // As duas cartas estão na mesa: fecha a vaza.
  const vencedor = vencedorDaVaza(mao.mesa[0], mao.mesa[1], mao.manilha);
  mao.vazas.push({ cartas: mao.mesa, vencedor });
  mao.mesa = [null, null];
  // Quem ganha começa a próxima. Se empatar, começa quem abriu a vaza.
  mao.vez = vencedor === 'empate' ? outro : vencedor;

  const ganhador = vencedorDaMao(mao.vazas.map((vaza) => vaza.vencedor));
  if (ganhador === 'empate') return encerrarMao(jogo, null, 0, 'empate');
  if (ganhador !== null) return encerrarMao(jogo, ganhador, mao.valor, 'vazas');
  return jogo;
}

/** Em mão de 11 ou de ferro ninguém pode trucar. */
export function podePedir(jogo, jogador) {
  const { mao, placar } = jogo;
  const alguemComOnze = placar.includes(PONTOS_PARA_VENCER - 1);
  return !mao.fim && !mao.pedido && !alguemComOnze && mao.vez === jogador
    && mao.ultimoPedido !== jogador && mao.valor in PROXIMO_VALOR;
}

export function proximoPedido(valor) {
  return PROXIMO_VALOR[valor] ?? null;
}

export function pedirAumento(jogoAtual, jogador) {
  if (!podePedir(jogoAtual, jogador)) throw new Error('Você não pode pedir agora.');
  const jogo = structuredClone(jogoAtual);
  jogo.mao.pedido = { de: jogador, valor: PROXIMO_VALOR[jogo.mao.valor] };
  return jogo;
}

/** resposta = 'aceitar' | 'correr' | 'aumentar' */
export function responderPedido(jogoAtual, jogador, resposta) {
  const jogo = structuredClone(jogoAtual);
  const { mao } = jogo;
  const { pedido } = mao;
  if (!pedido || pedido.de === jogador) throw new Error('Não há pedido para responder.');

  // Quem corre entrega o valor que a mão tinha antes do pedido.
  if (resposta === 'correr') return encerrarMao(jogo, pedido.de, mao.valor, 'correu');

  if (resposta === 'aumentar' && !(pedido.valor in PROXIMO_VALOR)) throw new Error('Doze é o máximo.');
  mao.valor = pedido.valor;
  mao.ultimoPedido = pedido.de;
  mao.pedido = resposta === 'aumentar' ? { de: jogador, valor: PROXIMO_VALOR[pedido.valor] } : null;
  return jogo;
}

/** Mão de 11: quem tem 11 pontos vê as cartas e escolhe jogar valendo 3 ou correr e dar 1 ponto. */
export function decidirMaoDeOnze(jogoAtual, jogador, vaiJogar) {
  const jogo = structuredClone(jogoAtual);
  if (jogo.mao.esperandoOnze !== jogador) throw new Error('Não é a sua decisão.');
  jogo.mao.esperandoOnze = null;
  if (!vaiJogar) return encerrarMao(jogo, 1 - jogador, 1, 'correu');
  jogo.mao.valor = 3;
  return jogo;
}

function encerrarMao(jogo, vencedor, pontos, motivo) {
  jogo.mao.pedido = null;
  jogo.mao.fim = { vencedor, pontos, motivo };
  if (vencedor !== null) {
    jogo.placar[vencedor] = Math.min(jogo.placar[vencedor] + pontos, PONTOS_PARA_VENCER);
    if (jogo.placar[vencedor] === PONTOS_PARA_VENCER) jogo.vencedor = vencedor;
  }
  return jogo;
}
