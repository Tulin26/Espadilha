// Lista dos jogos e todos os desenhos do site, feitos em SVG para este projeto.
import { nomeDaCarta } from './regras/baralho.js';
import { criar } from './util.js';

export const JOGOS = [
  { id: 'mines', nome: 'Mines', letra: 'M', frase: 'Abra as casas, fuja das minas e retire quando quiser.' },
  { id: 'aviaozinho', nome: 'Aviãozinho', letra: 'A', frase: 'O multiplicador sobe com o avião. Retire antes que ele suma.' },
  { id: 'blackjack', nome: 'Blackjack', letra: 'B', frase: 'Chegue mais perto de 21 do que a banca. Sozinho ou em mesa online.' },
  { id: 'poker', nome: 'Poker', letra: 'P', frase: "Texas Hold'em contra o computador ou online, com até seis na mesa." },
  { id: 'truco', nome: 'Truco', letra: 'T', frase: 'Truco paulista até 12, um contra um ou em duplas nas mesas online.' },
];

export const CAMINHO_DO_NAIPE = {
  ouros: 'M50 4 88 50 50 96 12 50Z',
  copas: 'M50 92C18 66 6 50 6 32 6 17 17 8 29 8c9 0 17 5 21 14C54 13 62 8 71 8c12 0 23 9 23 24 0 18-12 34-44 60Z',
  espadas: 'M50 5C64 26 92 42 92 63c0 13-9 21-20 21-7 0-13-3-17-8 1 8 4 14 9 19H36c5-5 8-11 9-19-4 5-10 8-17 8C17 84 8 76 8 63 8 42 36 26 50 5Z',
  paus: 'M50 5c12 0 21 9 21 21 0 6-3 12-7 16 3-1 6-2 9-2 12 0 21 9 21 21s-9 21-21 21c-7 0-14-4-18-10 1 9 4 17 9 23H36c5-6 8-14 9-23-4 6-11 10-18 10C15 82 6 73 6 61s9-21 21-21c3 0 6 1 9 2-4-4-7-10-7-16C29 14 38 5 50 5Z',
};

export function naipe(nome, classe = '') {
  return `<svg class="naipe naipe-${nome} ${classe}" viewBox="0 0 100 100" aria-hidden="true"><path d="${CAMINHO_DO_NAIPE[nome]}"/></svg>`;
}

// Lugares da mesa em que a carta já apareceu. Serve para animar cada carta só uma vez.
const jaMostradas = new Set();
export const esquecerCartas = () => jaMostradas.clear();

/**
 * Carta de baralho. Sem carta (ou com "oculta"), mostra o verso.
 * "lugar" é um texto que identifica a posição; repetir o mesmo lugar não repete a animação.
 */
export function criarCarta(carta, { oculta = false, tag = 'div', lugar = null, ...atributos } = {}) {
  const nova = lugar === null || !jaMostradas.has(lugar);
  if (lugar !== null) jaMostradas.add(lugar);
  const animacao = nova ? 'carta-nova' : '';

  if (!carta || oculta) {
    return criar(tag, { classe: `carta carta-verso ${animacao}`, role: tag === 'div' ? 'img' : null, 'aria-label': 'Carta virada', ...atributos });
  }
  const vermelha = carta.naipe === 'ouros' || carta.naipe === 'copas';
  const canto = `<span class="carta-canto"><b>${carta.valor}</b>${naipe(carta.naipe)}</span>`;
  return criar(tag, {
    classe: `carta ${vermelha ? 'carta-vermelha' : ''} ${animacao}`,
    role: tag === 'div' ? 'img' : null,
    'aria-label': nomeDaCarta(carta),
    html: `${canto}${naipe(carta.naipe, 'carta-meio')}`,
    ...atributos,
  });
}

export const LOGO = `
  <svg class="logo-marca" viewBox="0 0 64 64" aria-hidden="true">
    <rect x="9" y="3" width="46" height="58" rx="8" fill="var(--creme)" transform="rotate(-7 32 32)"/>
    <g transform="rotate(-7 32 32) translate(14 13) scale(.36)"><path fill="var(--azul)" d="${CAMINHO_DO_NAIPE.espadas}"/></g>
    <circle cx="32" cy="35" r="4.5" fill="var(--gema)"/>
  </svg>`;

