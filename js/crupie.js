// O crupiê (dealer): o desenho dele e o movimento das cartas em todas as mesas.
// Como usar: a tela desenha as cartas já no lugar final, com criarCarta(carta, { lugar, ordem }),
// e chama entregar(palco). Aqui cada carta nova sai do baralho, voa até o lugar dela e vira.
import { tocar } from './som.js';
import { achar, criar, esperar } from './util.js';

// Tempos em milésimos de segundo.
const PASSO = 150; // intervalo entre uma carta e a seguinte
const VOO = 430;
const VIRADA = 320;
const DESLIZE = 240;
const RECOLHIDA = 320;

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Desenho ----------

const CORPO = `
  <svg viewBox="0 0 200 150">
    <path fill="var(--creme)" d="M58 126c0-32 10-48 30-52h24c20 4 30 20 30 52Z"/>
    <path fill="#2a2f7d" d="M72 126V80l16-7 12 22 12-22 16 7v46Z"/>
    <path fill="#a9683f" d="M90 60h20v14l-10 12-10-12Z"/>
    <path fill="var(--tomate)" d="M100 84 86 77v15l14-6 14 6V77Z"/>
    <circle cx="100" cy="102" r="2.6" fill="var(--gema)"/><circle cx="100" cy="112" r="2.6" fill="var(--gema)"/>
    <circle cx="76" cy="46" r="5" fill="#a9683f"/><circle cx="124" cy="46" r="5" fill="#a9683f"/>
    <path fill="#c17f50" d="M77 34h46v14c0 14-10 23-23 23s-23-9-23-23Z"/>
    <path fill="#2b1a14" d="M76 40c-3-22 9-31 24-31s27 9 24 31l-5-9H81Z"/>
    <g class="crupie-olhos"><circle cx="91" cy="46" r="2.8" fill="#2b1a14"/><circle cx="109" cy="46" r="2.8" fill="#2b1a14"/></g>
    <path fill="#2b1a14" d="M100 55c-4-3-10-2-13 4 5 2 10 1 13-1 3 2 8 3 13 1-3-6-9-7-13-4Z"/>
    <path fill="none" stroke="#7d3f22" stroke-width="2.2" stroke-linecap="round" d="M94 63c4 3 8 3 12 0"/>
    <path fill="#16926d" d="M75 33c8-6 42-6 50 0l5 8c-14-5-46-5-60 0Z"/>
    <path fill="var(--menta)" d="M75 27c10-5 40-5 50 0v7c-10-5-40-5-50 0Z"/>
    <path fill="none" stroke="var(--creme)" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" d="M67 90 50 110l18 8"/>
    <rect x="8" y="118" width="184" height="32" rx="9" fill="#7a3f12"/>
    <rect x="8" y="118" width="184" height="8" rx="4" fill="#c46a2b"/>
    <circle cx="72" cy="117" r="8" fill="#c17f50"/>
  </svg>`;

const BRACO = `
  <svg viewBox="0 0 200 150">
    <g class="crupie-braco">
      <path fill="none" stroke="var(--creme)" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" d="M132 90 144 102l-6 9"/>
      <circle cx="137" cy="114" r="8.5" fill="#c17f50"/>
    </g>
  </svg>`;

// Um crupiê só para a página: a mesa pode ser redesenhada sem interromper o gesto dele.
const elemento = criar('div', { classe: 'crupie', 'aria-hidden': 'true', html: `${CORPO}<div class="carta carta-verso baralho"></div>${BRACO}` });
export const crupie = () => elemento;

/** O braço vai na direção da carta e os olhos acompanham. */
function gesto(inicio, distancia) {
  const lado = Math.max(-1, Math.min(1, distancia / 160)); // -1 = esquerda, 1 = direita
  const opcoes = { delay: inicio - performance.now(), duration: PASSO * 1.7, easing: 'ease-out' };
  achar('.crupie-braco', elemento).animate([{ transform: 'none' }, { transform: `rotate(${14 - lado * 34}deg)`, offset: 0.4 }, { transform: 'none' }], opcoes);
  achar('.crupie-olhos', elemento).animate([{ transform: 'none' }, { transform: `translate(${lado * 3}px, 2px)`, offset: 0.3 }, { transform: 'none' }], opcoes);
}

// ---------- Entrega ----------

// O que já apareceu em cada lugar da mesa: { x, y, largura, aberta, movimento }.
// Se a mesa for redesenhada no meio do voo, a carta nova continua do ponto em que a antiga estava.
const vistas = new Map();
let livre = 0; // hora em que o crupiê pode dar a próxima carta
let ultimoFim = 0;

/** A carta deste lugar já terminou de chegar? */
export const chegou = (lugar) => vistas.get(lugar)?.movimento.fim <= performance.now();

