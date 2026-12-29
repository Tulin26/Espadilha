// Regras da carteira de fichas fictícias.
// Cada função recebe a carteira atual e devolve uma NOVA carteira, sem alterar a antiga.
//
// carteira = { saldo: 1000, historico: [aposta, aposta, ...] }
// aposta   = { id, jogo, apostado, retorno, situacao: 'aberta' | 'encerrada', data }

export const SALDO_INICIAL = 1000;
export const APOSTA_MINIMA = 1;
const TAMANHO_DO_HISTORICO = 200;

/** Arredonda para duas casas, evitando sobras como 10.299999999. */
export function arredondar(valor) {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function criarCarteira() {
  return { saldo: SALDO_INICIAL, historico: [] };
}

/** Devolve a mensagem de erro da aposta, ou null quando ela é válida. */
export function erroDaAposta(valor, saldo) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return 'Digite um valor para apostar.';
  if (valor < APOSTA_MINIMA) return `A aposta mínima é ${APOSTA_MINIMA} ficha.`;
  if (valor > saldo) return 'Você não tem fichas suficientes. Diminua a aposta ou recarregue na carteira.';
  return null;
}

/** Tira as fichas do saldo e registra a aposta no histórico. */
export function abrirAposta(carteira, { id, jogo, valor, data }) {
  const apostado = arredondar(valor);
  const erro = erroDaAposta(apostado, carteira.saldo);
  if (erro) throw new Error(erro);

  const aposta = { id, jogo, apostado, retorno: 0, situacao: 'aberta', data };
  return {
    saldo: arredondar(carteira.saldo - apostado),
    historico: [aposta, ...carteira.historico].slice(0, TAMANHO_DO_HISTORICO),
  };
}

/** Coloca mais fichas em uma aposta aberta (dobrar no blackjack, pagar no poker). */
export function aumentarAposta(carteira, id, valor) {
  const aposta = buscarAberta(carteira, id);
  const extra = arredondar(valor);
  const erro = erroDaAposta(extra, carteira.saldo);
  if (erro) throw new Error(erro);

  return trocarAposta(carteira, id, carteira.saldo - extra, {
    apostado: arredondar(aposta.apostado + extra),
  });
}

/** Encerra a aposta e devolve o retorno ao saldo. Retorno 0 significa que perdeu. */
export function encerrarAposta(carteira, id, retorno) {
  buscarAberta(carteira, id);
  if (!Number.isFinite(retorno) || retorno < 0) throw new Error('Retorno inválido.');

  const valor = arredondar(retorno);
  return trocarAposta(carteira, id, carteira.saldo + valor, { retorno: valor, situacao: 'encerrada' });
}

/** Recarga grátis: completa o saldo até o valor inicial. Não faz nada se ele já for maior. */
export function recarregar(carteira) {
  return { ...carteira, saldo: Math.max(carteira.saldo, SALDO_INICIAL) };
}

/** Totais mostrados na página da carteira. Só conta apostas encerradas. */
export function resumir(historico) {
  const encerradas = historico.filter((aposta) => aposta.situacao === 'encerrada');
  const apostado = encerradas.reduce((soma, aposta) => soma + aposta.apostado, 0);
  const retorno = encerradas.reduce((soma, aposta) => soma + aposta.retorno, 0);
  return {
    rodadas: encerradas.length,
    apostado: arredondar(apostado),
    retorno: arredondar(retorno),
    resultado: arredondar(retorno - apostado),
  };
}

function buscarAberta(carteira, id) {
  const aposta = carteira.historico.find((item) => item.id === id);
  if (!aposta) throw new Error('Aposta não encontrada.');
  if (aposta.situacao !== 'aberta') throw new Error('Esta aposta já foi encerrada.');
  return aposta;
}

function trocarAposta(carteira, id, saldo, mudancas) {
  return {
    saldo: arredondar(saldo),
    historico: carteira.historico.map((item) => (item.id === id ? { ...item, ...mudancas } : item)),
  };
}
