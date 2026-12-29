// Tela da loja. Preços e donos vêm do banco (supabase/loja.sql), e o visual está em css/itens.css.
import { comprarItem, lerCarteira, lerLoja, recarregarFichas, usarItem } from '../banco.js';
import { PRESENTE, amostraDoItem, fichasEmpilhadas } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { SALDO_INICIAL } from '../regras/carteira.js';
import { achar, avisar, criar, fichas } from '../util.js';

const PRATELEIRAS = [
  { tipo: 'verso', nome: 'Versos de carta' },
  { tipo: 'mesa', nome: 'Toalhas de mesa' },
  { tipo: 'aviao', nome: 'Aviões' },
];

let itens = [];
let ocupado = false; // true enquanto o banco responde

/** Prateleira das fichas: todos os jeitos de conseguir mais, sem pagar. */
function desenharFichas({ saldo, presente, passe }) {
  const paraPegar = passe.etapa - passe.pego;
  achar('#recarregar').disabled = saldo >= SALDO_INICIAL;
  achar('#texto-presente').textContent = presente.disponivel ? 'O de hoje está esperando por você.' : `Já pego hoje. Amanhã vale ${fichas(presente.amanha)}.`;
  achar('#presente').disabled = !presente.disponivel;
  achar('#texto-passe').textContent = paraPegar > 0 ? `Você tem ${paraPegar} ${paraPegar === 1 ? 'etapa' : 'etapas'} para pegar.` : 'Jogue qualquer rodada para avançar.';
}

function desenhar() {
  const { saldo, visual } = lerCarteira();
  desenharFichas(lerCarteira());
  const comFoco = document.activeElement?.closest('[data-item]')?.dataset.item;
  achar('#prateleiras').replaceChildren(...PRATELEIRAS.map(({ tipo, nome }) => criar('section', {},
    criar('h2', { texto: nome }),
    criar('div', { classe: 'prateleira' }, ...itens.filter((item) => item.tipo === tipo).map((item) => {
      // Sem nada escolhido, vale o clássico, que é o item de preço 0.
      const emUso = visual[tipo] ? visual[tipo] === item.id : item.preco === 0;
      return criar('article', { classe: `item ${emUso ? 'em-uso' : ''}`, tabindex: -1, 'data-item': item.id },
        seloDo(item) && criar('span', { classe: 'selo', texto: seloDo(item) }),
        amostraDoItem(item),
        criar('h3', { texto: item.nome }),
        criar('p', { classe: 'item-preco', texto: precoDo(item) }),
        botaoDo(item, emUso, saldo));
    })))));
  if (comFoco) { // quem usa o teclado continua no mesmo item
    const caixa = achar(`[data-item="${comFoco}"]`);
    (achar('button:enabled', caixa) ?? caixa).focus({ preventScroll: true });
  }
}

/** De onde vem o item que não se compra. */
function seloDo({ dia, etapa, nivel }) {
  if (nivel) return `Nível ${nivel}`;
  if (etapa) return 'Passe';
  return dia ? 'Presente' : null;
}

function precoDo({ tem, preco, dia, etapa, nivel }) {
  if (tem) return preco === 0 ? 'Vem com a conta' : 'Seu';
  if (preco !== null) return `${fichas(preco)} fichas`;
  if (nivel) return `Prêmio do nível ${nivel}`;
  return etapa ? `Etapa ${etapa} do passe` : `Presente do dia ${dia}, em dias seguidos`;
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
  } else if (item.dia) {
    texto = 'Ver presente';
    acao = abrirPresente;
  } else if (item.preco === null) {
    return criar('a', { classe: 'botao botao-claro', href: item.nivel ? 'passe.html' : 'passe.html#mes', texto: item.nivel ? 'Ver meu nível' : 'Ver o passe', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (saldo < item.preco) {
    texto = `Faltam ${fichas(item.preco - saldo)} fichas`;
    acao = null;
  }
  return criar('button', {
    classe: `botao ${item.tem || !acao || item.dia ? 'botao-claro' : ''}`,
    type: 'button',
    texto,
    disabled: !acao,
    'aria-label': `${texto}: ${item.nome}`,
    onclick: acao,
  });
}

const abrirPresente = () => achar('.presente-botao').click();

/** Janela de compra: mostra o item e como fica o saldo antes de a pessoa confirmar. */
function comprar(item) {
  const { saldo } = lerCarteira();
  const linha = (nome, valor) => criar('div', {}, criar('dt', { texto: nome }), criar('dd', { texto: `${fichas(valor)} fichas` }));
  const janela = criar('dialog', { classe: 'janela compra', 'aria-labelledby': 'compra-titulo' },
    criar('h2', { id: 'compra-titulo', texto: `Levar “${item.nome}”?` }),
    amostraDoItem(item),
    criar('dl', {}, linha('Seu saldo', saldo), linha('Preço', item.preco), linha('Vai sobrar', saldo - item.preco)),
    criar('div', { classe: 'acoes' },
      criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Agora não', onclick: () => janela.close() }),
      criar('button', { classe: 'botao', type: 'button', texto: 'Comprar e usar', onclick: () => {
        janela.close();
        enviar(() => comprarItem(item.id), `“${item.nome}” é seu e já está em uso.`);
      } })),
    criar('p', { classe: 'presente-regra', texto: 'São fichas de mentira. A compra não pode ser desfeita.' }));
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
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
    achar('#desenho-recarga').innerHTML = fichasEmpilhadas(5);
    achar('#desenho-presente').innerHTML = PRESENTE;
    achar('#desenho-passe').innerHTML = fichasEmpilhadas(13);
    itens = await lerLoja();
    desenhar();
    achar('#recarregar').addEventListener('click', () => enviar(recarregarFichas, `Pronto: você tem ${fichas(SALDO_INICIAL)} fichas de novo.`));
    achar('#presente').addEventListener('click', abrirPresente);
    window.addEventListener('carteira', async () => {
      if (ocupado) return;
      itens = await lerLoja().catch(() => itens); // o presente do dia também pode trazer item
      desenhar();
    });
  } catch (erro) {
    avisar(erro.message);
  }
}
