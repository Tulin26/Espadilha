// Cadastro, login e sessão.
//
// A senha nunca é guardada. O que fica salvo é o "hash": o resultado de embaralhar a senha
// centenas de milhares de vezes (PBKDF2) junto com um texto aleatório, o "sal".
// No login, o mesmo cálculo é refeito e os dois resultados são comparados.
import { apagar, gravar, ler } from './armazenamento.js';
import { normalizarEmail, validarCadastro, validarLogin } from './regras/validacao.js';

const ITERACOES = 600_000;

/** Cria a conta e já entra nela. Devolve { erros } vazio quando dá certo. */
export async function cadastrar(dados) {
  const erros = validarCadastro(dados);
  if (Object.keys(erros).length > 0) return { erros };

  const usuarios = ler('usuarios', {});
  const email = normalizarEmail(dados.email);
  if (Object.hasOwn(usuarios, email)) {
    return { erros: { email: 'Já existe uma conta com este e-mail. Entre com a sua senha.' } };
  }

  const sal = paraHex(crypto.getRandomValues(new Uint8Array(16)));
  const hash = await calcularHash(dados.senha, sal, ITERACOES);
  usuarios[email] = { nome: dados.nome.trim(), email, sal, hash, iteracoes: ITERACOES, criadoEm: new Date().toISOString() };
  gravar('usuarios', usuarios);
  gravar('sessao', email);
  return { erros: {} };
}

export async function entrar(dados) {
  const erros = validarLogin(dados);
  if (Object.keys(erros).length > 0) return { erros };

  const email = normalizarEmail(dados.email);
  const usuarios = ler('usuarios', {});
  const usuario = Object.hasOwn(usuarios, email) ? usuarios[email] : null;
  const confere = usuario && usuario.hash === await calcularHash(dados.senha, usuario.sal, usuario.iteracoes);

  // A mensagem é a mesma nos dois casos, para não revelar quais e-mails têm conta.
  if (!confere) return { erros: { geral: 'E-mail ou senha incorretos. Confira e tente de novo.' } };
  gravar('sessao', email);
  return { erros: {} };
}

export function sair() {
  apagar('sessao');
}

/** Devolve { nome, email } de quem está logado, ou null. */
export function usuarioAtual() {
  const email = ler('sessao');
  const usuarios = ler('usuarios', {});
  if (!email || !Object.hasOwn(usuarios, email)) return null;
  return { nome: usuarios[email].nome, email };
}

async function calcularHash(senha, sal, iteracoes) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Este endereço não é seguro para usar senha. Abra o site por http://localhost ou https.');
  }
  const texto = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', texto.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode(sal), iterations: iteracoes },
    chave,
    256,
  );
  return paraHex(new Uint8Array(bits));
}

function paraHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
