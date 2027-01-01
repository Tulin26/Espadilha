// Acessórios que a pessoa põe no retrato. Cada desenho tem o mesmo nome do item da loja (supabase/economia.sql).
// Todos usam as medidas de um rosto de pessoa: cabeça de x 34 a 66 e y 20 a 67, olhos em (43, 46) e (57, 46), gola em y 70.
// ENCAIXES leva o desenho para o lugar certo nos retratos de outro formato, como o gato e o robô.
import { estrela } from './tracos.js';

/** Onde cada acessório vai, na ordem em que são desenhados. O nome é o tipo do item no banco. */
export const LUGARES_DO_CORPO = [
  { tipo: 'pescoco', nome: 'Pescoço' },
  { tipo: 'rosto', nome: 'Rosto' },
  { tipo: 'cabeca', nome: 'Cabeça' },
];

const flor = (x, y, cor) => `<g transform="translate(${x} ${y})"><g fill="${cor}"><circle cy="-3" r="2.7"/><circle cx="2.9" cy="-1" r="2.7"/><circle cx="1.8" cy="2.4" r="2.7"/><circle cx="-1.8" cy="2.4" r="2.7"/><circle cx="-2.9" cy="-1" r="2.7"/></g><circle r="1.7" fill="#ffc226"/></g>`;

