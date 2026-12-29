// Regras do Aviãozinho: o multiplicador sobe até o avião ir embora.
import { sortearSeguro } from './sorteio.js';

/** De cada 100 fichas apostadas, 97 voltam em média. */
export const RETORNO = 0.97;
export const MULTIPLICADOR_MAXIMO = 10000;
export const ALVO_MINIMO = 1.01;

/** Velocidade da subida: chega a 2x em quase 6 segundos e a 10x em 19. */
const VELOCIDADE = 0.00012;

/**
 * Sorteia em qual multiplicador o avião vai embora.
 * A chance de passar de um valor X é RETORNO / X: 48,5% passam de 2x e 9,7% passam de 10x.
 * O ponto é decidido ANTES de o avião sair, então nada durante o voo muda o resultado.
 */
export function sortearPonto(sortear = sortearSeguro) {
  const ponto = Math.floor((RETORNO / (1 - sortear())) * 100) / 100;
  return Math.min(Math.max(ponto, 1), MULTIPLICADOR_MAXIMO);
}

/** Multiplicador na tela depois de certo tempo de voo, em milissegundos. */
export function multiplicadorNoTempo(ms) {
  return Math.floor(Math.exp(VELOCIDADE * Math.max(ms, 0)) * 100 + 1e-9) / 100;
}

/**
 * Decide o que aconteceu até este momento do voo.
 * A retirada automática é conferida primeiro: se a aba ficou parada em segundo plano,
 * o alvo que já tinha sido alcançado antes de o avião sumir continua valendo.
 */
export function conferirVoo({ ponto, atual, alvo = null }) {
  if (alvo !== null && alvo <= ponto && atual >= alvo) return { situacao: 'retirou', multiplicador: alvo };
  if (atual >= ponto) return { situacao: 'voou', multiplicador: ponto };
  return { situacao: 'voando', multiplicador: atual };
}

/** Mensagem de erro do alvo da retirada automática, ou null quando está certo. */
export function erroDoAlvo(alvo) {
  if (!Number.isFinite(alvo) || alvo < ALVO_MINIMO) return 'A retirada automática começa em 1,01x.';
  if (alvo > MULTIPLICADOR_MAXIMO) return 'O máximo é 10.000x.';
  return null;
}
