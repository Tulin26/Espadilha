// Função do Supabase que cuida das mesas online: confere quem está pedindo e grava o resultado.
// As regras ficam em js/regras/mesa.js e o atendimento em atender.js.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { visaoDe } from '../../../js/regras/mesa.js';
import { atender } from './atender.js';

const url = Deno.env.get('SUPABASE_URL');
// Chave de administrador: só existe aqui no servidor e nunca vai para o navegador.
const chave = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

const CABECALHOS = {
  'Access-Control-Allow-Origin': '*', // o acesso depende do login, e não do endereço do site
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const json = (dados, status = 200) => new Response(JSON.stringify(dados), { status, headers: CABECALHOS });

/** Devolve os dados ou transforma o erro do banco em exceção. */
async function buscar(consulta) {
  const { data, error } = await consulta;
  if (!error) return data;
  if (error.code === 'P0001') throw new Error(error.message); // mensagem escrita por nós em banco.sql
  throw new TypeError(`Banco: ${error.code} ${error.message}`);
}

const banco = {
  lerMesa: (busca) => buscar(supabase.rpc('espadilha_ler_mesa', { p_codigo: busca.codigo ?? null, p_pessoa: busca.pessoa ?? null })),
  lerAbandonadas: () => buscar(supabase.rpc('espadilha_mesas_abandonadas')),
  async lerSaldos(ids) {
    const perfis = await buscar(supabase.from('espadilha_perfis').select('user_id, saldo').in('user_id', ids));
    return Object.fromEntries(perfis.map((p) => [p.user_id, Number(p.saldo)]));
  },
  salvar: ({ id, codigo, versao, estado, movimentos }) => buscar(supabase.rpc('espadilha_salvar_mesa', {
    p_id: id,
    p_codigo: codigo,
    p_versao: versao,
    p_estado: estado,
    p_visoes: visoes(estado),
    p_movimentos: movimentos,
  })),
};

/** O que cada pessoa sentada vai receber. */
const visoes = (mesa) => mesa.pessoas.map(({ id }) => ({ user_id: id, visao: visaoDe(mesa, id) }));

/** Nome curto para mostrar aos outros: só o primeiro nome do cadastro. */
const primeiroNome = (usuario) => String(usuario.user_metadata?.nome ?? '').trim().split(/\s+/)[0].slice(0, 16) || 'Jogador';

Deno.serve(async (requisicao) => {
  if (requisicao.method === 'OPTIONS') return new Response('ok', { headers: CABECALHOS });
  const token = (requisicao.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data } = await supabase.auth.getUser(token);
  if (!data?.user) return json({ erro: 'Entre na sua conta para jogar.' }, 401);

  try {
    const pedido = await requisicao.json();
    return json(await atender(banco, { id: data.user.id, nome: primeiroNome(data.user) }, pedido));
  } catch (erro) {
    if (erro.constructor === Error) return json({ erro: erro.message }); // recusado pelas regras do jogo
    console.error(erro);
    return json({ erro: 'A mesa não respondeu. Tente de novo.' });
  }
});
