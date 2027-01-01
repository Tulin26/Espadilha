// Mesas de Poker, Blackjack, Truco, Dominó e Bingo: quem está sentado, de quem é a vez, robôs, tempo e fichas.
//
// Nas mesas online, este arquivo roda no servidor (supabase/functions/espadilha-mesa). No Dominó e no Bingo contra o
// computador, ele roda no navegador (js/telas/sozinho.js). O navegador só recebe o
// resultado de visaoDe(), que esconde o baralho e as cartas dos outros.
//
// Todas as funções recebem "ctx", o que vem de fora das regras:
//   agora       hora atual, em milissegundos
//   saldos      { [id da pessoa]: fichas na carteira }
//   movimentos  Map preenchido aqui com o que deve ser cobrado ou pago na carteira
//   novoId      função que cria um identificador
import { criarBaralho } from './baralho.js';
import { PAGAMENTOS, novoBaralho } from './blackjack.js';
import { decidirNaMesa, iniciarRodada, jogarNaMesa, podeDobrarNaMesa } from './blackjack-mesa.js';
import { MAXIMO_DE_CARTELAS, TOTAL, bolasQueSairam, bronhaDe, faltamNaCartela, marcarNumeros, novaRodada, premioDe, tirarBola } from './bingo.js';
import { comprarOuPassar, jogarPedra, ladosDaPedra, novaPartida, pontas, proximaRodada, semJogada } from './domino.js';
import { escolherPedra } from './domino-bot.js';
import { decidirAcao } from './poker-bot.js';
import { abandonar, acoesPossiveis, agir, iniciarMao, somarPote } from './poker.js';
import { embaralhar, inteiroAte } from './sorteio.js';
import { escolherCarta, querJogarMaoDeOnze, querPedir, responder } from './truco-bot.js';
import {
  NOME_DO_PEDIDO, decidirMaoDeOnze, jogarCarta, novaMao, novoJogo, pedirAumento, podePedir, proximoPedido, responderPedido, timeDe,
} from './truco.js';

/** O que se pode escolher ao criar uma mesa. No poker, a aposta é o blind maior. */
export const OPCOES = {
  poker: { lugares: [2, 3, 4, 5, 6], apostas: [10, 20, 100] },
  blackjack: { lugares: [1, 2, 3, 4, 5], apostas: [10, 50, 100] },
  truco: { lugares: [2, 4], apostas: [10, 50, 200] },
  domino: { lugares: [2, 4], apostas: [10, 50, 200] },
  bingo: { lugares: [2, 3, 4, 5, 6], apostas: [10, 50, 100] }, // preço de cada cartela
};

/** Tempos em milissegundos. */
export const TEMPOS = { jogada: 25_000, espera: 25_000, robo: 1_200, leitura: 2_600, entreMaos: 7_000, semPedra: 1_900, batida: 5_000, bola: 4_000, sumiu: 60_000 };
const FALTAS_PERMITIDAS = 1; // na segunda vez seguida sem jogar, a pessoa sai da mesa
const BLINDS_POR_PESSOA = 100;
export const ROBOS = ['Dona Lurdes', 'Seu Nonato', 'Tião', 'Neide', 'Zeca', 'Dona Cida'];

export function criarMesa({ jogo, lugares, aposta, robos, publica }) {
  const opcoes = Object.hasOwn(OPCOES, jogo) ? OPCOES[jogo] : null;
  if (!opcoes) throw new Error('Este jogo não tem mesa online.');
  if (!opcoes.lugares.includes(lugares)) throw new Error('Quantidade de lugares inválida.');
  if (!opcoes.apostas.includes(aposta)) throw new Error('Valor da mesa inválido.');
  return {
    jogo, lugares, aposta, robos: robos === true, publica: publica === true,
    fase: 'espera', // 'espera' ou 'jogando'
    prazo: null, // hora em que a mesa anda sozinha
    pausa: false, // intervalo entre duas mãos de poker, para dar tempo de ver o resultado
    jogada: 0, // aumenta a cada jogada, para um clique repetido não valer duas vezes
    pessoas: [], // { id, nome, lugar, pronto, faltas, cartelas }
    partida: null, // { participantes, estado, ... }; continua aqui depois do fim, para mostrar o resultado
    botao: -1,
  };
}

