// Retratos, molduras e cadeiras. Cada desenho tem o mesmo nome do item da loja (supabase/economia.sql).
// O retrato é redondo e fica dentro da moldura. A foto da própria pessoa, se ela escolher uma, entra no lugar do desenho.
import { vestirFoto, vestirRetrato } from './acessorios.js';
import { CAMINHO_DO_NAIPE, criarSVG, estrela } from './tracos.js';
import { criar } from './util.js';

/** O que cada pessoa usa enquanto não escolhe outro. */
export const PADRAO = { retrato: 'retrato-caio', moldura: 'moldura-simples', cadeira: 'cadeira-classica' };
/** Retratos que já vêm com a conta. Também servem para quem ainda não escolheu, um para cada lugar da mesa. */
const DE_GRACA = ['retrato-caio', 'retrato-bia', 'retrato-davi', 'retrato-lia', 'retrato-rosa'];
export const retratoDoLugar = (lugar) => DE_GRACA[lugar % DE_GRACA.length];

// ---------- Partes do rosto ----------
// Tudo é desenhado em um quadro de 100x100, com a luz vindo da esquerda.

const FRANJA = 'M33 45c-4-18 5-27 17-27s21 9 17 27c-2-7-6-11-9-13-7 3-15 3-20 1-3 3-4 7-5 12Z';

// Cada cabelo tem o que fica atrás da cabeça e o que fica na frente dela.
const CABELOS = {
  curto: (cor) => ['', `<path fill="${cor}" d="${FRANJA}"/><path fill="#fff" opacity=".14" d="M38 27c3-5 8-7 13-7-5 2-9 5-11 10Z"/>`],
  topete: (cor) => ['', `<path fill="${cor}" d="M33 44c-3-9-2-16 3-20-1-3 0-5 2-7 3 2 5 2 9 0 10-3 22 5 20 27-2-6-4-9-7-12-8 1-16 0-21-2-3 3-5 8-6 14Z"/><path fill="#fff" opacity=".16" d="M39 25c4-4 10-6 16-4-6 0-10 2-13 6Z"/>`],
  coque: (cor) => [`<circle cx="50" cy="15" r="9" fill="${cor}"/><circle cx="50" cy="15" r="9" fill="#0002"/>`, `<path fill="${cor}" d="${FRANJA}"/>`],
  longo: (cor) => [`<path fill="${cor}" d="M27 80c4-10 1-24 3-38 1-15 9-24 20-24s19 9 20 24c2 14-1 28 3 38Z"/><path fill="#0003" d="M60 70c4-10 4-20 3-30l7 2c2 14-1 28 3 38H58Z"/>`, `<path fill="${cor}" d="M33 46c-4-19 5-28 17-28s21 9 17 28c-2-9-9-14-15-18-5 6-14 9-19 18Z"/>`],
  cacheado: (cor) => [
    `<g fill="${cor}"><circle cx="50" cy="26" r="17"/><circle cx="33" cy="33" r="13"/><circle cx="67" cy="33" r="13"/><circle cx="28" cy="49" r="11"/><circle cx="72" cy="49" r="11"/><circle cx="32" cy="63" r="8"/><circle cx="68" cy="63" r="8"/></g>`,
    `<g fill="${cor}"><circle cx="38" cy="28" r="7"/><circle cx="50" cy="25" r="8"/><circle cx="62" cy="28" r="7"/><circle cx="34" cy="37" r="4.5"/><circle cx="66" cy="37" r="4.5"/></g>`,
  ],
  chapeu: (cor) => ['', `<path fill="${cor}" d="M34 32c0-14 5-19 16-19s16 5 16 19Z"/><path fill="#0002" d="M52 13c10 1 14 6 14 19h-9c0-9-1-15-5-19Z"/><path fill="var(--tomate)" d="M34 27h32v5H34Z"/><ellipse cx="50" cy="34" rx="29" ry="5.5" fill="${cor}"/><ellipse cx="50" cy="36.5" rx="24" ry="3" fill="#0003"/>`],
  bone: (cor) => ['', `<path fill="${cor}" d="M33 40c-2-16 6-22 17-22s19 6 17 22Z"/><path fill="#0002" d="M54 18c10 1 15 8 13 22h-8c1-10 0-17-5-22Z"/><rect x="28" y="36" width="44" height="6" rx="3" fill="${cor}"/><path fill="#0003" d="M33 41h34v2.5H33Z"/>`],
  lenco: (cor) => [
    `<path fill="${cor}" d="m64 48 14 10-5 7-13-9Z"/><path fill="#0002" d="m68 51 10 7-5 7-5-4Z"/>`,
    `<path fill="${cor}" d="M32 46c-3-20 6-28 18-28s21 8 18 28c-4-9-11-13-18-13s-14 4-18 13Z"/><g fill="var(--creme)"><circle cx="42" cy="26" r="1.9"/><circle cx="51" cy="23" r="1.9"/><circle cx="60" cy="28" r="1.9"/><circle cx="36" cy="35" r="1.9"/><circle cx="65" cy="37" r="1.9"/></g>`,
  ],
};

