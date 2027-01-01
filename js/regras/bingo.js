// Regras do Bingo: 75 bolas e cartelas de 25 casas, com o meio livre.
// As cartelas de todos formam o bolo. A primeira linha completa (quina) leva 30% dele, e a primeira cartela cheia leva 70%.
// Não há escolha durante a rodada: cada bola marca sozinha em todas as cartelas.
import { embaralhar, sortearSeguro } from './sorteio.js';

export const LETRAS = 'BINGO';
export const MAXIMO_DE_CARTELAS = 3;
export const PARTE_DA_QUINA = 0.3;
const TOTAL = 75;
const POR_LETRA = TOTAL / LETRAS.length;
const MEIO = 12; // posição da casa livre

const casas = [0, 1, 2, 3, 4];
/** As 12 linhas que valem quina: cinco deitadas, cinco em pé e duas inclinadas. */
export const LINHAS = [
  ...casas.map((l) => casas.map((c) => l * 5 + c)),
  ...casas.map((c) => casas.map((l) => l * 5 + c)),
  casas.map((i) => i * 6),
  casas.map((i) => i * 4 + 4),
];

export const letraDaBola = (numero) => LETRAS[Math.floor((numero - 1) / POR_LETRA)];

/** Cartela em 25 casas, linha por linha. Cada coluna tem números da sua letra, e o meio é 0. */
export function criarCartela(sortear = sortearSeguro) {
  const colunas = casas.map((c) => embaralhar(Array.from({ length: POR_LETRA }, (_, i) => c * POR_LETRA + i + 1), sortear).slice(0, 5).sort((a, b) => a - b));
  return Array.from({ length: 25 }, (_, i) => (i === MEIO ? 0 : colunas[i % 5][Math.floor(i / 5)]));
}

/** "quantidades" diz quantas cartelas cada jogador comprou. */
export function novaRodada(quantidades, preco, sortear = sortearSeguro) {
  return {
    fase: 'jogando',
    bolas: embaralhar(Array.from({ length: TOTAL }, (_, i) => i + 1), sortear), // a ordem toda já sai sorteada
    saiu: 0,
    cartelas: quantidades.map((quantas) => Array.from({ length: quantas }, () => criarCartela(sortear))),
    bolo: quantidades.reduce((soma, quantas) => soma + quantas, 0) * preco,
    quina: null, // { bola, ganhadores: [{ quem, cartela, linha }], premio } para cada cartela ganhadora
    bingo: null,
  };
}

export const bolasQueSairam = ({ bolas, saiu }) => bolas.slice(0, saiu);

/** Quantas bolas faltam para a cartela encher. */
export const faltamNaCartela = (cartela, sairam) => cartela.filter((numero) => numero !== 0 && !sairam.includes(numero)).length;

/** Tira a próxima bola e confere todas as cartelas. Quem completa na mesma bola divide o prêmio. */
export function tirarBola(rodada) {
  if (rodada.fase === 'fim') throw new Error('O bingo já acabou.');
  const nova = { ...rodada, saiu: rodada.saiu + 1 };
  const sairam = bolasQueSairam(nova);
  const marcada = (numero) => numero === 0 || sairam.includes(numero);
  const conferir = (completou) => nova.cartelas.flatMap((lista, quem) => lista.flatMap((cartela, i) => {
    const linha = completou(cartela);
    return linha ? [{ quem, cartela: i, linha }] : [];
  }));
  const premiar = (ganhadores, parte) => (ganhadores.length === 0 ? null
    : { bola: sairam.at(-1), ganhadores, premio: Math.floor((rodada.bolo * parte * 100) / ganhadores.length + 1e-6) / 100 });

  nova.quina ??= premiar(conferir((cartela) => LINHAS.find((linha) => linha.every((casa) => marcada(cartela[casa])))), PARTE_DA_QUINA);
  nova.bingo = premiar(conferir((cartela) => (cartela.every(marcada) ? cartela.map((_, casa) => casa) : null)), 1 - PARTE_DA_QUINA);
  if (nova.bingo) nova.fase = 'fim';
  return nova;
}

/** Quanto um jogador recebeu até agora, somando quina e bingo. */
export function premioDe({ quina, bingo }, quem) {
  const de = (premio) => (premio ? premio.ganhadores.filter((g) => g.quem === quem).length * premio.premio : 0);
  return Math.round((de(quina) + de(bingo)) * 100) / 100;
}

// O que o locutor canta junto com alguns números.
export const APELIDOS = {
  1: 'começou o jogo', 5: 'mão cheia', 7: 'conta de mentiroso', 10: 'camisa dez', 11: 'um atrás do outro', 12: 'uma dúzia', 13: 'número da sorte',
  15: 'festa de debutante', 18: 'maior de idade', 22: 'dois patinhos na lagoa', 25: 'é Natal', 31: 'fim de ano', 33: 'idade de Cristo',
  40: 'quarentão', 44: 'quá-quá', 45: 'fim do primeiro tempo', 50: 'meio século', 55: 'dois cinquinhos', 60: 'um minuto', 66: 'dois chifrinhos', 75: 'a última da cartela',
};
