// Tela do Blackjack. As regras ficam em js/regras/blackjack.js.
import { apostar, aumentar, lerCarteira, pagar } from '../banco.js';
import { encosto, sinalDaVez } from '../cadeiras.js';
import { crupie, entregar, recolher } from '../crupie.js';
import { criarCarta } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { PAGAMENTOS, dobrar, novaRodada, parar, pedir, podeDobrar, somarMao } from '../regras/blackjack.js';
import { arredondar } from '../regras/carteira.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, esperar, emFichas, enquadrarMesa } from '../util.js';

let rodada = null;
let aposta = null; // { id, valor } da rodada em andamento
let dando = false; // true enquanto as cartas andam: ignora cliques

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));
  const palco = achar('.palco');
  achar('#lado-banca').prepend(sinalDaVez('Vez da banca'), crupie());
  achar('#meu-lugar').prepend(sinalDaVez('Sua vez'));
  achar('#meu-lugar').append(encosto('Você', { eu: true },
    criar('span', { classe: 'assento-nome', texto: 'Você' }), criar('span', { classe: 'assento-pilha', id: 'total-jogador' })));

  achar('#dar').addEventListener('click', comecar);
  achar('#pedir').addEventListener('click', () => jogar(pedir));
  achar('#parar').addEventListener('click', () => jogar(parar));
  achar('#dobrar').addEventListener('click', async () => {
    if (dando) return;
    travarAcoes(true);
    try {
      await aumentar(aposta.id, aposta.valor);
    } catch (erro) {
      painel.mostrarErro(erro.message);
      return;
    } finally {
      travarAcoes(false);
    }
    aposta.valor = arredondar(aposta.valor * 2);
    jogar(dobrar);
  });
  avisarAoSair(() => aposta !== null);
  mostrarUltimas('blackjack');

  async function comecar() {
    const valor = painel.lerValor();
    if (valor === null) return;
    painel.travar(true);
    achar('#dar').disabled = true;
    try {
      aposta = { id: await apostar('blackjack', valor), valor };
    } catch (erro) {
      painel.travar(false);
      painel.mostrarErro(erro.message);
      return;
    } finally {
      achar('#dar').disabled = false;
    }
    tocar('ficha');
    rodada = null;
    achar('#dar').hidden = true;
    recolher(palco);
    for (const espaco of ['#jogador', '#banca', '#total-jogador', '#total-banca']) achar(espaco).replaceChildren();
    dizer('O crupiê está dando as cartas.');
    await jogar(() => novaRodada());
  }

  /** Aplica uma jogada, redesenha e, se a rodada acabou, mostra a vez da banca. */
  async function jogar(jogada) {
    if (dando || rodada?.fase === 'fim') return; // carta no ar ou rodada encerrada: ignora o clique
    rodada = jogada(rodada);
    const acabou = rodada.fase === 'fim';
    achar('#acoes').hidden = acabou;
    achar('#meu-lugar').classList.toggle('na-vez', !acabou);
    achar('#dobrar').disabled = !podeDobrar(rodada) || lerCarteira().saldo < aposta.valor;

    mostrarMao('jogador', rodada.jogador);
    mostrarMao('banca', [rodada.banca[0], null]);
    enquadrarMesa();
    dando = true;
    await entregar(palco);
    dando = false;
    achar('#total-jogador').textContent = textoDoTotal(rodada.jogador);
    achar('#total-banca').textContent = textoDoTotal([rodada.banca[0]]);
    if (!acabou) {
      dizer('Pedir mais uma carta ou parar?');
      return;
    }
    await mostrarBanca();
    await encerrar();
  }

  /** Vira a carta escondida e mostra as compras da banca uma por uma. */
  async function mostrarBanca() {
    dizer('Vez da banca.');
    achar('#lado-banca').classList.add('banca-joga');
    for (let quantas = 2; quantas <= rodada.banca.length; quantas++) {
      await esperar(300);
      const visiveis = rodada.banca.slice(0, quantas);
      mostrarMao('banca', visiveis);
      await entregar(palco);
      achar('#total-banca').textContent = textoDoTotal(visiveis);
    }
    await esperar(350);
    achar('#lado-banca').classList.remove('banca-joga');
  }

  function travarAcoes(travado) {
    for (const botao of achar('#acoes').querySelectorAll('button')) botao.disabled = travado;
  }

  async function encerrar() {
    const premio = arredondar(aposta.valor * PAGAMENTOS[rodada.resultado]);
    const mensagens = {
      blackjack: [`Blackjack! Você recebeu ${emFichas(premio)}.`, 'ganhou'],
      vitoria: [`Você ganhou e recebeu ${emFichas(premio)}.`, 'ganhou'],
      empate: [`Empate. Suas ${emFichas(premio)} voltaram.`, ''],
      derrota: [`${somarMao(rodada.jogador).total > 21 ? 'Passou de 21' : 'A banca ganhou'}. Você perdeu ${emFichas(aposta.valor)}.`, 'perdeu'],
    };
    dizer(...mensagens[rodada.resultado]);
    festejarRodada(aposta.valor, premio);
    await pagar(aposta.id, premio);
    aposta = null;
    painel.travar(false);
    achar('#dar').hidden = false;
    enquadrarMesa();
  }
}

/** Uma carta para a pessoa, uma para a banca: por isso a pessoa fica com os números pares da ordem. */
function mostrarMao(quem, cartas) {
  const vez = quem === 'jogador' ? 0 : 1;
  achar(`#${quem}`).replaceChildren(...cartas.map((carta, i) => criarCarta(carta, { lugar: `${quem}-${i}`, ordem: i * 2 + vez })));
}

function textoDoTotal(cartas) {
  const { total, suave } = somarMao(cartas);
  return suave && total < 21 ? `${total - 10} ou ${total}` : String(total);
}

function dizer(texto, classe = '') {
  achar('#recado').textContent = texto;
  achar('#recado').className = `recado ${classe}`;
}

if (await montarPagina({ exigeLogin: true })) iniciar();
