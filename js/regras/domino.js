// Regras do Dominó: um contra um ou em duplas, de 0 a 6, até 5 pontos. Nas duplas, 0 e 2 jogam contra 1 e 3.
// Uma pedra é [3, 5]. Na linha da mesa elas ficam viradas para encaixar: o segundo número de uma é o primeiro da seguinte.
// Cada função recebe a partida e devolve outra, sem mudar a que recebeu.
import { embaralhar, sortearSeguro } from './sorteio.js';

export const META = 5;
/** Pontos de quem bate: o jeito de colocar a última pedra vale mais ou menos. */
export const BATIDAS = {
  simples: { nome: 'Batida', pontos: 1 },
  carroca: { nome: 'Batida de carroça', pontos: 2 },
  laelo: { nome: 'Lá e lô', pontos: 3 }, // pedra comum que servia nas duas pontas
  cruzada: { nome: 'Cruzada', pontos: 4 }, // carroça que servia nas duas pontas
  fechado: { nome: 'Jogo fechado', pontos: 1 }, // ninguém tem pedra: ganha o lado com menos pontos na mão
};
const PEDRAS_POR_MAO = 7;

export const timeDe = (jogador) => jogador % 2;
export const somarPedras = (pedras) => pedras.reduce((soma, [a, b]) => soma + a + b, 0);
export const ehCarroca = ([a, b]) => a === b;
export const criarPedras = () => Array.from({ length: 7 }, (_, a) => Array.from({ length: 7 - a }, (_, k) => [a, a + k])).flat();

export function novaPartida(jogadores = 4, pedras = embaralhar(criarPedras(), sortearSeguro)) {
  return { jogadores, placar: [0, 0], vencedor: null, rodada: novaRodada(jogadores, null, pedras) };
}

/** Sem "comeca", é a primeira rodada: sai quem tem a maior carroça, e sai com ela. */
function novaRodada(jogadores, comeca, pedras) {
  const maos = Array.from({ length: jogadores }, (_, i) => pedras.slice(i * PEDRAS_POR_MAO, (i + 1) * PEDRAS_POR_MAO));
  let saida = null;
  if (comeca === null) {
    const peso = (pedra) => somarPedras([pedra]) + (ehCarroca(pedra) ? 100 : 0);
    saida = maos.flat().reduce((maior, pedra) => (peso(pedra) > peso(maior) ? pedra : maior));
    comeca = maos.findIndex((mao) => mao.includes(saida));
  }
  return {
    maos,
    monte: pedras.slice(jogadores * PEDRAS_POR_MAO), // no um contra um, quem não tem pedra compra daqui
    linha: [], // [{ pedra, quem }], da esquerda para a direita
    inicio: 0, // posição, na linha, da primeira pedra da rodada
    saida, // pedra obrigatória para abrir
    comecou: comeca,
    vez: comeca,
    passou: maos.map(() => []), // números que cada um mostrou que não tem
    fim: null, // { vencedor, pontos, tipo, quem, somas }
  };
}

/** A rodada seguinte é aberta por quem bateu, com qualquer pedra. */
export function proximaRodada(partida, pedras = embaralhar(criarPedras(), sortearSeguro)) {
  const { fim, comecou } = partida.rodada;
  if (!fim || partida.vencedor !== null) throw new Error('A rodada ainda não acabou.');
  return { ...partida, rodada: novaRodada(partida.jogadores, fim.quem ?? (comecou + 1) % partida.jogadores, pedras) };
}

/** Números das duas pontas da mesa: [esquerda, direita]. Vazio antes da primeira pedra. */
export const pontas = ({ linha }) => (linha.length === 0 ? [] : [linha[0].pedra[0], linha.at(-1).pedra[1]]);

/** De que lados da mesa a pedra encaixa. */
export function ladosDaPedra(rodada, pedra) {
  if (rodada.linha.length === 0) return !rodada.saida || (rodada.saida[0] === pedra[0] && rodada.saida[1] === pedra[1]) ? ['direita'] : [];
  const [esquerda, direita] = pontas(rodada);
  return [pedra.includes(esquerda) && 'esquerda', pedra.includes(direita) && 'direita'].filter(Boolean);
}

