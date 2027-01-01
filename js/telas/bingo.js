// Tela do Bingo contra o computador. A rodada roda em sozinho.js, e as regras ficam em js/regras/bingo.js.
import { gravar, ler } from '../armazenamento.js';
import { achar } from '../util.js';
import { botoesDasCartelas } from './online-jogos.js';
import { montarSozinho } from './sozinho.js';

const DEVAGAR = 1.5;
let devagar = ler('bingo-devagar', false);

const tela = await montarSozinho({
  jogo: 'bingo', inicial: 20, rotulo: 'Preço de cada cartela', lugares: () => 4, ritmo: () => (devagar ? DEVAGAR : 1),
  convite: 'Escolha o preço e quantas cartelas quer. Quando a bola sair, toque no número para marcar.',
});
if (tela) {
  const campo = achar('#aposta');
  const botao = achar('#ritmo');
  const mostrarRitmo = () => { botao.textContent = devagar ? 'Bolas no ritmo normal' : 'Bolas mais devagar'; };
  const mostrarPrecos = () => achar('#cartelas').replaceChildren(...botoesDasCartelas(campo.valueAsNumber > 0 ? campo.valueAsNumber : null, tela.comecar));
  botao.addEventListener('click', () => { devagar = !devagar; gravar('bingo-devagar', devagar); mostrarRitmo(); });
  window.addEventListener('rodada', ({ detail: rodando }) => { botao.hidden = !rodando; });
  campo.addEventListener('input', mostrarPrecos);
  achar('#aposta-espaco').addEventListener('click', mostrarPrecos); // ½, 2x e os valores prontos
  mostrarRitmo();
  mostrarPrecos();
}