// ---------- Entrar, sair e começar ----------

export function entrar(mesa, { id, nome }) {
  if (mesa.pessoas.some((p) => p.id === id)) return;
  const livre = lugaresDa(mesa).find((lugar) => !pessoaNoLugar(mesa, lugar));
  if (livre === undefined) throw new Error('Esta mesa está cheia.');
  mesa.pessoas.push({ id, nome, lugar: livre, pronto: false, faltas: 0, cartelas: 1 });
}

export function trocarDeLugar(mesa, id, lugar) {
  if (mesa.fase === 'jogando') throw new Error('Espere a partida acabar para trocar de lugar.');
  if (!lugaresDa(mesa).includes(lugar)) throw new Error('Lugar inválido.');
  if (pessoaNoLugar(mesa, lugar)) throw new Error('Este lugar já está ocupado.');
  acharPessoa(mesa, id).lugar = lugar;
  mesa.partida = null; // o resultado antigo mostrava os lugares antigos
}

/** Quem sai no meio perde o que apostou. No poker, desiste da mão; nos outros, um robô assume. */
export function sair(mesa, ctx, id) {
  const pessoa = acharPessoa(mesa, id);
  mesa.pessoas = mesa.pessoas.filter((p) => p !== pessoa);
  const i = mesa.fase === 'jogando' ? mesa.partida.participantes.findIndex((p) => p.id === id) : -1;
  if (i === -1) {
    if (mesa.fase === 'espera') tentarComecar(mesa, ctx);
    return;
  }

  const participante = mesa.partida.participantes[i];
  let perdido = participante.apostado;
  if (mesa.jogo === 'poker') {
    mesa.partida.estado = abandonar(mesa.partida.estado, i);
    mesa.partida.acoes[i] = 'Saiu da mesa';
    perdido = mesa.partida.estado.jogadores[i].total; // sem a parte da aposta que ninguém pagou
  } else {
    participante.nome = ROBOS[pessoa.lugar];
  }
  if (participante.apostaId) quitar(ctx, participante, perdido, 0);
  participante.id = null;
  depoisDaJogada(mesa, ctx);
}

/** Tira quem fechou a página enquanto a mesa estava parada. */
export function tirarSumidos(mesa, ctx, vistos) {
  if (mesa.fase !== 'espera') return;
  const sumidos = mesa.pessoas.filter((p) => p.id in vistos && ctx.agora - vistos[p.id] > TEMPOS.sumiu);
  mesa.pessoas = mesa.pessoas.filter((p) => !sumidos.includes(p));
}

/** A pessoa avisa que quer (ou não quer mais) jogar a próxima. No bingo, diz também quantas cartelas compra. */
export function marcarPronto(mesa, ctx, id, pronto, cartelas = 1) {
  if (!Number.isInteger(cartelas) || cartelas < 1 || cartelas > MAXIMO_DE_CARTELAS) throw new Error('Quantidade de cartelas inválida.');
  acharPessoa(mesa, id).cartelas = cartelas;
  if (pronto && !temSaldo(mesa, ctx, id)) throw new Error('Você não tem fichas para esta mesa. Recarregue na carteira.');
  acharPessoa(mesa, id).pronto = pronto;
  if (mesa.fase === 'espera') tentarComecar(mesa, ctx);
}

/** Começa quando todos estão prontos. Se falta alguém, espera um tempo e começa sem ele. */
function tentarComecar(mesa, ctx) {
  const prontos = mesa.pessoas.filter((p) => p.pronto);
  if (mesa.pausa) return;
  if (!temGente(mesa, prontos)) mesa.prazo = null;
  else if (prontos.length === mesa.pessoas.length) comecar(mesa, ctx);
  else mesa.prazo ??= ctx.agora + TEMPOS.espera;
}

function temGente(mesa, prontos) {
  if (mesa.robos || mesa.jogo === 'blackjack') return prontos.length >= 1;
  return ['poker', 'bingo'].includes(mesa.jogo) ? prontos.length >= 2 : prontos.length === mesa.lugares;
}

