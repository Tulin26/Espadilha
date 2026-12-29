// Regras do Mines: tabuleiro 5x5 com minas escondidas.
import { embaralhar, sortearSeguro } from './sorteio.js';

export const TOTAL_DE_CASAS = 25;
export const MINAS_MIN = 1;
export const MINAS_MAX = 24;

/** De cada 100 fichas apostadas, 97 voltam em média. Os outros 3% são a vantagem da casa. */
export const RETORNO = 0.97;

/**
 * Multiplicador depois de abrir N casas seguras.
 * A conta é o inverso da chance de ter chegado até ali, vezes o RETORNO.
 * Exemplo com 3 minas: a 1ª casa é segura em 22 de 25 vezes, então paga 25/22 x 0,97.
 */
export function multiplicador(minas, abertas) {
  if (abertas === 0) return 1;
  let valor = RETORNO;
  for (let i = 0; i < abertas; i++) {
    valor *= (TOTAL_DE_CASAS - i) / (TOTAL_DE_CASAS - minas - i);
  }
  return Math.floor(valor * 100 + 1e-9) / 100;
}

/** Chance (de 0 a 1) de a próxima casa ser segura. */
export function chanceDaProxima(minas, abertas) {
  const fechadas = TOTAL_DE_CASAS - abertas;
  return (fechadas - minas) / fechadas;
}

export function novaRodada(minas, sortear = sortearSeguro) {
  if (!Number.isInteger(minas) || minas < MINAS_MIN || minas > MINAS_MAX) {
    throw new Error(`Escolha de ${MINAS_MIN} a ${MINAS_MAX} minas.`);
  }
  const casas = Array.from({ length: TOTAL_DE_CASAS }, (_, i) => i);
  return {
    minas,
    posicoes: embaralhar(casas, sortear).slice(0, minas),
    abertas: [],
    situacao: 'jogando', // 'jogando' | 'explodiu' | 'completou' | 'retirou'
  };
}

/** Abre uma casa e devolve a rodada atualizada. */
export function abrirCasa(rodada, casa) {
  if (rodada.situacao !== 'jogando' || rodada.abertas.includes(casa)) return rodada;
  if (rodada.posicoes.includes(casa)) return { ...rodada, explodiuEm: casa, situacao: 'explodiu' };

  const abertas = [...rodada.abertas, casa];
  const completou = abertas.length === TOTAL_DE_CASAS - rodada.minas;
  return { ...rodada, abertas, situacao: completou ? 'completou' : 'jogando' };
}

/** Retira o prêmio atual. Precisa ter aberto pelo menos uma casa. */
export function retirar(rodada) {
  if (rodada.situacao !== 'jogando' || rodada.abertas.length === 0) return rodada;
  return { ...rodada, situacao: 'retirou' };
}

/** Quanto a rodada paga por ficha apostada. */
export function pagamento(rodada) {
  if (rodada.situacao === 'explodiu') return 0;
  return multiplicador(rodada.minas, rodada.abertas.length);
}