const OCULOS = '<g fill="#ffffff2e" stroke="#2b1a14" stroke-width="1.7"><circle cx="43" cy="46" r="5.4"/><circle cx="57" cy="46" r="5.4"/><path fill="none" d="M48.4 45.5h3.2"/></g>';
const BRINCOS = '<g fill="none" stroke="var(--gema)" stroke-width="2"><circle cx="33.5" cy="57" r="3.5"/><circle cx="66.5" cy="57" r="3.5"/></g>';
const BIGODE = '<path fill="#f1ece0" d="M50 53c-4-2-10-1-12 5 6 1 10 0 12-2 2 2 6 3 12 2-2-6-8-7-12-5Z"/>';
const BARBA = '<path fill="#1d1411" d="M34 45c-1 14 6 23 16 23s17-9 16-23c-1 5-4 7-8 8-4-2-12-2-16 0-4-1-7-3-8-8Z"/><path fill="#a33b32" d="M44 58c3 4 9 4 12 0-4 1-8 1-12 0Z"/>';

/**
 * Pessoa do peito para cima. O chapéu entra por último, por cima de tudo.
 * Devolve uma função: os óculos e o chapéu daqui saem quando a pessoa usa os dela (js/acessorios.js).
 */
function pessoa({ pele, cabelo, cor, roupa, extra = '', gola = '', boca = true, oculos = '', chapeu = '' }) {
  const [atras, naFrente] = CABELOS[cabelo]?.(cor) ?? ['', ''];
  return ({ semOculos = false, semChapeu = false } = {}) => `<g transform="translate(-17 -11) scale(1.34)">
    ${atras}
    <path fill="${roupa}" d="M14 108c0-26 12-36 28-38h16c16 2 28 12 28 38Z"/>
    <path fill="#0002" d="M58 70c16 2 28 12 28 38H62c4-12 2-28-4-38Z"/>${gola}
    <path fill="${pele}" d="M42 58h16v13c-3 6-13 6-16 0Z"/><path fill="#0003" d="M42 63c5 5 11 5 16 0v5c-5 3-11 3-16 0Z"/>
    <circle cx="33.5" cy="47" r="4.2" fill="${pele}"/><circle cx="66.5" cy="47" r="4.2" fill="${pele}"/>
    <path fill="${pele}" d="M34 38c0-11 6-18 16-18s16 7 16 18v9c0 12-7 20-16 20s-16-8-16-20Z"/>
    <path fill="#0000001f" d="M54 20.5c8 2 12 8 12 17.5v9c0 12-7 20-16 20 8-4 10-13 10-22s-1-19-6-24.5Z"/>
    <g fill="#f4472e" opacity=".2"><circle cx="39.5" cy="53" r="3.6"/><circle cx="60.5" cy="53" r="3.6"/></g>
    <path fill="none" stroke="#0004" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M50.5 47c1 2 2.2 4 1.2 4.7-.7.500-1.8.5-2.6.2"/>
    ${boca ? '<path fill="#8c2f28" d="M43.5 56.5c3.5 5.5 9.5 5.5 13 0-4 1-9 1-13 0Z"/><path fill="#fff" d="M45.5 57.2c3 .7 6 .7 9 0-.6 1.3-1.5 1.7-4.5 1.7s-3.9-.4-4.5-1.7Z"/>' : ''}
    <g fill="#fff"><ellipse cx="43" cy="46" rx="3.3" ry="2.7"/><ellipse cx="57" cy="46" rx="3.3" ry="2.7"/></g>
    <g fill="#2b1a14"><circle cx="43.3" cy="46.2" r="2"/><circle cx="57.3" cy="46.2" r="2"/></g>
    <g fill="#fff"><circle cx="42.6" cy="45.4" r=".7"/><circle cx="56.6" cy="45.4" r=".7"/></g>
    <path fill="none" stroke="#2b1a14" stroke-width="1.7" stroke-linecap="round" d="M39.5 41.2c2-1.6 4.5-1.7 6.5-.7M54 40.5c2-1 4.5-.9 6.5.7"/>
    ${extra}${semOculos ? '' : oculos}${naFrente}${semChapeu ? '' : chapeu}
  </g>`;
}

const GOLA_V = '<path fill="#fffaf0" d="m41 70 9 13 9-13 3 2-12 19-12-19Z"/>';
const pintas = (lista, cor) => lista.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${cor}" stroke-width="2.6" stroke-dasharray="${r * 1.7} ${r * 0.7}"/>`).join('');

