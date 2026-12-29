// Regras do truco paulista, um contra um ou em duplas.
// O time é o resto da divisão por 2: em duplas, 0 e 2 jogam contra 1 e 3.
// Com duas pessoas, o número do time é igual ao número do jogador.
import { criarBaralho } from './baralho.js';
import { embaralhar, sortearSeguro } from './sorteio.js';

/** Da mais fraca para a mais forte. O truco não usa 8, 9 e 10. */
export const ORDEM = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];

/** Desempate entre manilhas: ouros é a mais fraca e paus (o zap) é a mais forte. */
const NAIPES_DAS_MANILHAS = ['ouros', 'espadas', 'copas', 'paus'];

export const PONTOS_PARA_VENCER = 12;
const PROXIMO_VALOR = { 1: 3, 3: 6, 6: 9, 9: 12 };
export const NOME_DO_PEDIDO = { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' };

export const timeDe = (jogador) => jogador % 2;

/** A manilha é a carta seguinte à vira. Depois do 3, volta para o 4. */
export function valorDaManilha(vira) {
  return ORDEM[(ORDEM.indexOf(vira.valor) + 1) % ORDEM.length];
}

export function forcaDaCarta(carta, manilha) {
  if (carta.valor === manilha) return 100 + NAIPES_DAS_MANILHAS.indexOf(carta.naipe);
  return ORDEM.indexOf(carta.valor);
}

/** Posição da carta mais forte de um time na mesa. Devolve -1 se o time ainda não jogou. */
export function melhorDoTime(cartas, time, manilha) {
  let melhor = -1;
  cartas.forEach((carta, i) => {
    if (!carta || timeDe(i) !== time) return;
    if (melhor === -1 || forcaDaCarta(carta, manilha) > forcaDaCarta(cartas[melhor], manilha)) melhor = i;
  });
  return melhor;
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

export function novoJogo(sortear = sortearSeguro, jogadores = 2) {
  return novaMao({ jogadores, placar: [0, 0], comeca: jogadores - 1, vencedor: null, mao: null }, sortear);
}

/** Embaralha, dá três cartas para cada um e vira a carta que define a manilha. */
export function novaMao(jogo, sortear = sortearSeguro) {
  const cartas = embaralhar(criarBaralho(ORDEM), sortear);
  const total = jogo.jogadores ?? 2;
  const comeca = (jogo.comeca + 1) % total; // cada mão começa com uma pessoa diferente
  const [onze0, onze1] = jogo.placar.map((pontos) => pontos === PONTOS_PARA_VENCER - 1);
  const maoDeFerro = onze0 && onze1;
  const maoDeOnze = !maoDeFerro && (onze0 || onze1);
  const vira = cartas[total * 3];

  return {
    ...jogo,
    jogadores: total,
    comeca,
    mao: {
      cartas: Array.from({ length: total }, (_, i) => cartas.slice(i * 3, i * 3 + 3)),
      vira,
      manilha: valorDaManilha(vira),
      valor: 1,
      vez: comeca,
      mesa: Array(total).fill(null), // a carta de cada jogador
      vazas: [], // [{ cartas, vencedor }], em que vencedor é um time ou 'empate'
      pedido: null, // { de, valor } enquanto o time "de" espera resposta
      ultimoPedido: null, // o time que fez o último pedido aceito não pode pedir de novo
      maoDeFerro,
      esperandoOnze: maoDeOnze ? (onze0 ? 0 : 1) : null, // time que decide se joga a mão de 11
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
  const proximo = (jogador + 1) % jogo.jogadores;
  if (!mao.mesa[proximo]) {
    mao.vez = proximo;
    return jogo;
  }

  // Todos jogaram: fecha a vaza comparando a melhor carta de cada time.
  const melhores = [0, 1].map((time) => melhorDoTime(mao.mesa, time, mao.manilha));
  const vencedor = vencedorDaVaza(mao.mesa[melhores[0]], mao.mesa[melhores[1]], mao.manilha);
  mao.vazas.push({ cartas: mao.mesa, vencedor });
  mao.mesa = Array(jogo.jogadores).fill(null);
  // Quem ganha começa a próxima. Se empatar, começa quem abriu a vaza.
  mao.vez = vencedor === 'empate' ? proximo : melhores[vencedor];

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
    && mao.ultimoPedido !== timeDe(jogador) && mao.valor in PROXIMO_VALOR;
}

export function proximoPedido(valor) {
  return PROXIMO_VALOR[valor] ?? null;
}

export function pedirAumento(jogoAtual, jogador) {
  if (!podePedir(jogoAtual, jogador)) throw new Error('Você não pode pedir agora.');
  const jogo = structuredClone(jogoAtual);
  jogo.mao.pedido = { de: timeDe(jogador), valor: PROXIMO_VALOR[jogo.mao.valor] };
  return jogo;
}

/** resposta = 'aceitar' | 'correr' | 'aumentar' */
export function responderPedido(jogoAtual, jogador, resposta) {
  const jogo = structuredClone(jogoAtual);
  const { mao } = jogo;
  const { pedido } = mao;
  if (!pedido || pedido.de === timeDe(jogador)) throw new Error('Não há pedido para responder.');

  // Quem corre entrega o valor que a mão tinha antes do pedido.
  if (resposta === 'correr') return encerrarMao(jogo, pedido.de, mao.valor, 'correu');

  if (resposta === 'aumentar' && !(pedido.valor in PROXIMO_VALOR)) throw new Error('Doze é o máximo.');
  mao.valor = pedido.valor;
  mao.ultimoPedido = pedido.de;
  mao.pedido = resposta === 'aumentar' ? { de: timeDe(jogador), valor: PROXIMO_VALOR[pedido.valor] } : null;
  return jogo;
}

/** Mão de 11: quem tem 11 pontos vê as cartas e escolhe jogar valendo 3 ou correr e dar 1 ponto. */
export function decidirMaoDeOnze(jogoAtual, jogador, vaiJogar) {
  const jogo = structuredClone(jogoAtual);
  if (jogo.mao.esperandoOnze !== timeDe(jogador)) throw new Error('Não é a sua decisão.');
  jogo.mao.esperandoOnze = null;
  if (!vaiJogar) return encerrarMao(jogo, 1 - timeDe(jogador), 1, 'correu');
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
