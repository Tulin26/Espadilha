// Tela da Roleta. As regras ficam em js/regras/roleta.js.
import { gravar, ler } from '../armazenamento.js';
import { apostar, lerCarteira, pagar } from '../banco.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { mostrarUltimas } from '../painel-aposta.js';
import { erroDaAposta } from '../regras/carteira.js';
import { GRUPOS, RODA, conferir, corDoNumero, girar, totalApostado } from '../regras/roleta.js';
import { tocar } from '../som.js';
import { CAMINHO_DO_NAIPE } from '../tracos.js';
import { achar, avisarAoSair, criar, emFichas, enquadrarMesa, esperar, fichas } from '../util.js';

const VALORES = [5, 10, 50, 100, 500];
const TEMPO_DO_GIRO = 4200; // em milésimos de segundo
const TEMPO_DO_RESULTADO = 1700; // no celular, quanto a roda ainda fica na tela depois de parar
const NUMEROS_GUARDADOS = 12;
const PASSO = 360 / RODA.length; // ângulo de cada casa da roda

const nomeDoNumero = (numero) => (numero === 0 ? '0' : `${numero}, ${corDoNumero(numero)}`);
/** Valor curto, para caber em cima da ficha: 1500 vira 1,5k. */
const curto = (valor) => (valor < 1000 ? fichas(valor) : valor < 1e6 ? `${fichas(Math.floor(valor / 100) / 10)}k` : `${fichas(Math.floor(valor / 1e5) / 10)}M`);

let ficha = 10; // valor da ficha escolhida
let apostas = {}; // o que está na mesa: { '17': 10, 'vermelho': 50 }
let antes = []; // como a mesa estava antes de cada toque, para desfazer
let ocupado = false; // true do toque no botão até o prêmio cair
let angulo = { roda: 0, bola: 0 };

function iniciar() {
  const roda = achar('#roda');
  roda.innerHTML = desenhoDaRoda();
  achar('#pano').append(
    lugar('0', '0', 'Número 0', 'numero verde', '--linha: 1; --coluna: 1; --linha-em-pe: 1; --coluna-em-pe: 1'),
    ...Array.from({ length: 36 }, (_, i) => lugar(String(i + 1), String(i + 1), `Número ${nomeDoNumero(i + 1)}`, `numero ${corDoNumero(i + 1)}`,
      `--linha: ${Math.floor(i / 12) + 1}; --coluna: ${i % 12 + 2}; --linha-em-pe: ${Math.floor(i / 6) + 2}; --coluna-em-pe: ${i % 6 + 1}`)),
    ...GRUPOS.slice(0, 3).map(({ id, nome }, i) => lugar(id, nome, `Dúzia: ${nome}`, 'duzia', `--linha: ${i + 1}; --linha-em-pe: ${i * 2 + 2}`)),
    criar('div', { classe: 'fora' }, ...GRUPOS.slice(3).map(({ id, nome }) => lugar(id, nome, nome, `grupo ${id}`))),
  );
  achar('#valores').append(...VALORES.map((valor) => criar('button', { classe: `valor valor-${valor}`, type: 'button', texto: String(valor), 'aria-label': `Ficha de ${valor}`, 'data-valor': valor, onclick: () => escolherFicha(valor) })));
  achar('#desfazer').addEventListener('click', () => { apostas = antes.pop(); mostrarMesa(); });
  achar('#dobrar').addEventListener('click', () => mudarMesa(Object.fromEntries(Object.entries(apostas).map(([onde, valor]) => [onde, valor * 2]))));
  achar('#limpar').addEventListener('click', () => { mudarMesa({}); dizer('Ponha suas fichas na mesa.'); });
  achar('#principal').addEventListener('click', jogar);

  avisarAoSair(() => ocupado);
  mostrarUltimas('roleta');
  mostrarSaidos();
  escolherFicha(ficha);
  mostrarMesa();
  dizer('Ponha suas fichas na mesa.');
}

function lugar(id, texto, descricao, classe, style = null) {
  return criar('button', { classe: `lugar ${classe}`, type: 'button', texto, style, 'data-lugar': id, 'data-descricao': descricao, onclick: () => mudarMesa({ ...apostas, [id]: (apostas[id] ?? 0) + ficha }) });
}

function escolherFicha(valor) {
  ficha = valor;
  for (const botao of achar('#valores').children) botao.setAttribute('aria-pressed', String(Number(botao.dataset.valor) === valor));
}

