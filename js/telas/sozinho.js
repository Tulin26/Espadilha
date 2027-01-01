// Dominó e Bingo contra o computador. É uma mesa igual à das mesas online (js/regras/mesa.js), só que ela roda no navegador,
// os outros lugares são de robôs e ninguém espera pelo relógio. Os desenhos também são os mesmos (online-jogos.js).
import { apostar, lerCarteira, pagar } from '../banco.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { arredondar, erroDaAposta } from '../regras/carteira.js';
import { OPCOES, ROBOS, andar, criarMesa, entrar, jogar, marcarPronto, visaoDe } from '../regras/mesa.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, emFichas, enquadrarMesa, esperar } from '../util.js';
import { desenharMinhasCartas, desenharPalco, textoDaMesa } from './online-jogos.js';

const EU = 'eu';
let mesa = null;
let aposta = null; // { id, valor } da rodada aberta
let relogio = 0; // a hora da mesa: só anda quando a mesa anda, então a pessoa pensa o quanto quiser

/**
 * Liga a página. "lugares" devolve quantos jogam, e "ritmo" muda a velocidade da mesa (0,5 é duas vezes mais rápido).
 * Devolve { comecar(cartelas), esperarGente() }, ou null se a pessoa não entrou na conta.
 */
export async function montarSozinho({ jogo, rotulo, inicial, lugares, convite, ritmo = () => 1 }) {
  const usuario = await montarPagina({ exigeLogin: true });
  if (!usuario) return null;
  const nome = usuario.nome.split(' ')[0];
  const painel = montarAposta(achar('#aposta-espaco'), { inicial, rotulo });
  const ctx = () => ({ agora: relogio, saldos: { [EU]: 1e12 }, movimentos: new Map(), novoId: () => EU }); // as fichas de verdade são cobradas abaixo

  const mostrar = () => {
    const visao = visaoDe(mesa, EU);
    const { texto, classe = '' } = textoDaMesa(visao);
    achar('#recado').textContent = texto;
    achar('#recado').className = `recado ${classe}`;
    desenharPalco(achar('#palco'), visao, (cartela, numero) => { // no bingo, a mesa segue andando sozinha enquanto a pessoa marca
      jogar(mesa, ctx(), EU, { tipo: 'marcar', numeros: [[cartela, numero]] });
      mostrar();
    });
    desenharMinhasCartas(achar('#minhas-cartas'), visao, (jogada) => {
      jogar(mesa, ctx(), EU, jogada);
      rodar();
    });
    return visao;
  };

  /** Faz a mesa andar até precisar da pessoa ou até acabar. */
  const rodar = async () => {
    while (mesa.fase === 'jogando') {
      if (mostrar().partida.minhaVez) { enquadrarMesa(); return; }
      await esperar((mesa.prazo - relogio) * ritmo());
      if (document.hidden) await new Promise((voltou) => { document.addEventListener('visibilitychange', voltou, { once: true }); }); // a mesa espera quem trocou de aplicativo
      relogio = mesa.prazo;
      andar(mesa, ctx());
    }
    mostrar();
    const recebido = arredondar(aposta.valor + mesa.partida.participantes[0].lucro);
    festejarRodada(aposta.valor, recebido);
    await pagar(aposta.id, recebido);
    aposta = null;
    trocarPainel();
  };

  const trocarPainel = () => {
    achar('#preparo').hidden = aposta !== null;
    achar('#valendo').hidden = aposta === null;
    achar('#valendo').textContent = aposta ? `Valendo ${emFichas(aposta.valor)}.` : '';
    window.dispatchEvent(new CustomEvent('rodada', { detail: aposta !== null }));
  };

  /** Antes da primeira partida: as cadeiras, com quem vai jogar. */
  const esperarGente = () => {
    if (mesa) return;
    const total = lugares();
    desenharPalco(achar('#palco'), { jogo, lugares: total, robos: true, partida: null, pessoas: Array.from({ length: total }, (_, lugar) => ({ lugar, nome: lugar === 0 ? nome : ROBOS[lugar], eu: lugar === 0, robo: lugar !== 0, pronto: true })) });
    achar('#recado').textContent = convite;
  };

  const comecar = async (cartelas = 1) => {
    const unidade = painel.lerValor();
    if (unidade === null || aposta) return;
    const valor = arredondar(unidade * cartelas);
    const erro = erroDaAposta(valor, lerCarteira().saldo);
    if (erro) { painel.mostrarErro(erro); return; }
    const botoes = achar('#preparo').querySelectorAll('button, select');
    painel.travar(true);
    for (const botao of botoes) botao.disabled = true;
    try {
      aposta = { id: await apostar(jogo, valor), valor };
    } catch (falha) {
      painel.mostrarErro(falha.message);
      return;
    } finally {
      painel.travar(false);
      for (const botao of botoes) botao.disabled = false;
    }
    tocar('ficha');
    mesa = criarMesa({ jogo, lugares: lugares(), aposta: OPCOES[jogo].apostas[0], robos: true, publica: false });
    mesa.aposta = unidade; // sozinho, a pessoa escolhe qualquer valor
    entrar(mesa, { id: EU, nome });
    marcarPronto(mesa, ctx(), EU, true, cartelas);
    trocarPainel();
    rodar();
    if (jogo === 'bingo') scrollTo({ top: 0, behavior: 'smooth' }); // as bolas ficam em cima
    else enquadrarMesa();
  };

  avisarAoSair(() => aposta !== null);
  mostrarUltimas(jogo);
  esperarGente();
  return { comecar, esperarGente };
}