function comecar(mesa, ctx) {
  mesa.prazo = null;
  mesa.pausa = false;
  for (const pessoa of mesa.pessoas) pessoa.pronto &&= temSaldo(mesa, ctx, pessoa.id);
  const prontos = mesa.pessoas.filter((p) => p.pronto);
  if (!temGente(mesa, prontos)) return;

  const participantes = lugaresDa(mesa).flatMap((lugar) => {
    const pessoa = prontos.find((p) => p.lugar === lugar);
    if (!pessoa && !mesa.robos) return [];
    return { id: pessoa?.id ?? null, nome: pessoa?.nome ?? ROBOS[lugar], lugar, apostaId: null, apostado: 0, lucro: null, cartelas: pessoa?.cartelas ?? 1 + inteiroAte(MAXIMO_DE_CARTELAS) };
  });
  const partida = { participantes, estado: null, acoes: participantes.map(() => ''), fala: null };

  if (mesa.jogo === 'poker') {
    mesa.botao = (mesa.botao + 1) % participantes.length;
    const maximo = mesa.aposta * BLINDS_POR_PESSOA;
    const jogadores = participantes.map(({ id, nome }) => ({ nome, pilha: id ? Math.min(Math.floor(ctx.saldos[id]), maximo) : maximo }));
    partida.estado = iniciarMao({ jogadores, botao: mesa.botao, blind: mesa.aposta, baralho: embaralhar(criarBaralho()) });
    partida.estado.jogadores.forEach((jogador, i) => {
      if (jogador.total === 0) return;
      cobrar(ctx, participantes[i], jogador.total);
      partida.acoes[i] = `Blind ${jogador.total}`;
    });
  } else {
    for (const participante of participantes) cobrar(ctx, participante, precoDe(mesa, participante));
    partida.estado = {
      truco: () => novoJogo(undefined, mesa.lugares),
      domino: () => novaPartida(mesa.lugares),
      blackjack: () => iniciarRodada(participantes.length, novoBaralho()),
      bingo: () => novaRodada(participantes.map((p) => p.cartelas), mesa.aposta),
    }[mesa.jogo]();
  }
  mesa.partida = partida;
  mesa.fase = 'jogando';
  depoisDaJogada(mesa, ctx);
}

// ---------- Jogadas ----------

/** Jogada pedida por uma pessoa. */
export function jogar(mesa, ctx, id, acao) {
  const i = mesa.fase === 'jogando' ? mesa.partida.participantes.findIndex((p) => p.id === id) : -1;
  if (i !== -1 && mesa.jogo === 'bingo') { // marcar a cartela não tem vez, e não mexe no relógio das bolas
    if (acao?.tipo !== 'marcar') throw new Error('Jogada inválida.');
    mesa.partida.estado = marcarNumeros(mesa.partida.estado, i, acao.numeros);
    return;
  }
  if (i === -1 || !quemDecide(mesa).includes(i)) throw new Error('Não é a sua vez.');
  acharPessoa(mesa, id).faltas = 0;
  aplicar(mesa, ctx, i, acao ?? {});
  depoisDaJogada(mesa, ctx);
}

/** Faz a mesa andar quando o prazo vence: robô joga, tempo de alguém acaba ou começa a próxima mão. */
export function andar(mesa, ctx) {
  if (mesa.prazo === null || ctx.agora < mesa.prazo) return false;
  if (mesa.fase === 'espera') {
    comecar(mesa, ctx);
    return true;
  }

  const { partida } = mesa;
  if (mesa.jogo === 'truco' && partida.estado.mao.fim) {
    partida.estado = novaMao(partida.estado);
    partida.fala = null;
    depoisDaJogada(mesa, ctx);
    return true;
  }

  if (mesa.jogo === 'domino' && partida.estado.rodada.fim) {
    partida.estado = proximaRodada(partida.estado);
    partida.fala = null;
    depoisDaJogada(mesa, ctx);
    return true;
  }
  if (mesa.jogo === 'domino' && semJogada(partida.estado)) { // não há o que escolher: a mesa compra ou passa pela pessoa
    const { vez } = partida.estado.rodada;
    const { partida: depois, compradas } = comprarOuPassar(partida.estado);
    partida.estado = depois;
    partida.fala = { quem: vez, texto: compradas > 0 ? `Comprei ${compradas}` : 'Passo!' };
    mesa.jogada++;
    depoisDaJogada(mesa, ctx);
    return true;
  }
  if (mesa.jogo === 'bingo') {
    partida.estado = tirarBola(partida.estado, partida.participantes.flatMap((p, i) => (p.id ? [] : [i])));
    depoisDaJogada(mesa, ctx);
    return true;
  }

  const decidem = quemDecide(mesa);
  const pessoas = decidem.filter((i) => partida.participantes[i].id);
  if (pessoas.length === 0) {
    aplicar(mesa, ctx, decidem[0], jogadaDoRobo(mesa, decidem[0]));
    depoisDaJogada(mesa, ctx);
    return true;
  }

  // O tempo acabou: joga o mais seguro no lugar da pessoa e conta uma falta.
  const atrasados = pessoas.map((i) => acharPessoa(mesa, partida.participantes[i].id));
  aplicar(mesa, ctx, pessoas[0], jogadaDeQuemSumiu(mesa));
  depoisDaJogada(mesa, ctx);
  for (const pessoa of atrasados) {
    pessoa.faltas++;
    if (pessoa.faltas > FALTAS_PERMITIDAS) sair(mesa, ctx, pessoa.id);
  }
  return true;
}

