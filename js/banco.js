// Banco de fichas: conversa com as funções do Supabase que estão em supabase/ (banco.sql, loja.sql, passe.sql e carteira.sql).
//
// Quem decide o saldo é sempre o banco. A página guarda uma cópia da carteira para desenhar a tela.
import { abrirAposta, aumentarAposta, criarCarteira, encerrarAposta } from './regras/carteira.js';
import { SEM_CONEXAO, conectar } from './supabase.js';
import { avisar, esperar } from './util.js';

const TENTATIVAS = 4;

let carteira = criarCarteira();
let fila = Promise.resolve();

/** Cópia da carteira que está na tela. */
export const lerCarteira = () => carteira;

/** Busca saldo e histórico no banco. No primeiro acesso, o banco cria a carteira. */
export function carregarCarteira() {
  return naFila(async () => guardar(await chamar('espadilha_carteira')));
}

/** Aposta e devolve o identificador, usado depois para aumentar ou pagar. */
export function apostar(jogo, valor) {
  return naFila(async () => {
    const id = crypto.randomUUID();
    const nova = abrirAposta(carteira, { id, jogo, valor, data: new Date().toISOString() });
    const saldo = await chamar('espadilha_apostar', { p_id: id, p_jogo: jogo, p_valor: valor });
    guardar({ ...nova, saldo });
    return id;
  });
}

/** Coloca mais fichas em uma aposta aberta. */
export function aumentar(id, valor) {
  return naFila(async () => {
    const nova = aumentarAposta(carteira, id, valor);
    const total = nova.historico.find((aposta) => aposta.id === id).apostado;
    const saldo = await chamar('espadilha_aumentar', { p_id: id, p_total: total });
    guardar({ ...nova, saldo });
  });
}

/** Encerra a aposta. Se não conseguir salvar, avisa na página em vez de travar o jogo. */
export function pagar(id, retorno) {
  return naFila(async () => {
    const nova = encerrarAposta(carteira, id, retorno);
    const saldo = await chamar('espadilha_pagar', { p_id: id, p_retorno: retorno });
    guardar({ ...nova, saldo });
    carregarCarteira().catch(() => {}); // a rodada deu XP: busca o nível e o passe novos
  }).catch((erro) => {
    console.error(erro);
    avisar('O resultado desta rodada não foi salvo, porque o banco de fichas não respondeu.');
  });
}

export function recarregarFichas() {
  return naFila(async () => guardar({ ...carteira, saldo: await chamar('espadilha_recarregar') }));
}

/** Dá o presente de hoje. O banco não paga duas vezes no mesmo dia. */
export const pegarPresente = () => naFila(async () => guardar(await chamar('espadilha_pegar_presente')));

/** Itens da loja, com os que a pessoa já tem marcados. */
export const lerLoja = () => chamar('espadilha_loja');
export const comprarItem = (id) => naFila(async () => guardar(await chamar('espadilha_comprar', { p_item: id })));
export const usarItem = (id) => naFila(async () => guardar(await chamar('espadilha_usar', { p_item: id })));

/** Entrega o prêmio de todos os níveis já alcançados. O banco não entrega o mesmo duas vezes. */
export const pegarNivel = () => naFila(async () => guardar(await chamar('espadilha_pegar_nivel')));

/** Etapas do passe do mês, itens de nível e quanto XP cada jogo dá. */
export const lerPasse = () => chamar('espadilha_passe');
/** Entrega todas as etapas já alcançadas. O banco não entrega a mesma duas vezes. */
export const pegarPasse = () => naFila(async () => guardar(await chamar('espadilha_pegar_passe')));

function guardar(nova) {
  carteira = { ...carteira, ...nova }; // as apostas só mudam saldo e histórico; o resto continua
  // Avisa o topo da página e as listas para se redesenharem.
  window.dispatchEvent(new CustomEvent('carteira', { detail: carteira }));
}

/** Faz um pedido de cada vez, para um não usar o saldo antigo do outro. */
function naFila(tarefa) {
  const resultado = fila.then(tarefa);
  fila = resultado.catch(() => {});
  return resultado;
}

/**
 * Chama uma função do banco. Se a internet falhar, tenta de novo:
 * as funções foram feitas para que um pedido repetido não cobre nem pague duas vezes.
 */
async function chamar(funcao, dados) {
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    const { data, error } = await conectar().rpc(funcao, dados);
    if (!error) return data;
    if (error.code === 'P0001') throw new Error(error.message); // mensagem escrita por nós nos arquivos .sql
    if (error.code) {
      console.error(error);
      break; // erro do banco: repetir não resolve
    }
    if (tentativa < TENTATIVAS) await esperar(700 * tentativa);
  }
  throw new Error(SEM_CONEXAO);
}
