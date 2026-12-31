// Conversa com as mesas online. Quem decide tudo é a função do servidor: aqui só se pede e se lê.
import { SEM_CONEXAO, conectar } from './supabase.js';

/** Envia uma ação (criar, entrar, sair, lugar, pronto, jogar ou andar). Devolve { codigo, versao, agora, visao }. */
export async function pedirNaMesa(pedido) {
  const { data, error } = await conectar().functions.invoke('espadilha-mesa', { body: pedido });
  if (error) throw new Error(SEM_CONEXAO);
  if (data.erro) throw new Error(data.erro);
  return data;
}

/** Pergunta se a mesa mudou desde a versão que está na tela. Devolve null se a pessoa não está em mesa nenhuma. */
export const lerMinhaMesa = (versao) => consultar('espadilha_minha_mesa', { p_versao: versao });

/** Mesas públicas com lugar livre. */
export const lerMesasAbertas = (jogo) => consultar('espadilha_mesas_abertas', { p_jogo: jogo });

/** Retrato, moldura e cadeira de quem está em cada lugar da minha mesa. */
export const lerRostos = () => consultar('espadilha_rostos');

async function consultar(funcao, dados) {
  const { data, error } = await conectar().rpc(funcao, dados);
  if (error) throw new Error(SEM_CONEXAO);
  return data;
}
