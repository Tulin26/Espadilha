// Andamento de uma mão de Texas Hold'em (sem limite de aposta).
// Este arquivo não sabe quem é pessoa e quem é robô: só aplica as regras.
import { criarBaralho } from './baralho.js';
import { avaliarMao, compararMaos } from './poker-maos.js';
import { embaralhar } from './sorteio.js';

const FASES = ['pre-flop', 'flop', 'turn', 'river'];
const CARTAS_NOVAS = { flop: 3, turn: 1, river: 1 };

/**
 * Começa uma mão: embaralha, dá duas cartas para cada um e cobra os blinds.
 * jogadores = [{ nome, pilha }]. Com só duas pessoas, quem dá as cartas paga o blind menor.
 */
export function iniciarMao({ jogadores, botao, blind, baralho = embaralhar(criarBaralho()) }) {
  const cartas = [...baralho];
  const estado = {
    fase: FASES[0],
    mesa: [],
    baralho: cartas,
    botao,
    blind,
    maiorAposta: blind,
    aumentoMinimo: blind,
    vez: null,
    resultado: null,
    jogadores: jogadores.map(({ nome, pilha }) => ({
      nome,
      pilha,
      cartas: [cartas.shift(), cartas.shift()],
      naRodada: 0, // fichas colocadas nesta rodada de apostas
      total: 0, // fichas colocadas na mão inteira
      desistiu: false,
      agiu: false,
    })),
  };

  const total = jogadores.length;
  const menor = total === 2 ? botao : (botao + 1) % total;
  const maior = (menor + 1) % total;
  colocarFichas(estado.jogadores[menor], Math.floor(blind / 2));
  colocarFichas(estado.jogadores[maior], blind);
  return passarAVez(estado, maior);
}

export function somarPote(estado) {
  return estado.jogadores.reduce((soma, jogador) => soma + jogador.total, 0);
}

/** O que o jogador da vez pode fazer, com os valores já calculados. */
export function acoesPossiveis(estado) {
  const jogador = estado.jogadores[estado.vez];
  const falta = estado.maiorAposta - jogador.naRodada;
  const maximo = jogador.naRodada + jogador.pilha;
  return {
    podePassar: falta === 0,
    valorParaPagar: Math.min(falta, jogador.pilha),
    podeAumentar: maximo > estado.maiorAposta,
    aumentoMinimo: Math.min(estado.maiorAposta + estado.aumentoMinimo, maximo),
    aumentoMaximo: maximo,
  };
}

/**
 * Aplica a ação de quem está na vez e devolve o novo estado.
 * acao = { tipo: 'desistir' | 'passar' | 'pagar' | 'aumentar', valor }
 * Em "aumentar", valor é o total que o jogador terá na frente dele nesta rodada.
 */
export function agir(estadoAtual, acao) {
  const estado = structuredClone(estadoAtual);
  if (estado.vez === null) throw new Error('A mão já terminou.');
  const jogador = estado.jogadores[estado.vez];
  const opcoes = acoesPossiveis(estado);

  if (acao.tipo === 'desistir') {
    jogador.desistiu = true;
  } else if (acao.tipo === 'passar') {
    if (!opcoes.podePassar) throw new Error('Há uma aposta para pagar.');
  } else if (acao.tipo === 'pagar') {
    colocarFichas(jogador, opcoes.valorParaPagar);
  } else if (acao.tipo === 'aumentar') {
    const { valor } = acao;
    const foraDoLimite = !Number.isInteger(valor) || valor < opcoes.aumentoMinimo || valor > opcoes.aumentoMaximo;
    if (!opcoes.podeAumentar || foraDoLimite) throw new Error('Valor de aumento inválido.');
    estado.aumentoMinimo = Math.max(estado.aumentoMinimo, valor - estado.maiorAposta);
    estado.maiorAposta = valor;
    colocarFichas(jogador, valor - jogador.naRodada);
    // Quem já tinha falado precisa responder ao aumento.
    for (const outro of estado.jogadores) outro.agiu = false;
  } else {
    throw new Error('Ação desconhecida.');
  }

  jogador.agiu = true;
  return passarAVez(estado, estado.vez);
}

/**
 * Tira da mão quem saiu da mesa, mesmo fora da vez.
 * A parte da aposta que ninguém pagou volta para ele, e quem ficou não precisa mais cobri-la.
 */
export function abandonar(estadoAtual, indice) {
  if (estadoAtual.vez === null || estadoAtual.jogadores[indice].saiu) return estadoAtual;
  const estado = structuredClone(estadoAtual);
  const jogador = estado.jogadores[indice];
  jogador.saiu = true;
  const dosOutros = Math.max(...estado.jogadores.filter((j) => j !== jogador).map((j) => j.naRodada));
  const coberto = Math.max(dosOutros, estado.fase === FASES[0] ? estado.blind : 0); // o blind continua valendo
  const excesso = jogador.naRodada - coberto;
  if (excesso > 0) {
    jogador.naRodada -= excesso;
    jogador.total -= excesso;
    jogador.pilha += excesso;
    estado.maiorAposta = coberto;
  }
  if (estado.vez === indice) return agir(estado, { tipo: 'desistir' });
  jogador.desistiu = true;
  // Procura de novo a partir de quem está na vez: talvez ele não tenha mais contra quem apostar.
  return passarAVez(estado, estado.vez - 1 + estado.jogadores.length);
}

