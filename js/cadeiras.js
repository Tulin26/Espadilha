// As cadeiras em volta da mesa e quem está sentado nelas.
// Do outro lado da mesa aparece a cadeira de frente, com o retrato na beirada. Do lado de cá, o encosto com o nome e o retrato.
// O sinal da vez já nasce em toda cadeira: o CSS só mostra o de quem tem a classe "na-vez".
// Os desenhos ficam em js/retratos.js e js/acessorios.js.
import { ler } from './armazenamento.js';
import { lerCarteira } from './banco.js';
import { desenhoDaCadeira, retratoDoLugar, rosto } from './retratos.js';
import { criar } from './util.js';

/** Retrato, moldura, cadeira, acessórios e foto de quem está usando o site. */
export const meuVisual = () => ({ ...(lerCarteira().visual ?? ler('visual', {})), foto: ler('foto') });

/** O que mostrar em um lugar: eu, um robô da casa ou outra pessoa, com o que ela escolheu (ou um retrato pelo lugar). */
function visualDe(nome, { eu, robo, lugar = 0, visual }) {
  if (eu) return meuVisual();
  if (robo) return { robo: nome };
  return { retrato: retratoDoLugar(lugar), ...visual };
}

/** Só o rosto de quem está na mesa, sem cadeira. */
export const rostoDe = (nome, quem) => marcar(rosto(visualDe(nome, quem)), quem);
/** O lugar fica escrito no desenho, para a reação aparecer em cima de quem falou (js/reacoes.js). */
function marcar(elemento, { lugar }) {
  if (lugar !== undefined) elemento.dataset.sentado = lugar;
  return elemento;
}

/** Cadeira vista de frente, com a pessoa ou o robô sentado. Sem nome, fica vazia. */
export function cadeira(nome, quem = {}) {
  const visual = nome ? visualDe(nome, quem) : {};
  const caixa = criar('div', { classe: `cadeira ${nome ? '' : 'livre'}`, 'aria-hidden': 'true', html: desenhoDaCadeira(visual.cadeira) });
  if (nome) caixa.append(rosto(visual));
  if (visual.foto && !quem.eu) { // tocar na foto de outra pessoa abre a janela para ver e denunciar (js/telas/online.js)
    caixa.removeAttribute('aria-hidden');
    caixa.append(criar('button', { classe: 'ver-foto', type: 'button', 'aria-label': `Foto de ${nome}: ver ou denunciar`,
      onclick: () => window.dispatchEvent(new CustomEvent('ver-foto', { detail: { nome, lugar: quem.lugar, visual } })) }));
  }
  return marcar(caixa, nome ? quem : {});
}

/** Cadeira vista de costas, para quem está do lado de cá da mesa: os textos ficam escritos no encosto. */
export function encosto(nome, quem = {}, ...textos) {
  const visual = visualDe(nome, quem);
  return marcar(criar('div', { classe: `encosto ${visual.cadeira ?? ''}` }, rosto(visual), ...textos), quem);
}

export const sinalDaVez = (texto) => criar('span', { classe: 'sinal-vez', texto });
