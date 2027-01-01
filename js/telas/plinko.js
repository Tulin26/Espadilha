// Tela do Plinko. As regras ficam em js/regras/plinko.js.
import { gravar, ler } from '../armazenamento.js';
import { apostar, pagar } from '../banco.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { arredondar } from '../regras/carteira.js';
import { FILEIRAS, RISCOS, casasDoRisco, soltar } from '../regras/plinko.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, emFichas, enquadrarMesa } from '../util.js';

const JUNTAS = 5; // quantas bolinhas podem cair ao mesmo tempo
const ENTRADA = 210; // da boca até o primeiro pino, em milésimos de segundo
const PULO = 118; // de um pino até o de baixo

// Medidas do desenho. Uma casa tem 10 de largura.
const LARGURA = 134;
const ALTURA = 124;
const PASSO = 8.3; // distância entre duas fileiras
const TOPO = 12; // onde fica a primeira fileira
const PINO = 1.25;
const BOLA = 2.7;
const meio = LARGURA / 2;
const fileiraEm = (linha) => TOPO + linha * PASSO;

const multiplicador = (numero) => String(numero).replace('.', ',');

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));
  const botao = achar('#principal');
  const mesa = achar('#pinos');
  let risco = RISCOS.some(({ id }) => id === ler('risco-do-plinko')) ? ler('risco-do-plinko') : 'medio';
  let caindo = 0; // bolinhas que já custaram uma aposta e ainda não pagaram

  for (const { id, nome } of RISCOS) {
    const opcao = criar('input', { type: 'radio', name: 'risco', value: id, id: `risco-${id}`, onchange: () => trocarRisco(id) });
    opcao.checked = id === risco;
    achar('#riscos').append(opcao, criar('label', { for: `risco-${id}`, texto: nome }));
  }
  desenharMesa();
  botao.addEventListener('click', jogar);
  avisarAoSair(() => caindo > 0);
  mostrarUltimas('plinko');
  dizer('As pontas pagam mais.');

  async function jogar() {
    const valor = painel.lerValor();
    if (caindo >= JUNTAS || valor === null) return;
    mudarCaindo(1);
    let id;
    try {
      id = await apostar('plinko', valor);
    } catch (erro) {
      painel.mostrarErro(erro.message);
      mudarCaindo(-1);
      return;
    }
    tocar('ficha');
    enquadrarMesa();
    const queda = soltar(risco);
    await cair(queda.caminho);
    const premio = arredondar(valor * queda.paga);
    mostrarResultado(queda, valor, premio);
    await pagar(id, premio);
    mudarCaindo(-1);
  }

  /** O desenho da bolinha descendo. O lugar em que ela cai já está decidido. */
  async function cair(caminho) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bola = criar('i', { classe: 'bolinha' });
    mesa.append(bola);
    // Com a página escondida o navegador para a animação. O relógio garante que a rodada termina.
    const tempo = ENTRADA + FILEIRAS * PULO;
    await Promise.race([animar(bola, caminho), new Promise((pronto) => { setTimeout(pronto, tempo + 500); })]);
    bola.remove();
  }

  function animar(bola, caminho) {
    // Os pontos em que ela encosta: a boca, um pino de cada fileira e o fundo da casa.
    const pontos = [{ x: meio, y: -2 }];
    let lado = 0;
    caminho.forEach((direita, linha) => {
      pontos.push({ x: meio + lado * 5, y: fileiraEm(linha) - PINO - BOLA, pino: achar(`[data-pino='${linha}-${(linha + 2 + lado) / 2}']`, mesa) });
      lado += direita ? 1 : -1;
    });
    pontos.push({ x: meio + lado * 5, y: fileiraEm(FILEIRAS) - 1 });

    return new Promise((pronto) => {
      const inicio = performance.now();
      let batidas = 0;
      const quadro = (agora) => {
        if (!bola.isConnected) return; // o relógio já terminou a rodada
        const passou = Math.max(0, agora - inicio);
        const trecho = passou < ENTRADA ? 0 : 1 + Math.floor((passou - ENTRADA) / PULO);
        while (batidas < Math.min(trecho, FILEIRAS)) baterNo(pontos[++batidas].pino, batidas);
        if (trecho >= pontos.length - 1) { pronto(); return; }
        const [de, para] = [pontos[trecho], pontos[trecho + 1]];
        const parte = trecho === 0 ? passou / ENTRADA : ((passou - ENTRADA) % PULO) / PULO;
        // De um pino ao outro ela sobe um pouco antes de cair.
        const pulo = trecho === 0 ? 0 : 2.6;
        const y = de.y + (para.y - de.y) * parte * parte - pulo * 4 * parte * (1 - parte) * (1 - parte);
        const escala = mesa.clientWidth / LARGURA;
        bola.style.transform = `translate(${(de.x + (para.x - de.x) * parte) * escala}px, ${y * escala}px)`;
        requestAnimationFrame(quadro);
      };
      requestAnimationFrame(quadro);
    });
  }

  function baterNo(pino, vez) {
    tocar('pino', { tom: 1.5 - vez * 0.06 });
    pino.classList.add('bateu');
    setTimeout(() => pino.classList.remove('bateu'), 160);
  }

  function mostrarResultado({ casa, paga }, valor, premio) {
    const lugar = achar(`[data-casa='${casa}']`, mesa);
    lugar.classList.remove('caiu');
    void lugar.getBoundingClientRect(); // recomeça a animação quando duas bolinhas caem na mesma casa
    lugar.classList.add('caiu');
    lugar.addEventListener('animationend', () => lugar.classList.remove('caiu'), { once: true });
    const vezes = `${multiplicador(paga)}x`;
    if (premio > valor) {
      festejarRodada(valor, premio);
      dizer(`${vezes}! Você recebeu ${emFichas(premio)}.`, 'ganhou');
    } else {
      tocar('parou'); // cai muita bolinha no meio: um som curto cansa menos que o de derrota
      dizer(`${vezes}. Você recebeu ${emFichas(premio)} de volta.`, 'perdeu');
    }
  }

  function trocarRisco(novo) {
    risco = novo;
    gravar('risco-do-plinko', risco);
    desenharMesa();
    dizer(`Pontas: ${multiplicador(casasDoRisco(risco)[0])}x. Meio: ${multiplicador(casasDoRisco(risco)[FILEIRAS / 2])}x.`);
  }

  function desenharMesa() {
    const pinos = Array.from({ length: FILEIRAS }, (_, linha) => Array.from({ length: linha + 3 }, (_, i) =>
      `<circle class="pino" data-pino="${linha}-${i}" cx="${meio + (i - (linha + 2) / 2) * 10}" cy="${fileiraEm(linha)}" r="${PINO}"/>`).join('')).join('');
    const casas = casasDoRisco(risco).map((paga, i) => `<g class="casa-plinko" data-casa="${i}" style="--calor: ${Math.abs(i - FILEIRAS / 2)}">
      <rect x="${meio - 65 + i * 10 + 0.4}" y="${fileiraEm(FILEIRAS) + 1.5}" width="9.2" height="9.4" rx="2"/>
      <text x="${meio - 60 + i * 10}" y="${fileiraEm(FILEIRAS) + 7.8}" text-anchor="middle">${multiplicador(paga)}</text></g>`).join('');
    mesa.innerHTML = `<svg viewBox="0 0 ${LARGURA} ${ALTURA}" role="img" aria-label="Casas, da esquerda para a direita: ${casasDoRisco(risco).map((paga) => `${multiplicador(paga)} vezes`).join(', ')}">
      <path class="boca" d="M${meio - 6} 0h12l-2.4 4.6h-7.2Z"/>${pinos}${casas}</svg>`;
  }

  function mudarCaindo(quanto) {
    caindo += quanto;
    botao.disabled = caindo >= JUNTAS;
    botao.textContent = caindo >= JUNTAS ? 'Espere uma cair' : caindo > 0 ? 'Soltar mais uma' : 'Soltar';
    achar('#riscos').disabled = caindo > 0; // o risco é o mesmo para todas que estão caindo
  }

  function dizer(texto, classe = '') {
    const recado = achar('#recado');
    recado.textContent = texto;
    recado.className = `recado ${classe}`;
  }
}

if (await montarPagina({ exigeLogin: true })) iniciar();
