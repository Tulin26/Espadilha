// Tela da loja. Preços e donos vêm do banco (supabase/loja.sql), e o visual está em css/itens.css.
import { comprarItem, lerCarteira, lerLoja, usarItem } from '../banco.js';
import { AVIAO } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { achar, avisar, criar, fichas } from '../util.js';

const PRATELEIRAS = [
  { tipo: 'verso', nome: 'Versos de carta' },
  { tipo: 'mesa', nome: 'Toalhas de mesa' },
  { tipo: 'aviao', nome: 'Aviões' },
];
const CARTA = '<div class="carta carta-verso"></div>';
const AMOSTRAS = {
  verso: CARTA + CARTA,
  mesa: CARTA + CARTA,
  aviao: `<svg viewBox="-60 -40 125 85">${AVIAO}</svg>`,
};

let itens = [];
let ocupado = false; // true enquanto o banco responde

function desenhar() {
  const { saldo, visual } = lerCarteira();
  const comFoco = document.activeElement?.closest('[data-item]')?.dataset.item;
  achar('#prateleiras').replaceChildren(...PRATELEIRAS.map(({ tipo, nome }) => criar('section', {},
    criar('h2', { texto: nome }),
    criar('div', { classe: 'prateleira' }, ...itens.filter((item) => item.tipo === tipo).map((item) => {
      // Sem nada escolhido, vale o clássico, que é o item de preço 0.
      const emUso = visual[tipo] ? visual[tipo] === item.id : item.preco === 0;
      return criar('article', { classe: `item ${emUso ? 'em-uso' : ''}`, tabindex: -1, 'data-item': item.id },
        criar('div', { classe: `amostra amostra-${tipo} ${item.id}`, 'aria-hidden': 'true', html: AMOSTRAS[tipo] }),
        criar('h3', { texto: item.nome }),
        criar('p', { classe: 'item-preco', texto: precoDo(item) }),
        botaoDo(item, emUso, saldo));
    })))));
  if (comFoco) { // quem usa o teclado continua no mesmo item
    const caixa = achar(`[data-item="${comFoco}"]`);
    (achar('button:enabled', caixa) ?? caixa).focus({ preventScroll: true });
  }
}

function precoDo({ tem, preco, dia }) {
  if (tem) return preco === 0 ? 'Vem com a conta' : 'Seu';
  return preco === null ? `Só no presente do dia ${dia}` : `${fichas(preco)} fichas`;
}

function botaoDo(item, emUso, saldo) {
  let texto = 'Comprar';
  let acao = () => comprar(item);
  if (emUso) {
    texto = 'Em uso';
    acao = null;
  } else if (item.tem) {
    texto = 'Usar';
    acao = () => enviar(() => usarItem(item.id), `“${item.nome}” está em uso.`);
  } else if (item.preco === null) {
    texto = 'Não está à venda';
    acao = null;
  } else if (saldo < item.preco) {
    texto = `Faltam ${fichas(item.preco - saldo)} fichas`;
    acao = null;
  }
  return criar('button', {
    classe: `botao ${item.tem || !acao ? 'botao-claro' : ''}`,
    type: 'button',
    texto,
    disabled: !acao,
    'aria-label': `${texto}: ${item.nome}`,
    onclick: acao,
  });
}

function comprar(item) {
  if (!confirm(`Comprar “${item.nome}” por ${fichas(item.preco)} fichas? A compra não pode ser desfeita.`)) return;
  enviar(() => comprarItem(item.id), `“${item.nome}” é seu e já está em uso.`);
}

/** Faz o pedido, busca a loja de novo e conta o que aconteceu. */
async function enviar(pedido, mensagem) {
  if (ocupado) return;
  ocupado = true;
  try {
    await pedido();
    itens = await lerLoja();
    achar('#recado').textContent = mensagem;
  } catch (erro) {
    avisar(erro.message);
  }
  ocupado = false;
  desenhar();
}

if (await montarPagina({ exigeLogin: true })) {
  try {
    itens = await lerLoja();
    desenhar();
    window.addEventListener('carteira', async () => {
      if (ocupado) return;
      itens = await lerLoja().catch(() => itens); // o presente do dia também pode trazer item
      desenhar();
    });
  } catch (erro) {
    avisar(erro.message);
  }
}
