// Presente do dia: botão no topo e janela com as sete cartas da semana.
// Quem decide o dia e o valor é o banco (supabase/loja.sql). Aqui só mostramos.
import { lerCarteira, pegarPresente } from './banco.js';
import { PRESENTE } from './desenhos.js';
import { achar, criar, fichas } from './util.js';

// Nas páginas dos jogos a janela não abre sozinha, para não atrapalhar a rodada.
const ABRE_SOZINHA = ['inicio', 'carteira', 'loja', 'passe'];
const JA_ABRIU = 'espadilha:presente';

/** Cria a janela e devolve o botão que vai no topo da página. */
export function montarPresente(pagina) {
  const janela = criar('dialog', { classe: 'presente', 'aria-labelledby': 'presente-titulo', html: `
    <button class="presente-fechar" type="button" aria-label="Fechar">×</button>
    <h2 id="presente-titulo">Presente do dia</h2>
    <p id="presente-texto" role="status"></p>
    <ol class="semana" id="presente-semana"></ol>
    <p class="erro" id="presente-erro" role="alert"></p>
    <button class="botao botao-largo" type="button" id="presente-pegar"></button>
    <p class="presente-regra">Venha em dias seguidos: cada dia vale mais que o anterior. Se pular um, a contagem volta ao dia 1.</p>` });
  const botao = criar('button', { classe: 'presente-botao', type: 'button', hidden: true, html: `${PRESENTE}<span>Presente</span>` });
  document.body.append(janela);

  const pegar = achar('#presente-pegar', janela);
  botao.addEventListener('click', () => janela.showModal());
  achar('.presente-fechar', janela).addEventListener('click', () => janela.close());
  janela.addEventListener('click', (evento) => { if (evento.target === janela) janela.close(); }); // clique fora da janela

  pegar.addEventListener('click', async () => {
    if (!lerCarteira().presente.disponivel) {
      janela.close();
      return;
    }
    pegar.disabled = true;
    achar('#presente-erro', janela).textContent = '';
    try {
      await pegarPresente();
    } catch (erro) {
      achar('#presente-erro', janela).textContent = erro.message;
    }
    pegar.disabled = false;
    pegar.focus();
  });

  window.addEventListener('carteira', () => {
    const { presente } = lerCarteira();
    desenhar(janela, presente);
    botao.hidden = false;
    botao.classList.toggle('tem-presente', presente.disponivel);
    botao.setAttribute('aria-label', presente.disponivel ? 'Presente do dia: pronto para pegar' : 'Presente do dia: já pego');

    if (presente.disponivel && ABRE_SOZINHA.includes(pagina) && !sessionStorage.getItem(JA_ABRIU)) {
      sessionStorage.setItem(JA_ABRIU, 'sim'); // uma vez por visita
      janela.showModal();
    }
  });
  return botao;
}

function desenhar(janela, { dia, disponivel, amanha, semana }) {
  const hoje = semana.find((carta) => carta.dia === dia);
  achar('#presente-texto', janela).textContent = disponivel
    ? `${dia === 1 ? 'Comece sua sequência hoje.' : `Você está no dia ${dia} seguido.`} Hoje tem ${ganhos(hoje)}.`
    : `Você já pegou ${ganhos(hoje)}. Volte amanhã: o presente sobe para ${fichas(amanha)} fichas.`;
  achar('#presente-pegar', janela).textContent = disponivel ? `Pegar ${fichas(hoje.fichas)} fichas` : 'Fechar';

  achar('#presente-semana', janela).replaceChildren(...semana.map((carta) => {
    const pego = carta.dia < dia || (carta.dia === dia && !disponivel);
    const situacao = pego ? 'pego' : carta.dia === dia ? 'hoje' : '';
    return criar('li', { classe: situacao, 'aria-current': carta.dia === dia ? 'date' : null },
      criar('span', { texto: `Dia ${carta.dia}` }),
      criar('strong', { texto: fichas(carta.fichas) }),
      criar('small', { texto: pego ? 'Pego' : carta.item ? '+ item' : 'fichas' }));
  }));
}

const ganhos = ({ fichas: valor, item }) => `${fichas(valor)} fichas${item ? ` e o item “${item}”` : ''}`;