/** Pontos de uma estrela, para explosões e brilhos. */
export function estrela(cx, cy, pontas, fora, dentro) {
  return Array.from({ length: pontas * 2 }, (_, i) => {
    const raio = i % 2 === 0 ? fora : dentro;
    const angulo = (Math.PI * i) / pontas - Math.PI / 2;
    return `${(cx + raio * Math.cos(angulo)).toFixed(1)},${(cy + raio * Math.sin(angulo)).toFixed(1)}`;
  }).join(' ');
}

export const GEMA = `
  <svg viewBox="0 0 60 60" aria-hidden="true">
    <path fill="var(--menta)" d="M16 10h28l12 15-26 29L4 25Z"/>
    <path fill="#8cf0cf" d="M16 10h28l-6 15H22Z"/>
    <path fill="#16926d" d="M4 25h18l8 29Z"/>
    <path fill="#1fae83" d="M38 25h18L30 54Z"/>
  </svg>`;

export const BOMBA = `
  <svg viewBox="0 0 60 60" aria-hidden="true">
    <path d="M36 17c2-8 9-11 15-7" fill="none" stroke="var(--creme)" stroke-width="3.5" stroke-linecap="round"/>
    <polygon points="${estrela(52, 10, 8, 8, 3.5)}" fill="var(--gema)"/>
    <rect x="29" y="13" width="12" height="9" rx="2" transform="rotate(18 35 17)" fill="#3a3f96"/>
    <circle cx="28" cy="36" r="19" fill="#090b2e"/>
    <path d="M16 32c1-6 5-10 10-11" fill="none" stroke="var(--creme)" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>
  </svg>`;

export const PRESENTE = `
  <svg viewBox="0 0 60 60" aria-hidden="true">
    <rect x="9" y="27" width="42" height="27" rx="4" fill="var(--tomate)"/>
    <rect x="5" y="17" width="50" height="13" rx="4" fill="#ff7a63"/>
    <path fill="var(--creme)" d="M25 17h10v37H25Z"/>
    <path d="M30 17C24 3 9 5 13 13c2 4 10 4 17 4 7 0 15 0 17-4 4-8-11-10-17 4Z" fill="none" stroke="var(--creme)" stroke-width="4.5" stroke-linejoin="round"/>
  </svg>`;

// ---------- Estampas do avião ----------
// As duas asas são triângulos com a ponta no bico (52, 0). "t" anda pela borda de trás da asa, de 0 a 1,
// e "s" vai do bico (0) até a borda (1). Assim nenhuma estampa sai de cima do papel.
const ASAS = { cima: [-46, -26, 16, 24], baixo: [-22, 8, 8, 26] };
function pontoNaAsa(asa, t, s) {
  const [x, y, dx, dy] = ASAS[asa];
  return `${(52 + (x + dx * t - 52) * s).toFixed(1)} ${((y + dy * t) * s).toFixed(1)}`;
}
const listra = (asa, de, ate, cor, opacidade = 1) =>
  `<path fill="${cor}" fill-opacity="${opacidade}" d="M52 0 ${pontoNaAsa(asa, de, 1)} ${pontoNaAsa(asa, ate, 1)}Z"/>`;
const bolinha = (asa, t, s, raio, cor) => {
  const [x, y] = pontoNaAsa(asa, t, s).split(' ');
  return `<circle cx="${x}" cy="${y}" r="${raio}" fill="${cor}"/>`;
};
const traco = (asa, deT, deS, ateT, ateS, cor, grossura, pontos = '') =>
  `<path d="M${pontoNaAsa(asa, deT, deS)} ${pontoNaAsa(asa, ateT, ateS)}" stroke="${cor}" stroke-width="${grossura}" stroke-dasharray="${pontos}"/>`;
const quadro = (asa, t1, t2, s1, s2, cor) =>
  `<path fill="${cor}" d="M${pontoNaAsa(asa, t1, s1)} ${pontoNaAsa(asa, t1, s2)} ${pontoNaAsa(asa, t2, s2)} ${pontoNaAsa(asa, t2, s1)}Z"/>`;