/** Troca as fichas da mesa, se a pessoa tiver saldo para elas. */
function mudarMesa(novas) {
  const total = totalApostado(novas);
  const erro = total > 0 ? erroDaAposta(total, lerCarteira().saldo) : null;
  achar('#erro').textContent = erro ?? '';
  if (erro) return;
  antes = [...antes, apostas].slice(-50);
  apostas = novas;
  if (total > 0) tocar('ficha');
  mostrarMesa();
}

function mostrarMesa() {
  const total = totalApostado(apostas);
  for (const botao of document.querySelectorAll('.lugar')) {
    const valor = apostas[botao.dataset.lugar];
    botao.classList.remove('saiu', 'certo');
    achar('.posta', botao)?.remove();
    if (valor) botao.append(criar('span', { classe: 'posta', 'aria-hidden': 'true', texto: curto(valor) }));
    botao.setAttribute('aria-label', `${botao.dataset.descricao}${valor ? `. Você pôs ${emFichas(valor)}` : ''}`);
  }
  achar('#principal').textContent = ocupado ? 'Girando…' : total > 0 ? `Girar com ${emFichas(total)}` : 'Girar';
  achar('#desfazer').disabled = ocupado || antes.length === 0;
  achar('#dobrar').disabled = achar('#limpar').disabled = ocupado || total === 0;
  achar('#principal').disabled = ocupado;
  for (const botao of document.querySelectorAll('.lugar, .valor')) botao.disabled = ocupado;
}

async function jogar() {
  const total = totalApostado(apostas);
  if (ocupado) return;
  const erro = total === 0 ? 'Toque na mesa para pôr uma ficha.' : erroDaAposta(total, lerCarteira().saldo);
  achar('#erro').textContent = erro ?? '';
  if (erro) return;

  ocupado = true;
  mostrarMesa();
  let id;
  try {
    id = await apostar('roleta', total);
  } catch (falha) {
    achar('#erro').textContent = falha.message;
    ocupado = false;
    mostrarMesa();
    return;
  }
  const palco = achar('.palco');
  palco.classList.add('girando');
  dizer('Girando…');
  enquadrarMesa();

  const numero = girar();
  await rodar(numero);
  const { certos, premio } = conferir(apostas, numero);
  gravar('roleta', [numero, ...ler('roleta', [])].slice(0, NUMEROS_GUARDADOS));
  mostrarSaidos();
  mostrarResultado(numero, total, premio);
  festejarRodada(total, premio);
  await Promise.all([pagar(id, premio), esperar(TEMPO_DO_RESULTADO)]); // a festa acontece em cima da roda
  palco.classList.remove('girando');
  ocupado = false;
  antes = []; // desfazer vale só para a aposta de agora
  mostrarMesa();
  achar(`[data-lugar='${numero}']`).classList.add('saiu');
  for (const onde of certos) achar(`[data-lugar='${onde}']`).classList.add('certo');
  if (document.activeElement === document.body) achar('#principal').focus({ preventScroll: true }); // quem joga pelo teclado continua no botão
}

