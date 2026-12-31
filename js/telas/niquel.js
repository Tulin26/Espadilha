// Tela do Caça-níquel. As regras ficam em js/regras/niquel.js.
import { apostar, pagar } from '../banco.js';
import { desenhoDaFigura } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { arredondar } from '../regras/carteira.js';
import { CORINGA, FIGURAS, LINHAS, figuraQualquer, girar } from '../regras/niquel.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, emFichas, enquadrarMesa } from '../util.js';

const PARADAS = [650, 950, 1250]; // quando cada coluna para, em milésimos de segundo
const SUSPENSE = 900; // a última coluna demora mais quando as duas primeiras prometem
const PROMETE = 5; // a partir de quanto a linha paga, para valer o suspense
const POR_SEGUNDO = 18; // figuras que passam por uma coluna em um segundo

const nomeDaFigura = Object.fromEntries(FIGURAS.map(({ id, nome }) => [id, nome]));
const pagaDaFigura = Object.fromEntries(FIGURAS.map(({ id, paga }) => [id, paga]));

let ocupado = false; // true do toque no botão até o prêmio cair
// Antes do primeiro giro, a máquina mostra uma grade sem prêmio.
let grade = ['gema', 'copas', 'ficha', 'aviao', 'zap', 'contos', 'copas', 'ficha', 'espadilha'];

const figura = (id) => `<div class="figura">${desenhoDaFigura(id)}</div>`;
const daColuna = (nove, coluna) => [0, 1, 2].map((linha) => nove[linha * 3 + coluna]);

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));
  const botao = achar('#principal');
  const colunas = [0, 1, 2].map(() => criar('div', { classe: 'coluna' }));
  const linhas = criar('div', { classe: 'linhas-premiadas', 'aria-hidden': 'true' });
  achar('#maquina').append(...colunas, linhas);
  achar('#premios').append(...FIGURAS.map(({ id, nome, paga }) => criar('li', { 'data-figura': id, html: desenhoDaFigura(id) },
    criar('span', { classe: 'so-leitor', texto: `${nome}: ` }), criar('b', { texto: `${paga}x` }))));

  botao.addEventListener('click', jogar);
  avisarAoSair(() => ocupado);
  mostrarUltimas('niquel');
  dizer('Três iguais na linha pagam.');
  colunas.forEach((coluna, i) => { coluna.innerHTML = daColuna(grade, i).map(figura).join(''); });

  async function jogar() {
    const valor = painel.lerValor();
    if (ocupado || valor === null) return;
    travar(true);
    let id;
    try {
      id = await apostar('niquel', valor);
    } catch (erro) {
      painel.mostrarErro(erro.message);
      travar(false);
      return;
    }
    tocar('ficha');
    dizer('Girando…');
    achar('#maquina').classList.remove('premiada');
    linhas.replaceChildren();
    marcarPremios([]);
    enquadrarMesa();

    const giro = girar();
    await rodar(giro.grade);
    const premio = arredondar(valor * giro.paga);
    mostrarResultado(giro, valor, premio);
    festejarRodada(valor, premio);
    await pagar(id, premio);
    travar(false);
    if (document.activeElement === document.body) botao.focus({ preventScroll: true }); // quem joga pelo teclado continua no botão
  }

  /** Gira as três colunas e espera a última parar. */
  async function rodar(nova) {
    const antiga = grade;
    grade = nova;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      colunas.forEach((coluna, i) => { coluna.innerHTML = daColuna(nova, i).map(figura).join(''); });
      return;
    }
    const tempos = PARADAS.map((tempo, i) => tempo + (i === 2 && prometeMuito(nova) ? SUSPENSE : 0));
    for (let quando = 60; quando < tempos[2] - 120; quando += 75) tocar('gira', { daqui: quando });
    await Promise.all(colunas.map((coluna, i) => girarColuna(coluna, daColuna(antiga, i), daColuna(nova, i), tempos[i], i)));
  }

  async function girarColuna(coluna, de, para, tempo, i) {
    const passam = Array.from({ length: Math.round((tempo / 1000) * POR_SEGUNDO) }, () => figuraQualquer());
    const tira = criar('div', { classe: 'tira', html: [...para, ...passam, ...de].map(figura).join('') });
    coluna.replaceChildren(tira);
    const quantas = passam.length + 6;
    const inicio = `translateY(${(-(quantas - 3) / quantas) * 100}%)`;
    const passou = `translateY(${(0.16 / quantas) * 100}%)`; // passa um pouco e volta, como um rolo pesado
    tocar('parou', { daqui: tempo - 130 });
    const animacao = tira.animate([
      { transform: inicio, easing: 'cubic-bezier(.3, .25, .55, .98)' },
      { transform: passou, offset: 1 - 140 / tempo, easing: 'ease-out' },
      { transform: 'none' },
    ], { duration: tempo });
    if (i === 2 && tempo > PARADAS[2]) coluna.classList.add('suspense');
    // Com a página escondida o navegador pode parar a animação. O relógio garante que o giro termina.
    await Promise.race([animacao.finished, new Promise((pronto) => { setTimeout(pronto, tempo + 400); })]);
    coluna.classList.remove('suspense');
    coluna.innerHTML = para.map(figura).join('');
  }

  function mostrarResultado({ premiadas }, valor, premio) {
    if (premiadas.length === 0) {
      dizer(`Não foi desta vez. Você perdeu ${emFichas(valor)}.`, 'perdeu');
      return;
    }
    const casas = [0, 1, 2].flatMap((linha) => [0, 1, 2].map((coluna) => colunas[coluna].children[linha]));
    for (const linha of premiadas) {
      for (const casa of linha.casas) casas[casa].classList.add('premiada');
      linhas.append(criar('i', { classe: `linha-${LINHAS.indexOf(linha.casas)}` }));
    }
    achar('#maquina').classList.add('premiada');
    marcarPremios(premiadas.map((linha) => linha.figura));
    const oQue = premiadas.length === 1 ? `Três de ${nomeDaFigura[premiadas[0].figura]}` : `${premiadas.length} linhas premiadas`;
    if (premio > valor) dizer(`${oQue}! Você recebeu ${emFichas(premio)}.`, 'ganhou');
    else dizer(`${oQue}. Sua aposta voltou.`);
  }

  function marcarPremios(figuras) {
    for (const item of achar('#premios').children) item.classList.toggle('saiu', figuras.includes(item.dataset.figura));
  }

  function travar(travado) {
    ocupado = travado;
    painel.travar(travado);
    botao.disabled = travado;
    botao.textContent = travado ? 'Girando…' : 'Girar';
  }

  function dizer(texto, classe = '') {
    const recado = achar('#recado');
    recado.textContent = texto;
    recado.className = `recado ${classe}`;
  }
}

/** As duas primeiras colunas já deixam uma linha boa quase pronta? */
function prometeMuito(nova) {
  return LINHAS.some(([a, b]) => {
    const [primeira, segunda] = [nova[a], nova[b]];
    const combina = primeira === segunda || primeira === CORINGA || segunda === CORINGA;
    return combina && pagaDaFigura[primeira === CORINGA ? segunda : primeira] >= PROMETE;
  });
}

if (await montarPagina({ exigeLogin: true })) iniciar();
