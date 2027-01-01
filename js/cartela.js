// Desenho das cartelas e das bolas do bingo.
import { LETRAS, faltamNaCartela, letraDaBola } from './regras/bingo.js';
import { criar } from './util.js';

export function criarBola(numero, classe = '') {
  const letra = letraDaBola(numero);
  return criar('span', { classe: `bola bola-${letra} ${classe}` }, criar('small', { texto: letra }), criar('b', { texto: numero }));
}

/** "linha" são as casas que ganharam o prêmio, e "ultima" é a bola que acabou de sair. */
export function criarCartelaNaTela(cartela, { numero, sairam, linha = null, ultima = null }) {
  const faltam = faltamNaCartela(cartela, sairam);
  return criar('div', { classe: `cartela ${faltam === 0 ? 'cheia' : faltam <= 3 ? 'quase' : ''}`, role: 'img', 'aria-label': `Cartela ${numero}: faltam ${faltam} números` },
    criar('div', { classe: 'cartela-casas', 'aria-hidden': 'true' },
      ...[...LETRAS].map((letra) => criar('i', { classe: `bola-${letra}`, texto: letra })),
      ...cartela.map((valor, casa) => criar('span', {
        classe: [valor === 0 || sairam.includes(valor) ? 'marcada' : '', valor !== 0 && valor === ultima ? 'agora' : '', linha?.includes(casa) ? 'premiada' : ''].filter(Boolean).join(' '),
        texto: valor === 0 ? '★' : valor,
      }))),
    criar('small', { texto: faltam === 0 ? 'Bingo!' : faltam === 1 ? 'Falta 1' : `Faltam ${faltam}` }));
}
