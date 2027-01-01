// Contas do banco que a tela mostra antes de a pessoa confirmar. Quem decide de verdade é o banco (supabase/economia.sql):
// se mudar um número aqui, mude lá também.
import { SALDO_INICIAL, arredondar } from './carteira.js';

export const FICHAS_POR_CONTO = 10;
export const PALPITE_PAGA = 1.9;
export const PALPITE_MAXIMO = 500;
const PARTE_DA_CORRETORA = 0.01;

/** Taxa do cofre, em % por hora: começa na mínima, sobe a cada depósito e desce a cada retirada. */
export const COFRE = { minima: 1, maxima: 3, passo: 0.1, deposito: 10 };

/** Níveis do cofre: até quantos contos rendem em cada um e quanto custa chegar nele. */
export const NIVEIS_DO_COFRE = [
  [2000, 0], [3500, 1500], [6000, 3500], [10000, 7000], [16000, 14000], [25000, 28000], [40000, 50000], [60000, 90000], [100000, 150000],
].map(([limite, custo]) => ({ limite, custo }));

/** Só os primeiros contos em ações pagam dividendos, como no cofre. */
export const DIVIDENDOS_ATE = 100000;

/**
 * Quanto cada empresa da pessoa paga na próxima hora, da que paga mais para a que paga menos. "total" é o que o banco calculou.
 * Acima do limite, todas pagam uma parte menor. O centavo que sobra dos arredondamentos fica na maior, para a soma bater com o total.
 */
export function dividendosPorEmpresa(acoes, total) {
  const minhas = acoes.filter(({ quantidade }) => quantidade > 0);
  const naBolsa = minhas.reduce((soma, { preco, quantidade }) => soma + preco * quantidade, 0);
  const parte = Math.min(1, DIVIDENDOS_ATE / (naBolsa || 1));
  const lista = minhas.map((acao) => ({ ...acao, paga: arredondar(acao.dividendo * acao.quantidade * parte) })).sort((a, b) => b.paga - a.paga);
  if (lista.length) lista[0].paga = arredondar(lista[0].paga + total - lista.reduce((soma, { paga }) => soma + paga, 0));
  return { lista, naBolsa: arredondar(naBolsa), passou: parte < 1 };
}

/** Quantas fichas dá para trocar: só o que passa da recarga grátis, de 10 em 10. */
export const fichasParaTrocar = (saldo) => Math.max(0, Math.floor((saldo - SALDO_INICIAL) / FICHAS_POR_CONTO) * FICHAS_POR_CONTO);

/** Quantos contos inteiros a pessoa consegue transformar de volta em fichas. */
export const contosParaTrocar = (dinheiro) => Math.floor(dinheiro);

/** A taxa depois de guardar (valor positivo) ou tirar (negativo). "sobra" é quanto fica no cofre. */
export function taxaDepois(taxa, valor, sobra) {
  if (sobra <= 0) return COFRE.minima;
  if (valor < 0) return Math.max(arredondar(taxa - COFRE.passo), COFRE.minima);
  return valor >= COFRE.deposito ? Math.min(arredondar(taxa + COFRE.passo), COFRE.maxima) : taxa;
}

/** Quanto o cofre paga na próxima hora. Só rende o que está dentro do limite do nível. */
export const rendePorHora = (guardado, taxa, limite) => arredondar((Math.min(guardado, limite) * taxa) / 100);

/** Preço de compra de uma quantidade de ações. */
export const custoDaCompra = (preco, quantidade) => arredondar(preco * quantidade);

/** O que sobra ao vender, já sem a parte da corretora. */
export const valorDaVenda = (preco, quantidade) => arredondar(preco * quantidade * (1 - PARTE_DA_CORRETORA));

/** Lucro (ou prejuízo) se a pessoa vendesse agora. Sem dizer quantas, conta todas. */
export const lucroDaPosicao = ({ preco, quantidade, custo }, quantas = quantidade) => arredondar(valorDaVenda(preco, quantas) - (quantidade ? (custo * quantas) / quantidade : 0));

/** Quanto o preço mudou do começo ao fim da série, em porcentagem. */
export function variacao(serie) {
  if (!serie?.length || !serie[0]) return 0;
  return arredondar((serie.at(-1) / serie[0] - 1) * 100);
}

/** Pontos [x, y] de um gráfico de linha que ocupa todo o quadro. O maior preço fica no alto. */
export function pontosDoGrafico(serie, largura, altura) {
  const menor = Math.min(...serie);
  const faixa = Math.max(...serie) - menor;
  return serie.map((preco, i) => [
    serie.length === 1 ? largura : (i / (serie.length - 1)) * largura,
    faixa === 0 ? altura / 2 : altura - ((preco - menor) / faixa) * altura,
  ]);
}
