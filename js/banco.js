// Banco de fichas: aplica as regras da carteira e salva o resultado para o usuário logado.
import { gravar, ler } from './armazenamento.js';
import { usuarioAtual } from './contas.js';
import { abrirAposta, aumentarAposta, criarCarteira, encerrarAposta, recarregar } from './regras/carteira.js';

const chave = () => {
  const usuario = usuarioAtual();
  if (!usuario) throw new Error('Entre na sua conta para jogar.');
  return `carteira:${usuario.email}`;
};

export function lerCarteira() {
  return ler(chave()) ?? criarCarteira();
}

function salvar(carteira) {
  gravar(chave(), carteira);
  // Avisa o topo da página para atualizar o saldo.
  window.dispatchEvent(new CustomEvent('carteira', { detail: carteira }));
}

/** Aposta e devolve o identificador, usado depois para aumentar ou pagar. */
export function apostar(jogo, valor) {
  const id = crypto.randomUUID();
  salvar(abrirAposta(lerCarteira(), { id, jogo, valor, data: new Date().toISOString() }));
  return id;
}

export function aumentar(id, valor) {
  salvar(aumentarAposta(lerCarteira(), id, valor));
}

export function pagar(id, retorno) {
  salvar(encerrarAposta(lerCarteira(), id, retorno));
}

export function recarregarFichas() {
  salvar(recarregar(lerCarteira()));
}
