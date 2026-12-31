// Tela do Truco. As regras ficam em js/regras/truco.js e o robô em js/regras/truco-bot.js.
import { apostar, pagar } from '../banco.js';
import { cadeira, encosto, sinalDaVez } from '../cadeiras.js';
import { crupie, entregar, recolher } from '../crupie.js';
import { criarCarta } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { arredondar } from '../regras/carteira.js';
import { escolherCarta, querJogarMaoDeOnze, querPedir, responder } from '../regras/truco-bot.js';
import {
  NOME_DO_PEDIDO, decidirMaoDeOnze, jogarCarta, novaMao, novoJogo, pedirAumento, podePedir, proximoPedido, responderPedido,
} from '../regras/truco.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, esperar, emFichas, enquadrarMesa } from '../util.js';

const EU = 0;
const ELE = 1;
const PAGAMENTO = 2; // quem ganha a partida recebe o dobro do que apostou

let jogo = null;
let aposta = null; // { id, valor }
let minhaVez = false; // só aceita cliques quando o jogo espera a pessoa
let vazaNaMesa = null; // vaza que acabou de fechar, mostrada por um instante

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'), { inicial: 50 });
  achar('.palco').append(crupie());
  achar('.oponente').prepend(sinalDaVez('Jogando'), cadeira('Seu Nonato', { robo: true }));
  achar('.minhas').prepend(sinalDaVez('Sua vez'));
  achar('.minhas').append(encosto('Você', { eu: true }, criar('span', { classe: 'assento-nome', texto: 'Você' })));

  achar('#comecar').addEventListener('click', async () => {
    const valor = painel.lerValor();
    if (valor === null) return;
    painel.travar(true);
    achar('#comecar').disabled = true;
    try {
      aposta = { id: await apostar('truco', valor), valor };
    } catch (erro) {
      painel.mostrarErro(erro.message);
      return;
    } finally {
      painel.travar(false);
      achar('#comecar').disabled = false;
    }
    tocar('ficha');
    recolher(achar('.palco'));
    jogo = novoJogo();
    dizer('O crupiê está dando as cartas.');
    continuar();
  });

  achar('#pedir').addEventListener('click', () => minhaAcao(() => pedirAumento(jogo, EU)));
  for (const botao of document.querySelectorAll('[data-resposta]')) {
    botao.addEventListener('click', () => minhaAcao(() => responderPedido(jogo, EU, botao.dataset.resposta)));
  }
  for (const botao of document.querySelectorAll('[data-onze]')) {
    botao.addEventListener('click', () => minhaAcao(() => decidirMaoDeOnze(jogo, EU, botao.dataset.onze === 'sim')));
  }
  avisarAoSair(() => aposta !== null);
  mostrarUltimas('truco');
  desenhar();
}

async function minhaAcao(acao) {
  if (!minhaVez) return;
  minhaVez = false;
  falar('');
  await aplicar(acao());
  continuar();
}

/** Troca o estado do jogo e, se uma vaza fechou, deixa as duas cartas na mesa por um tempo. */
async function aplicar(novo) {
  const fechouVaza = novo.mao.vazas.length > jogo.mao.vazas.length;
  jogo = novo;
  if (!fechouVaza) return;
  vazaNaMesa = jogo.mao.vazas.at(-1);
  desenhar();
  await entregar(achar('.palco'));
  dizer({ [EU]: 'Você levou a vaza.', [ELE]: 'Seu Nonato levou a vaza.', empate: 'A vaza empatou.' }[vazaNaMesa.vencedor]);
  await esperar(1400);
  vazaNaMesa = null;
}

