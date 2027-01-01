// Tela do Dominó contra o computador. A partida roda em sozinho.js, e as regras ficam em js/regras/domino.js.
import { achar } from '../util.js';
import { montarSozinho } from './sozinho.js';

const tela = await montarSozinho({
  jogo: 'domino', inicial: 50, lugares: () => Number(achar('#lugares').value),
  convite: 'Faça sua aposta e comece a partida. Ganha quem fizer 5 pontos primeiro.',
});
if (tela) {
  achar('#lugares').addEventListener('change', tela.esperarGente);
  achar('#comecar').addEventListener('click', () => tela.comecar());
}