const ACESSORIOS = {
  // ---------- Cabeça ----------
  'cabeca-bone': '<path fill="#f4472e" d="M33 37c-3-17 6-24 17-24s20 7 17 24Z"/><path fill="#0002" d="M55 13.5c10 2 15 9 12 23.5h-8c2-11 1-19-4-23.5Z"/><circle cx="50" cy="13" r="2" fill="#b3230f"/><path fill="none" stroke="#0003" stroke-width="1.2" d="M50 14v14"/><path fill="#c9301b" d="M26 40c0-5 9-8 24-8s24 3 24 8c-7-2.5-15-3.5-24-3.5S33 37.5 26 40Z"/><circle cx="50" cy="25" r="5" fill="#fff3da"/><path fill="#f4472e" d="m50 21.5 3 3.5-3 3.5-3-3.5Z"/>',
  'cabeca-festa': '<path fill="none" stroke="#fff8" stroke-width=".8" d="M36 31c-3 14 1 30 14 36 13-6 17-22 14-36"/><path fill="#8d5bf0" d="M50-1 35 30c9 4 21 4 30 0Z"/><path fill="#ffc226" d="m45.6 8 7.5 5.8 1.8 3.7-11.7-5Zm-5.3 11 17 7 2.2 5.2c-7 .8-13-1.2-21.7-7Z"/><path fill="#0002" d="M50-1c5 11 6 22 4 33.5 4-.3 8-1.2 11-2.5Z"/><g fill="#ff4f8b"><circle cx="50" cy="-1" r="4"/><circle cx="47" cy="1" r="2.6"/><circle cx="53" cy="1" r="2.6"/></g>',
  'cabeca-palha': '<path fill="#e2b45c" d="M35 30c0-14 4-20 15-20s15 6 15 20Z"/><path fill="#0002" d="M53 10c9 1 12 7 12 20h-8c0-9-1-16-4-20Z"/><path fill="none" stroke="#b98432" stroke-width=".9" d="M36 20h28M37 16h26M40 12.5h20"/><path fill="#f4472e" d="M35 25h30v5.5H35Z"/><path fill="#e2b45c" d="M20 35c2-4 12-6.5 30-6.5S78 31 80 35c-6 3-16 2.5-30 2.5S26 38 20 35Z"/><path fill="none" stroke="#b98432" stroke-width="1" stroke-dasharray="2.5 2" d="M23 34.5c4-2.5 14-3.5 27-3.5s23 1 27 3.5"/><path fill="none" stroke="#e2b45c" stroke-width="1.5" stroke-linecap="round" d="m21 35-3 2.5M79 35l3 2.5M27 37l-2 2.5M73 37l2 2.5"/>',
  'cabeca-touca': '<path fill="#1f9d78" d="M33 36c-3-19 6-26 17-26s20 7 17 26Z"/><g fill="none" stroke="#fff3da" stroke-width="2"><path d="m34 25 4-4 4 4 4-4 4 4 4-4 4 4 4-4 4 4"/></g><path fill="#0002" d="M55 10.5c10 2 15 9 12 25.5h-8c2-12 1-21-4-25.5Z"/><rect x="30.5" y="30.5" width="39" height="9.5" rx="4.7" fill="#fff3da"/><path stroke="#d9c79c" stroke-width="1.3" d="M36 31v8.5M41 31v8.5M46 31v8.5M51 31v8.5M56 31v8.5M61 31v8.5M66 32v7"/><g fill="#fff3da"><circle cx="50" cy="7" r="5"/><circle cx="46" cy="9" r="3"/><circle cx="54" cy="9" r="3"/></g>',
  'cabeca-gatinho': '<path fill="none" stroke="#2b1a2e" stroke-width="3" d="M32.5 40c-3-15 6-22 17.5-22s20.5 7 17.5 22"/><path fill="#2b1a2e" d="M33 27 31 8l14 9ZM67 27l2-19-14 9Z"/><path fill="#ff9dbb" d="m35 22-1.3-9.5 7 4.5ZM65 22l1.3-9.5-7 4.5Z"/>',
  'cabeca-cartola': '<path fill="#1b1d38" d="M36 32 34 3c8-4 24-4 32 0l-2 29Z"/><path fill="#ffffff1f" d="M39 30 37 4.5l5-1L43 31Z"/><path fill="#0005" d="M57 1c4 .3 7 1 9 2l-2 29h-8c2-10 2.5-21 1-31Z"/><path fill="#f4472e" d="M35.5 22c8 3 21 3 29 0l-.4 7c-8 3-20 3-28.2 0Z"/><path fill="#ffc226" d="M55 21.5h6v9h-6Z"/><path fill="#d23a22" d="M57 23.5h2v5h-2Z"/><path fill="#1b1d38" d="M25 32c4 2 14 3.5 25 3.5S71 34 75 32c1.5 4-9 8-25 8s-26.5-4-25-8Z"/><path fill="#ffffff1a" d="M25 32c4 2 14 3.5 25 3.5S71 34 75 32v1.5c-4 2-14 3.5-25 3.5s-21-1.5-25-3.5Z"/>',
  'cabeca-rei': '<path fill="#8a1230" d="M34 33C31 16 38 6 50 6s19 10 16 27Z"/><path fill="#0002" d="M56 7c8 3 12 12 10 26h-8c2-11 1-20-2-26Z"/><path fill="none" stroke="#8a5a00" stroke-width="6.4" stroke-linecap="round" d="M36 29C35 15 42 9 50 9s15 6 14 20M50 9v20"/><path fill="none" stroke="#ffc226" stroke-width="4" stroke-linecap="round" d="M36 29C35 15 42 9 50 9s15 6 14 20M50 9v20"/><path fill="#ffc226" stroke="#8a5a00" stroke-width="1.2" d="M48.6-4h2.8v3h3v2.8h-3V6h-2.8V1.8h-3V-1h3Z"/><circle cx="50" cy="8" r="3.4" fill="#ffc226" stroke="#8a5a00" stroke-width="1.2"/><path fill="#ffc226" stroke="#8a5a00" stroke-width="1.2" d="M32.5 27c10 3 25 3 35 0l-.5 7.5c-10 3-24 3-34 0Z"/><g stroke="#8a5a00" stroke-width=".7"><circle cx="50" cy="32.5" r="2.5" fill="#f4472e"/><circle cx="40.5" cy="31.8" r="2" fill="#35c9ff"/><circle cx="59.5" cy="31.8" r="2" fill="#35c9ff"/></g><path fill="#fff" d="M31 34c11 3.6 27 3.6 38 0 2 1.5 2 5 0 6-11-2.5-27-2.5-38 0-2-1-2-4.5 0-6Z"/><g fill="#1d1d2e"><circle cx="36" cy="37.2" r="1"/><circle cx="43" cy="38" r="1"/><circle cx="50" cy="38.3" r="1"/><circle cx="57" cy="38" r="1"/><circle cx="64" cy="37.2" r="1"/></g>',

  // ---------- Rosto ----------
  'rosto-redondo': '<g fill="#ffffff40" stroke="#c98a10" stroke-width="1.5"><circle cx="43" cy="46.5" r="6"/><circle cx="57" cy="46.5" r="6"/><path fill="none" d="M49 45.5h2M37 45.5l-3.5-1M63 45.5l3.5-1"/></g><path stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".8" d="m40 45 3-3M54 45l3-3"/>',
  'rosto-escuro': '<path fill="none" stroke="#0d0e24" stroke-width="2" d="m34 44 4 .5M66 44l-4 .5"/><path fill="#0d0e24" d="M35.5 42h29v4c0 5.5-3 7.5-7 7.5S51.5 51.5 51 47h-2c-.5 4.5-2.5 6.5-6.5 6.5s-7-2-7-7.5Z"/><path fill="#7f8cff" opacity=".65" d="M38 43.5h6l-5 7c-1-1.5-1.5-4-1-7ZM53.5 43.5h6l-5 6.5c-1-1.5-1.3-4-1-6.5Z"/>',
  'rosto-tapaolho': '<path fill="none" stroke="#12132e" stroke-width="1.9" d="M34 48c10-1 20-6 31-13"/><path fill="#12132e" d="M36.5 42.5c4-2 9-2.5 13-1.5.5 7-2 12-6.5 12s-7-5-6.5-10.5Z"/><path fill="#ffffff26" d="M38.5 43.5c2-1 4-1.3 6-1.3l-5 5Z"/>',
  'rosto-mascara': `<path fill="none" stroke="#7a0f3c" stroke-width="1.5" d="M35 44h-2M65 44h2"/><path fill="#c2185b" d="M50 42.5C45 37 36 37 31 34.5c0 11 3 19 10.5 19 4.5 0 6.5-3 8.5-3s4 3 8.5 3C66 53.5 69 45.5 69 34.5 64 37 55 37 50 42.5Z"/><path fill="#fff" d="M38.5 46c1.5-3 6.5-3.5 9 0-2 3.5-7.5 3.5-9 0ZM61.5 46c-1.5-3-6.5-3.5-9 0 2 3.5 7.5 3.5 9 0Z"/><g fill="#2b1a14"><circle cx="43.3" cy="46.2" r="1.9"/><circle cx="56.7" cy="46.2" r="1.9"/></g><path fill="none" stroke="#ffc226" stroke-width="1.3" d="M50 42.5C45 37 36 37 31 34.5c0 11 3 19 10.5 19 4.5 0 6.5-3 8.5-3s4 3 8.5 3C66 53.5 69 45.5 69 34.5 64 37 55 37 50 42.5Z"/><path fill="#20c9e8" stroke="#0b7f96" stroke-width=".7" d="M65 37c0-9 4-15 9-17 1 6-1 13-6 18Z"/><path fill="#ffc226" stroke="#a86a00" stroke-width=".7" d="M66 38c3-7 8-10 13-10-1 5-5 10-11 12Z"/><polygon fill="#ffc226" points="${estrela(66, 38.5, 5, 3.4, 1.5)}"/>`,
  'rosto-juliet': '<path fill="none" stroke="#c9d1f0" stroke-width="2" d="m33.5 44 4 1M66.5 44l-4 1"/><path fill="#e8a020" stroke="#dfe5f5" stroke-width="1.7" stroke-linejoin="round" d="M36 43c3-2.5 9-2.5 12.5-.5 1 4-1 9-5.5 9.5-4 .5-7-4-7-9ZM64 43c-3-2.5-9-2.5-12.5-.5-1 4 1 9 5.5 9.5 4 .5 7-4 7-9Z"/><path fill="#ff4fa3" opacity=".75" d="M37.5 47c3 1 7 1 10.5-1.5-.5 3-2.5 5.5-5 5.5s-4.6-1.7-5.5-4ZM62.5 47c-3 1-7 1-10.5-1.5.5 3 2.5 5.5 5 5.5s4.6-1.7 5.5-4Z"/><path stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".85" d="m39 45 3.5-1.7M54 45l3.5-1.7"/><path fill="none" stroke="#dfe5f5" stroke-width="2" d="M48.5 44h3"/>',
  'rosto-coracao': '<path fill="none" stroke="#8a0f3c" stroke-width="2" d="m33.5 43 4 .8M66.5 43l-4 .8M48.5 45.5c1-.8 2-.8 3 0"/><g fill="#ff3d78" stroke="#8a0f3c" stroke-width="1.3" stroke-linejoin="round"><path d="M42.5 54.5c-5-3.5-7.5-6.5-7.5-10 0-4.5 5.5-5.5 7.5-1.8 2-3.7 7.5-2.7 7.5 1.8 0 3.5-2.5 6.5-7.5 10Z"/><path d="M57.5 54.5c-5-3.5-7.5-6.5-7.5-10 0-4.5 5.5-5.5 7.5-1.8 2-3.7 7.5-2.7 7.5 1.8 0 3.5-2.5 6.5-7.5 10Z"/></g><path stroke="#ffd0de" stroke-width="1.5" stroke-linecap="round" d="M37.5 45.5c0-1.5.8-2.3 2-2.5M52.5 45.5c0-1.5.8-2.3 2-2.5"/>',

  // ---------- Pescoço ----------
  'pescoco-borboleta': '<path fill="#f4472e" stroke="#8a1a0a" stroke-width="1" stroke-linejoin="round" d="M48 73.5 35.5 67c-2.5 4-2.5 9 0 13ZM52 73.5 64.5 67c2.5 4 2.5 9 0 13Z"/><path fill="#0003" d="M48 73.5 35.5 80c-1-1.6-1.6-3.2-1.8-5ZM52 73.5 64.5 80c1-1.6 1.6-3.2 1.8-5Z"/><g fill="#fff3da"><circle cx="38.5" cy="72" r="1.1"/><circle cx="42" cy="75" r="1.1"/><circle cx="61.5" cy="72" r="1.1"/><circle cx="58" cy="75" r="1.1"/></g><rect x="46.5" y="70" width="7" height="7" rx="2.2" fill="#c9301b" stroke="#8a1a0a" stroke-width="1"/>',
  'pescoco-cachecol': '<path fill="#2b57d6" d="m53 72 11 2 3 24H54Z"/><path fill="#fff3da" d="m56.5 82 8.7-.5.6 4.5-9 .4Zm.5 9 9.3-.3.3 2.5-9.5.2Z"/><path fill="#3d6df2" d="M35 64c9 5.5 21 5.5 30 0 3 3 3.5 8 1 11-10 6-22 6-32 0-2.5-3-2-8 1-11Z"/><path fill="none" stroke="#fff3da" stroke-width="2.5" d="M40 67.5 38 76M48 69v9M57 69l1.5 8.5M63 66l2.5 8"/>',
  'pescoco-flores': `<path fill="none" stroke="#1c9a73" stroke-width="2.5" d="M35 68c0 14 7 22 15 22s15-8 15-22"/>${[[35, 69, '#ff4f8b'], [36, 76, '#fff3da'], [40, 83, '#ff7a1a'], [46, 88, '#ff4f8b'], [54, 88, '#fff3da'], [60, 83, '#ff4f8b'], [64, 76, '#ff7a1a'], [65, 69, '#fff3da']].map(([x, y, cor]) => flor(x, y, cor)).join('')}`,
  'pescoco-corrente': `<path fill="none" stroke="#8a5a00" stroke-width="5" d="M37 68c0 12 6 18 13 18s13-6 13-18"/><path fill="none" stroke="#ffc226" stroke-width="3.5" d="M37 68c0 12 6 18 13 18s13-6 13-18"/><path fill="none" stroke="#fff0b8" stroke-width="1.2" stroke-dasharray="1.5 2.5" d="M37 68c0 12 6 18 13 18s13-6 13-18"/><circle cx="50" cy="88" r="6" fill="#ffc226" stroke="#8a5a00" stroke-width="1.2"/><polygon fill="#8a5a00" points="${estrela(50, 88, 5, 4, 1.8)}"/>`,
  'pescoco-medalha': `<path fill="#1f4fd6" d="M35 66 47 82l4-3-11-15ZM65 66 53 82l-4-3 11-15Z"/><path fill="#fff3da" d="m37.3 65.2 11 15 1.3-1-10.8-14.7ZM62.7 65.2l-11 15-1.3-1 10.8-14.7Z"/><circle cx="50" cy="88" r="9.5" fill="#ffc226" stroke="#8a5a00" stroke-width="1.3"/><circle cx="50" cy="88" r="6.8" fill="none" stroke="#d98a00" stroke-width="1.2"/><text x="50" y="92" text-anchor="middle" font-size="11" font-weight="800" fill="#8a5a00" font-family="var(--letra)">1</text><path fill="none" stroke="#fff6d6" stroke-width="1.3" stroke-linecap="round" d="M43.5 84c1-2 2.5-3 4-3.5"/>`,
};