/** Posições de quem pode agir agora. No truco em dupla, os dois parceiros respondem a um pedido. No bingo não há vez: cada um marca a sua cartela. */
function quemDecide(mesa) {
  const { estado } = mesa.partida;
  if (mesa.jogo === 'bingo') return [];
  if (mesa.jogo === 'domino') return estado.rodada.fim || semJogada(estado) ? [] : [estado.rodada.vez];
  if (mesa.jogo !== 'truco') return [estado.vez];
  const { mao } = estado;
  if (mao.fim) return [];
  const time = mao.esperandoOnze ?? (mao.pedido ? 1 - mao.pedido.de : null);
  if (time === null) return [mao.vez];
  return mesa.partida.participantes.flatMap((_, i) => (timeDe(i) === time ? [i] : []));
}

function jogadaDoRobo(mesa, i) {
  const { estado } = mesa.partida;
  if (mesa.jogo === 'poker') return decidirAcao(estado);
  if (mesa.jogo === 'blackjack') return { tipo: decidirNaMesa(estado) };
  if (mesa.jogo === 'domino') return { tipo: 'pedra', ...escolherPedra(estado) };
  if (estado.mao.esperandoOnze !== null) return { tipo: 'onze', joga: querJogarMaoDeOnze(estado, i) };
  if (estado.mao.pedido) return { tipo: 'responder', resposta: responder(estado, i) };
  if (querPedir(estado, i)) return { tipo: 'pedir' };
  return { tipo: 'carta', indice: escolherCarta(estado, i) };
}

function jogadaDeQuemSumiu(mesa) {
  const { estado } = mesa.partida;
  if (mesa.jogo === 'poker') return { tipo: acoesPossiveis(estado).podePassar ? 'passar' : 'desistir' };
  if (mesa.jogo === 'blackjack') return { tipo: 'parar' };
  if (mesa.jogo === 'domino') return { tipo: 'pedra', ...escolherPedra(estado) }; // no dominó não dá para passar tendo pedra
  if (estado.mao.esperandoOnze !== null) return { tipo: 'onze', joga: false };
  if (estado.mao.pedido) return { tipo: 'responder', resposta: 'correr' };
  return { tipo: 'carta', indice: 0 };
}

function aplicar(mesa, ctx, i, acao) {
  mesa.jogada++;
  if (mesa.jogo === 'poker') aplicarNoPoker(mesa, ctx, i, acao);
  else if (mesa.jogo === 'blackjack') aplicarNoBlackjack(mesa, ctx, i, acao);
  else if (mesa.jogo === 'domino') aplicarNoDomino(mesa, i, acao);
  else aplicarNoTruco(mesa, i, acao);
}

function aplicarNoPoker(mesa, ctx, i, acao) {
  const { partida } = mesa;
  const antes = partida.estado;
  const { valorParaPagar } = acoesPossiveis(antes);
  partida.estado = agir(antes, acao);
  const { fase, jogadores } = partida.estado;
  if (fase !== 'fim') cobrar(ctx, partida.participantes[i], jogadores[i].total);

  // Quando abre carta nova, as ações da rodada anterior somem da mesa.
  if (fase !== antes.fase && fase !== 'fim') partida.acoes = partida.acoes.map((texto, j) => (jogadores[j].desistiu ? texto : ''));
  partida.acoes[i] = {
    desistir: 'Desistiu',
    passar: 'Passou',
    pagar: `Pagou ${valorParaPagar}`,
    aumentar: `${antes.maiorAposta === 0 ? 'Apostou' : 'Foi a'} ${acao.valor}`,
  }[acao.tipo];
}