// ---------- Retratos ----------
// [cor clara do fundo, cor escura do fundo, desenho]. O desenho é um texto ou, nas pessoas, a função de pessoa().
const RETRATOS = {
  'retrato-caio': ['#7fb2ff', '#2346b8', pessoa({ pele: '#d49a6a', cabelo: 'topete', cor: '#3b2115', roupa: '#f4472e', gola: GOLA_V })],
  'retrato-bia': ['#ffb3c7', '#c23a6b', pessoa({ pele: '#f0c39c', cabelo: 'longo', cor: '#8a3d20', roupa: '#2cc295' })],
  'retrato-davi': ['#ffd98a', '#c9731a', pessoa({ pele: '#7d4a2c', cabelo: 'curto', cor: '#1d1411', roupa: '#fff3da', oculos: OCULOS })],
  'retrato-lia': ['#9ff0d3', '#0f7d5c', pessoa({ pele: '#8a5232', cabelo: 'cacheado', cor: '#22130e', roupa: '#ffc226', extra: BRINCOS })],
  'retrato-rosa': ['#d7c2ff', '#5b3bb0', pessoa({ pele: '#e3a77b', cabelo: 'coque', cor: '#b9b6c9', roupa: '#8d2f6b', oculos: OCULOS })],
  'retrato-gato': ['#ffd98a', '#a8431a', `
    <path fill="#e0792c" d="M12 104c0-18 14-28 38-28s38 10 38 28v30H12Z"/><path fill="#fff3da" d="M36 104c0-14 6-22 14-22s14 8 14 22v30H36Z"/>
    <path fill="#e0792c" d="M18 14c8 2 14 6 18 11 9-3 19-3 28 0 4-5 10-9 18-11 3 14 3 24 1 33 2 20-11 35-33 35S15 67 17 47c-2-9-2-19 1-33Z"/>
    <path fill="#ffb3c7" d="M23 21c5 2 8 5 10 8l-8 8c-2-5-3-10-2-16ZM77 21c-5 2-8 5-10 8l8 8c2-5 3-10 2-16Z"/>
    <path fill="#b1541a" d="M47 24h6l-1 15h-4ZM36 26l5-1 2 11-4 1ZM64 26l-5-1-2 11 4 1ZM17 52l12 2v4l-11-1ZM83 52l-12 2v4l11-1Z"/>
    <path fill="#fff3da" d="M50 58c9 0 16 5 16 12 0 8-8 12-16 12s-16-4-16-12c0-7 7-12 16-12Z"/>
    <ellipse cx="35" cy="49" rx="7" ry="7.5" fill="#c9f28a"/><ellipse cx="65" cy="49" rx="7" ry="7.5" fill="#c9f28a"/><ellipse cx="35.5" cy="49" rx="2.6" ry="6.6" fill="#1d1411"/><ellipse cx="65.5" cy="49" rx="2.6" ry="6.6" fill="#1d1411"/>
    <path fill="#d9566e" d="M45 61h10l-5 6Z"/><path fill="none" stroke="#5e2c1a" stroke-width="2" stroke-linecap="round" d="M50 67c-1 5-7 6-10 3M50 67c1 5 7 6 10 3M30 65l-17-3M30 70l-16 3M70 65l17-3M70 70l16 3"/>
    <path fill="#f4472e" d="M30 84c12 5 28 5 40 0l1 7c-13 5-29 5-42 0Z"/><circle cx="50" cy="92" r="5" fill="#ffc226"/>`],
  'retrato-capivara': ['#8fe3d0', '#0e5a66', `
    <path fill="#8a5a34" d="M14 104c0-22 14-32 36-32s36 10 36 32v30H14Z"/>
    <path fill="#7a4c29" d="M29 27c-5-9 4-15 11-8l2 9ZM71 27c5-9-4-15-11-8l-2 9Z"/><path fill="#4d2c14" d="M31.5 25c-2-5 2-7 5-4ZM68.5 25c2-5-2-7-5-4Z"/>
    <path fill="#a8703f" d="M28 44c0-15 9-22 22-22s22 7 22 22c0 5 2 9 2 17 0 15-10 23-24 23s-24-8-24-23c0-8 2-12 2-17Z"/>
    <path fill="#ffffff1c" d="M33 42c1-10 7-15 15-16-8 4-12 9-13 18Z"/>
    <path fill="#8a5a34" d="M32 62c0-9 8-12 18-12s18 3 18 12c0 12-7 18-18 18s-18-6-18-18Z"/>
    <path fill="#2b1a10" d="M41 56c3-3 15-3 18 0-1 5-5 7-9 7s-8-2-9-7Z"/><path fill="none" stroke="#2b1a10" stroke-width="2" stroke-linecap="round" d="M50 63v6M42 71c4 3 12 3 16 0"/>
    <g fill="#1d1411"><path d="M32.5 42c2-4 7-4 9 0-2 2.4-7 2.4-9 0ZM58.5 42c2-4 7-4 9 0-2 2.4-7 2.4-9 0Z"/></g><g fill="#fff"><circle cx="38.5" cy="41" r="1"/><circle cx="64.5" cy="41" r="1"/></g>
    <circle cx="50" cy="17" r="7.5" fill="#ff9d1f"/><path fill="#fff6" d="M45.5 15c1-2.5 3-3.6 5-3.6-2 1-3 2.3-3.6 4.4Z"/><path fill="#2f9a4d" d="M50 11c1-4 5-5 8-4-1 4-4 5-8 4Z"/>`],
  'retrato-tucano': ['#ffe07a', '#d0531a', `
    <path fill="#15162e" d="M16 104c0-28 10-42 30-42s34 14 36 42v30H16Z"/><path fill="#fff3da" d="M30 104c0-20 6-30 17-30s19 10 20 30v30H30Z"/><path fill="#f4472e" d="M36 104c1-6 5-9 11-9s12 3 13 9v30H36Z"/>
    <path fill="#15162e" d="M20 46c0-18 11-28 25-28s24 10 24 26c0 20-9 32-24 32S20 64 20 46Z"/>
    <path fill="#fff3da" d="M34 60c-3-16 6-27 18-27 8 0 13 5 13 13 0 14-8 26-17 27-7 1-12-4-14-13Z"/>
    <path fill="#ff8a1f" d="M53 41c8-11 24-12 34-3 8 8 8 22 2 32-3-9-8-13-17-13-10 0-18-4-19-16Z"/><path fill="#ffc226" d="M56 39c8-8 21-9 30 0 4 4 6 10 6 15-4-8-10-11-18-11-7 0-13 0-18-4Z"/>
    <path fill="#15162e" d="M91 50c2 7 1 14-2 20-1-4-3-7-5-9 4-2 6-6 7-11Z"/><path fill="none" stroke="#b3470a" stroke-width="1.6" stroke-linecap="round" d="M58 53c9 1 20-1 26 6"/>
    <circle cx="46" cy="42" r="7.5" fill="#35c9ff"/><circle cx="46" cy="42" r="4.6" fill="#15162e"/><circle cx="47.6" cy="40.4" r="1.5" fill="#fff"/>`],
  'retrato-dj': ['#ff8ad1', '#4b1a8a', pessoa({ pele: '#b9774a', cabelo: 'curto', cor: '#1d1411', roupa: '#1b1d4d', gola: '<path fill="none" stroke="#ffc226" stroke-width="3" d="M38 72c3 12 21 12 24 0"/>', oculos: `
    <path fill="#0d0e24" d="M35 41h30v5c0 5-3 7-7 7s-6-2-7-6h-2c-1 4-3 6-7 6s-7-2-7-7Z"/><path fill="#7fe9ff" opacity=".75" d="m38 43 6 0-5 7c-1-1-2-4-1-7ZM53 43h6l-5 6c-1-2-1-4-1-6Z"/>`, chapeu: `
    <path fill="none" stroke="#20c9e8" stroke-width="4.5" d="M31 46c-3-22 8-31 19-31s22 9 19 31"/><rect x="26" y="40" width="9" height="17" rx="4.5" fill="#20c9e8"/><rect x="65" y="40" width="9" height="17" rx="4.5" fill="#168da6"/>` })],
  'retrato-cangaceiro': ['#ffc98a', '#8a3a12', pessoa({ pele: '#a9683f', cabelo: 'curto', cor: '#1d1411', roupa: '#8a5a2b', oculos: OCULOS, extra: '<path fill="#1d1411" d="M50 52.5c-4-2-9-1-11 4 5 1 9 0 11-1 2 1 6 2 11 1-2-5-7-6-11-4Z"/>', gola: '<path fill="#f4472e" d="M38 69c7 7 17 7 24 0l3 7-15 14-15-14Z"/><path fill="none" stroke="#5b3413" stroke-width="5" d="m20 80 60 28M80 80l-60 28"/>', chapeu: `<g transform="translate(0 8)">
    <path fill="#6b3a17" d="M18 34c2-20 14-29 32-29s30 9 32 29c-9-6-20-9-32-9s-23 3-32 9Z"/><path fill="#0003" d="M54 5c16 1 26 10 28 29-6-4-13-7-20-8 1-9-2-16-8-21Z"/>
    <path fill="none" stroke="#ffc226" stroke-width="1.6" stroke-dasharray="2.5 2.5" d="M22 28c8-5 17-7 28-7s20 2 28 7"/>
    <g fill="#ffc226"><polygon points="${estrela(50, 14, 5, 6, 2.6)}"/><polygon points="${estrela(33, 18, 5, 4, 1.8)}"/><polygon points="${estrela(67, 18, 5, 4, 1.8)}"/></g></g>` })],
  'retrato-astronauta': ['#5a6bff', '#0a0b26', `
    <g fill="#fff"><circle cx="12" cy="22" r="1.4"/><circle cx="86" cy="16" r="1.8"/><circle cx="92" cy="46" r="1.2"/><circle cx="7" cy="54" r="1.5"/><circle cx="24" cy="8" r="1.2"/></g>
    <path fill="#e9ecf7" d="M8 106c0-22 16-30 42-30s42 8 42 30v30H8Z"/><path fill="#0002" d="M58 77c22 1 34 9 34 29v30H62v-30c3-10 1-22-4-29Z"/><rect x="36" y="88" width="28" height="12" rx="3" fill="#2536d6"/><circle cx="43" cy="94" r="2.5" fill="#f4472e"/><circle cx="51" cy="94" r="2.5" fill="#ffc226"/>
    <circle cx="50" cy="46" r="37" fill="#e9ecf7"/><path fill="#0002" d="M58 10a37 37 0 0 1 0 72c14-16 14-56 0-72Z"/>
    <svg x="21" y="19" width="58" height="54" viewBox="14 12 72 68" preserveAspectRatio="xMidYMid slice">${pessoa({ pele: '#e3a77b', cabelo: 'curto', cor: '#5a2d16', roupa: '#c7ccdf' })()}</svg>
    <rect x="19" y="17" width="62" height="58" rx="27" fill="none" stroke="#c0c6e0" stroke-width="5"/><rect x="21.5" y="19.5" width="57" height="53" rx="25" fill="#7fb2ff" opacity=".2"/>
    <path fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8" d="M29 40c1-7 5-12 11-14"/><rect x="8" y="38" width="9" height="17" rx="4" fill="#f4472e"/><rect x="83" y="38" width="9" height="17" rx="4" fill="#b3230f"/>`],
  'retrato-onca': ['#a8e6a1', '#0d4a2c', `
    <path fill="#e8a12f" d="M10 106c0-20 14-30 40-30s40 10 40 30v30H10Z"/>${pintas([[22, 94, 4], [78, 94, 4], [34, 88, 3.5], [66, 88, 3.5]], '#3a1d0c')}
    <circle cx="22" cy="24" r="12" fill="#e8a12f"/><circle cx="78" cy="24" r="12" fill="#e8a12f"/><circle cx="22" cy="25" r="6.5" fill="#3a1d0c"/><circle cx="78" cy="25" r="6.5" fill="#3a1d0c"/>
    <path fill="#f0b03c" d="M50 14c22 0 35 13 35 34 0 22-15 36-35 36S15 70 15 48c0-21 13-34 35-34Z"/><path fill="#0000001a" d="M58 15c17 3 27 15 27 33 0 22-15 36-35 36 16-10 20-50 8-69Z"/>
    ${pintas([[38, 24, 3.6], [62, 24, 3.6], [50, 21, 3], [26, 36, 3.6], [74, 36, 3.6], [22, 52, 3.4], [78, 52, 3.4], [28, 66, 3.2], [72, 66, 3.2], [45, 32, 2.6], [56, 32, 2.6]], '#3a1d0c')}
    <path fill="#fff3da" d="M50 56c11 0 19 6 19 14 0 9-9 14-19 14s-19-5-19-14c0-8 8-14 19-14Z"/><path fill="#fff3da" d="M28 42c4-5 11-5 15 0l-1 3H29ZM57 42c4-5 11-5 15 0l-1 3H58Z"/>
    <ellipse cx="36" cy="46" rx="6" ry="5" fill="#d4f06a"/><ellipse cx="64" cy="46" rx="6" ry="5" fill="#d4f06a"/><circle cx="36.5" cy="46" r="2.8" fill="#1d1411"/><circle cx="64.5" cy="46" r="2.8" fill="#1d1411"/><path fill="none" stroke="#3a1d0c" stroke-width="2.5" stroke-linecap="round" d="M27 41c5-5 13-4 17 3l3 13M73 41c-5-5-13-4-17 3l-3 13"/>
    <path fill="#5c2430" d="M42 58h16l-6 8h-4Z"/><path fill="none" stroke="#3a1d0c" stroke-width="2.2" stroke-linecap="round" d="M50 66v5c-2 5-9 5-12 1M50 71c2 5 9 5 12 1"/><path fill="#fff" d="m42 75 2 5 2-5ZM54 75l2 5 2-5Z"/>`],
  'retrato-rainha': ['#ff9d8a', '#7a0f22', pessoa({ pele: '#a9683f', cabelo: 'longo', cor: '#22100c', roupa: '#c21f35', extra: BRINCOS, gola: '<path fill="#fff3da" d="M30 74c4 14 36 14 40 0l8 6c-6 20-50 20-56 0Z"/><path fill="var(--gema)" d="M46 84h8l-4 7Z"/>', chapeu: `<g transform="translate(7.5 12.5) scale(.85 .75)">
    <path fill="#ffc226" d="M31 28 28 7l11 9 11-13 11 13 11-9-3 21c-12-5-26-5-38 0Z"/><path fill="#d98a00" d="M55 9l6 7 11-9-3 21c-3-1-7-2-10-3 1-6 0-11-4-16Z"/>
    <circle cx="28" cy="7" r="2.5" fill="#fff3da"/><circle cx="50" cy="3.5" r="2.8" fill="#fff3da"/><circle cx="72" cy="7" r="2.5" fill="#fff3da"/><path transform="translate(44.5 12) scale(.11)" fill="#c21f35" d="${CAMINHO_DO_NAIPE.copas}"/></g>` })],
  'retrato-robo': ['#9fe8ff', '#1b4f86', `
    <path fill="#8c97c4" d="M14 106c0-18 12-26 36-26s36 8 36 26v30H14Z"/><circle cx="50" cy="93" r="6" fill="#2cc295"/><rect x="42" y="72" width="16" height="10" fill="#5a648f"/>
    <path d="M50 20V9" stroke="#5a648f" stroke-width="4"/><circle cx="50" cy="8" r="5.5" fill="#f4472e"/><rect x="9" y="38" width="10" height="20" rx="4" fill="#5a648f"/><rect x="81" y="38" width="10" height="20" rx="4" fill="#5a648f"/>
    <rect x="16" y="18" width="68" height="57" rx="17" fill="#c9d1f0"/><path fill="#0002" d="M62 18h5c10 0 17 7 17 17v23c0 10-7 17-17 17h-9c9-14 11-42 4-57Z"/>
    <rect x="23" y="28" width="54" height="27" rx="12" fill="#10143d"/><circle cx="38" cy="41" r="6.5" fill="#6ff0ff"/><circle cx="62" cy="41" r="6.5" fill="#6ff0ff"/><circle cx="36" cy="39" r="2" fill="#fff"/><circle cx="60" cy="39" r="2" fill="#fff"/>
    <rect x="35" y="61" width="30" height="7" rx="3.5" fill="#10143d"/><path stroke="#ffc226" stroke-width="3" d="M40 61v7M46.5 61v7M53.5 61v7M60 61v7"/>`],
};

