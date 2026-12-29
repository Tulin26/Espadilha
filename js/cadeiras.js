// As cadeiras em volta da mesa e quem está sentado nelas.
// Quem joga do outro lado aparece de frente. Quem está do lado de cá aparece de costas, com o nome no encosto.
// O sinal da vez já nasce em toda cadeira: o CSS só mostra o de quem tem a classe "na-vez".
import { criar } from './util.js';

// ---------- Personagens ----------

const FRANJA = 'M34 45c-3-17 6-24 16-24s19 7 16 24c-3-8-9-11-16-11s-13 3-16 11Z';

// Cada cabelo tem o que fica atrás da cabeça e o que fica na frente dela.
const CABELOS = {
  curto: (cor) => ['', `<path fill="${cor}" d="${FRANJA}"/>`],
  coque: (cor) => [`<circle cx="50" cy="19" r="9" fill="${cor}"/>`, `<path fill="${cor}" d="${FRANJA}"/>`],
  longo: (cor) => [`<path fill="${cor}" d="M30 74V42c0-15 9-22 20-22s20 7 20 22v32Z"/>`, `<path fill="${cor}" d="${FRANJA}"/>`],
  cacheado: (cor) => [
    `<g fill="${cor}"><circle cx="50" cy="29" r="16"/><circle cx="34" cy="37" r="12"/><circle cx="66" cy="37" r="12"/><circle cx="31" cy="52" r="10"/><circle cx="69" cy="52" r="10"/></g>`,
    `<path fill="${cor}" d="${FRANJA}"/>`,
  ],
  chapeu: (cor) => ['', `<path fill="${cor}" d="M35 33c0-15 5-19 15-19s15 4 15 19Z"/><path fill="var(--tomate)" d="M35 28h30v5H35Z"/><ellipse cx="50" cy="34" rx="27" ry="5" fill="${cor}"/>`],
  bone: (cor) => ['', `<path fill="${cor}" d="M34 40c-1-15 7-20 16-20s17 5 16 20Z"/><rect x="29" y="37" width="42" height="5" rx="2.5" fill="${cor}"/><path fill="#0003" d="M34 35h32v3H34Z"/>`],
  lenco: (cor) => [
    `<path fill="${cor}" d="m64 50 12 10-4 6-12-8Z"/>`,
    `<path fill="${cor}" d="M33 46c-3-18 6-26 17-26s20 8 17 26c-4-9-10-12-17-12s-13 3-17 12Z"/><g fill="var(--creme)"><circle cx="42" cy="28" r="1.8"/><circle cx="51" cy="25" r="1.8"/><circle cx="59" cy="30" r="1.8"/><circle cx="37" cy="36" r="1.8"/></g>`,
  ],
};

const OCULOS = '<g fill="none" stroke="#2b1a14" stroke-width="1.8"><circle cx="43.5" cy="47" r="5"/><circle cx="56.5" cy="47" r="5"/></g>';
const BRINCOS = '<g fill="none" stroke="var(--gema)" stroke-width="2"><circle cx="34" cy="57" r="3.5"/><circle cx="66" cy="57" r="3.5"/></g>';
const BIGODE = '<path fill="#f1ece0" d="M50 52c-4-2-9-1-11 4 5 1 9 0 11-1 2 1 6 2 11 1-2-5-7-6-11-4Z"/>';
const BARBA = '<path fill="#1d1411" d="M35 48c0 12 6 18 15 18s15-6 15-18c-2 4-4 5-8 5H43c-4 0-6-1-8-5Z"/><path fill="none" stroke="#e8b08a" stroke-width="1.8" stroke-linecap="round" d="M45 57c3 3 7 3 10 0"/>';

