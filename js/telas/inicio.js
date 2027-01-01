// Página inicial: monta o leque, a faixa e a grade a partir da lista de jogos.
import { lerRanking } from '../banco.js';
import { temConvite } from '../chegada.js';
import { JOGOS, desenhoDoJogo } from '../desenhos.js';
import { ligarInstalacao } from '../instalar.js';
import { montarPagina } from '../layout.js';
import { montarMissoes } from '../missoes.js';
import { icone } from '../icones.js';
import { achar, criar, emContos, fichas } from '../util.js';

achar('#leque').append(...JOGOS.map((jogo, i) => criar('a', {
  href: `${jogo.id}.html`,
  style: `--i: ${i}`,
  html: `
    <div class="carta-jogo">
      <div class="carta-jogo-topo"><b>${jogo.letra}</b>${jogo.nome}</div>
      <div class="carta-jogo-arte cor-${jogo.id}">${desenhoDoJogo(jogo.id)}</div>
    </div>`,
})));

achar('#grade').append(...JOGOS.map((jogo) => criar('a', {
  href: `${jogo.id}.html`,
  classe: `cor-${jogo.id}`,
  html: `
    <span class="letra" aria-hidden="true">${jogo.letra}</span>
    ${desenhoDoJogo(jogo.id)}
    <h3>${jogo.nome}</h3>
    <p>${jogo.frase}</p>`,
})));

const FALAS = ['Truco!', 'Seis!', 'Pede carta', 'Bingo!', 'Pago pra ver', 'Nove!', 'Retira antes', 'Lá e lô!', 'Vinte e um', 'Três zaps!', 'Deu preto', 'Caiu na ponta!', 'All-in', 'Passo!', 'Doze!', 'Olha o zap'];
const trecho = FALAS.map((fala) => `<span>${fala}</span>`).join('');
achar('#faixa').innerHTML = trecho.repeat(4); // repetido para a faixa correr sem emenda

ligarInstalacao(achar('#instalar'));
const usuario = await montarPagina();
if (!usuario && temConvite()) achar('#chamada').textContent = 'Um amigo te chamou! Crie a conta grátis e jogue 5 rodadas: cada um de vocês ganha um presente. As fichas são de mentira.';
if (usuario) {
  achar('#chamada').textContent = `Que bom te ver, ${usuario.nome.split(' ')[0]}. Sua mão já está aberta: toque em uma carta para jogar.`;
  achar('#botoes').replaceChildren(
    criar('a', { classe: 'botao', href: '#jogos', texto: 'Ver os jogos' }),
    criar('a', { classe: 'botao botao-claro', href: 'online.html', texto: 'Mesas online' }),
  );
  // Sem as missões ou o ranking, a página inicial segue igual.
  montarMissoes(achar('#missoes')).catch(console.error);
  lerRanking().then(mostrarPosicao).catch(console.error);
}

/** Faixa que leva ao ranking, com a posição da pessoa ou o prêmio que espera por ela. */
function mostrarPosicao({ eu, premio }) {
  const [titulo, texto] = premio ? [`Você ficou em ${premio.posicao}º na semana passada!`, `Toque para pegar ${emContos(premio.contos)}`]
    : !eu ? ['Ranking da semana', 'Jogue uma rodada para entrar e disputar até 500 contos']
      : eu.posicao === 1 ? ['Você está em 1º no ranking da semana', 'Continue jogando para não perder o lugar']
        : [`Você está em ${eu.posicao}º no ranking da semana`, `${eu.falta === 1 ? 'Falta 1 XP' : `Faltam ${fichas(eu.falta)} XP`} para passar quem está na frente`];
  const faixa = achar('#posicao');
  faixa.classList.toggle('pronta', Boolean(premio));
  faixa.innerHTML = icone('ranking');
  faixa.append(criar('span', {}, criar('strong', { texto: titulo }), criar('small', { texto })));
  faixa.hidden = false;
}
