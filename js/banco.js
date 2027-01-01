// Banco de fichas: conversa com as funções do Supabase que estão em supabase/ (banco.sql, loja.sql, passe.sql, economia.sql, ranking.sql, boteco.sql, amigos.sql e carteira.sql).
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
/** O preço é o que está na tela: se a vitrine do dia trocou nesse meio-tempo, o banco recusa em vez de cobrar mais. */
export const comprarItem = (id, preco) => naFila(async () => guardar(await chamar('espadilha_comprar', { p_item: id, p_preco: preco })));
export const usarItem = (id) => naFila(async () => guardar(await chamar('espadilha_usar', { p_item: id })));
/** Tira o acessório de um lugar do corpo: 'cabeca', 'rosto' ou 'pescoco'. */
export const tirarAcessorio = (tipo) => naFila(async () => guardar(await chamar('espadilha_tirar', { p_tipo: tipo })));

/** A foto que a pessoa mostra nas mesas online, ou null. */
export const lerMinhaFoto = () => chamar('espadilha_minha_foto');
/** Mostra a foto para quem estiver na mesma mesa. Com null, deixa de mostrar e apaga do banco. */
export const mostrarFoto = (foto) => chamar('espadilha_mostrar_foto', { p_foto: foto });
/** Denuncia a foto de quem está em um lugar da mesa e devolve os rostos sem ela. */
export const denunciarFoto = (lugar) => chamar('espadilha_denunciar_foto', { p_lugar: lugar });

/** Entrega o prêmio de todos os níveis já alcançados. O banco não entrega o mesmo duas vezes. */
export const pegarNivel = () => naFila(async () => guardar(await chamar('espadilha_pegar_nivel')));

/** Etapas do passe do mês, itens de nível e quanto XP cada jogo dá. */
export const lerPasse = () => chamar('espadilha_passe');
/** Entrega todas as etapas já alcançadas. O banco não entrega a mesma duas vezes. */
export const pegarPasse = () => naFila(async () => guardar(await chamar('espadilha_pegar_passe')));

/** Conquistas, com o quanto a pessoa já andou em cada uma. */
export const lerConquistas = () => chamar('espadilha_conquistas');
/** Entrega o prêmio de uma conquista ou, sem id, de todas as que estão prontas. */
export const pegarConquista = (id = null) => naFila(async () => guardar(await chamar('espadilha_pegar_conquista', { p_conquista: id })));

/** As três missões de hoje, mais o prêmio de quem completa todas. */
export const lerMissoes = () => chamar('espadilha_missoes_do_dia');
export const pegarMissao = (id) => naFila(async () => guardar(await chamar('espadilha_pegar_missao', { p_missao: id })));

/** Ranking da semana, com a posição da pessoa e os campeões da semana passada. */
export const lerRanking = () => chamar('espadilha_ranking');
export const pegarRanking = () => naFila(async () => guardar(await chamar('espadilha_pegar_ranking')));
export const esconderNome = (esconder) => chamar('espadilha_esconder_nome', { p_esconder: esconder });

/** O boteco da pessoa ou, com o código, o de um amigo. */
export const abrirBoteco = (codigo = null) => chamar('espadilha_boteco', { p_codigo: codigo });
/** Compra o próximo nível de uma peça. O nível vai junto para um clique repetido não comprar duas vezes. */
export const melhorarBoteco = (peca, nivel) => noBoteco('espadilha_melhorar_boteco', { p_peca: peca, p_nivel: nivel });
/** Deixa o brinde de hoje no boteco de um amigo. */
export const brindar = (codigo) => noBoteco('espadilha_brindar', { p_codigo: codigo });
const noBoteco = (funcao, dados) => naFila(async () => {
  const boteco = await chamar(funcao, dados);
  carregarCarteira().catch(() => {}); // mudam os contos e talvez uma conquista
  return boteco;
});

// ---------- Amigos ----------
/** Amigos, pedidos, o código da pessoa e os presentes de convite. */
export const lerAmigos = () => chamar('espadilha_amigos');
/** De quem é o código de um convite. Com "aceitar", vira amigo e, se a conta é nova, começa a valer o presente. */
export const abrirConviteDe = (codigo, aceitar = false) => chamar('espadilha_convite', { p_codigo: codigo, p_aceitar: aceitar });
/** Aceita um pedido. Com false, recusa o pedido ou desfaz a amizade. */
export const responderAmigo = (codigo, aceitar) => chamar('espadilha_responder_amigo', { p_codigo: codigo, p_aceitar: aceitar });
/** Pede amizade para quem está em um lugar da mesa online. Devolve 'pedido' ou 'amigos'. */
export const pedirAmizade = (lugar) => chamar('espadilha_pedir_amizade', { p_lugar: lugar });
/** Entrega os presentes de convite que estão prontos. O banco não entrega o mesmo duas vezes. */
export const pegarConvites = () => naFila(async () => guardar(await chamar('espadilha_pegar_convites')));
/** Mostra uma reação (js/reacoes.js) para quem está na mesma mesa online. */
export const reagir = (reacao) => chamar('espadilha_reagir', { p_reacao: reacao });

// ---------- Banco: câmbio, cofre e mercado ----------
// Toda resposta traz o banco inteiro: contos, cofre, ações, palpites e extrato.
// Cada pedido leva um id. Se a internet cair e ele for repetido, o banco reconhece e não faz de novo.
const noBanco = (funcao, dados) => naFila(async () => {
  const banco = await chamar(funcao, dados && { p_id: crypto.randomUUID(), ...dados });
  guardar({ saldo: banco.saldo, dinheiro: banco.dinheiro, conquistas: banco.conquistas, missoes: banco.missoes });
  return banco;
});
export const abrirBanco = () => noBanco('espadilha_banco');
/** Positivo troca fichas por contos; negativo troca contos por fichas. */
export const trocarFichas = (quantas) => noBanco('espadilha_trocar', { p_fichas: quantas });
/** Positivo guarda no cofre; negativo tira. */
export const guardarNoCofre = (contos) => noBanco('espadilha_guardar', { p_valor: contos });
/** Sobe o cofre um nível, para mais contos renderem. */
export const ampliarCofre = () => noBanco('espadilha_ampliar_cofre', {});
/** Positivo compra ações; negativo vende. */
export const negociar = (acao, quantidade) => noBanco('espadilha_negociar', { p_acao: acao, p_quantidade: quantidade });
export const palpitar = (acao, direcao, valor) => noBanco('espadilha_palpitar', { p_acao: acao, p_direcao: direcao, p_valor: valor });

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
