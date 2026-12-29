// Regras do Blackjack contra a banca.
import { criarBaralho } from './baralho.js';
import { embaralhar, sortearSeguro } from './sorteio.js';

const QUANTIDADE_DE_BARALHOS = 6;

/** Quanto cada resultado devolve por ficha apostada (o blackjack paga 3 para 2). */
export const PAGAMENTOS = { blackjack: 2.5, vitoria: 2, empate: 1, derrota: 0 };

/**
 * Soma a mão. O ás vale 11, mas passa a valer 1 se a mão estourar.
 * "suave" quer dizer que ainda existe um ás valendo 11.
 */
export function somarMao(cartas) {
  let total = 0;
  let asesValendoOnze = 0;

  for (const { valor } of cartas) {
    if (valor === 'A') {
      total += 11;
      asesValendoOnze++;
    } else {
      total += ['J', 'Q', 'K'].includes(valor) ? 10 : Number(valor);
    }
  }
  while (total > 21 && asesValendoOnze > 0) {
    total -= 10;
    asesValendoOnze--;
  }
  return { total, suave: asesValendoOnze > 0 };
}

/** Blackjack é 21 com as duas primeiras cartas. */
export function ehBlackjack(cartas) {
  return cartas.length === 2 && somarMao(cartas).total === 21;
}

export function novoBaralho(sortear = sortearSeguro) {
  const cartas = Array.from({ length: QUANTIDADE_DE_BARALHOS }, () => criarBaralho()).flat();
  return embaralhar(cartas, sortear);
}

/** Dá duas cartas para cada lado. Se alguém já tiver blackjack, a rodada acaba na hora. */
export function novaRodada(baralho = novoBaralho()) {
  const [j1, b1, j2, b2, ...resto] = baralho;
  const rodada = { baralho: resto, jogador: [j1, j2], banca: [b1, b2], dobrou: false, fase: 'jogador', resultado: null };
  if (ehBlackjack(rodada.jogador) || ehBlackjack(rodada.banca)) return finalizar(rodada);
  return rodada;
}

export function pedir(rodada) {
  if (rodada.fase !== 'jogador') return rodada;
  const [carta, ...baralho] = rodada.baralho;
  const nova = { ...rodada, baralho, jogador: [...rodada.jogador, carta] };
  const { total } = somarMao(nova.jogador);
  if (total > 21) return finalizar(nova);
  if (total === 21) return parar(nova); // com 21 não há motivo para pedir mais
  return nova;
}

/** Vez da banca: ela compra até ter 17 ou mais. */
export function parar(rodada) {
  if (rodada.fase !== 'jogador') return rodada;
  const banca = [...rodada.banca];
  const baralho = [...rodada.baralho];
  while (somarMao(banca).total < 17) banca.push(baralho.shift());
  return finalizar({ ...rodada, banca, baralho });
}

export function podeDobrar(rodada) {
  return rodada.fase === 'jogador' && rodada.jogador.length === 2;
}

/** Dobra a aposta, recebe só mais uma carta e passa a vez. */
export function dobrar(rodada) {
  if (!podeDobrar(rodada)) return rodada;
  const nova = pedir({ ...rodada, dobrou: true });
  return nova.fase === 'fim' ? nova : parar(nova);
}

export function calcularResultado(jogador, banca) {
  const totalJogador = somarMao(jogador).total;
  const totalBanca = somarMao(banca).total;

  if (totalJogador > 21) return 'derrota';
  if (ehBlackjack(jogador)) return ehBlackjack(banca) ? 'empate' : 'blackjack';
  if (ehBlackjack(banca)) return 'derrota';
  if (totalBanca > 21 || totalJogador > totalBanca) return 'vitoria';
  return totalJogador === totalBanca ? 'empate' : 'derrota';
}

function finalizar(rodada) {
  return { ...rodada, fase: 'fim', resultado: calcularResultado(rodada.jogador, rodada.banca) };
}
