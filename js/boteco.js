// O desenho do boteco. Cada peça tem quatro níveis (supabase/boteco.sql), e a cena muda conforme o nível de cada uma.

export const LARGURA = 800;
export const ALTURA = 560;
const CORES = ['#f4472e', '#ffc226', '#2cc295', '#4458ff', '#ff9dbb'];

const repetir = (quantos, desenhar) => Array.from({ length: quantos }, (_, i) => desenhar(i)).join('');
const seguro = (texto) => texto.replace(/[&<>"']/g, (letra) => `&#${letra.charCodeAt(0)};`);

/** As duas linhas do letreiro e o tamanho da letra de cada uma: nome comprido fica menor. */
export const linhasDoLetreiro = (nome) => [['Boteco de', 26], [nome, Math.min(50, 400 / Math.max(nome.length, 1))]];

/** Cada função recebe o nível (de 1 a 4) e devolve o desenho daquela peça. */
const PECAS = {
  luzes: (nivel) => [
    '',
    () => [0, 1].map((fio) => { // bandeirinhas
      const y = (x) => 14 + fio * 20 + Math.sin(((x / 800) * 2 + fio) * Math.PI) ** 2 * 26;
      return `<path d="M0 ${y(0)} ${repetir(41, (i) => `L${i * 20} ${y(i * 20).toFixed(1)} `)}" fill="none" stroke="#6b3a17" stroke-width="2"/>
        ${repetir(20, (i) => { const x = i * 40 + 8; const t = y(x + 12); return `<path d="M${x} ${t}h24v26l-12-9-12 9z" fill="${CORES[(i + fio * 2) % 5]}"/>`; })}`;
    }).join(''),
    () => `<path d="M0 18${repetir(40, (i) => `L${(i + 1) * 20} ${(18 + Math.abs(Math.sin(((i + 1) / 40) * 2 * Math.PI)) * 24).toFixed(1)}`)}" fill="none" stroke="#3a2013" stroke-width="3"/>
      ${repetir(15, (i) => { const t = (i + .5) / 15; const x = t * 800; const y = 18 + Math.abs(Math.sin(t * 2 * Math.PI)) * 24; return `<circle cx="${x}" cy="${y + 17}" r="25" fill="#ffdf7a" opacity=".28"/><path d="M${x - 4} ${y}h8v8h-8z" fill="#3a2013"/><circle cx="${x}" cy="${y + 17}" r="9.5" fill="#fff0b3"/>`; })}`,
    () => [150, 660].map((x) => `<path d="M${x - 130} 560 ${x - 42} 82h84l88 478z" fill="url(#bar-luz)"/><path d="M${x} 0v40" stroke="#5a3513" stroke-width="5"/>
      <path d="M${x - 50} 82q6-44 50-46 44 2 50 46z" fill="#e0a02a"/><path d="M${x - 50} 82q6-44 50-46-26 8-28 46z" fill="#ffd45c"/><ellipse cx="${x}" cy="82" rx="50" ry="8" fill="#fff3c4"/>`).join(''),
    () => `<path d="M670 0v28" stroke="#3a3f63" stroke-width="5"/><circle cx="670" cy="70" r="43" fill="#8f9bd6"/><clipPath id="bar-globo"><circle cx="670" cy="70" r="43"/></clipPath>
      <g clip-path="url(#bar-globo)">${repetir(49, (i) => `<path d="M${627 + (i % 7) * 12.6} ${27 + Math.floor(i / 7) * 12.6}h11.4v11.4h-11.4z" fill="${['#eef1ff', '#b6c2ff', '#7482cf', '#ffd9f0', '#fff0b3'][(i * 3 + Math.floor(i / 7)) % 5]}"/>`)}</g>
      <circle cx="656" cy="54" r="7" fill="#fff"/>
      <g opacity=".62">${[[60, 120], [205, 228], [330, 176], [470, 196], [585, 60], [540, 330], [745, 200], [300, 480], [480, 530], [690, 500], [100, 60], [770, 400]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="10" fill="${CORES[i % 5]}" transform="rotate(${i * 31} ${x} ${y})"/>`).join('')}</g>`,
  ][nivel](),

  letreiro: (nivel, nome) => {
    const texto = (cor, y, extra = '') => (nome === null ? [] : linhasDoLetreiro(nome)).map(([linha, tamanho], i) => `<text x="400" y="${y + i * 45}" font-size="${tamanho}" fill="${cor}" text-anchor="middle" font-family="Shrikhand, Georgia, serif" ${extra}>${seguro(linha)}</text>`).join('');
    return [
      '',
      () => `<path d="M310 64l90-24 90 24" fill="none" stroke="#6b3a17" stroke-width="3"/><rect x="268" y="64" width="264" height="116" rx="5" fill="#8a5a2c"/><rect x="277" y="73" width="246" height="98" fill="#26332f"/>${texto('#f4f0e2', 103)}`,
      () => `<path d="M312 50v18M488 50v18" stroke="#3a2013" stroke-width="6"/><rect x="254" y="64" width="292" height="122" rx="16" fill="#8a1f12"/><rect x="262" y="70" width="276" height="108" rx="12" fill="#f4472e"/><rect x="270" y="78" width="260" height="92" rx="8" fill="none" stroke="#ffe2a0" stroke-width="3"/>${texto('#fff3da', 105)}`,
      () => `<rect x="240" y="58" width="320" height="134" rx="26" fill="#4a1236"/><rect x="258" y="76" width="284" height="98" rx="14" fill="#1b1e54"/>${texto('#ffc226', 108)}
        ${repetir(15, (i) => [67, 183].map((y) => `<circle cx="${262 + i * 19.7}" cy="${y}" r="6" fill="${i % 2 ? '#fff3c4' : '#ffc226'}"/>`).join(''))}${[92, 112, 132, 152].map((y) => `<circle cx="249" cy="${y}" r="6" fill="#fff3c4"/><circle cx="551" cy="${y}" r="6" fill="#fff3c4"/>`).join('')}`,
      () => `<ellipse cx="400" cy="124" rx="230" ry="104" fill="url(#bar-neon)"/><rect x="236" y="54" width="328" height="140" rx="30" fill="#14123a"/>
        <rect x="246" y="64" width="308" height="120" rx="24" fill="none" stroke="#ff4fa3" stroke-width="10" opacity=".35"/><rect x="246" y="64" width="308" height="120" rx="24" fill="none" stroke="#ffb3d9" stroke-width="4"/>
        ${texto('#ffdf7a', 106, 'stroke="#ffc226" stroke-width="7" stroke-opacity=".28" paint-order="stroke"')}
        <g fill="none" stroke="#7df5d0" stroke-width="4" stroke-linejoin="round"><path d="M570 96h34v58h-34zM604 108h13v30h-13M570 110h34"/><path d="M230 96h-34v58h34zM196 108h-13v30h13M230 110h-34"/></g>`,
    ][nivel]();
  },

  balcao: (nivel) => `
    ${nivel >= 3 ? `<path d="M24 190h210v8H24zM24 262h210v8H24z" fill="#5a3513"/>${repetir(18, (i) => { const x = 34 + (i % 9) * 22; const y = i < 9 ? 190 : 262; const cor = ['#2f8a5b', '#8a4a1c', '#d8c07a', '#2b4fb8', '#a3281a'][(i * 2 + (i > 8 ? 1 : 0)) % 5]; return `<path d="M${x} ${y}v-30q0-6 5-9v-14h6v14q5 3 5 9v30z" fill="${cor}"/><path d="M${x} ${y - 24}h16v13h-16z" fill="#fff3da"/>`; })}` : ''}
    <path d="M10 330h278v156H10z" fill="${nivel >= 4 ? '#3c2470' : '#8a4f22'}"/>
    ${repetir(6, (i) => `<path d="M${18 + i * 45} 344h37v134h-37z" fill="${nivel >= 4 ? '#55359a' : '#a9662f'}"/>`)}
    ${nivel >= 4 ? '<path d="M10 478h278v8H10z" fill="#ffc226"/>' : '<path d="M10 478h278v8H10z" fill="#5a3513"/>'}
    <path d="M2 316h296v18H2z" fill="${nivel >= 4 ? '#f6f2ff' : '#c98544'}"/>
    ${nivel >= 4 ? '<path d="M30 318l34 14M118 317l-20 16M170 318l40 15M262 317l-14 15" stroke="#b9b0da" stroke-width="3"/>' : '<path d="M2 316h296v5H2z" fill="#e5a964"/>'}
    ${nivel >= 2 ? `<path d="M20 252h128v64H20z" fill="#cfe9ff" opacity=".55"/><path d="M20 284h128" stroke="#fff" stroke-width="3"/><path d="M20 252h128v64H20z" fill="none" stroke="#e8edf5" stroke-width="5"/><path d="M16 246h136v9H16z" fill="#f4472e"/>
      ${repetir(4, (i) => `<path d="M${30 + i * 29} 281q-3-20 9-26 12 6 9 26z" fill="#d98a2b"/><circle cx="${39 + i * 29}" cy="303" r="10" fill="${i % 2 ? '#b5651d' : '#eab04a'}"/>`)}` : '<path d="M40 316v-26h26v26z" fill="#fff3da"/><path d="M66 296q12 0 12 9t-12 7" fill="none" stroke="#fff3da" stroke-width="4"/><path d="M88 318q0-22 26-22t26 22z" fill="#eab04a"/>'}
    ${nivel >= 3 ? `<path d="M196 316v-58q0-16 16-16h32q16 0 16 16v58z" fill="#cdd5e3"/><path d="M196 316v-58q0-16 16-16h10v74z" fill="#f2f5fb"/><path d="M204 260h48v18h-48z" fill="${nivel >= 4 ? '#ffc226' : '#f4472e'}"/><path d="M214 278v16M242 278v16" stroke="#6b7389" stroke-width="7"/><path d="M210 264l4-16M240 264l4-16" stroke="#3a2013" stroke-width="6" stroke-linecap="round"/>` : ''}
    <path d="M168 288h20v28h-20z" fill="#ffc226"/><path d="M165 288q0-9 8-8 5-6 10 0 9-1 8 8z" fill="#fff"/>`,

  jukebox: (nivel) => [
    '',
    () => `<path d="M634 316h120v10H634z" fill="#5a3513"/><path d="M646 326l10 20M742 326l-10 20" stroke="#5a3513" stroke-width="6"/><path d="M656 264l60-44" stroke="#9aa3b8" stroke-width="4"/><rect x="644" y="256" width="100" height="60" rx="9" fill="#d9442f"/><rect x="652" y="264" width="42" height="44" rx="5" fill="#3a2013"/>${repetir(4, (i) => `<path d="M656 ${271 + i * 10}h34" stroke="#8a5a2c" stroke-width="3"/>`)}<rect x="701" y="266" width="36" height="14" rx="3" fill="#fff3da"/><circle cx="710" cy="297" r="7" fill="#ffc226"/><circle cx="729" cy="297" r="7" fill="#ffc226"/>`,
    () => `<path d="M650 420V330h92v90" fill="none" stroke="#5a3513" stroke-width="9"/><path d="M630 288h132v58H630z" fill="#8a4f22"/><path d="M638 302h54v36h-54zM700 302h54v36h-54z" fill="#d8b77a"/><path d="M628 282h136v10H628z" fill="#c98544"/><ellipse cx="682" cy="276" rx="42" ry="10" fill="#14123a"/><ellipse cx="682" cy="275" rx="13" ry="3.5" fill="#f4472e"/><path d="M744 282v-34l-38 22" fill="none" stroke="#cdd5e3" stroke-width="5"/>`,
    () => caixaDeMusica('#a3281a', '#f4472e', '#ffe2a0'),
    () => `<ellipse cx="692" cy="310" rx="118" ry="150" fill="url(#bar-neon)"/>${caixaDeMusica('#35117a', '#8b3df0', '#7df5d0')}
      <path d="M626 424V262q0-66 66-66t66 66v162" fill="none" stroke="#ff4fa3" stroke-width="12" opacity=".4"/><path d="M626 424V262q0-66 66-66t66 66v162" fill="none" stroke="#ffc9e6" stroke-width="4"/>
      <g fill="#ffdf7a"><path d="M590 236v-32l20-5v30" fill="none" stroke="#ffdf7a" stroke-width="5"/><ellipse cx="584" cy="238" rx="8" ry="6"/><ellipse cx="604" cy="231" rx="8" ry="6"/></g>`,
  ][nivel](),

  diversao: (nivel) => [
    '',
    () => '<circle cx="450" cy="272" r="50" fill="#2a1a12"/><circle cx="450" cy="272" r="42" fill="#fff3da"/><path d="M450 272V230a42 42 0 0 1 36 21zM450 272l36 21a42 42 0 0 1-36 21zM450 272l-36 21a42 42 0 0 1 0-42z" fill="#26332f"/><circle cx="450" cy="272" r="27" fill="none" stroke="#f4472e" stroke-width="6"/><circle cx="450" cy="272" r="11" fill="#2cc295"/><circle cx="450" cy="272" r="5" fill="#f4472e"/><path d="M456 268l34-18M442 292l30 8" stroke="#8a5a2c" stroke-width="4"/><path d="M488 246l14-2-6 12zM470 294l12 6-10 6z" fill="#ffc226"/>',
    () => `<path d="M352 366v70M552 366v70M376 352v58M528 352v58" stroke="#5a3513" stroke-width="12"/><path d="M336 328h232l-18-34H354z" fill="#2f9a5b"/><path d="M452 294v34" stroke="#fff" stroke-width="3"/><ellipse cx="452" cy="311" rx="20" ry="8" fill="none" stroke="#fff" stroke-width="3"/>
      <path d="M330 328h244v42H330z" fill="#a9662f"/><path d="M330 328h244v8H330z" fill="#e5a964"/>
      ${repetir(6, (i) => { const x = 366 + i * 34; const cor = i % 2 ? '#3145e6' : '#f4472e'; return `<path d="M${x} 284v66" stroke="#cdd5e3" stroke-width="4"/><path d="M${x - 6} 303h12v17h-12z" fill="${cor}"/><circle cx="${x}" cy="299" r="5" fill="#f0c090"/><path d="M${x} 340v16" stroke="#14123a" stroke-width="9" stroke-linecap="round"/>`; })}`,
    () => mesaDeSinuca(),
    () => `<path d="M330 420 394 246h116l64 174z" fill="url(#bar-luz)"/><path d="M452 196v24" stroke="#3a2013" stroke-width="5"/><path d="M386 248q8-28 26-30h80q18 2 26 30z" fill="#1f7a52"/><path d="M386 248h132v7H386z" fill="#ffdf7a"/>${mesaDeSinuca()}`,
  ][nivel](),

  mesas: (nivel) => {
    const mesa = (x, y) => {
      const pano = nivel >= 4;
      const madeira = nivel >= 3;
      const cadeira = (lado) => `<path d="M${x + lado * 84} ${y - 52}v92M${x + lado * 48} ${y + 4}v36" stroke="${madeira ? '#5a3513' : '#b8860b'}" stroke-width="8" stroke-linecap="round"/><path d="M${x + lado * 84} ${y}H${x + lado * 44}" stroke="${madeira ? '#a9662f' : '#ffc226'}" stroke-width="11" stroke-linecap="round"/><path d="M${x + lado * 84} ${y - 50}v28" stroke="${madeira ? '#a9662f' : '#ffc226'}" stroke-width="13" stroke-linecap="round"/>`;
      return `<ellipse cx="${x}" cy="${y + 42}" rx="98" ry="13" fill="#0003"/>${cadeira(-1)}${cadeira(1)}
        ${madeira ? `<path d="M${x} ${y - 14}v50M${x - 30} ${y + 42}l30-12 30 12" fill="none" stroke="#5a3513" stroke-width="11" stroke-linecap="round"/>` : `<path d="M${x - 34} ${y + 42}l56-58M${x + 34} ${y + 42}l-56-58" stroke="#8b93a8" stroke-width="7" stroke-linecap="round"/>`}
        ${pano ? `<path d="M${x - 62} ${y - 22}h124l10 40-17-7-17 9-19-9-19 9-19-9-19 9-17-9-17 7z" fill="#f4472e"/><path d="M${x - 62} ${y - 22}h124l3 11H${x - 65}z" fill="#ff7a5c"/><g fill="#fff3da">${repetir(5, (i) => `<path d="M${x - 54 + i * 25} ${y - 11}h12v11h-12zM${x - 41 + i * 25} ${y}h12v9h-12z"/>`)}</g>` : `<rect x="${x - 62}" y="${y - 26}" width="124" height="14" rx="5" fill="${madeira ? '#c98544' : '#ffc226'}"/><rect x="${x - 62}" y="${y - 26}" width="124" height="5" rx="2.5" fill="${madeira ? '#e5a964' : '#ffe08a'}"/>`}
        <path d="M${x - 26} ${y - 26}v-34q0-7 5-11v-16h10v16q5 4 5 11v34z" fill="#7a3d14"/><path d="M${x - 26} ${y - 52}h20v15h-20z" fill="#ffc226"/>
        ${[8, 30].map((d) => `<path d="M${x + d} ${y - 46}h15l-2 20h-11z" fill="#ffc226"/><path d="M${x + d} ${y - 50}h15v6h-15z" fill="#fff"/>`).join('')}
        ${pano ? `<path d="M${x - 50} ${y - 26}v-12h12v12z" fill="#2cc295"/><circle cx="${x - 44}" cy="${y - 43}" r="7" fill="#ff9dbb"/>` : ''}`;
    };
    return mesa(nivel === 1 ? 560 : 625, 498) + (nivel >= 2 ? mesa(398, 498) : '');
  },
};

const caixaDeMusica = (escuro, claro, luz) => `
  <path d="M632 424V262q0-60 60-60t60 60v162z" fill="${escuro}"/><path d="M644 424V264q0-50 48-50t48 50v160z" fill="${claro}"/>
  <path d="M656 292v-28q0-38 36-38t36 38v28z" fill="#14123a"/><circle cx="692" cy="268" r="25" fill="#26233f"/><circle cx="692" cy="268" r="9" fill="${luz}"/><circle cx="692" cy="268" r="2.5" fill="#14123a"/>
  <path d="M656 300h72v20h-72z" fill="#fff3da"/>${repetir(6, (i) => `<path d="M${660 + i * 11.4} 304h7v12h-7z" fill="${CORES[i % 4]}"/>`)}
  <path d="M656 330h72v76h-72z" fill="${escuro}"/>${repetir(5, (i) => `<path d="M${664 + i * 14} 336v64" stroke="${luz}" stroke-width="5"/>`)}
  <path d="M626 418h132v14H626z" fill="${escuro}"/>`;

const mesaDeSinuca = () => `
  <path d="M350 380v44M554 380v44" stroke="#4a2810" stroke-width="18"/>
  <path d="M322 350h260l-34-52H356z" fill="#8a4f22"/><path d="M342 342h220l-24-37H366z" fill="#1f9a5f"/><path d="M322 350h260v34H322z" fill="#a9662f"/><path d="M322 350h260v8H322z" fill="#e5a964"/>
  <g fill="#14123a"><ellipse cx="346" cy="343" rx="10" ry="5"/><ellipse cx="558" cy="343" rx="10" ry="5"/><ellipse cx="369" cy="305" rx="8" ry="4"/><ellipse cx="535" cy="305" rx="8" ry="4"/><ellipse cx="452" cy="345" rx="9" ry="4"/></g>
  ${[[424, 322, '#f4472e'], [440, 316, '#ffc226'], [440, 328, '#4458ff'], [456, 322, '#14123a'], [500, 326, '#fff']].map(([x, y, cor]) => `<circle cx="${x}" cy="${y}" r="7" fill="${cor}"/><circle cx="${x - 2}" cy="${y - 3}" r="2" fill="#fff9"/>`).join('')}
  <path d="M510 324l92-34" stroke="#e5a964" stroke-width="5" stroke-linecap="round"/>`;

const SALAO = `
  <defs>
    <linearGradient id="bar-parede" x2="0" y2="1"><stop stop-color="#1f7f7a"/><stop offset="1" stop-color="#2a9a8d"/></linearGradient>
    <linearGradient id="bar-luz" x2="0" y2="1"><stop stop-color="#ffe9a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9a3" stop-opacity="0"/></linearGradient>
    <radialGradient id="bar-neon"><stop stop-color="#ff4fa3" stop-opacity=".6"/><stop offset="1" stop-color="#ff4fa3" stop-opacity="0"/></radialGradient>
    <pattern id="bar-azulejo" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M0 0h40v40H0z" fill="#e9eef8"/><path d="M0 0h40M0 0v40" stroke="#b9c4de" stroke-width="2.5"/><path d="M20 8l12 12-12 12L8 20z" fill="#5a78d6"/><circle cx="20" cy="20" r="4" fill="#e9eef8"/></pattern>
    <pattern id="bar-chao" width="100" height="50" patternUnits="userSpaceOnUse"><path d="M0 0h100v50H0z" fill="#e8cfa6"/><path d="M50 0l50 25-50 25L0 25z" fill="#b5492f"/></pattern>
  </defs>
  <path d="M0 0h800v430H0z" fill="url(#bar-parede)"/><path d="M0 280h800v140H0z" fill="url(#bar-azulejo)"/><path d="M0 274h800v9H0z" fill="#8a4f22"/>
  <path d="M0 420h800v140H0z" fill="url(#bar-chao)"/><path d="M0 412h800v10H0z" fill="#5a3513"/>`;
// Onde fica cada peça que ainda falta, para o dono ver o lugar vazio: [x, y, largura, altura].
const LUGAR = { letreiro: [262, 64, 276, 116], diversao: [330, 250, 246, 170], jukebox: [626, 214, 132, 206], balcao: [14, 316, 274, 170], mesas: [460, 440, 200, 100], luzes: [14, 10, 772, 34] };
const vaga = ([x, y, largura, altura]) => `<g fill="#fff3da"><rect x="${x}" y="${y}" width="${largura}" height="${altura}" rx="14" fill="#0d0f3055" stroke="#fff3da" stroke-width="3" stroke-dasharray="10 9"/><path d="M${x + largura / 2 - 3} ${y + altura / 2 - 12}h6v24h-6zM${x + largura / 2 - 12} ${y + altura / 2 - 3}h24v6h-24z"/></g>`;
const ORDEM = ['letreiro', 'diversao', 'jukebox', 'balcao', 'mesas', 'luzes']; // do fundo para a frente

/** A cena inteira, em SVG. "pecas" é a lista que o banco manda: [{ id, nivel, nome }]. Com "vagas", marca o lugar do que falta. Sem "comNome", o letreiro sai em branco. */
export function desenharBoteco({ nome, pecas }, { vagas = false, comNome = true } = {}) {
  const nivelDe = Object.fromEntries(pecas.map(({ id, nivel }) => [id, nivel]));
  const tem = pecas.filter(({ nivel }) => nivel > 0).map((peca) => peca.nome);
  const descricao = `Boteco de ${nome}: ${tem.length ? tem.join(', ') : 'ainda vazio'}`;
  return `<svg class="bar" viewBox="0 0 ${LARGURA} ${ALTURA}" role="img" aria-label="${seguro(descricao)}">${SALAO}
    ${vagas ? ORDEM.filter((id) => !nivelDe[id]).map((id) => vaga(LUGAR[id])).join('') : ''}
    ${ORDEM.filter((id) => nivelDe[id] > 0).map((id) => `<g class="peca peca-${id}">${PECAS[id](nivelDe[id], comNome ? nome : null)}</g>`).join('')}</svg>`;
}

export const IDS = Object.keys(PECAS);