const temJogada = (rodada, jogador) => rodada.maos[jogador].some((pedra) => ladosDaPedra(rodada, pedra).length > 0);

/** Quem está na vez não tem pedra que sirva: resta comprar ou passar. */
export const semJogada = ({ rodada }) => !rodada.fim && !temJogada(rodada, rodada.vez);

export function jogarPedra(partida, jogador, indice, lado) {
  const { rodada, jogadores } = partida;
  if (rodada.fim || rodada.vez !== jogador) throw new Error('Não é a sua vez.');
  const pedra = rodada.maos[jogador][indice];
  const lados = pedra ? ladosDaPedra(rodada, pedra) : [];
  if (!lados.includes(lado)) throw new Error('Esta pedra não serve aqui.');

  const [esquerda, direita] = pontas(rodada);
  const virada = (serve) => (serve ? pedra : [pedra[1], pedra[0]]);
  const linha = lado === 'esquerda'
    ? [{ pedra: virada(pedra[1] === esquerda), quem: jogador }, ...rodada.linha]
    : [...rodada.linha, { pedra: virada(rodada.linha.length === 0 || pedra[0] === direita), quem: jogador }];
  const nova = {
    ...rodada,
    linha,
    inicio: rodada.inicio + (lado === 'esquerda' ? 1 : 0),
    maos: rodada.maos.map((mao, i) => (i === jogador ? mao.filter((_, k) => k !== indice) : mao)),
    vez: (jogador + 1) % jogadores,
  };

  if (nova.maos[jogador].length === 0) {
    const nasDuas = lados.length === 2;
    const tipo = ehCarroca(pedra) ? (nasDuas ? 'cruzada' : 'carroca') : nasDuas ? 'laelo' : 'simples';
    return encerrar(partida, nova, timeDe(jogador), tipo, jogador);
  }
  return fecharSeTravou(partida, nova);
}

const somasDosLados = (rodada) => [0, 1].map((time) => somarPedras(rodada.maos.filter((_, i) => timeDe(i) === time).flat()));

/** Sem monte e sem ninguém com pedra que sirva, o jogo fechou. */
function fecharSeTravou(partida, rodada) {
  if (rodada.monte.length > 0 || rodada.maos.some((_, i) => temJogada(rodada, i))) return { ...partida, rodada };
  const somas = somasDosLados(rodada);
  return encerrar(partida, rodada, somas[0] === somas[1] ? null : somas[0] < somas[1] ? 0 : 1, 'fechado', null);
}

function encerrar(partida, rodada, vencedor, tipo, quem) {
  const somas = somasDosLados(rodada);
  const pontos = vencedor === null ? 0 : BATIDAS[tipo].pontos;
  const placar = partida.placar.map((total, time) => (time === vencedor ? total + pontos : total));
  const ganhou = placar.findIndex((total) => total >= META);
  return { ...partida, placar, vencedor: ganhou === -1 ? null : ganhou, rodada: { ...rodada, fim: { vencedor, pontos, tipo, quem, somas } } };
}

/** Sem pedra que sirva: compra do monte até servir uma e, se não servir nenhuma, passa. Devolve também quantas comprou. */
export function comprarOuPassar(partida) {
  if (!semJogada(partida)) throw new Error('Você tem pedra que serve.');
  const { rodada, jogadores } = partida;
  const { vez } = rodada;
  const falta = [...new Set([...rodada.passou[vez], ...pontas(rodada)])];
  const nova = { ...rodada, maos: [...rodada.maos], monte: [...rodada.monte] };
  while (nova.monte.length > 0 && !temJogada(nova, vez)) nova.maos[vez] = [...nova.maos[vez], nova.monte.shift()];
  const compradas = rodada.monte.length - nova.monte.length;
  // Quem comprou pode ter pegado um desses números, então a lembrança do que falta recomeça.
  nova.passou = rodada.passou.map((numeros, i) => (i !== vez ? numeros : compradas > 0 ? [] : falta));
  if (!temJogada(nova, vez)) nova.vez = (vez + 1) % jogadores;
  return { partida: fecharSeTravou(partida, nova), compradas }; // a última pedra do monte também pode fechar o jogo
}
