// Regras do Caça-níquel: três colunas com três casas, cinco linhas que pagam.
// Cada casa é sorteada sozinha, entre as 60 figuras do rolo. O zap serve no lugar de qualquer outra.
import { inteiroAte, sortearSeguro } from './sorteio.js';

/**
 * As figuras. "quantas" diz quantas vezes ela aparece no rolo (quanto mais, mais fácil de sair)
 * e "paga" é por quanto a aposta é multiplicada quando três iguais caem numa linha.
 */
export const FIGURAS = [
  { id: 'zap', nome: 'Zap', quantas: 3, paga: 50 },
  { id: 'espadilha', nome: 'Espadilha', quantas: 3, paga: 20 },
  { id: 'gema', nome: 'Gema', quantas: 4, paga: 10 },
  { id: 'contos', nome: 'Contos', quantas: 5, paga: 5 },
  { id: 'aviao', nome: 'Aviãozinho', quantas: 8, paga: 3 },
  { id: 'ficha', nome: 'Ficha', quantas: 15, paga: 2 },
  { id: 'copas', nome: 'Copas', quantas: 22, paga: 1 },
];
export const CORINGA = 'zap';

const PAGA = Object.fromEntries(FIGURAS.map(({ id, paga }) => [id, paga]));
const ROLO = FIGURAS.flatMap(({ id, quantas }) => Array(quantas).fill(id));

/** As casas são numeradas de 0 a 8, da esquerda para a direita e de cima para baixo. */
export const LINHAS = [[3, 4, 5], [0, 1, 2], [6, 7, 8], [0, 4, 8], [6, 4, 2]];

/** Uma figura qualquer do rolo. A tela também usa, para o que passa enquanto as colunas giram. */
export const figuraQualquer = (sortear = sortearSeguro) => ROLO[inteiroAte(ROLO.length, sortear)];

/** As linhas premiadas de uma grade de nove figuras: [{ casas, figura, paga }]. */
export function linhasPremiadas(grade) {
  return LINHAS.flatMap((casas) => {
    const figura = casas.map((casa) => grade[casa]).find((id) => id !== CORINGA) ?? CORINGA;
    const iguais = casas.every((casa) => grade[casa] === figura || grade[casa] === CORINGA);
    return iguais ? [{ casas, figura, paga: PAGA[figura] }] : [];
  });
}

/** Sorteia as nove casas e já conta quanto o giro paga por ficha apostada. */
export function girar(sortear = sortearSeguro) {
  const grade = Array.from({ length: 9 }, () => figuraQualquer(sortear));
  const premiadas = linhasPremiadas(grade);
  return { grade, premiadas, paga: premiadas.reduce((soma, linha) => soma + linha.paga, 0) };
}
