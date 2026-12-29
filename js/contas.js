// Cadastro, login e sessão, feitos pelo Supabase.
//
// A senha vai direto para o Supabase por uma conexão segura (https). Lá fica guardado só o "hash",
// o resultado de um cálculo de mão única (bcrypt). Nem o site nem as nossas tabelas guardam a senha.
import { normalizarEmail, validarCadastro, validarLogin } from './regras/validacao.js';
import { SEM_CONEXAO, conectar } from './supabase.js';

const MUITAS_TENTATIVAS = 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';

/** Cria a conta e já entra nela. Devolve { erros } vazio quando dá certo. */
export async function cadastrar(dados) {
  const erros = validarCadastro(dados);
  if (Object.keys(erros).length > 0) return { erros };

  const { data, error } = await conectar().auth.signUp({
    email: normalizarEmail(dados.email),
    password: dados.senha,
    options: { data: { nome: dados.nome.trim() } },
  });
  if (error) return { erros: traduzirErro(error) };
  // Só acontece se a confirmação de e-mail for ligada no Supabase.
  if (!data.session) return { erros: { geral: 'Conta criada. Abra o link que enviamos para o seu e-mail e depois entre.' } };
  return { erros: {} };
}

export async function entrar(dados) {
  const erros = validarLogin(dados);
  if (Object.keys(erros).length > 0) return { erros };

  const { error } = await conectar().auth.signInWithPassword({
    email: normalizarEmail(dados.email),
    password: dados.senha,
  });
  return { erros: error ? traduzirErro(error) : {} };
}

/** Sai só deste navegador. */
export async function sair() {
  await conectar().auth.signOut({ scope: 'local' });
}

/** Devolve { nome, email } de quem está logado, ou null. */
export async function usuarioAtual() {
  const { data } = await conectar().auth.getSession();
  const usuario = data.session?.user;
  if (!usuario) return null;
  return { nome: usuario.user_metadata.nome || 'jogador', email: usuario.email };
}

/** Troca o código de erro do Supabase por uma mensagem em português, no campo certo. */
function traduzirErro(erro) {
  const mensagens = {
    user_already_exists: { email: 'Já existe uma conta com este e-mail. Entre com a sua senha.' },
    email_exists: { email: 'Já existe uma conta com este e-mail. Entre com a sua senha.' },
    email_address_invalid: { email: 'Este e-mail não foi aceito. Confira ou use outro.' },
    weak_password: { senha: 'Esta senha é fraca. Misture mais letras e números.' },
    invalid_credentials: { geral: 'E-mail ou senha incorretos. Confira e tente de novo.' },
    email_not_confirmed: { geral: 'Falta confirmar o e-mail. Abra o link que enviamos para você.' },
    over_request_rate_limit: { geral: MUITAS_TENTATIVAS },
    over_email_send_rate_limit: { geral: MUITAS_TENTATIVAS },
  };
  if (mensagens[erro.code]) return mensagens[erro.code];
  console.error(erro);
  return { geral: SEM_CONEXAO };
}
