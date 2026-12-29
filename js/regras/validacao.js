// Validação dos formulários de cadastro e login.
// Cada função devolve um objeto com uma mensagem por campo com problema.
// Objeto vazio quer dizer que está tudo certo.

const FORMATO_DE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Deixa o e-mail sempre igual, para "Ana@X.com " e "ana@x.com" serem a mesma conta. */
export function normalizarEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function validarCadastro({ nome, email, senha, confirmacao, maiorDeIdade }) {
  const erros = {};
  const nomeLimpo = String(nome ?? '').trim();

  if (nomeLimpo.length < 2) erros.nome = 'Digite seu nome, com pelo menos 2 letras.';
  else if (nomeLimpo.length > 40) erros.nome = 'Use um nome com até 40 letras.';

  if (!FORMATO_DE_EMAIL.test(normalizarEmail(email))) {
    erros.email = 'Digite um e-mail completo, como nome@exemplo.com.';
  }

  const erroSenha = erroDaSenha(String(senha ?? ''));
  if (erroSenha) erros.senha = erroSenha;
  else if (senha !== confirmacao) erros.confirmacao = 'As duas senhas estão diferentes.';

  if (!maiorDeIdade) erros.maiorDeIdade = 'O site é só para maiores de 18 anos.';
  return erros;
}

export function validarLogin({ email, senha }) {
  const erros = {};
  if (!FORMATO_DE_EMAIL.test(normalizarEmail(email))) {
    erros.email = 'Digite um e-mail completo, como nome@exemplo.com.';
  }
  if (!senha) erros.senha = 'Digite sua senha.';
  return erros;
}

function erroDaSenha(senha) {
  if (senha.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (new TextEncoder().encode(senha).length > 72) return 'Use uma senha com até 72 caracteres.'; // limite do bcrypt
  if (!/\p{L}/u.test(senha) || !/\d/.test(senha)) return 'Use pelo menos uma letra e um número.';
  return null;
}
