// Sons e vibração. Os sons são feitos na hora pelo próprio navegador, sem arquivos para baixar.
// Cada nota é [frequência, quando começa, duração, volume, tipo de onda]. O tipo 'chiado' é um sopro, usado nas cartas e na explosão.
import { gravar, ler } from './armazenamento.js';
import { criar } from './util.js';

const nota = (tom, quando, duracao, volume = 0.2, onda = 'triangle') => [tom, quando, duracao, volume, onda];
const SONS = {
  ficha: [nota(1900, 0, 0.05, 0.12), nota(2500, 0.05, 0.09, 0.12)],
  carta: [nota(2600, 0, 0.06, 0.16, 'chiado')],
  pedra: [nota(310, 0, 0.06, 0.34), nota(1300, 0, 0.03, 0.2, 'chiado')],
  bola: [nota(520, 0, 0.07, 0.16), nota(780, 0.06, 0.1, 0.14)],
  gema: [nota(740, 0, 0.12, 0.18), nota(1110, 0.05, 0.16, 0.12)],
  gira: [nota(300, 0, 0.03, 0.07, 'square')],
  pino: [nota(880, 0, 0.07, 0.09, 'sine')],
  parou: [nota(170, 0, 0.09, 0.3), nota(900, 0, 0.03, 0.1, 'chiado')],
  mina: [nota(140, 0, 0.5, 0.5, 'chiado'), nota(70, 0, 0.45, 0.45, 'sine')],
  decolou: [nota(700, 0, 0.7, 0.12, 'chiado')],
  vez: [nota(660, 0, 0.1, 0.16), nota(880, 0.11, 0.16, 0.16)],
  perdeu: [nota(330, 0, 0.16, 0.13), nota(247, 0.14, 0.26, 0.13)],
  ganhou: [523, 659, 784, 1047].map((tom, i) => nota(tom, i * 0.085, 0.24, 0.2)),
  grande: [523, 659, 784, 1047, 784, 1047, 1319, 1568].map((tom, i) => nota(tom, i * 0.1, 0.32, 0.22)),
};
SONS.premio = [...SONS.ganhou.slice(1), nota(2093, 0.32, 0.4, 0.1, 'sine')];

// O iPhone não deixa os sites vibrarem: lá esta função não existe e só o som funciona.
const VIBRA = { ficha: 8, gema: 12, parou: 10, pedra: 10, mina: [90, 40, 140], vez: 60, ganhou: [30, 50, 60], grande: [40, 50, 40, 50, 160], premio: [30, 50, 60] };

let ligado = ler('som', true);
let audio = null;
let chiado = null;

/** O navegador só deixa tocar depois que a pessoa encosta na página. No iPhone, ele pode parar o som quando ela troca de aplicativo. */
function acordar() {
  if (!ligado) return;
  try {
    audio ??= new (window.AudioContext ?? window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch (erro) {
    console.warn('Este navegador não toca sons.', erro);
  }
}
for (const toque of ['pointerdown', 'touchend', 'keydown']) document.addEventListener(toque, acordar, { capture: true, passive: true });

function sopro() {
  chiado ??= audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  if (!chiado.pronto) {
    const pontos = chiado.getChannelData(0);
    for (let i = 0; i < pontos.length; i++) pontos[i] = Math.random() * 2 - 1;
    chiado.pronto = true;
  }
  const fonte = audio.createBufferSource();
  fonte.buffer = chiado;
  return fonte;
}

/**
 * Toca um som pelo nome. "daqui" atrasa, em milésimos de segundo, e "tom" deixa mais agudo (1 é o normal).
 * Aqui não se espera nada: se o som não puder tocar, o jogo segue igual.
 */
export function tocar(nome, { daqui = 0, tom = 1 } = {}) {
  if (!ligado || document.hidden) return;
  // Sem um toque antes, o navegador recusa e reclama.
  if (VIBRA[nome] && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(VIBRA[nome]);
  if (audio?.state !== 'running') return;
  const agora = audio.currentTime + daqui / 1000;
  for (const [frequencia, quando, duracao, volume, onda] of SONS[nome]) {
    const comeco = agora + quando;
    const forca = audio.createGain();
    forca.gain.setValueAtTime(volume, comeco);
    forca.gain.exponentialRampToValueAtTime(0.001, comeco + duracao);
    let fonte;
    if (onda === 'chiado') {
      fonte = sopro();
      const filtro = audio.createBiquadFilter();
      filtro.type = nome === 'mina' ? 'lowpass' : 'bandpass';
      filtro.frequency.value = frequencia * (nome === 'mina' ? 5 : 1);
      fonte.connect(filtro).connect(forca);
    } else {
      fonte = audio.createOscillator();
      fonte.type = onda;
      fonte.frequency.value = frequencia * tom;
      fonte.connect(forca);
    }
    forca.connect(audio.destination);
    fonte.start(comeco);
    fonte.stop(comeco + duracao);
  }
}

const DESENHO = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="caixa" d="M4 9.5v5h3.6L13 19V5L7.6 9.5Z"/><path class="ondas" d="M16 9.2a4 4 0 0 1 0 5.6M18.4 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="mudo" d="m16.4 9.6 4.8 4.8M21.2 9.6l-4.8 4.8"/></svg>`;

/** Botão de ligar e desligar. A escolha fica guardada neste aparelho. */
export function botaoDeSom() {
  const botao = criar('button', { classe: 'botao-som', type: 'button', 'aria-label': 'Som e vibração', title: 'Som e vibração', html: DESENHO });
  const mostrar = () => botao.setAttribute('aria-pressed', String(ligado));
  botao.addEventListener('click', () => {
    ligado = !ligado;
    gravar('som', ligado);
    window.dispatchEvent(new Event('som')); // se houver outro botão na página, ele acompanha
    if (!ligado) navigator.vibrate?.(0);
    acordar();
    tocar('ficha', { daqui: 60 });
  });
  window.addEventListener('som', mostrar);
  mostrar();
  return botao;
}