/** Os robôs que completam as mesas: cada nome tem sempre a mesma cara. */
const ROBOS = {
  'Dona Lurdes': ['#e3c8ff', '#5b3bb0', pessoa({ pele: '#e3a77b', cabelo: 'coque', cor: '#e4e1ef', roupa: '#8d5bc4', oculos: OCULOS })],
  'Seu Nonato': ['#b6f0c8', '#1c6b4e', pessoa({ pele: '#b9774a', cabelo: 'chapeu', cor: '#d9a556', roupa: '#2b8a68', extra: BIGODE, gola: GOLA_V, boca: false })],
  'Tião': ['#ffcf8a', '#b3541a', pessoa({ pele: '#7d4a2c', cabelo: 'curto', cor: '#1d1411', roupa: '#3aa0d8', extra: BARBA, boca: false })],
  'Neide': ['#ffb3c7', '#a82c5c', pessoa({ pele: '#a9683f', cabelo: 'cacheado', cor: '#3a1f16', roupa: '#fff3da', extra: BRINCOS })],
  'Zeca': ['#ffe28a', '#c98a10', pessoa({ pele: '#efbd94', cabelo: 'bone', cor: '#2cc295', roupa: '#2a2f7d' })],
  'Dona Cida': ['#9fd4ff', '#2358a8', pessoa({ pele: '#8a5232', cabelo: 'lenco', cor: '#e0559a', roupa: '#3aa0d8', extra: BRINCOS })],
};

