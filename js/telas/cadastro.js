// Tela de cadastro.
import { temConvite } from '../chegada.js';
import { cadastrar } from '../contas.js';
import { achar } from '../util.js';
import { prepararFormulario } from './entrar.js';

if (temConvite()) achar('.apoio').textContent = 'Um amigo te chamou. Crie a conta e jogue 5 rodadas: cada um de vocês ganha um presente. Não pedimos CPF, cartão nem Pix.';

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