const ESTAMPAS = {
  // Papel de pão: as duas listras do saquinho da padaria.
  classico: quadro('cima', 0, 1, 0.9, 0.82, '#e5806c') + quadro('cima', 0, 1, 0.78, 0.75, '#e5806c') + quadro('baixo', 0, 1, 0.88, 0.79, '#c25f4c'),
  hortela: [[0.12, 0.26], [0.42, 0.56], [0.72, 0.86]].map(([de, ate]) => listra('cima', de, ate, '#2cc295', 0.6)).join('') + listra('baixo', 0.3, 0.55, '#8cf0cf', 0.7),
  seda: [[0.25, 0.9, 2.6], [0.72, 0.9, 2.6], [0.48, 0.77, 2.3], [0.2, 0.65, 2], [0.75, 0.65, 2], [0.48, 0.52, 1.6], [0.5, 0.36, 1.2]].map(([t, s, raio]) => bolinha('cima', t, s, raio, '#ef6b95')).join('')
    + [[0.3, 0.86, 2.2], [0.72, 0.84, 2.2], [0.5, 0.66, 1.8]].map(([t, s, raio]) => bolinha('baixo', t, s, raio, '#ffd0de')).join(''),
  dourado: listra('cima', 0.18, 0.34, '#fffaf0', 0.85) + listra('cima', 0.42, 0.47, '#fffaf0', 0.85) + listra('baixo', 0.2, 0.36, '#ffe9a8', 0.7)
    + `<polygon points="${estrela(-31, -10, 4, 7, 1.8)}" fill="#fffaf0"/><polygon points="${estrela(-8, 14, 4, 5, 1.3)}" fill="#fffaf0"/>`,
  jornal: traco('cima', 0.14, 0.95, 0.14, 0.42, '#33332f', 3) + quadro('cima', 0.34, 0.88, 0.95, 0.76, '#8a8a82')
    + [0.4, 0.58, 0.76].map((t) => traco('cima', t, 0.71, t, 0.3, '#77776f', 1.3, '8 2 12 2')).join('')
    + [0.25, 0.5, 0.75].map((t) => traco('baixo', t, 0.92, t, 0.4, '#77776f', 1.3, '10 2 6 2')).join(''),
  pipa: listra('cima', 0.5, 1, '#ffc226') + listra('baixo', 0.5, 1, '#ff9dbb') + traco('cima', 0.5, 1, 0.5, 0, '#fff3da', 1.6) + traco('baixo', 0.5, 1, 0.5, 0, '#fff3da', 1.6)
    + '<path d="M-26 4q-6 9-13 2t-13 3" fill="none" stroke="#fff3da" stroke-width="1.6"/><path fill="#8fb8ff" d="m-39 6-5-4v8ZM-39 6l5-4v8Z"/><path fill="#f4472e" d="m-52 9-5-4v8ZM-52 9l5-4v8Z"/>',
};
const ESTAMPAS_DO_AVIAO = Object.entries(ESTAMPAS).map(([nome, desenho]) => `<g class="estampa estampa-${nome}">${desenho}</g>`).join('');

/** Aviãozinho de papel, dobrado em uma cartela. Aponta para a direita. As cores vêm de css/itens.css. */
export const AVIAO = `
  <g>
    <polygon points="-46,-26 52,0 -22,8" fill="var(--papel)"/>
    <polygon points="-22,8 52,0 -14,34" fill="var(--papel-sombra)"/>
    <polygon points="-22,8 -14,34 -4,17" fill="var(--papel-fundo)"/>
    <polygon points="-46,-26 52,0 -30,-2" fill="var(--papel-claro)"/>
    ${ESTAMPAS_DO_AVIAO}
  </g>`;

/** Amostras dos itens, usadas na loja e no passe. A cor vem da classe com o id do item (css/itens.css). */
const VERSO = '<div class="carta carta-verso"></div>';
const AMOSTRAS = { verso: VERSO + VERSO, mesa: VERSO + VERSO, aviao: `<svg viewBox="-60 -38 125 85">${AVIAO}</svg>` };
export const amostraDoItem = ({ id, tipo }) => criar('div', { classe: `amostra amostra-${tipo} ${id}`, 'aria-hidden': 'true', html: AMOSTRAS[tipo] });

const casa = (x, y, conteudo = '', cor = '#ffffff22') =>
  `<rect x="${x}" y="${y}" width="50" height="50" rx="11" fill="${cor}"/>${conteudo}`;
const dentroDaCasa = (desenho, x, y, tamanho = 38) =>
  desenho.replace('<svg ', `<svg x="${x}" y="${y}" width="${tamanho}" height="${tamanho}" `);

