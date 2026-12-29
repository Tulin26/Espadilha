// Adversário do truco controlado pelo computador.
// Ele só usa as próprias cartas, a vira e o que já foi jogado na mesa.
import { sortearSeguro } from './sorteio.js';
import { ORDEM, forcaDaCarta, melhorDoTime, podePedir, timeDe, vencedorDaVaza } from './truco.js';

/** Nota de 0 a 1 para uma carta. */
function notaDaCarta(carta, manilha) {
  const forca = forcaDaCarta(carta, manilha);
  if (forca >= 100) return 0.85 + (forca - 100) * 0.05;
  return (forca / (ORDEM.length - 1)) * 0.75;
}

/** Nota da situação: média das duas melhores cartas, melhor ou pior conforme a primeira vaza. */
export function avaliarSituacao(jogo, jogador) {
  const { mao } = jogo;
  const cartas = [...mao.cartas[jogador], mao.mesa[jogador]].filter(Boolean);
  const melhores = cartas.map((c) => notaDaCarta(c, mao.manilha)).sort((a, b) => b - a).slice(0, 2);
  let nota = melhores.reduce((soma, n) => soma + n, 0) / melhores.length;

  const primeira = mao.vazas[0]?.vencedor;
  if (primeira === timeDe(jogador)) nota += 0.2;
  else if (primeira === 1 - timeDe(jogador)) nota -= 0.2;
  return nota;
}

/** Devolve a posição da carta que o robô vai jogar. */
export function escolherCarta(jogo, jogador, sortear = sortearSeguro) {
  const { mao } = jogo;
  const cartas = mao.cartas[jogador];
  if (mao.maoDeFerro) return Math.floor(sortear() * cartas.length); // na mão de ferro ninguém vê as cartas

  const ordenadas = cartas
    .map((carta, indice) => ({ carta, indice, forca: forcaDaCarta(carta, mao.manilha) }))
    .sort((a, b) => a.forca - b.forca);
  const meuTime = timeDe(jogador);
  const cartaDoOutro = mao.mesa[melhorDoTime(mao.mesa, 1 - meuTime, mao.manilha)];
  if (!cartaDoOutro) return ordenadas.at(-1).indice; // abrindo a vaza: joga a mais forte

  // Em dupla, se o parceiro já está ganhando, guarda as cartas boas.
  const cartaDoParceiro = mao.mesa[melhorDoTime(mao.mesa, meuTime, mao.manilha)];
  if (cartaDoParceiro && vencedorDaVaza(cartaDoParceiro, cartaDoOutro, mao.manilha) === 0) return ordenadas[0].indice;

  // Respondendo: usa a carta mais fraca que ainda ganha. Se não der, descarta a pior.
  const ganhouPrimeira = mao.vazas[0]?.vencedor === meuTime;
  const suficiente = ordenadas.find(({ carta }) => {
    const resultado = vencedorDaVaza(carta, cartaDoOutro, mao.manilha);
    return resultado === 0 || (resultado === 'empate' && ganhouPrimeira);
  });
  return (suficiente ?? ordenadas[0]).indice;
}

export function querPedir(jogo, jogador, sortear = sortearSeguro) {
  if (!podePedir(jogo, jogador)) return false;
  const nota = avaliarSituacao(jogo, jogador);
  const blefe = sortear() < 0.05;
  return blefe || (nota > 0.72 && sortear() < 0.5);
}

/** Resposta a um pedido de truco: 'aceitar', 'correr' ou 'aumentar'. */
export function responder(jogo, jogador, sortear = sortearSeguro) {
  const { valor } = jogo.mao.pedido;
  const nota = avaliarSituacao(jogo, jogador);
  if (valor < 12 && nota > 0.88 && sortear() < 0.6) return 'aumentar';
  const exigencia = 0.42 + (valor / 3) * 0.05; // quanto mais vale a mão, mais cuidado
  const desconfiado = sortear() < 0.1; // às vezes paga para ver
  return nota > exigencia || desconfiado ? 'aceitar' : 'correr';
}

export function querJogarMaoDeOnze(jogo, jogador) {
  return avaliarSituacao(jogo, jogador) > 0.45;
}
