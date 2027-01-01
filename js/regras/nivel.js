// Ranks: cada um junta uma faixa de níveis. O nível e o XP são calculados pelo banco (supabase/passe.sql), e o rank é só um nome para mostrar.
// Os itens de nível do banco são ganhos no primeiro nível de cada rank. Um teste confere.

export const RANKS = [
  { id: 'bronze', nome: 'Bronze', desde: 1 },
  { id: 'prata', nome: 'Prata', desde: 5 },
  { id: 'ouro', nome: 'Ouro', desde: 10 },
  { id: 'platina', nome: 'Platina', desde: 15 },
  { id: 'diamante', nome: 'Diamante', desde: 20 },
  { id: 'lenda', nome: 'Lenda', desde: 30 },
];

/** Rank de quem está neste nível: o último que a pessoa já alcançou. */
export const rankDoNivel = (nivel) => RANKS.findLast((rank) => nivel >= rank.desde) ?? RANKS[0];

/** O rank que vem depois, ou undefined para quem já está no último. */
export const proximoRank = (rank) => RANKS[RANKS.indexOf(rank) + 1];

/** De que nível a que nível vai o rank: "Níveis 5 a 9". */
export function faixaDoRank(rank) {
  const proximo = proximoRank(rank);
  return proximo ? `Níveis ${rank.desde} a ${proximo.desde - 1}` : `Nível ${rank.desde} em diante`;
}

/** Nível e rank juntos, para pôr embaixo do nome de alguém. */
export const nivelComRank = (nivel) => `Nível ${nivel} · ${rankDoNivel(nivel).nome}`;
