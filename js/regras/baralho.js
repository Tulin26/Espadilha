// Baralho usado por Blackjack, Poker e Truco.
// Uma carta é um objeto simples: { valor: 'A', naipe: 'espadas' }

export const NAIPES = ['ouros', 'espadas', 'copas', 'paus'];

export const VALORES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

/** Cria um baralho em ordem. O truco passa a própria lista de valores (sem 8, 9 e 10). */
export function criarBaralho(valores = VALORES) {
  return NAIPES.flatMap((naipe) => valores.map((valor) => ({ valor, naipe })));
}

/** Nome da carta por extenso, usado em mensagens e por leitores de tela. */
export function nomeDaCarta(carta) {
  const nomes = { A: 'Ás', J: 'Valete', Q: 'Dama', K: 'Rei' };
  return `${nomes[carta.valor] ?? carta.valor} de ${carta.naipe}`;
}