/** Faz o jogo andar até precisar de uma decisão da pessoa. */
async function continuar() {
  while (jogo.vencedor === null) {
    const { mao } = jogo;
    desenhar();
    enquadrarMesa();
    await entregar(achar('.palco'));

    if (mao.fim) {
      dizer(textoDoFim(mao.fim), mao.fim.vencedor === EU ? 'ganhou' : '');
      await esperar(2000);
      falar('');
      recolher(achar('.palco'));
      jogo = novaMao(jogo);
      dizer(jogo.mao.maoDeFerro ? 'Mão de ferro: ninguém vê as cartas.' : 'Nova mão.');
    } else if (mao.esperandoOnze === ELE) {
      dizer('Seu Nonato está decidindo se joga.');
      await esperar(1000);
      const joga = querJogarMaoDeOnze(jogo, ELE);
      falar(joga ? 'Vou jogar!' : 'Corro!');
      await aplicar(decidirMaoDeOnze(jogo, ELE, joga));
    } else if (mao.pedido?.de === EU) {
      dizer('Seu Nonato está pensando.');
      await esperar(1100);
      const resposta = responder(jogo, ELE);
      falar({ aceitar: 'Desce!', correr: 'Corro!', aumentar: `${NOME_DO_PEDIDO[proximoPedido(mao.pedido.valor)]}!` }[resposta]);
      if (resposta === 'aceitar') dizer(`Ele aceitou. A mão vale ${mao.pedido.valor}.`);
      await aplicar(responderPedido(jogo, ELE, resposta));
    } else if (mao.vez === ELE && !mao.pedido && mao.esperandoOnze === null) {
      dizer('Vez de Seu Nonato.');
      await esperar(900);
      if (querPedir(jogo, ELE)) {
        await aplicar(pedirAumento(jogo, ELE));
        falar(`${NOME_DO_PEDIDO[jogo.mao.pedido.valor]}!`);
      } else {
        falar('');
        await aplicar(jogarCarta(jogo, ELE, escolherCarta(jogo, ELE)));
      }
    } else {
      minhaVez = true;
      dizer(textoDaMinhaVez(mao));
      desenhar();
      enquadrarMesa();
      return;
    }
  }
  encerrarPartida();
}

async function encerrarPartida() {
  const ganhou = jogo.vencedor === EU;
  const premio = ganhou ? arredondar(aposta.valor * PAGAMENTO) : 0;
  const [meus, dele] = jogo.placar;
  if (ganhou) dizer(`Você ganhou a partida por ${meus} a ${dele} e recebeu ${emFichas(premio)}.`, 'ganhou');
  else dizer(`Seu Nonato ganhou por ${dele} a ${meus}. Você perdeu ${emFichas(aposta.valor)}.`, 'perdeu');
  falar('');
  desenhar();
  festejarRodada(aposta.valor, premio);
  await pagar(aposta.id, premio);
  aposta = null;
  desenhar();
}

// ---------- Textos ----------

function textoDaMinhaVez(mao) {
  if (mao.esperandoOnze === EU) return 'Você tem 11 pontos. Vai jogar esta mão?';
  if (mao.pedido) return `Seu Nonato pediu ${NOME_DO_PEDIDO[mao.pedido.valor].toLowerCase()}. E aí?`;
  if (mao.maoDeFerro) return 'Escolha uma carta no escuro.';
  return 'Sua vez de jogar.';
}

function textoDoFim({ vencedor, pontos, motivo }) {
  if (vencedor === null) return 'Tudo empatado. Ninguém marcou ponto.';
  const ponto = `${pontos} ${pontos === 1 ? 'ponto' : 'pontos'}`;
  if (motivo === 'correu') return vencedor === EU ? `Ele correu. Você marcou ${ponto}.` : `Você correu. Seu Nonato marcou ${ponto}.`;
  return vencedor === EU ? `A mão é sua: ${ponto}.` : `Seu Nonato levou a mão: ${ponto}.`;
}

function dizer(texto, classe = '') {
  achar('#recado').textContent = texto;
  achar('#recado').className = `recado ${classe}`;
}

function falar(texto) {
  achar('#balao').hidden = !texto;
  achar('#balao').textContent = texto;
}

// ---------- Desenho ----------

