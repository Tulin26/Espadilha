// Regras do Bingo: 75 bolas e cartelas de 25 casas, com o meio livre.
// As cartelas de todos formam o bolo. A primeira linha completa (quina) leva 30% dele, e a primeira cartela cheia leva 70%.
// Ninguém marca pela pessoa: só vale o número que ela marcou na cartela. Quem deixa passar "come bronha" e pode perder o prêmio.
// Quem completa enquanto a mesma bola está na mesa divide o prêmio.
import { embaralhar, sortearSeguro } from './sorteio.js';

export const LETRAS = 'BINGO';
export const MAXIMO_DE_CARTELAS = 3;
export const PARTE_DA_QUINA = 0.3;
export const TOTAL = 75;
const BOBEIRA_DO_ROBO = 0.08; // chance de um robô só ver o número na bola seguinte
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
    marcas: quantidades.map((quantas) => Array.from({ length: quantas }, () => [])), // os números marcados em cada cartela
    bolo: quantidades.reduce((soma, quantas) => soma + quantas, 0) * preco,
    quina: null, // { bola, ganhadores: [{ quem, cartela, linha }], premio } para cada cartela ganhadora
    bingo: null,
  };
}

export const bolasQueSairam = ({ bolas, saiu }) => bolas.slice(0, saiu);

/** Quantos números faltam marcar para a cartela encher. */
export const faltamNaCartela = (cartela, marcados) => cartela.filter((numero) => numero !== 0 && !marcados.includes(numero)).length;

const linhaCompleta = (cartela, marcados) => LINHAS.find((linha) => linha.every((casa) => cartela[casa] === 0 || marcados.includes(cartela[casa]))) ?? null;
const cartelaCheia = (cartela, marcados) => (faltamNaCartela(cartela, marcados) === 0 ? cartela.map((_, casa) => casa) : null);

/** Vê quem completou com a bola que está na mesa. Um prêmio que já saiu em outra bola não muda mais. */
function conferir(rodada) {
  const bola = rodada.bolas[rodada.saiu - 1];
  const premiar = (premio, completou, parte) => {
    if (premio && premio.bola !== bola) return premio;
    const ganhadores = rodada.cartelas.flatMap((lista, quem) => lista.flatMap((cartela, i) => {
      const linha = completou(cartela, rodada.marcas[quem][i]);
      return linha ? [{ quem, cartela: i, linha }] : [];
    }));
    return ganhadores.length === 0 ? null : { bola, ganhadores, premio: Math.floor((rodada.bolo * parte * 100) / ganhadores.length + 1e-6) / 100 };
  };
  return { ...rodada, quina: premiar(rodada.quina, linhaCompleta, PARTE_DA_QUINA), bingo: premiar(rodada.bingo, cartelaCheia, 1 - PARTE_DA_QUINA) };
}

/** A pessoa marca números que já saíram. "pedidos" é uma lista de [cartela, número]. */
export function marcarNumeros(rodada, quem, pedidos) {
  if (rodada.fase === 'fim') throw new Error('O bingo já acabou.');
  if (!Array.isArray(pedidos) || pedidos.length === 0 || pedidos.length > TOTAL * MAXIMO_DE_CARTELAS) throw new Error('Jogada inválida.');
  const sairam = bolasQueSairam(rodada);
  const minhas = rodada.marcas[quem].map((marcados) => new Set(marcados));
  for (const pedido of pedidos) {
    const [cartela, numero] = Array.isArray(pedido) ? pedido : [];
    if (!Number.isInteger(cartela) || !Number.isInteger(numero) || numero < 1 || !rodada.cartelas[quem][cartela]?.includes(numero)) throw new Error('Jogada inválida.');
    if (!sairam.includes(numero)) throw new Error('Este número ainda não saiu.');
    minhas[cartela].add(numero);
  }
  return conferir({ ...rodada, marcas: rodada.marcas.map((lista, i) => (i === quem ? minhas.map((marcados) => [...marcados]) : lista)) });
}

/** Tira a próxima bola, e os robôs marcam as cartelas deles. Se o bingo saiu na bola anterior, a rodada acaba. */
export function tirarBola(rodada, robos = [], sortear = sortearSeguro) {
  if (rodada.fase === 'fim') throw new Error('O bingo já acabou.');
  if (rodada.bingo) return { ...rodada, fase: 'fim' };
  const acabaram = rodada.saiu === TOTAL;
  const nova = { ...rodada, saiu: acabaram ? TOTAL : rodada.saiu + 1 };
  const sairam = bolasQueSairam(nova);
  const marcar = (cartela) => {
    const bobeou = !acabaram && sortear() < BOBEIRA_DO_ROBO;
    return cartela.filter((numero) => (bobeou ? sairam.slice(0, -1) : sairam).includes(numero));
  };
  nova.marcas = rodada.marcas.map((lista, quem) => (robos.includes(quem) ? rodada.cartelas[quem].map(marcar) : lista));
  return { ...conferir(nova), fase: acabaram ? 'fim' : 'jogando' };
}

/** Quanto um jogador recebeu, somando quina e bingo. O prêmio que ninguém marcou volta dividido pelas cartelas. */
export function premioDe({ fase, quina, bingo, bolo, cartelas }, quem) {
  const de = (premio) => (premio ? premio.ganhadores.filter((g) => g.quem === quem).length * premio.premio : 0);
  const sobrou = fase === 'fim' ? (quina ? 0 : PARTE_DA_QUINA) + (bingo ? 0 : 1 - PARTE_DA_QUINA) : 0;
  const devolvido = Math.floor((bolo * sobrou * 100 * cartelas[quem].length) / cartelas.flat().length + 1e-6) / 100;
  return Math.round((de(quina) + de(bingo) + devolvido) * 100) / 100;
}

/**
 * O prêmio que a pessoa deixou passar: a cartela dela já completava com as bolas que tinham saído, e ela não marcou a tempo.
 * Devolve 'bingo', 'quina' ou null.
 */
export function bronhaDe({ sairam, quina, bingo }, quem, minhas) {
  const perdeu = (premio, completou) => {
    if (!premio || premio.ganhadores.some((g) => g.quem === quem)) return false;
    const ateAli = sairam.slice(0, sairam.indexOf(premio.bola) + 1);
    return minhas.some((cartela) => completou(cartela, ateAli));
  };
  if (perdeu(bingo, cartelaCheia)) return 'bingo';
  return perdeu(quina, linhaCompleta) ? 'quina' : null;
}

// O que o locutor canta junto com alguns números.
export const APELIDOS = {
  1: 'começou o jogo', 5: 'mão cheia', 7: 'conta de mentiroso', 10: 'camisa dez', 11: 'um atrás do outro', 12: 'uma dúzia', 13: 'número da sorte',
  15: 'festa de debutante', 18: 'maior de idade', 22: 'dois patinhos na lagoa', 25: 'é Natal', 31: 'fim de ano', 33: 'idade de Cristo',
  40: 'quarentão', 44: 'quá-quá', 45: 'fim do primeiro tempo', 50: 'meio século', 55: 'dois cinquinhos', 60: 'um minuto', 66: 'dois chifrinhos', 75: 'a última da cartela',
};
