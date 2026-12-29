import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarEmail, validarCadastro, validarLogin } from '../js/regras/validacao.js';

const certo = { nome: 'Ana', email: 'ana@exemplo.com', senha: 'truco1234', confirmacao: 'truco1234', maiorDeIdade: true };

test('cadastro correto não tem erros', () => {
  assert.deepEqual(validarCadastro(certo), {});
});

test('cada campo errado ganha a própria mensagem', () => {
  assert.ok(validarCadastro({ ...certo, nome: ' ' }).nome);
  assert.ok(validarCadastro({ ...certo, email: 'ana@exemplo' }).email);
  assert.ok(validarCadastro({ ...certo, senha: 'curta1', confirmacao: 'curta1' }).senha);
  assert.ok(validarCadastro({ ...certo, senha: 'somenteletras', confirmacao: 'somenteletras' }).senha);
  assert.ok(validarCadastro({ ...certo, senha: 'a1'.repeat(37), confirmacao: 'a1'.repeat(37) }).senha);
  assert.ok(validarCadastro({ ...certo, confirmacao: 'outra1234' }).confirmacao);
  assert.ok(validarCadastro({ ...certo, maiorDeIdade: false }).maiorDeIdade);
});

test('e-mail ignora espaços e letras maiúsculas', () => {
  assert.equal(normalizarEmail('  Ana@Exemplo.COM '), 'ana@exemplo.com');
});

test('login exige e-mail e senha', () => {
  assert.deepEqual(Object.keys(validarLogin({ email: '', senha: '' })), ['email', 'senha']);
  assert.deepEqual(validarLogin(certo), {});
});
