// Regras do Plinko: a bolinha bate em 12 fileiras de pinos e cai em uma das 13 casas.
// Em cada pino, ela vai para a esquerda ou para a direita com a mesma chance. Por isso o meio sai muito, e as pontas, quase nunca.
import { inteiroAte, sortearSeguro } from './sorteio.js';

export const FILEIRAS = 12;

/** Os riscos. "paga" tem metade da mesa, da ponta até o meio: a outra metade é igual. */
export const RISCOS = [
  { id: 'baixo', nome: 'Baixo', paga: [10, 4, 2, 1.4, 1.1, 0.9, 0.5] },
  { id: 'medio', nome: 'Médio', paga: [25, 11, 4, 2, 1.1, 0.5, 0.4] },
  { id: 'alto', nome: 'Alto', paga: [150, 20, 8, 2, 0.6, 0.3, 0.2] },
];

/** Por quanto cada uma das 13 casas multiplica a aposta, da esquerda para a direita. */
export function casasDoRisco(id) {
  const { paga } = RISCOS.find((risco) => risco.id === id);
  return [...paga, ...paga.slice(0, -1).reverse()];
}

/**
 * Sorteia o caminho inteiro antes de a bolinha cair.
 * "caminho" tem 0 para a esquerda e 1 para a direita, um para cada fileira. A casa é quantas vezes ela foi para a direita.
 */
export function soltar(risco, sortear = sortearSeguro) {
  const caminho = Array.from({ length: FILEIRAS }, () => inteiroAte(2, sortear));
  const casa = caminho.reduce((soma, lado) => soma + lado, 0);
  return { caminho, casa, paga: casasDoRisco(risco)[casa] };
}