// ---------- Encaixe ----------
// translate e scale de cada lugar do corpo, no quadro de 100x100 do retrato.
const PESSOA = 'translate(-17 -11) scale(1.34)';
const ENCAIXES = {
  'retrato-gato': { cabeca: 'translate(-22 -18) scale(1.44)', rosto: 'translate(-50 -44) scale(2)', pescoco: 'translate(-20 -13) scale(1.4)' },
  'retrato-capivara': { cabeca: 'translate(-25 -20) scale(1.5)', rosto: 'translate(-44 -38) scale(1.88 1.74)', pescoco: 'translate(-20 -18) scale(1.4)' },
  'retrato-tucano': { cabeca: 'translate(-26 -20) scale(1.42)', rosto: 'translate(-26 -22) scale(1.4)', pescoco: 'translate(-22 -20) scale(1.38)' },
  'retrato-onca': { cabeca: 'translate(-25 -22) scale(1.5)', rosto: 'translate(-45 -41) scale(1.9)', pescoco: 'translate(-20 -9) scale(1.4)' },
  'retrato-robo': { cabeca: 'translate(-30 -28) scale(1.6)', rosto: 'translate(-34 -37) scale(1.68)', pescoco: 'translate(-20 -20) scale(1.4)' },
  'retrato-astronauta': { cabeca: 'translate(-20 -25) scale(1.4)', rosto: 'translate(-4 0) scale(1.08)', pescoco: 'translate(-17 -13) scale(1.34)' },
};
/** O retrato inteiro diminui um pouco para a copa do chapéu e o que vai no pescoço não serem cortados pela moldura. */
const RECUOS = { cabeca: 'translate(9 16) scale(.82)', pescoco: 'translate(9 1) scale(.82)', ambos: 'translate(14 15) scale(.72)' };