function aplicarNoBlackjack(mesa, ctx, i, acao) {
  const { partida } = mesa;
  partida.estado = jogarNaMesa(partida.estado, acao.tipo);
  if (acao.tipo === 'dobrar') cobrar(ctx, partida.participantes[i], mesa.aposta * 2);
}

function aplicarNoDomino(mesa, i, acao) {
  const { partida } = mesa;
  if (acao.tipo !== 'pedra' || !Number.isInteger(acao.indice)) throw new Error('Jogada inválida.');
  partida.estado = jogarPedra(partida.estado, i, acao.indice, acao.lado);
  partida.fala = partida.estado.rodada.fim?.quem === i ? { quem: i, texto: 'Bati!' } : null;
}

function aplicarNoTruco(mesa, i, acao) {
  const { partida } = mesa;
  const { estado } = partida;
  if (acao.tipo === 'carta' && Number.isInteger(acao.indice)) {
    partida.estado = jogarCarta(estado, i, acao.indice);
    partida.fala = null;
  } else if (acao.tipo === 'pedir') {
    partida.estado = pedirAumento(estado, i);
    partida.fala = { quem: i, texto: `${NOME_DO_PEDIDO[partida.estado.mao.pedido.valor]}!` };
  } else if (acao.tipo === 'responder' && ['aceitar', 'correr', 'aumentar'].includes(acao.resposta)) {
    partida.estado = responderPedido(estado, i, acao.resposta);
    const aumento = NOME_DO_PEDIDO[partida.estado.mao.pedido?.valor];
    partida.fala = { quem: i, texto: { aceitar: 'Desce!', correr: 'Corro!', aumentar: `${aumento}!` }[acao.resposta] };
  } else if (acao.tipo === 'onze') {
    partida.estado = decidirMaoDeOnze(estado, i, acao.joga === true);
    partida.fala = { quem: i, texto: acao.joga === true ? 'Vou jogar!' : 'Corro!' };
  } else {
    throw new Error('Jogada inválida.');
  }
}

/** Paga se a partida acabou. Se não acabou, marca até quando o próximo tem para jogar. */
function depoisDaJogada(mesa, ctx) {
  const { estado, participantes } = mesa.partida;
  const acabou = ['truco', 'domino'].includes(mesa.jogo) ? estado.vencedor !== null : estado.fase === 'fim';
  if (acabou) {
    encerrar(mesa, ctx);
    return;
  }
  if (mesa.jogo === 'truco' && estado.mao.fim) {
    mesa.prazo = ctx.agora + TEMPOS.leitura;
    return;
  }
  if (mesa.jogo === 'bingo') {
    mesa.prazo = ctx.agora + TEMPOS.bola * (estado.saiu === TOTAL ? 3 : 1); // depois da última bola, mais tempo para procurar o que passou
    return;
  }
  if (mesa.jogo === 'domino' && estado.rodada.fim) {
    mesa.prazo = ctx.agora + TEMPOS.batida;
    return;
  }
  if (mesa.jogo === 'domino' && semJogada(estado) && participantes[estado.rodada.vez].id) {
    mesa.prazo = ctx.agora + TEMPOS.semPedra; // tempo de a pessoa ver que vai comprar ou passar
    return;
  }
  const temPessoa = quemDecide(mesa).some((i) => participantes[i].id);
  const vazaFechou = mesa.jogo === 'truco' && estado.mao.vazas.length > 0 && estado.mao.mesa.every((carta) => !carta);
  mesa.prazo = ctx.agora + (temPessoa ? TEMPOS.jogada : TEMPOS.robo + (vazaFechou ? TEMPOS.robo : 0));
}