// ---------- Molduras ----------
// Quadro de 120x120. O retrato ocupa o círculo de raio 46 no meio, e a moldura passa por cima da beirada dele.
const volta = (quantos, desenhar) => Array.from({ length: quantos }, (_, i) => `<g transform="rotate(${(360 / quantos) * i} 60 60)">${desenhar(i)}</g>`).join('');
const aro = (raio, cor, grossura, resto = '') => `<circle cx="60" cy="60" r="${raio}" fill="none" stroke="${cor}" stroke-width="${grossura}" ${resto}/>`;

const MOLDURAS = {
  'moldura-simples': aro(48, '#7a5216', 9) + aro(48.5, '#d9a441', 6) + aro(50, '#ffe6a3', 1.5),
  'moldura-corda': aro(49, '#6b4a22', 11) + aro(49, '#e2bd7e', 8) + aro(49, '#8a6230', 8, 'stroke-dasharray="1.8 5.5"') + '<path fill="#e2bd7e" stroke="#6b4a22" stroke-width="2" d="M50 104c-2 8-6 11-10 12l8 1 4 3c2-4 3-8 3-14ZM70 104c2 8 6 11 10 12l-8 1-4 3c-2-4-3-8-3-14Z"/><circle cx="60" cy="108" r="7" fill="#e2bd7e" stroke="#6b4a22" stroke-width="2"/>',
  'moldura-louro': aro(47, '#0d5a3e', 6) + aro(47, '#8cf0cf', 1.5)
    + Array.from({ length: 11 }, (_, i) => [1, -1].map((lado) => `<path transform="rotate(${lado * (168 - i * 14)} 60 60) translate(60 9) rotate(${lado * -32})" fill="${i % 2 ? '#2cc295' : '#1c9a73'}" stroke="#0a4630" stroke-width="1.2" d="M0-8c6 4 6 12 0 17-6-5-6-13 0-17Z"/>`).join('')).join('')
    + '<path fill="#f4472e" d="M47 108h26l-5 5 5 6H47l5-6Z"/>',
  'moldura-neon': aro(49, '#160b3a', 13) + aro(52, '#ff4fd8', 3) + aro(46, '#35e6ff', 3) + aro(52, '#fff', 1, 'opacity=".8"') + aro(46, '#fff', 1, 'opacity=".8"') + volta(12, (i) => `<circle cx="60" cy="11" r="2.2" fill="${i % 2 ? '#ffe66b' : '#fff'}"/>`),
  'moldura-fogo': volta(14, (i) => `<path fill="${i % 2 ? '#f4472e' : '#ff7a1a'}" d="M50 14c1-6 4-7 5-${i % 2 ? 12 : 15} 4 3 5 5 5 8 2-1 3-3 3-5 5 5 7 10 5 14Z"/><path fill="#ffc226" d="M56 13c0-4 2-5 3-8 3 3 4 5 3 8Z"/>`) + aro(47.5, '#8a1a0a', 8) + aro(47.5, '#ffc226', 3),
  'moldura-coroa': aro(48.5, '#8a5a00', 12) + aro(48.5, '#ffc226', 9) + aro(52, '#fff0b8', 1.8) + aro(45, '#d98a00', 1.8) + volta(16, (i) => (i === 0 ? '' : `<circle cx="60" cy="11.5" r="2.6" fill="${i % 2 ? '#fff3da' : '#f4472e'}"/>`))
    + '<path fill="#ffc226" stroke="#8a5a00" stroke-width="2" stroke-linejoin="round" d="M42 19 38-1l12 8L60-6 70 7l12-8-4 20c-11-4-25-4-36 0Z"/><circle cx="60" cy="10" r="3.5" fill="#f4472e"/><circle cx="49" cy="12" r="2.4" fill="#35c9ff"/><circle cx="71" cy="12" r="2.4" fill="#35c9ff"/>',
  'moldura-diamante': aro(48.5, '#123a5e', 13) + aro(48.5, '#5fb6e8', 10) + aro(53, '#e8fbff', 1.6) + aro(44, '#e8fbff', 1.6)
    + volta(12, (i) => `<g transform="translate(60 11.5) scale(${i % 3 ? 0.72 : 1.15})"><path fill="#dff8ff" stroke="#123a5e" stroke-width="1.3" stroke-linejoin="round" d="M-6.5-6h13L11-1 0 10-11-1Z"/><path fill="#8fdcff" d="M-4-1h8L0 9Z"/><path fill="#fff" d="M-6-5.4h5L-4-1.2h-6.2Z"/></g>`),
  'moldura-arcoiris': aro(48.5, '#1b1d4d', 14) + ['#f4472e', '#ff9d1f', '#ffe14d', '#2cc295', '#35a8ff', '#a45fff'].map((cor, i) => aro(53.4 - i * 2, cor, 2.2)).join('')
    + '<g fill="#fff"><path d="M12 92c-7 0-9-9-2-11 1-7 11-7 13-1 8-1 9 11 1 12Z"/><path d="M96 92c-8-1-7-13 1-12 2-6 12-6 13 1 7 2 5 11-2 11Z"/></g><g fill="#cfe0ff"><path d="M9 92c-4-1-5-4-4-6 3 4 12 4 19 3-1 2-2 3-4 3ZM96 92c-2 0-3-1-4-3 7 1 16 1 19-3 1 2 0 5-4 6Z"/></g>',
  'moldura-amizade': aro(48.5, '#5e1236', 12) + aro(48.5, '#ff6f9f', 9) + aro(48.5, '#ffd0de', 9, 'stroke-dasharray="6 9.2"')
    + volta(6, (i) => (i === 3 ? '' : `<path transform="translate(${i === 0 ? '60 10' : '60 11.5'}) scale(${i === 0 ? 0.2 : 0.13}) translate(-50 -50)" fill="${i % 2 ? '#fff3da' : '#f4472e'}" stroke="#5e1236" stroke-width="7" d="${CAMINHO_DO_NAIPE.copas}"/>`))
    + '<g stroke="#5e1236" stroke-width="2"><circle cx="52" cy="107" r="9" fill="#ffc226"/><circle cx="68" cy="107" r="9" fill="#2cc295"/></g><g fill="none" stroke="#5e1236" stroke-width="1.6" stroke-linecap="round"><path d="M49 105v1.5M54 105v1.5M48.5 109.5c2 2.4 5 2.4 7 0M66 105v1.5M71 105v1.5M65 109.5c2 2.4 5 2.4 7 0"/></g>',
  'moldura-zap': aro(48.5, '#04261b', 12) + aro(48.5, '#127a56', 8) + aro(53, '#ffc226', 1.8) + aro(44, '#ffc226', 1.8)
    + volta(4, () => `<circle cx="60" cy="10" r="10" fill="#ffc226"/><path transform="translate(53.5 3.2) scale(.13)" fill="#04261b" d="${CAMINHO_DO_NAIPE.paus}"/>`),
};