/** Na foto, a pessoa encaixa o próprio rosto nesta medida (js/ajuste-foto.js), um pouco menor para sobrar espaço para o chapéu. */
const NA_FOTO = 'translate(0 5)';

/** Os acessórios que vão por cima da foto. */
export const vestirFoto = (acessorios) => `<g transform="${NA_FOTO}">${LUGARES_DO_CORPO.map(({ tipo }) => ACESSORIOS[acessorios[tipo]] ?? '').join('')}</g>`;

/** Junta o retrato e os acessórios. "desenho" recebe o que tirar: óculos e chapéu do próprio retrato dão lugar aos da pessoa. */
export function vestirRetrato(desenho, retrato, acessorios) {
  const partes = LUGARES_DO_CORPO.map(({ tipo }) => {
    const parte = ACESSORIOS[acessorios[tipo]];
    return parte ? `<g transform="${ENCAIXES[retrato]?.[tipo] ?? PESSOA}">${parte}</g>` : '';
  }).join('');
  const usa = (tipo) => acessorios[tipo] in ACESSORIOS;
  const tudo = desenho({ semOculos: usa('rosto'), semChapeu: usa('cabeca') }) + partes;
  const recuo = usa('cabeca') && usa('pescoco') ? 'ambos' : usa('cabeca') ? 'cabeca' : 'pescoco';
  return usa('cabeca') || usa('pescoco') ? `<g transform="${RECUOS[recuo]}">${tudo}</g>` : tudo;
}