function encerrar(mesa, ctx) {
  const { estado, participantes } = mesa.partida;
  participantes.forEach((participante, i) => {
    if (!participante.id) return;
    let apostado = precoDe(mesa, participante);
    let retorno;
    if (mesa.jogo === 'poker') {
      apostado = estado.jogadores[i].total;
      retorno = estado.resultado.ganhos[i];
    } else if (mesa.jogo === 'blackjack') {
      const mao = estado.maos[i];
      apostado = mesa.aposta * (mao.dobrou ? 2 : 1);
      retorno = apostado * PAGAMENTOS[mao.resultado];
    } else if (mesa.jogo === 'bingo') {
      retorno = premioDe(estado, i);
    } else { // truco e dominó: as duplas são as mesmas
      retorno = timeDe(i) === estado.vencedor ? mesa.aposta * 2 : 0;
    }
    if (apostado > 0) quitar(ctx, participante, apostado, retorno);
    // Todos largaram a mão e o pote ficou com quem ainda não tinha posto nada. O banco só registra apostas
    // a partir de 1 ficha, então ela entra e volta junto com o pote: o lucro é o mesmo.
    else if (retorno > 0 && ctx.saldos[participante.id] >= 1) quitar(ctx, participante, 1, retorno + 1);
    participante.lucro = retorno - apostado;
  });

  mesa.fase = 'espera';
  mesa.prazo = null;
  if (mesa.jogo === 'poker') {
    mesa.prazo = ctx.agora + TEMPOS.entreMaos; // no poker, a próxima mão começa sozinha
    mesa.pausa = true;
    return;
  }
  for (const { id } of participantes) if (id) acharPessoa(mesa, id).pronto = false;
  tentarComecar(mesa, ctx);
}

// ---------- Fichas ----------

/** Deixa a aposta valendo "total" fichas, cobrando só a diferença. */
function cobrar(ctx, participante, total, retorno = null) {
  if (!participante.id || total === 0) return; // robô não tem carteira, e desistir sem apostar não custa nada
  const diferenca = total - participante.apostado;
  if (diferenca > ctx.saldos[participante.id]) throw new Error('Você não tem fichas suficientes para esta jogada.');
  ctx.saldos[participante.id] -= diferenca;
  participante.apostado = total;
  participante.apostaId ??= ctx.novoId();
  ctx.movimentos.set(participante.apostaId, { aposta: participante.apostaId, user_id: participante.id, apostado: total, retorno });
}

/** Fecha a aposta e devolve o prêmio. */
function quitar(ctx, participante, total, retorno) {
  cobrar(ctx, participante, total, retorno);
  ctx.saldos[participante.id] += retorno;
}

// ---------- Ajudantes ----------

const lugaresDa = (mesa) => Array.from({ length: mesa.lugares }, (_, i) => i);
const pessoaNoLugar = (mesa, lugar) => mesa.pessoas.find((p) => p.lugar === lugar);
/** O que custa entrar na rodada: no bingo, uma aposta por cartela. */
const precoDe = (mesa, { cartelas = 1 }) => mesa.aposta * (mesa.jogo === 'bingo' ? cartelas : 1);
const temSaldo = (mesa, ctx, id) => (ctx.saldos[id] ?? 0) >= precoDe(mesa, acharPessoa(mesa, id));

function acharPessoa(mesa, id) {
  const pessoa = mesa.pessoas.find((p) => p.id === id);
  if (!pessoa) throw new Error('Você não está nesta mesa.');
  return pessoa;
}

// ---------- O que cada pessoa pode ver ----------

export function visaoDe(mesa, id) {
  const { partida } = mesa;
  const eu = partida ? partida.participantes.findIndex((p) => p.id === id) : -1;
  return {
    jogo: mesa.jogo,
    lugares: mesa.lugares,
    aposta: mesa.aposta,
    robos: mesa.robos,
    publica: mesa.publica,
    fase: mesa.fase,
    prazo: mesa.prazo,
    jogada: mesa.jogada,
    pessoas: mesa.pessoas.map((p) => ({ nome: p.nome, lugar: p.lugar, pronto: p.pronto, eu: p.id === id, ...(mesa.jogo === 'bingo' && { cartelas: p.cartelas }) })),
    partida: partida && {
      eu, // -1 para quem está só assistindo
      minhaVez: mesa.fase === 'jogando' && eu !== -1 && quemDecide(mesa).includes(eu),
      participantes: partida.participantes.map((p) => ({ nome: p.nome, robo: p.id === null, lucro: p.lucro })),
      acoes: partida.acoes,
      fala: partida.fala,
      ...{ poker: verPoker, blackjack: verBlackjack, truco: verTruco, domino: verDomino, bingo: verBingo }[mesa.jogo](partida.estado, eu),
    },
  };
}

