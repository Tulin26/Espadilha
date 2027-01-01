// Tela de login. As funções exportadas também são usadas pela tela de cadastro.
import { temConvite } from '../chegada.js';
import { entrar } from '../contas.js';
import { JOGOS, desenhoDoJogo } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { achar, mostrarErros } from '../util.js';

/** Página para onde ir depois de entrar. Só aceita páginas do próprio site. */
function destino() {
  const voltar = new URLSearchParams(location.search).get('voltar');
  const permitidas = [...JOGOS.map((jogo) => jogo.id), 'carteira', 'loja', 'passe', 'conquistas', 'ranking', 'banco', 'online', 'amigos', 'boteco'];
  return permitidas.includes(voltar) ? `${voltar}.html` : 'index.html';
}

/** Liga o formulário à função "enviar" (entrar ou cadastrar). */
export async function prepararFormulario({ jogoDaCarta, textoEnviando, enviar }) {
  if (await montarPagina()) {
    location.replace(destino()); // já entrou: não precisa do formulário
    return;
  }

  const jogo = JOGOS.find((item) => item.id === jogoDaCarta);
  achar('#lado').innerHTML = `
    <div class="conta-carta carta-jogo" style="--carta: 300px">
      <div class="carta-jogo-topo"><b>${jogo.letra}</b>${jogo.nome}</div>
      <div class="carta-jogo-arte cor-${jogo.id}">${desenhoDoJogo(jogo.id)}</div>
    </div>`;
  achar('#outra').href += location.search; // mantém o jogo escolhido ao trocar de tela

  for (const botao of document.querySelectorAll('[data-mostrar]')) {
    botao.addEventListener('click', () => {
      const campo = achar(`#${botao.dataset.mostrar}`);
      const escondida = campo.type === 'password';
      campo.type = escondida ? 'text' : 'password';
      botao.textContent = escondida ? 'Esconder' : 'Mostrar';
    });
  }

  const formulario = achar('#formulario');
  const botao = achar('[type="submit"]', formulario);
  const textoNormal = botao.textContent;

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    botao.disabled = true;
    botao.textContent = textoEnviando;
    try {
      const { erros } = await enviar(new FormData(formulario));
      mostrarErros(formulario, erros);
      if (Object.keys(erros).length === 0) {
        location.href = destino();
        return;
      }
    } catch (erro) {
      mostrarErros(formulario, { geral: erro.message });
    }
    botao.disabled = false;
    botao.textContent = textoNormal;
  });
}

if (document.body.dataset.pagina === 'entrar') {
  const veioDeUmJogo = new URLSearchParams(location.search).has('voltar');
  if (temConvite()) achar('#apoio').textContent = 'Um amigo te chamou. Entre para aceitar o convite.';
  else if (veioDeUmJogo) achar('#apoio').textContent = 'Entre para usar suas fichas e guardar o histórico.';

  prepararFormulario({
    jogoDaCarta: 'truco',
    textoEnviando: 'Entrando…',
    enviar: (dados) => entrar({ email: dados.get('email'), senha: dados.get('senha') }),
  });
}