function colocarFichas(jogador, valor) {
  const pago = Math.min(valor, jogador.pilha);
  jogador.pilha -= pago;
  jogador.naRodada += pago;
  jogador.total += pago;
}

/** Procura quem fala agora. Se ninguém precisa falar, abre a próxima fase. */
function passarAVez(estado, ultimo) {
  const { jogadores } = estado;
  const naMao = jogadores.filter((j) => !j.desistiu);
  if (naMao.length === 1) return finalizar(estado);

  const comFichas = naMao.filter((j) => j.pilha > 0).length;
  for (let i = 1; i <= jogadores.length; i++) {
    const indice = (ultimo + i) % jogadores.length;
    const jogador = jogadores[indice];
    if (jogador.desistiu || jogador.pilha === 0) continue;
    const devePagar = jogador.naRodada < estado.maiorAposta;
    const aindaNaoFalou = !jogador.agiu && comFichas > 1;
    if (devePagar || aindaNaoFalou) {
      estado.vez = indice;
      return estado;
    }
  }
  return proximaFase(estado);
}

function proximaFase(estado) {
  const proxima = FASES[FASES.indexOf(estado.fase) + 1];
  if (!proxima) return finalizar(estado);

  estado.fase = proxima;
  estado.mesa.push(...estado.baralho.splice(0, CARTAS_NOVAS[proxima]));
  estado.maiorAposta = 0;
  estado.aumentoMinimo = estado.blind;
  for (const jogador of estado.jogadores) {
    jogador.naRodada = 0;
    jogador.agiu = false;
  }
  return passarAVez(estado, estado.botao);
}

/**
 * Separa o pote principal dos potes paralelos.
 * Quem entrou com menos fichas só disputa a parte que conseguiu cobrir.
 * Se quem apostou mais que todos saiu da mão, as fichas dele ficam no último pote: nenhuma some.
 */
export function separarPotes(jogadores) {
  const niveis = [...new Set(jogadores.filter((j) => !j.desistiu).map((j) => j.total))].sort((a, b) => a - b);
  let anterior = 0;
  return niveis.map((nivel, i) => {
    const teto = i === niveis.length - 1 ? Infinity : nivel;
    const valor = jogadores.reduce((soma, j) => soma + Math.min(j.total, teto) - Math.min(j.total, anterior), 0);
    const disputam = jogadores.flatMap((j, i) => (!j.desistiu && j.total >= nivel ? [i] : []));
    anterior = nivel;
    return { valor, disputam };
  }).filter((pote) => pote.valor > 0);
}

/** Devolve a parte da maior aposta que ninguém pagou. Quem já saiu da mesa não recebe: fica no pote. */
function devolverExcesso(jogadores) {
  const [maior, segundo] = [...jogadores].sort((a, b) => b.total - a.total);
  if (maior.saiu) return;
  const excesso = maior.total - segundo.total;
  maior.total -= excesso;
  maior.pilha += excesso;
}

function finalizar(estado) {
  const { jogadores, mesa } = estado;
  devolverExcesso(jogadores);

  const naMao = jogadores.flatMap((j, i) => (j.desistiu ? [] : [i]));
  const mostrar = naMao.length > 1;
  const maos = {};
  if (mostrar) for (const i of naMao) maos[i] = avaliarMao([...jogadores[i].cartas, ...mesa]);

  const ganhos = jogadores.map(() => 0);
  const potes = separarPotes(jogadores).map(({ valor, disputam }) => (
    { valor, vencedores: mostrar ? melhoresMaos(disputam, maos) : disputam }
  ));
  // As fichas que não dividem por igual vão para quem fala primeiro depois do botão, como manda a regra.
  const distancia = (i) => (i - estado.botao - 1 + jogadores.length) % jogadores.length;
  for (const { valor, vencedores } of potes) {
    const parte = Math.floor(valor / vencedores.length);
    const sobra = valor - parte * vencedores.length;
    [...vencedores].sort((a, b) => distancia(a) - distancia(b)).forEach((i, ordem) => {
      ganhos[i] += parte + (ordem < sobra ? 1 : 0);
    });
  }
  ganhos.forEach((ganho, i) => { jogadores[i].pilha += ganho; });

  estado.fase = 'fim';
  estado.vez = null;
  estado.resultado = { mostrar, maos, ganhos, potes }; // potes: do principal (todos disputam) aos paralelos
  return estado;
}

function melhoresMaos(indices, maos) {
  const melhor = indices.reduce((a, b) => (compararMaos(maos[b], maos[a]) > 0 ? b : a));
  return indices.filter((i) => compararMaos(maos[i], maos[melhor]) === 0);
}
