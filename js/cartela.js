// Desenho das cartelas e das bolas do bingo.
import { LETRAS, faltamNaCartela, letraDaBola } from './regras/bingo.js';
import { achar, criar } from './util.js';

export function criarBola(numero, classe = '') {
  const letra = letraDaBola(numero);
  return criar('span', { classe: `bola bola-${letra} ${classe}` }, criar('small', { texto: letra }), criar('b', { texto: numero }));
}

/** Cartela de botões. "tocarNo(numero, casa)" roda quando a pessoa toca em um número. */
export function criarCartelaNaTela(cartela, indice, tocarNo) {
  return criar('div', { classe: 'cartela', role: 'group', 'aria-label': `Cartela ${indice + 1}` },
    criar('div', { classe: 'cartela-casas' },
      ...[...LETRAS].map((letra) => criar('i', { classe: `bola-${letra}`, texto: letra, 'aria-hidden': 'true' })),
      ...cartela.map((numero) => (numero === 0
        ? criar('span', { classe: 'casa marcada', texto: '★', 'aria-label': 'Casa livre' })
        : criar('button', { classe: 'casa', type: 'button', texto: numero, 'aria-pressed': 'false', onclick: ({ currentTarget }) => tocarNo(numero, currentTarget) })))),
    criar('small'));
}

/**
 * Muda só as classes: se a cartela fosse refeita, um toque que já começou se perdia.
 * "linha" são as casas que ganharam o prêmio. "esquecidos" são os números que saíram e ficaram sem marca, mostrados só no fim.
 */
export function atualizarCartela(elemento, cartela, { marcados, linha = null, esquecidos = [], parada = false }) {
  const faltam = faltamNaCartela(cartela, marcados);
  elemento.classList.toggle('cheia', faltam === 0);
  elemento.classList.toggle('quase', faltam > 0 && faltam <= 3);
  elemento.classList.toggle('parada', parada);
  elemento.querySelectorAll('.casa').forEach((casa, i) => {
    const marcada = cartela[i] === 0 || marcados.includes(cartela[i]);
    casa.classList.toggle('marcada', marcada);
    casa.classList.toggle('premiada', Boolean(linha?.includes(i)));
    casa.classList.toggle('esquecida', !marcada && esquecidos.includes(cartela[i]));
    if (cartela[i] !== 0) casa.setAttribute('aria-pressed', String(marcada));
  });
  achar(':scope > small', elemento).textContent = faltam === 0 ? 'Bingo!' : faltam === 1 ? 'Falta 1' : `Faltam ${faltam}`;
}

/** Balança o número que ainda não saiu. */
export function negarCasa(casa) {
  casa.classList.remove('negada');
  void casa.offsetWidth; // recomeça a animação se a pessoa tocar de novo
  casa.classList.add('negada');
}