const cartaPequena = (x, y, giro, valor, nome, cor) => `
  <g transform="translate(${x} ${y}) rotate(${giro})">
    <rect x="-37" y="-54" width="74" height="108" rx="9" fill="var(--creme)"/>
    <text x="-27" y="-26" font-size="26" font-weight="800" fill="${cor}" font-family="inherit">${valor}</text>
    <g transform="translate(-21 -13) scale(.42)"><path fill="${cor}" d="${CAMINHO_DO_NAIPE[nome]}"/></g>
  </g>`;

const pilhaDeFichas = (x, y, quantidade, cor) => Array.from({ length: quantidade }, (_, i) => {
  const altura = y - i * 13;
  return `<path fill="${cor}" d="M${x - 33} ${altura}v10a33 13 0 0 0 66 0v-10Z"/>
    <path fill="var(--creme)" d="M${x - 8} ${altura + 12.6}v10h16v-10ZM${x - 29} ${altura + 6}v10l9 4v-10ZM${x + 29} ${altura + 6}v10l-9 4v-10Z"/>
    <ellipse cx="${x}" cy="${altura}" rx="33" ry="13" fill="${cor}"/>
    <ellipse cx="${x}" cy="${altura}" rx="21" ry="7.5" fill="var(--creme)" opacity=".9"/>`;
}).join('');

/** Montinho de 1 a 15 fichas, em até três pilhas de cinco. Mostra quanto vale um prêmio. */
export function fichasEmpilhadas(quantidade) {
  const PILHAS = [[42, 'var(--tomate)'], [108, 'var(--menta)'], [75, 'var(--gema)']];
  const cheias = Math.ceil(quantidade / 5);
  const deslocar = cheias === 1 ? 33 : 0; // uma pilha só fica no meio
  const desenho = PILHAS.slice(0, cheias).map(([x, cor], i) => pilhaDeFichas(x + deslocar, i === 2 ? 90 : 76, Math.min(5, quantidade - i * 5), cor)).join('');
  return `<svg viewBox="0 0 150 116" aria-hidden="true">${desenho}</svg>`;
}

const DESENHO_DO_JOGO = {
  mines: `
    ${casa(17, 17)}${casa(75, 17, dentroDaCasa(GEMA, 81, 23))}${casa(133, 17)}
    ${casa(17, 75, dentroDaCasa(GEMA, 23, 81))}${casa(133, 75)}
    ${casa(17, 133)}${casa(75, 133)}${casa(133, 133, dentroDaCasa(GEMA, 139, 139))}
    <polygon points="${estrela(100, 100, 12, 56, 38)}" fill="var(--gema)"/>
    ${dentroDaCasa(BOMBA, 63, 58, 78)}`,
  aviaozinho: `
    <path d="M4 176C60 176 96 156 124 96" fill="none" stroke="var(--azul)" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 15"/>
    <path d="M10 60h44M28 74h40M136 150h48M120 164h34" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity=".55"/>
    <g transform="translate(126 76) rotate(-32) scale(1.32)">${AVIAO}</g>`,
  blackjack: `
    ${cartaPequena(74, 104, -13, 'A', 'espadas', 'var(--noite)')}
    ${cartaPequena(122, 100, 11, 'J', 'copas', 'var(--tomate)')}
    <circle cx="148" cy="150" r="34" fill="var(--gema)"/>
    <text x="148" y="163" text-anchor="middle" font-size="36" fill="var(--noite)" font-family="var(--titulo)">21</text>`,
  poker: `
    ${pilhaDeFichas(62, 150, 5, 'var(--azul)')}
    ${pilhaDeFichas(138, 146, 8, 'var(--gema)')}
    ${pilhaDeFichas(100, 170, 3, 'var(--noite)')}`,
  truco: `
    <polygon points="${estrela(100, 100, 16, 98, 72)}" fill="var(--gema)"/>
    <g transform="translate(100 100) rotate(-6)">
      <rect x="-46" y="-66" width="92" height="132" rx="11" fill="var(--creme)"/>
      <text x="-37" y="-36" font-size="28" font-weight="800" fill="var(--noite)" font-family="inherit">4</text>
      <g transform="translate(-34 -28) scale(.68)"><path fill="var(--noite)" d="${CAMINHO_DO_NAIPE.paus}"/></g>
    </g>`,
};

export function desenhoDoJogo(id) {
  return `<svg class="desenho" viewBox="0 0 200 200" aria-hidden="true">${DESENHO_DO_JOGO[id]}</svg>`;
}
