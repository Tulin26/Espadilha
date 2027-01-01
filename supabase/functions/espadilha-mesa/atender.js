// Atende um pedido do site sobre as mesas online.
// "banco" é quem lê e grava os dados: o Supabase em index.js, ou um banco de mentira nos testes.
import * as Mesa from '../../../js/regras/mesa.js';

const TENTATIVAS = 5;
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O, que parecem números

const novoCodigo = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETRAS[n % LETRAS.length]).join('');

const novoCtx = (saldos) => ({ agora: Date.now(), saldos, movimentos: new Map(), novoId: () => crypto.randomUUID() });

/** usuario = { id, nome } já conferido pelo login. Devolve { codigo, versao, agora, visao }, com visao null para quem saiu. */
export async function atender(banco, usuario, pedido) {
  if (pedido.acao === 'criar') return criar(banco, usuario, pedido);

  const busca = pedido.acao === 'entrar' ? { codigo: String(pedido.codigo ?? '').trim().toUpperCase() } : { pessoa: usuario.id };
  // Se outra pessoa mudou a mesa no mesmo instante, lê de novo e repete a conta.
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    const registro = await banco.lerMesa(busca);
    if (!registro) throw new Error(pedido.acao === 'entrar' ? 'Não existe mesa com este código.' : 'Você não está em nenhuma mesa.');

    const mesa = structuredClone(registro.estado);
    const ctx = novoCtx(await banco.lerSaldos([...mesa.pessoas.map((p) => p.id), usuario.id]));
    Mesa.tirarSumidos(mesa, ctx, { ...registro.vistos, [usuario.id]: ctx.agora });
    const mudou = executar(mesa, ctx, usuario, pedido);
    if (!mudou) return responder(registro.codigo, registro.versao, mesa, usuario);
    if (await banco.salvar({ ...registro, estado: mesa, movimentos: [...ctx.movimentos.values()] })) {
      return responder(registro.codigo, registro.versao + 1, mesa, usuario);
    }
  }
  throw new Error('A mesa está muito movimentada. Tente de novo.');
}

function executar(mesa, ctx, usuario, pedido) {
  switch (pedido.acao) {
    case 'entrar': Mesa.entrar(mesa, usuario); return true;
    case 'sair': Mesa.sair(mesa, ctx, usuario.id); return true;
    case 'lugar': Mesa.trocarDeLugar(mesa, usuario.id, pedido.lugar); return true;
    case 'pronto': Mesa.marcarPronto(mesa, ctx, usuario.id, pedido.pronto === true, pedido.cartelas); return true;
    case 'andar': return Mesa.andar(mesa, ctx);
    case 'jogar':
      // Clique repetido ou atrasado. No bingo não há vez: marcar o mesmo número de novo não muda nada, e as marcas chegam a qualquer hora.
      if (pedido.jogada !== mesa.jogada && mesa.jogo !== 'bingo') return false;
      Mesa.jogar(mesa, ctx, usuario.id, pedido.jogar);
      return true;
    default: throw new Error('Pedido desconhecido.');
  }
}

async function criar(banco, usuario, pedido) {
  await limparAbandonadas(banco);
  if (await banco.lerMesa({ pessoa: usuario.id })) throw new Error('Você já está em outra mesa.');
  const mesa = Mesa.criarMesa(pedido);
  Mesa.entrar(mesa, usuario);
  const codigo = novoCodigo();
  await banco.salvar({ id: crypto.randomUUID(), codigo, versao: 0, estado: mesa, movimentos: [] });
  return responder(codigo, 1, mesa, usuario);
}

/** Fecha mesas que todos largaram há minutos. Sem ninguém sentado, o banco apaga a mesa. */
async function limparAbandonadas(banco) {
  for (const registro of await banco.lerAbandonadas()) {
    const mesa = structuredClone(registro.estado);
    const ctx = novoCtx(await banco.lerSaldos(mesa.pessoas.map((p) => p.id)));
    for (const { id } of [...mesa.pessoas]) Mesa.sair(mesa, ctx, id);
    await banco.salvar({ ...registro, estado: mesa, movimentos: [...ctx.movimentos.values()] });
  }
}

function responder(codigo, versao, mesa, usuario) {
  const sentado = mesa.pessoas.some((p) => p.id === usuario.id);
  return { codigo, versao, agora: Date.now(), visao: sentado ? Mesa.visaoDe(mesa, usuario.id) : null };
}