// ---------- Cadeiras ----------
// Quadro de 120x124, vista de frente. --madeira e --cadeira ficam douradas na vez da pessoa (css/jogos.css).
const CADEIRAS = {
  // Couro com botões, moldura de madeira torneada e tachinhas
  'cadeira-classica': `
    <path fill="var(--madeira)" d="M8 124V52C8 20 28 3 60 3s52 17 52 49v72Z"/><path fill="#ffffff26" d="M12 124V52C12 23 31 7 60 7c-26 3-41 18-41 45v72Z"/>
    <path fill="var(--cadeira)" d="M18 124V54c0-26 16-41 42-41s42 15 42 41v70Z"/><path fill="#0003" d="M72 14c19 4 30 18 30 40v70H84V54c0-18-3-32-12-40Z"/>
    <path fill="none" stroke="#ffd98a" stroke-width="2.6" stroke-linecap="round" stroke-dasharray=".1 7" d="M18 118V54c0-26 16-41 42-41s42 15 42 41v64"/>
    <g stroke="#0004" stroke-width="1.5" fill="none"><path d="M24 34l26 30-26 30M96 34 70 64l26 30M38 20l22 26 22-26"/></g><g fill="#ffd98a"><circle cx="30" cy="42" r="2.5"/><circle cx="90" cy="42" r="2.5"/><circle cx="60" cy="26" r="2.5"/><circle cx="28" cy="76" r="2.5"/><circle cx="92" cy="76" r="2.5"/></g>`,
  // Madeira clara com palha trançada
  'cadeira-palhinha': `
    <path fill="#8a5226" d="M12 124V38C12 16 30 6 60 6s48 10 48 32v86Z"/><path fill="#c98a4b" d="M12 124V38C12 16 30 6 60 6c-24 3-39 13-39 34v84Z"/>
    <path fill="#f0d9a6" d="M24 124V44c0-16 12-26 36-26s36 10 36 26v80Z"/>
    <path fill="none" stroke="#c09a55" stroke-width="2" d="M24 44l72 72M24 62l62 62M24 80l44 44M36 28l60 60M48 20l48 48M66 18l30 30M96 44l-72 72M96 62l-62 62M96 80l-44 44M84 28 24 88M72 20 24 68M54 18 24 48"/>
    <path fill="none" stroke="#5b3413" stroke-width="2.5" d="M24 124V44c0-16 12-26 36-26s36 10 36 26v80"/>`,
  // Tubo de alumínio e fitas coloridas
  'cadeira-praia': `
    <path fill="none" stroke="#dfe5f5" stroke-width="7" stroke-linecap="round" d="M14 124V24C14 12 20 7 30 7h60c10 0 16 5 16 17v100"/><path fill="none" stroke="#8c97c4" stroke-width="2" d="M17 124V24c0-10 5-14 13-14h60"/>
    <g>${['#f4472e', '#fff3da', '#1ba7e0', '#ffc226', '#f4472e', '#fff3da', '#1ba7e0'].map((cor, i) => `<path fill="${cor}" d="M${20 + i * 11.5} 13h11.5v111H${20 + i * 11.5}Z"/>`).join('')}</g><path fill="#0002" d="M76 13h24v111H76ZM20 40h80v4H20ZM20 76h80v4H20Z"/>`,
  // Concha preta com as abas e as costuras em neon
  'cadeira-gamer': `
    <path fill="#12132e" d="M26 124 10 74l8-34 10-6 4-22c2-6 8-9 28-9s26 3 28 9l4 22 10 6 8 34-16 50Z"/><path fill="#2b2f66" d="M36 124V44l5-28c2-4 7-6 19-6s17 2 19 6l5 28v80Z"/>
    <path fill="#20e3b2" d="M10 74l8-34 10-6 2 90h-4ZM110 74l-8-34-10-6-2 90h4Z"/><path fill="none" stroke="#20e3b2" stroke-width="2.5" d="M36 124V46l5-28M84 124V46l-5-28"/><rect x="46" y="16" width="28" height="9" rx="4.5" fill="#0a0b20"/><path fill="#ff3d8b" d="m55 18 5 2.5 5-2.5v3l-5 3-5-3Z"/>`,
  // Veludo roxo, entalhe dourado e pedras
  'cadeira-trono': `
    <path fill="#8a5a00" d="M8 124V40L2 24l14 4 10-14 14 6L60-2l20 22 14-6 10 14 14-4-6 16v84Z"/><path fill="#ffc226" d="M12 124V42L8 30l10 3 10-13 13 6L60 4l19 22 13-6 10 13 10-3-4 12v82Z"/>
    <path fill="#5a1a8a" d="M24 124V54c0-18 14-28 36-28s36 10 36 28v70Z"/><path fill="#0003" d="M74 28c14 4 22 13 22 26v70H80V54c0-11-2-19-6-26Z"/>
    <path fill="none" stroke="#b87bff" stroke-width="1.5" opacity=".7" d="M30 44l30 34 30-34M30 78l30 34 30-34"/><circle cx="60" cy="15" r="5" fill="#f4472e"/><circle cx="60" cy="15" r="5" fill="none" stroke="#8a5a00" stroke-width="1.5"/><circle cx="28" cy="29" r="3.2" fill="#35c9ff"/><circle cx="92" cy="29" r="3.2" fill="#35c9ff"/>`,
  // Nuvem fofa, com a lua e as estrelas atrás
  'cadeira-nuvem': `
    <circle cx="92" cy="22" r="17" fill="#ffe08a"/><circle cx="99" cy="17" r="14" fill="#fff3c4"/>
    <path fill="#8fa6e8" d="M14 124C-2 112 0 88 14 82 6 62 22 44 38 48 40 26 78 22 84 46c18-4 32 14 24 34 14 8 14 32 0 44Z"/>
    <path fill="#eef3ff" d="M18 124C4 112 6 92 20 86 12 68 26 52 41 55 44 34 74 30 81 52c16-3 28 12 20 31 12 8 12 30-1 41Z"/>
    <path fill="#c7d5ff" d="M24 124c-8-6-10-16-6-24 6 12 22 14 30 6 8 12 28 12 34 0 8 8 20 4 24-6 2 10-2 18-8 24Z"/><path fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" d="M48 50c4-8 12-11 20-8M25 72c1-6 5-9 10-10"/>
    <g fill="#ffe08a"><polygon points="${estrela(18, 26, 5, 8, 3.4)}"/><polygon points="${estrela(40, 12, 5, 5, 2.2)}"/></g>`,
};