/** Anima as cartas que mudaram desde a última vez e espera todas chegarem. */
export async function entregar(palco) {
  const agora = performance.now();
  const canto = palco.getBoundingClientRect();
  const medir = (item) => {
    const { left, top, width, height } = item.getBoundingClientRect();
    return { x: left - canto.left + width / 2, y: top - canto.top + height / 2, largura: width };
  };
  const monte = medir(achar('.baralho', elemento));
  const cartas = [...palco.querySelectorAll('[data-lugar]')]
    .sort((a, b) => a.dataset.ordem - b.dataset.ordem)
    .map((carta) => ({ carta, destino: medir(carta) })); // mede tudo antes de começar a mexer
  const naFila = (duracao) => {
    const inicio = Math.max(agora, livre);
    livre = inicio + PASSO;
    return { inicio, fim: inicio + duracao };
  };

  let fim = agora;
  for (const { carta, destino } of cartas) {
    const { lugar, de } = carta.dataset;
    const aberta = 'aberta' in carta.dataset;
    const antes = vistas.get(lugar);
    const saiuDaMao = vistas.get(de);
    let movimento = antes?.movimento;

    if (!antes && saiuDaMao) { // alguém jogou uma carta da própria mão
      const vira = aberta && !saiuDaMao.aberta;
      movimento = { inicio: agora, fim: agora + VOO + (vira ? VIRADA : 0), origem: saiuDaMao, vira };
    } else if (!antes) { // carta nova, do baralho
      movimento = { ...naFila(VOO + (aberta ? VIRADA : 0)), origem: monte, vira: aberta, doMonte: true };
      if (!semMovimento()) gesto(movimento.inicio, destino.x - monte.x);
    } else if (aberta && !antes.aberta) { // estava fechada e abriu
      movimento = { ...naFila(VIRADA), origem: destino, vira: true };
    } else if (!(movimento?.fim > agora) && Math.hypot(antes.x - destino.x, antes.y - destino.y) > 2) { // só se ajeitou na mão
      movimento = { inicio: agora, fim: agora + DESLIZE, origem: antes, vira: false, ajuste: true };
    }

    if (movimento && movimento !== antes?.movimento && !movimento.ajuste) tocar('carta', { daqui: movimento.inicio - agora });
    vistas.set(lugar, { ...destino, aberta, movimento });
    if (!(movimento?.fim > agora) || semMovimento()) continue;
    mover(carta, movimento, destino, agora);
    if (!movimento.ajuste) fim = Math.max(fim, movimento.fim); // ajeitar a mão não é dar cartas: ninguém precisa esperar
  }

  // Enquanto as cartas andam, o CSS esconde o que entregaria o resultado antes da hora.
  ultimoFim = fim;
  palco.classList.toggle('dando', fim > agora);
  await esperar(fim - agora);
  if (ultimoFim === fim) palco.classList.remove('dando');
}

const pose = (x, y, giro, escala, virada) => `perspective(700px) translate(${x}px, ${y}px) rotate(${giro}deg) scale(${escala}) rotateY(${virada}deg)`;

/** Leva a carta da origem até o destino e, se for preciso, vira no fim. */
function mover(carta, { inicio, fim, origem, vira, doMonte }, destino, agora) {
  const duracao = fim - inicio;
  const pouso = vira ? 1 - VIRADA / duracao : 1; // parte do tempo em que ela chega
  const meio = (pouso + 1) / 2; // de lado: é aqui que o verso dá lugar à frente
  const x = origem.x - destino.x;
  const y = origem.y - destino.y;
  const giro = doMonte ? (x > 0 ? 170 : -170) : 0;
  const parada = pose(0, 0, 0, 1, 0);

  const quadros = [
    { offset: 0, opacity: doMonte ? 0 : 1, zIndex: 9, transform: pose(x, y, giro, origem.largura / destino.largura, 0), easing: 'cubic-bezier(.2, .7, .3, 1)' },
    doMonte && { offset: 0.01, opacity: 1 }, // antes de sair do baralho, ela não aparece
    { offset: pouso, transform: parada, easing: 'ease-in' },
    vira && { offset: meio, transform: pose(0, 0, 0, 1.08, 90) },
    vira && { offset: meio, transform: pose(0, 0, 0, 1.08, -90), easing: 'ease-out' },
    { offset: 1, opacity: 1, zIndex: 9, transform: parada },
  ].filter(Boolean);
  const opcoes = { duration: duracao, fill: 'backwards' };
  carta.animate(quadros, opcoes).currentTime = agora - inicio;
  if (!vira) return;
  // O verso é uma camada por cima da carta (::before) que some no meio da virada.
  const verso = [{ offset: 0, opacity: 1 }, { offset: meio, opacity: 1 }, { offset: meio, opacity: 0 }, { offset: 1, opacity: 0 }];
  carta.animate(verso, { ...opcoes, pseudoElement: '::before' }).currentTime = agora - inicio;
}

/** Fim da mão: as cartas voltam para o baralho. Chame antes de desenhar a mão nova. */
export function recolher(palco) {
  vistas.clear();
  livre = 0;
  const cartas = [...palco.querySelectorAll('[data-lugar]')];
  if (cartas.length === 0 || semMovimento()) return;

  // Quem anda são cópias, por cima da página. Assim a mesa já pode ser redesenhada.
  const monte = achar('.baralho', elemento).getBoundingClientRect();
  const camada = criar('div', { classe: 'camada-cartas', 'aria-hidden': 'true', inert: true });
  document.body.append(camada);
  for (const carta of cartas) {
    const lugar = carta.getBoundingClientRect();
    const copia = carta.cloneNode(true);
    copia.style.cssText = `left: ${lugar.left + scrollX}px; top: ${lugar.top + scrollY}px; --l: ${lugar.width}px`;
    camada.append(copia);
    const x = monte.left + monte.width / 2 - lugar.left - lugar.width / 2;
    const y = monte.top + monte.height / 2 - lugar.top - lugar.height / 2;
    copia.animate(
      [{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) rotate(120deg) scale(${monte.width / lugar.width})` }],
      { duration: RECOLHIDA, easing: 'ease-in', fill: 'forwards' },
    );
  }
  setTimeout(() => camada.remove(), RECOLHIDA);
  livre = performance.now() + RECOLHIDA;
}
