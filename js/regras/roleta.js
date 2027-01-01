// Regras da Roleta europeia: 37 casas, do 0 ao 36, com um zero só.
// Uma aposta na mesa é { '17': 10, 'vermelho': 50 }: o lugar escolhido e quantas fichas estão nele.
import { inteiroAte, sortearSeguro } from './sorteio.js';

/** Os números na ordem em que aparecem na roda, começando no zero e andando para a direita. */
export const RODA = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const VERMELHOS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export const corDoNumero = (numero) => (numero === 0 ? 'verde' : VERMELHOS.has(numero) ? 'vermelho' : 'preto');

/** Apostas em grupos. "paga" já inclui a ficha apostada, e o zero não entra em nenhum grupo. */
export const GRUPOS = [
  { id: 'duzia-1', nome: '1 a 12', paga: 3, tem: (n) => n >= 1 && n <= 12 },
  { id: 'duzia-2', nome: '13 a 24', paga: 3, tem: (n) => n >= 13 && n <= 24 },
  { id: 'duzia-3', nome: '25 a 36', paga: 3, tem: (n) => n >= 25 },
  { id: 'vermelho', nome: 'Vermelho', paga: 2, tem: (n) => corDoNumero(n) === 'vermelho' },
  { id: 'preto', nome: 'Preto', paga: 2, tem: (n) => corDoNumero(n) === 'preto' },
  { id: 'par', nome: 'Par', paga: 2, tem: (n) => n !== 0 && n % 2 === 0 },
  { id: 'impar', nome: 'Ímpar', paga: 2, tem: (n) => n % 2 === 1 },
  { id: 'baixo', nome: '1 a 18', paga: 2, tem: (n) => n >= 1 && n <= 18 },
  { id: 'alto', nome: '19 a 36', paga: 2, tem: (n) => n >= 19 },
];
export const PAGA_NO_NUMERO = 36;
const grupoDe = Object.fromEntries(GRUPOS.map((grupo) => [grupo.id, grupo]));

/** Por quanto a ficha deste lugar é multiplicada se sair o número. Zero quando ela perde. */
export function quantoPaga(lugar, numero) {
  const grupo = grupoDe[lugar];
  if (grupo) return grupo.tem(numero) ? grupo.paga : 0;
  return lugar === String(numero) ? PAGA_NO_NUMERO : 0;
}

export const totalApostado = (apostas) => Object.values(apostas).reduce((soma, valor) => soma + valor, 0);

/** Fichas que voltam para a pessoa e os lugares que acertaram. */
export function conferir(apostas, numero) {
  const certos = Object.keys(apostas).filter((lugar) => quantoPaga(lugar, numero) > 0);
  return { certos, premio: certos.reduce((soma, lugar) => soma + apostas[lugar] * quantoPaga(lugar, numero), 0) };
}

export const girar = (sortear = sortearSeguro) => inteiroAte(RODA.length, sortear);