/** Gira a roda para um lado e a bola para o outro, até a bola parar na casa sorteada. */
async function rodar(numero) {
  const [prato, bola, pino] = ['.prato', '.bola', '.bola circle'].map((seletor) => achar(seletor));
  achar('.roda-numero').textContent = '';
  achar('.miolo').setAttribute('class', 'miolo');
  const de = { ...angulo };
  angulo.roda = de.roda + 400 + Math.random() * 360;
  const casa = angulo.roda + RODA.indexOf(numero) * PASSO;
  angulo.bola = casa - 360 * Math.ceil((casa - de.bola) / 360 + 5); // pelo menos cinco voltas para trás

  const giro = (graus) => `rotate(${graus}deg)`;
  const parar = () => {
    angulo = { roda: angulo.roda % 360, bola: angulo.bola % 360 };
    prato.style.transform = giro(angulo.roda);
    bola.style.transform = giro(angulo.bola);
    achar('.roda-numero').textContent = numero;
    achar('.miolo').classList.add(corDoNumero(numero));
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    parar();
    return;
  }
  // Os estalos da bola vão ficando mais espaçados.
  for (let quando = 80, pausa = 55; quando < TEMPO_DO_GIRO * 0.72; quando += pausa, pausa *= 1.055) tocar('gira', { daqui: quando, tom: 1.6 });
  for (const [parte, tom] of [[0.76, 1.5], [0.86, 1.2], [0.93, 1]]) tocar('parou', { daqui: TEMPO_DO_GIRO * parte, tom });

  const tempo = { duration: TEMPO_DO_GIRO, fill: 'forwards' };
  const animacoes = [
    prato.animate([{ transform: giro(de.roda) }, { transform: giro(angulo.roda) }], { ...tempo, easing: 'cubic-bezier(.2, .5, .5, 1)' }),
    bola.animate([{ transform: giro(de.bola) }, { transform: giro(angulo.bola) }], { ...tempo, easing: 'cubic-bezier(.16, .45, .4, 1)' }),
    // A bola corre pela borda, cai e quica duas vezes até assentar na casa.
    pino.animate([
      { transform: 'translateY(-27px)', offset: 0 }, { transform: 'translateY(-27px)', offset: 0.62, easing: 'ease-in' },
      { transform: 'translateY(0)', offset: 0.76, easing: 'ease-out' }, { transform: 'translateY(-9px)', offset: 0.81, easing: 'ease-in' },
      { transform: 'translateY(0)', offset: 0.86, easing: 'ease-out' }, { transform: 'translateY(-4px)', offset: 0.895, easing: 'ease-in' },
      { transform: 'translateY(0)', offset: 0.93 }, { transform: 'none', offset: 1 },
    ], tempo),
  ];
  // Com a página escondida o navegador pode parar a animação. O relógio garante que o giro termina.
  await Promise.race([Promise.all(animacoes.map((animacao) => animacao.finished)), esperar(TEMPO_DO_GIRO + 400)]);
  parar();
  for (const animacao of animacoes) animacao.cancel();
}

function mostrarResultado(numero, total, premio) {
  const saiu = `Saiu ${nomeDoNumero(numero)}.`;
  if (premio > total) dizer(`${saiu} Você recebeu ${emFichas(premio)}.`, 'ganhou');
  else if (premio === total) dizer(`${saiu} Sua aposta voltou.`);
  else if (premio > 0) dizer(`${saiu} Voltaram ${fichas(premio)} de ${emFichas(total)}.`, 'perdeu');
  else dizer(`${saiu} Você perdeu ${emFichas(total)}.`, 'perdeu');
}

function mostrarSaidos() {
  achar('#saidos').replaceChildren(...ler('roleta', []).map((numero) => criar('li', { classe: corDoNumero(numero), texto: numero, 'aria-label': nomeDoNumero(numero) })));
}

function dizer(texto, classe = '') {
  const recado = achar('#recado');
  recado.textContent = texto;
  recado.className = `recado ${classe}`;
}

/** A roda fica em um quadro com o centro no zero, para girar em volta dele. */
function desenhoDaRoda() {
  const ponto = (raio, graus) => `${(raio * Math.sin(graus * Math.PI / 180)).toFixed(2)} ${(-raio * Math.cos(graus * Math.PI / 180)).toFixed(2)}`;
  const casas = RODA.map((numero, i) => {
    const [a, b] = [(i - 0.5) * PASSO, (i + 0.5) * PASSO];
    return `<path class="${corDoNumero(numero)}" d="M${ponto(48, a)}L${ponto(90, a)}A90 90 0 0 1 ${ponto(90, b)}L${ponto(48, b)}A48 48 0 0 0 ${ponto(48, a)}Z"/>
      <text transform="rotate(${(i * PASSO).toFixed(2)})" y="-78.5">${numero}</text>`;
  }).join('');
  return `
    <svg viewBox="-104 -104 208 208" role="img" aria-label="Roda da roleta">
      <circle r="103" fill="#5b2a10"/><circle r="99" fill="#8a4a1f"/><circle r="93" fill="#dd9300"/>
      <g class="prato">
        ${casas}
        <circle r="75" fill="none" stroke="#ffe2a0" stroke-width=".8" opacity=".7"/>
        <circle r="48" fill="#6d3415" stroke="#dd9300" stroke-width="2.5"/>
        ${[0, 90, 180, 270].map((graus) => `<path transform="rotate(${graus}) translate(-7 -46) scale(.14)" fill="#dd9300" d="${CAMINHO_DO_NAIPE.espadas}"/>`).join('')}
      </g>
      <circle class="miolo" r="28"/><text class="roda-numero" y="1"></text>
      <g class="bola"><circle cy="-61" r="4.8"/></g>
    </svg>`;
}

if (await montarPagina({ exigeLogin: true })) iniciar();
