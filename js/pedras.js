// Desenho das pedras do dominó e da linha que elas formam na mesa.
import { ehCarroca } from './regras/domino.js';
import { criar } from './util.js';

const U = 40; // metade de uma pedra: ela tem 40 de largura e 80 de altura
const COR_DOS_PONTOS = ['', '#1580ad', '#c92c15', '#0d7a57', '#a35a00', '#7a2a9c', '#1b1e54'];
const [A, M, B] = [10, 20, 30];
const PONTOS = [[], [[M, M]], [[A, A], [B, B]], [[A, A], [M, M], [B, B]], [[A, A], [B, A], [A, B], [B, B]], [[A, A], [B, A], [M, M], [A, B], [B, B]], [[A, A], [B, A], [A, M], [B, M], [A, B], [B, B]]];

const metade = (numero, y) => PONTOS[numero].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy + y}" r="4.6" fill="${COR_DOS_PONTOS[numero]}"/>`).join('');
/** A pedra em pé, com o primeiro número em cima. */
export const PEDRA = ([a, b]) => `
  <rect x="1.5" y="3.5" width="37" height="76" rx="7" fill="#b9a071"/><rect x="1.5" y="1" width="37" height="76" rx="7" fill="#fffaf0"/>
  <path d="M7 40h26" stroke="#c9b283" stroke-width="2"/><circle cx="20" cy="40" r="3" fill="#dd9300"/>${metade(a, 0)}${metade(b, U - 2)}`;

export const nomeDaPedra = ([a, b]) => (a === b ? `Carroça de ${a}` : `${a} e ${b}`);

/** Pedra avulsa, para a mão. Sem números, mostra as costas. */
export function criarPedra(pedra, { tag = 'span', classe = '', ...atributos } = {}) {
  if (!pedra) return criar(tag, { classe: `pedra pedra-costas ${classe}`, ...atributos });
  return criar(tag, { classe: `pedra ${classe}`, role: tag === 'span' ? 'img' : null, 'aria-label': nomeDaPedra(pedra), html: `<svg viewBox="0 0 40 80" aria-hidden="true">${PEDRA(pedra)}</svg>`, ...atributos });
}

/**
 * Posição de cada pedra da linha. A primeira da rodada fica no meio. O lado direito segue para a direita, desce e volta,
 * e o esquerdo faz o contrário, subindo. Assim, nenhuma pedra sai do lugar quando outra entra.
 * As medidas estão em metades de pedra: "limite" é até onde a linha vai para cada lado antes de fazer a curva.
 * Devolve [{ x, y, giro }], com o centro de cada pedra.
 */
export function posicoesDaLinha(pedras, inicio, limite) {
  if (pedras.length === 0) return [];
  const meia = ehCarroca(pedras[inicio]) ? 0.5 : 1;
  const braco = (lista, sentido) => {
    let [x, y, lado, depoisDaCurva] = [meia * sentido, 0, sentido, false];
    return lista.map((pedra) => {
      const deitada = { giro: lado === sentido ? -90 : 90 };
      if (depoisDaCurva) { // logo abaixo (ou acima) da curva, até a carroça fica deitada
        depoisDaCurva = false;
        x += lado * 2;
        return { x: x - lado, y, ...deitada };
      }
      const largura = ehCarroca(pedra) ? 1 : 2;
      if (x * lado + largura > limite) { // não cabe mais: a pedra faz a curva
        const curva = { x: x + lado / 2, y: y + sentido / 2, giro: 0 };
        x += lado;
        y += 2 * sentido;
        lado = -lado;
        depoisDaCurva = true;
        return curva;
      }
      x += lado * largura;
      return { x: x - (lado * largura) / 2, y, ...(largura === 1 ? { giro: 0 } : deitada) };
    });
  };
  return [
    ...braco(pedras.slice(0, inicio).reverse(), -1).reverse(),
    { x: 0, y: 0, giro: meia === 0.5 ? 0 : -90 },
    ...braco(pedras.slice(inicio + 1), 1),
  ];
}

/** A linha inteira. "nova" é a posição da pedra que acabou de entrar. */
export function desenharLinha(linha, inicio, { limite, nova = null }) {
  const pedras = linha.map((x) => x.pedra);
  const lugares = posicoesDaLinha(pedras, inicio, limite);
  const alturas = lugares.flatMap(({ y, giro }) => (giro === 0 ? [y - 1, y + 1] : [y - 0.5, y + 0.5]));
  const [cima, baixo] = [Math.min(...alturas, -2), Math.max(...alturas, 2)];
  const quadro = [-(limite + 1.1), cima - 0.1, 2 * (limite + 1.1), baixo - cima + 0.2].map((n) => (n * U).toFixed(0)).join(' ');
  return criar('div', {
    classe: 'linha-do-domino', role: 'img',
    'aria-label': pedras.length === 0 ? 'Mesa vazia' : `Na mesa: ${pedras.map(([a, b]) => `${a}-${b}`).join(', ')}`,
    html: `<svg viewBox="${quadro}" aria-hidden="true">${lugares.map(({ x, y, giro }, i) =>
      `<g transform="translate(${x * U} ${y * U}) rotate(${giro}) translate(-20 -40)"><g class="${i === nova ? 'pedra-nova' : ''}">${PEDRA(pedras[i])}</g></g>`).join('')}</svg>`,
  });
}
