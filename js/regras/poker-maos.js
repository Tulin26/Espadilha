// Avaliação de mãos de poker: qual é a mão e quem ganha.
import { VALORES } from './baralho.js';

export const CATEGORIAS = [
  'Carta alta',
  'Par',
  'Dois pares',
  'Trinca',
  'Sequência',
  'Flush',
  'Full house',
  'Quadra',
  'Straight flush',
  'Royal flush',
];

/** Número da carta para comparação: 2 vale 2 e o ás vale 14. */
export function forcaDaCarta(carta) {
  return VALORES.indexOf(carta.valor) + 2;
}

/** Avalia exatamente cinco cartas. */
function avaliarCinco(cartas) {
  const forcas = cartas.map(forcaDaCarta).sort((a, b) => b - a);
  const flush = cartas.every((carta) => carta.naipe === cartas[0].naipe);
  const topo = topoDaSequencia(forcas);

  // Agrupa cartas iguais: [[força, quantidade], ...], com os grupos maiores primeiro.
  const contagem = new Map();
  for (const forca of forcas) contagem.set(forca, (contagem.get(forca) ?? 0) + 1);
  const grupos = [...contagem].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const formato = grupos.map(([, quantidade]) => quantidade).join('');
  const desempate = grupos.map(([forca]) => forca);

  if (flush && topo === 14) return criar(9, [14], cartas);
  if (flush && topo) return criar(8, [topo], cartas);
  if (formato === '41') return criar(7, desempate, cartas);
  if (formato === '32') return criar(6, desempate, cartas);
  if (flush) return criar(5, forcas, cartas);
  if (topo) return criar(4, [topo], cartas);
  if (formato === '311') return criar(3, desempate, cartas);
  if (formato === '221') return criar(2, desempate, cartas);
  if (formato === '2111') return criar(1, desempate, cartas);
  return criar(0, forcas, cartas);
}

/** Maior carta da sequência, ou 0 se não houver. A-2-3-4-5 é a menor de todas (topo 5). */
function topoDaSequencia(forcas) {
  if (forcas.join() === '14,5,4,3,2') return 5;
  const seguidas = forcas.every((forca, i) => i === 0 || forca === forcas[i - 1] - 1);
  return seguidas ? forcas[0] : 0;
}

function criar(categoria, desempate, cartas) {
  return { categoria, nome: CATEGORIAS[categoria], desempate, cartas };
}

/** Positivo se "a" ganha, negativo se "b" ganha e zero se empata. */
export function compararMaos(a, b) {
  if (a.categoria !== b.categoria) return a.categoria - b.categoria;
  for (let i = 0; i < a.desempate.length; i++) {
    if (a.desempate[i] !== b.desempate[i]) return a.desempate[i] - b.desempate[i];
  }
  return 0;
}

/** Melhor mão de cinco cartas entre as 5, 6 ou 7 disponíveis: testa todas as combinações. */
export function avaliarMao(cartas) {
  if (cartas.length < 5) throw new Error('São necessárias pelo menos 5 cartas.');
  let melhor = null;
  for (const combinacao of combinacoes(cartas, 5)) {
    const atual = avaliarCinco(combinacao);
    if (!melhor || compararMaos(atual, melhor) > 0) melhor = atual;
  }
  return melhor;
}

function combinacoes(lista, tamanho) {
  if (tamanho === 0) return [[]];
  if (lista.length < tamanho) return [];
  const [primeira, ...resto] = lista;
  return [
    ...combinacoes(resto, tamanho - 1).map((parte) => [primeira, ...parte]),
    ...combinacoes(resto, tamanho),
  ];
}
