// Tela do Blackjack. As regras ficam em js/regras/blackjack.js.
import { apostar, aumentar, lerCarteira, pagar } from '../banco.js';
import { criarCarta } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { PAGAMENTOS, dobrar, novaRodada, parar, pedir, podeDobrar, somarMao } from '../regras/blackjack.js';
import { arredondar } from '../regras/carteira.js';
import { achar, avisarAoSair, esperar, emFichas } from '../util.js';

let rodada = null;
let aposta = null; // { id, valor } da rodada em andamento

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));

  achar('#dar').addEventListener('click', comecar);
  achar('#pedir').addEventListener('click', () => jogar(pedir));
  achar('#parar').addEventListener('click', () => jogar(parar));
  achar('#dobrar').addEventListener('click', async () => {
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
    rodada = null;
    achar('#dar').hidden = true;
    achar('#jogador').replaceChildren();
    achar('#banca').replaceChildren();
    await jogar(() => novaRodada());
  }

  /** Aplica uma jogada, redesenha e, se a rodada acabou, mostra a vez da banca. */
  async function jogar(jogada) {
    if (rodada?.fase === 'fim') return; // a rodada acabou: ignora clique atrasado
    rodada = jogada(rodada);
    const acabou = rodada.fase === 'fim';
    achar('#acoes').hidden = acabou;
    achar('#dobrar').disabled = !podeDobrar(rodada) || lerCarteira().saldo < aposta.valor;

    mostrarMao('#jogador', rodada.jogador);
    achar('#total-jogador').textContent = textoDoTotal(rodada.jogador);
    if (!acabou) {
      mostrarMao('#banca', [rodada.banca[0], null]);
      achar('#total-banca').textContent = textoDoTotal([rodada.banca[0]]);
      dizer('Pedir mais uma carta ou parar?');
      return;
    }
    await mostrarBanca();
    await encerrar();
  }

  /** Vira a carta escondida e mostra as compras da banca uma por uma. */
  async function mostrarBanca() {
    dizer('Vez da banca.');
    mostrarMao('#banca', [rodada.banca[0], null]);
    achar('#total-banca').textContent = textoDoTotal([rodada.banca[0]]);
    for (let quantas = 2; quantas <= rodada.banca.length; quantas++) {
      await esperar(650);
      const visiveis = rodada.banca.slice(0, quantas);
      mostrarMao('#banca', visiveis);
      achar('#total-banca').textContent = textoDoTotal(visiveis);
    }
    await esperar(350);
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
    await pagar(aposta.id, premio);
    aposta = null;
    painel.travar(false);
    achar('#dar').hidden = false;
  }
}

/** Atualiza só as cartas que mudaram, para a animação não repetir nas antigas. */
function mostrarMao(seletor, cartas) {
  const espaco = achar(seletor);
  cartas.forEach((carta, i) => {
    const chave = carta ? carta.valor + carta.naipe : 'verso';
    if (espaco.children[i]?.dataset.chave === chave) return;
    const elemento = criarCarta(carta, { 'data-chave': chave });
    if (espaco.children[i]) espaco.children[i].replaceWith(elemento);
    else espaco.append(elemento);
  });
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