function desenhar() {
  const emPartida = aposta !== null;
  const mao = jogo?.mao;
  achar('#preparo').hidden = emPartida;
  achar('#valendo').hidden = !emPartida;
  achar('#valendo').textContent = emPartida ? `Partida valendo ${emFichas(aposta.valor)}.` : '';
  achar('#resposta').hidden = !(minhaVez && mao.pedido);
  achar('#onze').hidden = !(minhaVez && mao.esperandoOnze === EU);

  // De quem o jogo espera uma decisão: jogar a carta, responder um pedido ou resolver a mão de 11.
  const parado = !emPartida || !mao || mao.fim || vazaNaMesa;
  const decide = parado ? null : mao.esperandoOnze ?? (mao.pedido ? 1 - mao.pedido.de : mao.vez);
  achar('.oponente').classList.toggle('na-vez', decide === ELE);
  achar('.minhas').classList.toggle('na-vez', decide === EU);

  const possoPedir = minhaVez && podePedir(jogo, EU);
  const alguemComOnze = jogo?.placar.includes(11); // nesse caso ninguém pode trucar
  achar('#pedir').hidden = !emPartida || Boolean(mao.pedido) || alguemComOnze;
  achar('#pedir').disabled = !possoPedir;
  if (!mao) {
    achar('#mesa').replaceChildren(vagaNaMesa('Você'), vagaNaMesa('Vira'), vagaNaMesa('Seu Nonato'));
    return;
  }

  const seguinte = proximoPedido(mao.pedido ? mao.pedido.valor : mao.valor);
  achar('#pedir').textContent = seguinte ? `Pedir ${NOME_DO_PEDIDO[seguinte].toLowerCase()}` : 'A mão já vale 12';
  achar('#aumentar').hidden = !seguinte;
  achar('#aumentar').textContent = seguinte ? `Pedir ${NOME_DO_PEDIDO[seguinte].toLowerCase()}` : '';

  achar('#pontos-meus').textContent = jogo.placar[EU];
  achar('#pontos-dele').textContent = jogo.placar[ELE];
  achar('#vale').textContent = `Mão vale ${mao.valor}`;

  achar('#cartas-dele').replaceChildren(...mao.cartas[ELE].map((_, i) => criarCarta(null, { lugar: `dele-${i}`, ordem: i })));
  const [minha, dele] = vazaNaMesa ? vazaNaMesa.cartas : mao.mesa;
  achar('#mesa').replaceChildren(
    cartaNaMesa('Você', minha, vazaNaMesa?.vencedor === EU, minha && `minha-${minha.valor}-${minha.naipe}`),
    cartaNaMesa('Vira', mao.vira, false),
    cartaNaMesa('Seu Nonato', dele, vazaNaMesa?.vencedor === ELE, `dele-${mao.cartas[ELE].length}`), // sai a última carta da mão dele
  );
  achar('#minhas').replaceChildren(...mao.cartas[EU].map((carta, i) => {
    const elemento = criarCarta(carta, {
      tag: 'button',
      type: 'button',
      oculta: mao.maoDeFerro,
      lugar: `minha-${carta.valor}-${carta.naipe}`,
      ordem: i,
      disabled: !minhaVez || Boolean(mao.pedido) || mao.esperandoOnze !== null,
      onclick: () => minhaAcao(() => jogarCarta(jogo, EU, i)),
    });
    return marcarManilha(elemento, mao.maoDeFerro ? null : carta);
  }));

  const resultados = mao.vazas.map((vaza) => vaza.vencedor);
  const classes = { [EU]: 'minha', [ELE]: 'dele', empate: 'empate' };
  achar('#vazas').replaceChildren(...[0, 1, 2].map((i) => criar('i', { classe: classes[resultados[i]] ?? '' })));
  achar('#vazas').setAttribute('aria-label',
    `Vazas: você ${resultados.filter((r) => r === EU).length}, Seu Nonato ${resultados.filter((r) => r === ELE).length}`);
}

function vagaNaMesa(legenda) {
  return criar('figure', {}, criar('div', { classe: 'vaga' }), criar('figcaption', { texto: legenda }));
}

function cartaNaMesa(legenda, carta, venceu, de = null) {
  if (!carta) return vagaNaMesa(legenda);
  return criar('figure', { classe: venceu ? 'venceu' : '' },
    marcarManilha(criarCarta(carta, { lugar: `mesa-${carta.valor}-${carta.naipe}`, ordem: 9, de }), carta), criar('figcaption', { texto: legenda }));
}

function marcarManilha(elemento, carta) {
  if (carta && carta.valor === jogo.mao.manilha) elemento.classList.add('eh-manilha');
  return elemento;
}

if (await montarPagina({ exigeLogin: true })) iniciar();
