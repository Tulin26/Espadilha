// Lista dos jogos e todos os desenhos do site, feitos em SVG para este projeto.
import { LUGARES_DO_CORPO } from './acessorios.js';
import { meuVisual } from './cadeiras.js';
import { nomeDaCarta } from './regras/baralho.js';
import { desenhoDaCadeira, rosto } from './retratos.js';
import { PEDRA } from './pedras.js';
import { CAMINHO_DO_NAIPE, estrela } from './tracos.js';
import { criar } from './util.js';

export const JOGOS = [
  { id: 'mines', nome: 'Mines', letra: 'M', frase: 'Abra as casas, fuja das minas e retire quando quiser.' },
  { id: 'aviaozinho', nome: 'Aviãozinho', letra: 'A', frase: 'O multiplicador sobe com o avião. Retire antes que ele suma.' },
  { id: 'niquel', nome: 'Caça-níquel', letra: 'C', frase: 'Três figuras iguais na linha pagam na hora. O zap completa qualquer uma.' },
  { id: 'roleta', nome: 'Roleta', letra: 'R', frase: 'Ponha as fichas em um número, em uma cor ou em vários lugares, e gire.' },
  { id: 'plinko', nome: 'Plinko', letra: 'L', frase: 'Solte a bolinha e veja em que casa ela cai. As pontas pagam até 150 vezes.' },
  { id: 'blackjack', nome: 'Blackjack', letra: 'B', frase: 'Chegue mais perto de 21 do que a banca. Sozinho ou em mesa online.' },
  { id: 'poker', nome: 'Poker', letra: 'P', frase: "Texas Hold'em contra o computador ou online, com até seis na mesa." },
  { id: 'truco', nome: 'Truco', letra: 'T', frase: 'Truco paulista até 12, um contra um ou em duplas nas mesas online.' },
  { id: 'domino', nome: 'Dominó', letra: 'D', frase: 'Em duplas ou um contra um, até 5 pontos. Lá e lô vale mais.' },
  { id: 'bingo', nome: 'Bingo', letra: 'G', frase: 'Até três cartelas por rodada. A quina leva 30% do bolo, e o bingo leva o resto.' },
];

/** Escudo de um rank, com o claro e o escuro do metal dele (variáveis em css/festa.css). Os dois últimos ganham coroa. */
export function emblemaDoRank({ id }) {
  const escudo = 'M50 18 88 30v28c0 24-16 38-38 48C28 96 12 82 12 58V30Z';
  const coroa = '<path d="M28 22 24 3l14 8L50 0l12 11 14-8-4 19Z" fill="var(--gema)"/>';
  return `<svg viewBox="0 0 100 108" aria-hidden="true">${id === 'diamante' || id === 'lenda' ? coroa : ''}
    <path d="${escudo}" fill="var(--claro)"/><path d="M50 18 88 30v28c0 24-16 38-38 48Z" fill="var(--escuro)"/>
    <path transform="translate(13 15) scale(.74)" d="${escudo}" fill="var(--noite)" fill-opacity=".86"/>
    <path transform="translate(28 34) scale(.44)" d="${CAMINHO_DO_NAIPE.espadas}" fill="var(--claro)"/></svg>`;
}

export function naipe(nome, classe = '') {
  return `<svg class="naipe naipe-${nome} ${classe}" viewBox="0 0 100 100" aria-hidden="true"><path d="${CAMINHO_DO_NAIPE[nome]}"/></svg>`;
}

/**
 * Carta de baralho. Sem carta (ou com "oculta"), mostra o verso.
 * Para o crupiê (js/crupie.js) animar a carta:
 * "lugar" é um texto que identifica a posição na mesa, "ordem" diz quem recebe primeiro
 * e "de" é o lugar da mão de onde ela saiu, quando alguém joga uma carta.
 */
export function criarCarta(carta, { oculta = false, tag = 'div', lugar = null, ordem = 0, de = null, ...atributos } = {}) {
  const dados = lugar === null ? {} : { 'data-lugar': lugar, 'data-ordem': ordem, 'data-de': de };

  if (!carta || oculta) {
    return criar(tag, { classe: 'carta carta-verso', role: tag === 'div' ? 'img' : null, 'aria-label': 'Carta virada', ...dados, ...atributos });
  }
  const vermelha = carta.naipe === 'ouros' || carta.naipe === 'copas';
  const canto = `<span class="carta-canto"><b>${carta.valor}</b>${naipe(carta.naipe)}</span>`;
  return criar(tag, {
    classe: `carta ${vermelha ? 'carta-vermelha' : ''}`,
    role: tag === 'div' ? 'img' : null,
    'aria-label': nomeDaCarta(carta),
    html: `${canto}${naipe(carta.naipe, 'carta-meio')}`,
    'data-aberta': true,
    ...dados,
    ...atributos,
  });
}

