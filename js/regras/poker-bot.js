// Adversários do poker controlados pelo computador.
// Eles só usam as próprias cartas e as da mesa: nunca olham as cartas dos outros.
import { criarBaralho } from './baralho.js';
import { avaliarMao, compararMaos } from './poker-maos.js';
import { acoesPossiveis, somarPote } from './poker.js';
import { embaralhar, sortearSeguro } from './sorteio.js';

const SIMULACOES = 120;

/**
 * Estima a chance de vitória pelo método de Monte Carlo:
 * completa a mesa com cartas sorteadas muitas vezes e conta quantas ganhou.
 */
export function estimarChance(cartas, mesa, adversarios, sortear = sortearSeguro) {
  const conhecidas = new Set([...cartas, ...mesa].map((c) => c.valor + c.naipe));
  const restantes = criarBaralho().filter((c) => !conhecidas.has(c.valor + c.naipe));
  let pontos = 0;

  for (let i = 0; i < SIMULACOES; i++) {
    const sorteadas = embaralhar(restantes, sortear);
    const mesaCompleta = [...mesa, ...sorteadas.splice(0, 5 - mesa.length)];
    const minha = avaliarMao([...cartas, ...mesaCompleta]);
    let resultado = 1;
    for (let a = 0; a < adversarios; a++) {
      const outra = avaliarMao([...sorteadas.splice(0, 2), ...mesaCompleta]);
      const comparacao = compararMaos(minha, outra);
      if (comparacao < 0) { resultado = 0; break; }
      if (comparacao === 0) resultado = 0.5;
    }
    pontos += resultado;
  }
  return pontos / SIMULACOES;
}

/** Escolhe a ação do robô comparando a chance de ganhar com o preço para continuar. */
export function decidirAcao(estado, sortear = sortearSeguro) {
  const jogador = estado.jogadores[estado.vez];
  const opcoes = acoesPossiveis(estado);
  const adversarios = estado.jogadores.filter((j) => !j.desistiu).length - 1;
  const chance = estimarChance(jogador.cartas, estado.mesa, adversarios, sortear);

  const pote = somarPote(estado);
  const preco = opcoes.valorParaPagar / (pote + opcoes.valorParaPagar || 1);
  const chanceJusta = 1 / (adversarios + 1); // chance de uma mão comum contra este número de pessoas
  const blefe = sortear() < 0.06;

  const maoForte = chance > chanceJusta * 1.6 || chance > 0.75;
  if (opcoes.podeAumentar && (maoForte || blefe) && sortear() < 0.6) {
    const desejado = estado.maiorAposta + Math.round(pote * (0.4 + sortear() * 0.4));
    const valor = Math.min(Math.max(desejado, opcoes.aumentoMinimo), opcoes.aumentoMaximo);
    // Só aposta tudo quando a mão é realmente boa.
    if (valor < opcoes.aumentoMaximo || chance > 0.6) return { tipo: 'aumentar', valor };
  }
  if (opcoes.podePassar) return { tipo: 'passar' };
  if (chance > preco + 0.03) return { tipo: 'pagar' };
  return { tipo: 'desistir' };
}