// ---------- Montagem ----------

/**
 * Medalhão: o retrato (ou a foto) dentro da moldura. "robo" é o nome de um robô da casa.
 * Os acessórios (cabeca, rosto e pescoco) vão por cima dos dois. A foto é o endereço da imagem ou o quadro onde ela é ajustada.
 * Quem escolhe quem pode ver a foto é a pessoa, na loja: só ela, neste aparelho, ou todos que estiverem na mesma mesa online.
 */
export function rosto({ retrato = PADRAO.retrato, moldura = PADRAO.moldura, foto = null, robo = null, ...acessorios } = {}) {
  const [claro, escuro, desenho] = ROBOS[robo] ?? RETRATOS[retrato] ?? RETRATOS[PADRAO.retrato];
  const dentro = criar('div', { classe: 'retrato', style: `--claro: ${claro}; --escuro: ${escuro}`, html: foto ? undefined : criarSVG('0 0 100 100', vestirRetrato(typeof desenho === 'function' ? desenho : () => desenho, retrato, acessorios)) });
  if (foto) {
    dentro.append(foto instanceof Element ? foto : criar('img', { src: foto, alt: '' }));
    dentro.insertAdjacentHTML('beforeend', criarSVG('0 0 100 100', vestirFoto(acessorios), 'por-cima'));
  }
  const caixa = criar('div', { classe: 'rosto', 'aria-hidden': 'true' }, dentro);
  caixa.insertAdjacentHTML('beforeend', criarSVG('0 0 120 120', MOLDURAS[moldura] ?? MOLDURAS[PADRAO.moldura], 'moldura'));
  return caixa;
}

export const desenhoDaCadeira = (id) => criarSVG('0 0 120 124', CADEIRAS[id] ?? CADEIRAS[PADRAO.cadeira], 'cadeira-fundo');