export const LOGO = `
  <svg class="logo-marca" viewBox="0 0 64 64" aria-hidden="true">
    <rect x="9" y="3" width="46" height="58" rx="8" fill="var(--creme)" transform="rotate(-7 32 32)"/>
    <g transform="rotate(-7 32 32) translate(14 13) scale(.36)"><path fill="var(--azul)" d="${CAMINHO_DO_NAIPE.espadas}"/></g>
    <circle cx="32" cy="35" r="4.5" fill="var(--gema)"/>
  </svg>`;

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

/** Maço de notas do banco, com o naipe de espadas da casa. */
export const MACO_DE_CONTOS = `
  <svg viewBox="0 0 120 84" aria-hidden="true">
    <g transform="rotate(-6 60 42)">
      <path fill="#0b5e44" d="M12 26h96v44H12Z"/><path fill="#fff3da" d="M12 58h96v3H12ZM12 64h96v2H12Z"/>
      <rect x="10" y="12" width="100" height="46" rx="5" fill="#2cc295"/><rect x="16" y="18" width="88" height="34" rx="3" fill="none" stroke="#fff3da" stroke-width="2" stroke-dasharray="5 3"/>
      <circle cx="60" cy="35" r="15" fill="#fff3da"/><path transform="translate(50 24.5) scale(.2)" fill="#0b5e44" d="${CAMINHO_DO_NAIPE.espadas}"/>
      <path fill="#ffc226" d="M80 12h13v58H80Z"/><path fill="#0002" d="M88 12h5v58h-5Z"/>
    </g>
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

/** Amostras dos itens, usadas na loja, no passe e nos prêmios. A cor vem da classe com o id do item (css/itens.css). */
const VERSO = '<div class="carta carta-verso"></div>';
const AMOSTRAS = { verso: VERSO + VERSO, mesa: VERSO + VERSO, aviao: `<svg viewBox="-60 -38 125 85">${AVIAO}</svg>` };
export function amostraDoItem({ id, tipo }) {
  const caixa = criar('div', { classe: `amostra amostra-${tipo}`, 'aria-hidden': 'true' });
  if (tipo === 'retrato') caixa.append(rosto({ retrato: id }));
  else if (tipo === 'moldura' || LUGARES_DO_CORPO.some((lugar) => lugar.tipo === tipo)) { // prova na foto ou no retrato da pessoa
    const { retrato, foto } = meuVisual();
    caixa.append(rosto({ retrato, foto, [tipo]: id }));
  }
  else if (tipo === 'cadeira') caixa.innerHTML = desenhoDaCadeira(id);
  else {
    caixa.classList.add(id);
    caixa.innerHTML = AMOSTRAS[tipo];
  }
  return caixa;
}

// ---------- Caça-níquel ----------
const FICHA = `
  <circle cx="50" cy="50" r="42" fill="#ff9dbb"/><circle cx="50" cy="50" r="34" fill="none" stroke="var(--creme)" stroke-width="15" stroke-dasharray="17.8 17.8"/>
  <circle cx="50" cy="50" r="24" fill="var(--creme)"/><path transform="translate(35 36) scale(.3)" fill="#b3230f" d="${CAMINHO_DO_NAIPE.ouros}"/>`;
const FIGURA = {
  zap: `<polygon points="${estrela(50, 50, 12, 49, 37)}" fill="var(--gema)"/><path transform="translate(26 25) scale(.48)" fill="var(--noite)" d="${CAMINHO_DO_NAIPE.paus}"/>`,
  espadilha: `<g transform="rotate(-7 50 50)"><rect x="17" y="5" width="66" height="90" rx="11" fill="var(--creme)"/><path transform="translate(25 25) scale(.5)" fill="var(--azul)" d="${CAMINHO_DO_NAIPE.espadas}"/></g>`,
  gema: GEMA.replace('<svg ', '<svg x="6" y="6" width="88" height="88" '),
  contos: MACO_DE_CONTOS.replace('<svg ', '<svg x="2" y="14" width="96" height="72" '),
  aviao: `<path fill="#4f7fd6" d="M36 58 94 13 44 91Z"/><path fill="var(--creme)" d="M6 43 94 13 36 58Z"/><path fill="#8fb8ff" d="M94 13 51 66 78 84Z"/>`,
  ficha: FICHA,
  copas: `<path transform="translate(9 9) scale(.82)" fill="var(--tomate)" d="${CAMINHO_DO_NAIPE.copas}"/><path d="M24 40c0-9 5-14 12-15" fill="none" stroke="#ffb3a6" stroke-width="6" stroke-linecap="round"/>`,
};
/** Uma figura do rolo (js/regras/niquel.js). */
export const desenhoDaFigura = (id) => `<svg class="figura-desenho" viewBox="0 0 100 100" aria-hidden="true">${FIGURA[id]}</svg>`;
const figuraEm = (id, x, y, tamanho) => desenhoDaFigura(id).replace('<svg ', `<svg x="${x}" y="${y}" width="${tamanho}" height="${tamanho}" `);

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
  niquel: `
    <path d="M176 96V50" stroke="#7a3f12" stroke-width="9" stroke-linecap="round"/><circle cx="176" cy="44" r="15" fill="var(--tomate)"/>
    <path fill="#7a1737" d="M22 62a72 46 0 0 1 144 0v112a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12Z"/>
    <path d="M42 56a54 30 0 0 1 104 0" fill="none" stroke="var(--gema)" stroke-width="9" stroke-linecap="round" stroke-dasharray=".1 17"/>
    <rect x="33" y="74" width="122" height="66" rx="10" fill="var(--gema)"/>
    ${[38, 76, 114].map((x) => `<rect x="${x}" y="80" width="36" height="54" rx="6" fill="var(--creme)"/>${figuraEm('copas', x + 3, 92, 30)}`).join('')}
    <rect x="58" y="154" width="72" height="14" rx="7" fill="#3d0a1b"/>`,
  roleta: `
    <circle cx="100" cy="100" r="86" fill="#5b2a10"/><circle cx="100" cy="100" r="78" fill="var(--gema)"/>
    ${Array.from({ length: 16 }, (_, i) => `<path transform="rotate(${i * 22.5} 100 100)" fill="${i === 0 ? 'var(--menta)' : i % 2 ? 'var(--noite)' : '#c92c15'}" d="M100 100 85.7 28.4a73 73 0 0 1 28.6 0Z"/>`).join('')}
    <circle cx="100" cy="100" r="35" fill="#6d3415" stroke="var(--gema)" stroke-width="5"/>
    <path transform="translate(80 79) scale(.4)" fill="var(--gema)" d="${CAMINHO_DO_NAIPE.espadas}"/>
    <circle cx="126" cy="50" r="9" fill="var(--creme)"/>`,
  plinko: `
    ${[3, 4, 5, 6].flatMap((quantos, l) => Array.from({ length: quantos }, (_, i) => `<circle cx="${100 + (i - (quantos - 1) / 2) * 32}" cy="${56 + l * 29}" r="7" fill="var(--noite)"/>`)).join('')}
    ${['var(--tomate)', 'var(--gema)', 'var(--creme)', 'var(--gema)', 'var(--tomate)'].map((cor, i) => `<rect x="${22 + i * 32}" y="160" width="28" height="26" rx="7" fill="${cor}"/>`).join('')}
    <path d="M100 16v12M104 40l10 14M118 70l-2 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/>
    <circle cx="126" cy="101" r="17" fill="#b3230f"/><circle cx="126" cy="98" r="17" fill="var(--tomate)"/><circle cx="120" cy="92" r="5" fill="#ffd0c7"/>`,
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
  domino: `
    <g transform="translate(66 104) rotate(-16) scale(1.5) translate(-20 -40)">${PEDRA([6, 6])}</g>
    <g transform="translate(136 96) rotate(12) scale(1.5) translate(-20 -40)">${PEDRA([6, 3])}</g>`,
  bingo: `
    <g transform="rotate(-7 86 112)"><rect x="24" y="46" width="128" height="134" rx="14" fill="var(--creme)"/>
      <path fill="var(--tomate)" d="M24 74V60a14 14 0 0 1 14-14h100a14 14 0 0 1 14 14v14Z"/>
      ${[0, 1, 2, 3].flatMap((l) => [0, 1, 2, 3].map((c) => `<circle cx="${45 + c * 28.5}" cy="${91 + l * 24}" r="9.5" fill="${[0, 5, 10, 15, 6, 3].includes(l * 4 + c) ? 'var(--azul)' : '#e3d2ab'}"/>`)).join('')}</g>
    <circle cx="146" cy="58" r="40" fill="#b3230f"/><circle cx="146" cy="55" r="40" fill="var(--tomate)"/><circle cx="146" cy="55" r="25" fill="var(--creme)"/>
    <text x="146" y="66" text-anchor="middle" font-size="31" font-weight="800" fill="var(--noite)" font-family="var(--letra)">22</text>`,
};

export function desenhoDoJogo(id) {
  return `<svg class="desenho" viewBox="0 0 200 200" aria-hidden="true">${DESENHO_DO_JOGO[id]}</svg>`;
}
