// Tela do Bingo contra o computador. A rodada roda em sozinho.js, e as regras ficam em js/regras/bingo.js.
import { gravar, ler } from '../armazenamento.js';
import { achar } from '../util.js';
import { botoesDasCartelas } from './online-jogos.js';
import { montarSozinho } from './sozinho.js';

const NORMAL = 0.85;
const RAPIDO = 0.3;
let rapido = ler('bingo-rapido', false);

const tela = await montarSozinho({
  jogo: 'bingo', inicial: 20, rotulo: 'Preço de cada cartela', lugares: () => 4, ritmo: () => (rapido ? RAPIDO : NORMAL),
  convite: 'Escolha o preço e quantas cartelas quer. As bolas marcam sozinhas.',
});
if (tela) {
  const campo = achar('#aposta');
  const botao = achar('#ritmo');
  const mostrarRitmo = () => { botao.textContent = rapido ? 'Bolas mais devagar' : 'Bolas mais rápidas'; };
  const mostrarPrecos = () => achar('#cartelas').replaceChildren(...botoesDasCartelas(campo.valueAsNumber > 0 ? campo.valueAsNumber : null, tela.comecar));
  botao.addEventListener('click', () => { rapido = !rapido; gravar('bingo-rapido', rapido); mostrarRitmo(); });
  window.addEventListener('rodada', ({ detail: rodando }) => { botao.hidden = !rodando; });
  campo.addEventListener('input', mostrarPrecos);
  achar('#aposta-espaco').addEventListener('click', mostrarPrecos); // ½, 2x e os valores prontos
  mostrarRitmo();
  mostrarPrecos();
}
