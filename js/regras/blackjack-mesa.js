// Blackjack com várias pessoas na mesma mesa, todas contra a banca.
// A soma das cartas e os resultados são os mesmos de blackjack.js.
import { calcularResultado, ehBlackjack, novoBaralho, somarMao } from './blackjack.js';

/** Dá duas cartas para cada pessoa e para a banca. */
export function iniciarRodada(quantidade, baralhoNovo = novoBaralho()) {
  const baralho = [...baralhoNovo];
  const rodada = {
    maos: Array.from({ length: quantidade }, () => ({ cartas: [baralho.shift(), baralho.shift()], dobrou: false, parou: false, resultado: null })),
    banca: [baralho.shift(), baralho.shift()],
    baralho,
    vez: 0,
    fase: 'jogando',
  };
  return ehBlackjack(rodada.banca) ? finalizar(rodada) : passarAVez(rodada);
}

export function podeDobrarNaMesa(rodada) {
  return rodada.fase === 'jogando' && rodada.maos[rodada.vez].cartas.length === 2;
}

/** Jogada de quem está na vez: 'pedir', 'parar' ou 'dobrar'. */
export function jogarNaMesa(rodadaAtual, tipo) {
  const rodada = structuredClone(rodadaAtual);
  if (rodada.fase !== 'jogando') throw new Error('A rodada já terminou.');
  const mao = rodada.maos[rodada.vez];

  if (tipo === 'parar') {
    mao.parou = true;
  } else if (tipo === 'pedir') {
    mao.cartas.push(rodada.baralho.shift());
  } else if (tipo === 'dobrar') {
    if (!podeDobrarNaMesa(rodada)) throw new Error('Só dá para dobrar com duas cartas.');
    mao.cartas.push(rodada.baralho.shift());
    mao.dobrou = true;
    mao.parou = true;
  } else {
    throw new Error('Ação desconhecida.');
  }
  return passarAVez(rodada);
}

/** Pula quem parou, estourou ou já tem 21. Quando ninguém mais joga, é a vez da banca. */
function passarAVez(rodada) {
  const terminou = (mao) => mao.parou || somarMao(mao.cartas).total >= 21;
  while (rodada.vez < rodada.maos.length && terminou(rodada.maos[rodada.vez])) rodada.vez++;
  return rodada.vez < rodada.maos.length ? rodada : finalizar(rodada);
}

function finalizar(rodada) {
  // Se todos estouraram ou têm blackjack, a banca não precisa comprar.
  const alguemEspera = rodada.maos.some(({ cartas }) => somarMao(cartas).total <= 21 && !ehBlackjack(cartas));
  while (alguemEspera && somarMao(rodada.banca).total < 17) rodada.banca.push(rodada.baralho.shift());
  for (const mao of rodada.maos) mao.resultado = calcularResultado(mao.cartas, rodada.banca);
  rodada.vez = null;
  rodada.fase = 'fim';
  return rodada;
}

/** Robô: segue uma versão curta da estratégia básica, olhando só a carta aberta da banca. */
export function decidirNaMesa(rodada) {
  const { total, suave } = somarMao(rodada.maos[rodada.vez].cartas);
  const aberta = somarMao([rodada.banca[0]]).total;
  if ((total === 10 || total === 11) && aberta < 10 && podeDobrarNaMesa(rodada)) return 'dobrar';
  if (suave) return total >= 18 ? 'parar' : 'pedir';
  if (total >= 17 || (total >= 12 && aberta <= 6)) return 'parar'; // a banca tem chance de estourar
  return 'pedir';
}
