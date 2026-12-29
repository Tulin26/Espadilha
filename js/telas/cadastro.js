// Tela de cadastro.
import { cadastrar } from '../contas.js';
import { prepararFormulario } from './entrar.js';

prepararFormulario({
  jogoDaCarta: 'aviaozinho',
  textoEnviando: 'Criando conta…',
  enviar: (dados) => cadastrar({
    nome: dados.get('nome'),
    email: dados.get('email'),
    senha: dados.get('senha'),
    confirmacao: dados.get('confirmacao'),
    maiorDeIdade: dados.has('maiorDeIdade'),
  }),
});
