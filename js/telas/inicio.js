// Página inicial: monta o leque, a faixa e a grade a partir da lista de jogos.
import { JOGOS, desenhoDoJogo } from '../desenhos.js';
import { ligarInstalacao } from '../instalar.js';
import { montarPagina } from '../layout.js';
import { montarMissoes } from '../missoes.js';
import { achar, criar } from '../util.js';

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

const FALAS = ['Truco!', 'Seis!', 'Pede carta', 'Pago pra ver', 'Nove!', 'Retira antes', 'Vinte e um', 'Três zaps!', 'All-in', 'Doze!', 'Olha o zap'];
const trecho = FALAS.map((fala) => `<span>${fala}</span>`).join('');
achar('#faixa').innerHTML = trecho.repeat(4); // repetido para a faixa correr sem emenda

ligarInstalacao(achar('#instalar'));
const usuario = await montarPagina();
if (usuario) {
  achar('#chamada').textContent = `Que bom te ver, ${usuario.nome.split(' ')[0]}. Sua mão já está aberta: toque em uma carta para jogar.`;
  achar('#botoes').replaceChildren(
    criar('a', { classe: 'botao', href: '#jogos', texto: 'Ver os jogos' }),
    criar('a', { classe: 'botao botao-claro', href: 'online.html', texto: 'Mesas online' }),
  );
  montarMissoes(achar('#missoes')).catch(console.error); // sem elas, a página inicial segue igual
}
