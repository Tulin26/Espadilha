// Função do Supabase que cria contas do Espadilha já liberadas para jogar, sem confirmar o e-mail.
// A configuração geral do projeto continua pedindo confirmação, porque ele é dividido com outro site.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { normalizarEmail, validarCadastro } from '../../../js/regras/validacao.js';

const CONTAS_POR_HORA = 100; // freio para um programa não criar contas sem parar
const UMA_HORA = 60 * 60 * 1000;

const url = Deno.env.get('SUPABASE_URL');
// Chave de administrador: só existe aqui no servidor e nunca vai para o navegador.
const chave = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

const CABECALHOS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
};
const json = (dados) => new Response(JSON.stringify(dados), { headers: CABECALHOS });

/** Devolve { erros } com problemas nos campos ou { codigo } com o erro do Supabase. Vazio quer dizer que deu certo. */
async function cadastrar(dados) {
  // O formulário já confere tudo, mas alguém pode chamar a função sem passar por ele.
  const erros = validarCadastro(dados);
  if (Object.keys(erros).length > 0) return { erros };

  const { count, error: erroDaConta } = await supabase.from('espadilha_perfis')
    .select('user_id', { count: 'exact', head: true })
    .gt('criado_em', new Date(Date.now() - UMA_HORA).toISOString());
  if (erroDaConta) throw erroDaConta;
  if (count >= CONTAS_POR_HORA) return { codigo: 'over_request_rate_limit' };

  const { data, error } = await supabase.auth.admin.createUser({
    email: normalizarEmail(dados.email),
    password: dados.senha,
    email_confirm: true,
    user_metadata: { nome: dados.nome.trim() },
    app_metadata: { origem: 'espadilha' }, // mostra ao dono do projeto de qual site veio a conta
  });
  if (error) return { codigo: error.code ?? 'desconhecido' };

  // Cria a carteira com as fichas iniciais. Se falhar, ela é criada no primeiro acesso.
  const { error: erroDoPerfil } = await supabase.from('espadilha_perfis').insert({ user_id: data.user.id });
  if (erroDoPerfil) console.error(erroDoPerfil.code);
  return {};
}

Deno.serve(async (requisicao) => {
  if (requisicao.method === 'OPTIONS') return new Response('ok', { headers: CABECALHOS });
  try {
    const dados = await requisicao.json();
    return json(await cadastrar({
      nome: String(dados.nome ?? ''),
      email: String(dados.email ?? ''),
      senha: String(dados.senha ?? ''),
      confirmacao: String(dados.confirmacao ?? ''),
      maiorDeIdade: dados.maiorDeIdade === true,
    }));
  } catch (erro) {
    console.error(erro.code ?? erro.name); // só o tipo do erro, para nenhum dado da pessoa ir para o registro
    return json({ codigo: 'desconhecido' });
  }
});
