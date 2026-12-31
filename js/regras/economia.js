// Contas do banco que a tela mostra antes de a pessoa confirmar. Quem decide de verdade é o banco (supabase/economia.sql):
// se mudar um número aqui, mude lá também.
import { SALDO_INICIAL, arredondar } from './carteira.js';

export const FICHAS_POR_CONTO = 10;
export const PALPITE_PAGA = 1.9;
export const PALPITE_MAXIMO = 500;
const PARTE_DA_CORRETORA = 0.01;

/** Quantas fichas dá para trocar: só o que passa da recarga grátis, de 10 em 10. */
export const fichasParaTrocar = (saldo) => Math.max(0, Math.floor((saldo - SALDO_INICIAL) / FICHAS_POR_CONTO) * FICHAS_POR_CONTO);

/** Quantos contos inteiros a pessoa consegue transformar de volta em fichas. */
export const contosParaTrocar = (dinheiro) => Math.floor(dinheiro);

/** Preço de compra de uma quantidade de ações. */
export const custoDaCompra = (preco, quantidade) => arredondar(preco * quantidade);

/** O que sobra ao vender, já sem a parte da corretora. */
export const valorDaVenda = (preco, quantidade) => arredondar(preco * quantidade * (1 - PARTE_DA_CORRETORA));

/** Lucro (ou prejuízo) se a pessoa vendesse tudo agora. */
export const lucroDaPosicao = ({ preco, quantidade, custo }) => arredondar(valorDaVenda(preco, quantidade) - custo);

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
