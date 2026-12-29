// Patentes dos níveis: as quatro manilhas do truco paulista, da mais fraca para a mais forte.
// O nível e o XP são calculados pelo banco (supabase/passe.sql). A patente é só um nome para mostrar.

export const PATENTES = [
  { nome: 'Pica-fumo', naipe: 'ouros', desde: 1 },
  { nome: 'Espadilha', naipe: 'espadas', desde: 5 },
  { nome: 'Copeta', naipe: 'copas', desde: 10 },
  { nome: 'Zap', naipe: 'paus', desde: 15 },
];

/** Patente de quem está neste nível: a última que a pessoa já alcançou. */
export const patenteDoNivel = (nivel) => PATENTES.findLast((patente) => nivel >= patente.desde) ?? PATENTES[0];