const ROBOS = {
  'Dona Lurdes': { pele: '#e3a77b', cabelo: 'coque', cor: '#d9d6e6', roupa: '#8d5bc4', extra: OCULOS },
  'Seu Nonato': { pele: '#b9774a', cabelo: 'chapeu', cor: '#d9a556', roupa: '#2b8a68', extra: BIGODE },
  'Tião': { pele: '#7d4a2c', cabelo: 'curto', cor: '#1d1411', roupa: '#3aa0d8', extra: BARBA },
  'Neide': { pele: '#a9683f', cabelo: 'cacheado', cor: '#3a1f16', roupa: '#fff3da', extra: BRINCOS },
  'Zeca': { pele: '#efbd94', cabelo: 'bone', cor: '#2cc295', roupa: '#2a2f7d', extra: '' },
  'Dona Cida': { pele: '#8a5232', cabelo: 'lenco', cor: '#e0559a', roupa: '#3aa0d8', extra: BRINCOS },
};
// Pessoas de verdade: o visual depende só do lugar na mesa.
const PESSOAS = [
  { pele: '#c98a5c', cabelo: 'curto', cor: '#4a2a1a', roupa: '#3aa0d8', extra: '' },
  { pele: '#f0c39c', cabelo: 'longo', cor: '#8a3d20', roupa: '#2cc295', extra: '' },
  { pele: '#8a5232', cabelo: 'curto', cor: '#1d1411', roupa: '#fff3da', extra: OCULOS },
  { pele: '#b9774a', cabelo: 'longo', cor: '#1d1411', roupa: '#2a2f7d', extra: BRINCOS },
  { pele: '#e3a77b', cabelo: 'curto', cor: '#d9a556', roupa: '#8d5bc4', extra: '' },
  { pele: '#7d4a2c', cabelo: 'cacheado', cor: '#1d1411', roupa: '#2b8a68', extra: '' },
];

const visualDe = (nome, lugar, robo) => (robo && ROBOS[nome]) || PESSOAS[lugar % PESSOAS.length];

function corpo({ pele, cabelo, cor, roupa, extra }) {
  const [atras, frente] = CABELOS[cabelo](cor);
  return `${atras}
    <path fill="${roupa}" d="M16 104c0-23 12-33 27-35h14c15 2 27 12 27 35Z"/>
    <path fill="${pele}" d="M43 58h14v12c-3 5-11 5-14 0Z"/>
    <circle cx="34" cy="48" r="4" fill="${pele}"/><circle cx="66" cy="48" r="4" fill="${pele}"/>
    <path fill="${pele}" d="M35 40h30v8c0 11-6 18-15 18s-15-7-15-18Z"/>
    <path fill="none" stroke="#5e2c1a" stroke-width="1.8" stroke-linecap="round" d="M45 57c3 3 7 3 10 0"/>
    ${frente}
    <circle cx="43.5" cy="47" r="2.1" fill="#2b1a14"/><circle cx="56.5" cy="47" r="2.1" fill="#2b1a14"/>
    ${extra}`;
}

// ---------- Cadeiras ----------

/** Cadeira vista de frente, com a pessoa ou o robô sentado. Sem nome, fica vazia. */
export function cadeira(nome, { lugar = 0, robo = false } = {}) {
  return criar('div', { classe: 'cadeira', 'aria-hidden': 'true', html: `
    <svg viewBox="0 0 100 104">
      <path fill="var(--madeira)" d="M8 104V42C8 16 26 4 50 4s42 12 42 38v62Z"/>
      <path fill="var(--cadeira)" d="M14 104V44c0-22 15-33 36-33s36 11 36 33v60Z"/>
      <g fill="#0003"><circle cx="24" cy="42" r="2.2"/><circle cx="76" cy="42" r="2.2"/><circle cx="24" cy="62" r="2.2"/><circle cx="76" cy="62" r="2.2"/></g>
      ${nome ? corpo(visualDe(nome, lugar, robo)) : ''}
    </svg>` });
}

/** Cadeira vista de costas, para quem está do lado de cá da mesa: os textos ficam escritos no encosto. */
export function encosto(nome, { lugar = 0, robo = false } = {}, ...textos) {
  const { pele, cabelo, cor } = visualDe(nome, lugar, robo);
  const aba = cabelo === 'chapeu' ? `<ellipse cx="50" cy="26" rx="30" ry="6" fill="${cor}"/>` : '';
  const largura = { cacheado: 25, longo: 20 }[cabelo] ?? 17;
  const cabeca = criar('div', { classe: 'cabeca', 'aria-hidden': 'true', html: `
    <svg viewBox="0 0 100 40">
      <circle cx="33" cy="30" r="4" fill="${pele}"/><circle cx="67" cy="30" r="4" fill="${pele}"/>
      <ellipse cx="50" cy="26" rx="${largura}" ry="22" fill="${cor}"/>${aba}
    </svg>` });
  return criar('div', { classe: 'encosto' }, cabeca, ...textos);
}

export const sinalDaVez = (texto) => criar('span', { classe: 'sinal-vez', texto });