function verPoker(estado, eu) {
  const { resultado } = estado;
  return {
    cartasDaMesa: estado.mesa,
    pote: somarPote(estado),
    maiorAposta: estado.maiorAposta,
    botao: estado.botao,
    vez: estado.vez,
    opcoes: estado.vez !== null && estado.vez === eu ? acoesPossiveis(estado) : null,
    ganhos: resultado?.ganhos ?? null,
    potes: resultado?.potes ?? null,
    jogadores: estado.jogadores.map((j, i) => ({
      pilha: j.pilha,
      total: j.total,
      desistiu: j.desistiu,
      cartas: i === eu || (resultado?.mostrar && !j.desistiu) ? j.cartas : null,
      mao: resultado?.maos[i]?.nome ?? null,
    })),
  };
}

function verBlackjack(estado) {
  const acabou = estado.fase === 'fim';
  return {
    banca: acabou ? estado.banca : [estado.banca[0], null],
    maos: estado.maos,
    vez: estado.vez,
    podeDobrar: !acabou && podeDobrarNaMesa(estado),
  };
}

/** As pedras dos outros só aparecem quando a rodada acaba. */
function verDomino(estado, eu) {
  const { rodada } = estado;
  return {
    placar: estado.placar,
    vencedor: estado.vencedor,
    linha: rodada.linha,
    inicio: rodada.inicio,
    pontas: pontas(rodada),
    monte: rodada.monte.length,
    vez: rodada.vez,
    semPedra: semJogada(estado), // quem está na vez vai comprar ou passar
    fim: rodada.fim,
    maos: rodada.maos.map((mao, i) => mao.map((pedra) => (i === eu || rodada.fim ? pedra : null))),
    lados: eu === -1 || rodada.fim || rodada.vez !== eu ? null : rodada.maos[eu].map((pedra) => ladosDaPedra(rodada, pedra)),
  };
}

/** As bolas que ainda não saíram ficam só no servidor. As marcas dos outros aparecem só como quantos números faltam. */
function verBingo(estado, eu) {
  const sairam = bolasQueSairam(estado);
  return {
    sairam,
    bolo: estado.bolo,
    quina: estado.quina,
    bingo: estado.bingo,
    minhas: estado.cartelas[eu] ?? [],
    marcas: estado.marcas[eu] ?? [],
    bronha: estado.fase === 'fim' && eu !== -1 ? bronhaDe({ ...estado, sairam }, eu, estado.cartelas[eu]) : null,
    cartelas: estado.cartelas.map((lista, quem) => ({ quantas: lista.length, faltam: Math.min(...lista.map((cartela, i) => faltamNaCartela(cartela, estado.marcas[quem][i]))) })),
  };
}

function verTruco(estado, eu) {
  const { mao } = estado;
  const meuTime = eu === -1 ? null : timeDe(eu);
  const euDecidoOnze = meuTime !== null && mao.esperandoOnze === meuTime;
  // Na mão de 11, os parceiros veem as cartas um do outro para decidir. Na de ferro, ninguém vê nada.
  const vejo = (i) => !mao.maoDeFerro && (i === eu || (euDecidoOnze && timeDe(i) === meuTime));
  return {
    placar: estado.placar,
    vencedor: estado.vencedor,
    vira: mao.vira,
    manilha: mao.manilha,
    valor: mao.valor,
    vez: mao.vez,
    cartas: mao.cartas.map((cartas, i) => cartas.map((carta) => (vejo(i) ? carta : null))),
    cartasDaMesa: mao.mesa,
    vazas: mao.vazas,
    pedido: mao.pedido,
    esperandoOnze: mao.esperandoOnze,
    maoDeFerro: mao.maoDeFerro,
    fim: mao.fim,
    podePedir: eu !== -1 && mao.esperandoOnze === null && podePedir(estado, eu),
    seguinte: proximoPedido(mao.pedido ? mao.pedido.valor : mao.valor),
  };
}
