// Tela da loja. Preços e donos vêm do banco (supabase/economia.sql), e o visual está em css/itens.css e js/retratos.js.
import { comprarItem, lerCarteira, lerLoja, recarregarFichas, usarItem } from '../banco.js';
import { gravar } from '../armazenamento.js';
import { cadeira, meuVisual } from '../cadeiras.js';
import { PRESENTE, amostraDoItem, fichasEmpilhadas } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { SALDO_INICIAL, arredondar } from '../regras/carteira.js';
import { PADRAO, prepararFoto } from '../retratos.js';
import { achar, avisar, criar, emContos, fichas } from '../util.js';

const PRATELEIRAS = [
  { tipo: 'retrato', nome: 'Retratos' },
  { tipo: 'moldura', nome: 'Molduras' },
  { tipo: 'cadeira', nome: 'Cadeiras' },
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

/** Sua cadeira com o retrato, do jeito que aparece na mesa, e quanto você tem para gastar. */
function desenharLugar({ saldo, dinheiro }) {
  achar('#vitrine').replaceChildren(cadeira('Você', { eu: true }));
  achar('#tirar-foto').hidden = !meuVisual().foto;
  achar('#bolso-fichas').textContent = fichas(saldo);
  achar('#bolso-contos').textContent = fichas(dinheiro);
}

/** Quanto a pessoa tem na moeda do item, e o preço por extenso. */
const naMoeda = ({ moeda }) => (moeda === 'contos' ? lerCarteira().dinheiro : lerCarteira().saldo);
const comMoeda = (valor, { moeda }) => (moeda === 'contos' ? emContos(valor) : `${fichas(valor)} fichas`);

/** Sem nada escolhido, vale o padrão do tipo ou, nos outros, o clássico, que é o item de preço 0. */
function estaEmUso({ id, tipo, preco }, visual) {
  if (tipo === 'retrato' && meuVisual().foto) return false;
  return id === (visual[tipo] ?? PADRAO[tipo] ?? (preco === 0 ? id : null));
}

function desenhar() {
  const { visual } = lerCarteira();
  desenharFichas(lerCarteira());
  desenharLugar(lerCarteira());
  const comFoco = document.activeElement?.closest('[data-item]')?.dataset.item;
  achar('#prateleiras').replaceChildren(...PRATELEIRAS.map(({ tipo, nome }) => criar('section', { id: `prateleira-${tipo}` },
    criar('h2', { texto: nome }),
    criar('div', { classe: 'prateleira' }, ...itens.filter((item) => item.tipo === tipo).map((item) => {
      const emUso = estaEmUso(item, visual);
      return criar('article', { classe: `item ${emUso ? 'em-uso' : ''}`, tabindex: -1, 'data-item': item.id },
        seloDo(item) && criar('span', { classe: 'selo', texto: seloDo(item) }),
        amostraDoItem(item),
        criar('h3', { texto: item.nome }),
        criar('p', { classe: 'item-preco', texto: precoDo(item) }),
        botaoDo(item, emUso));
    })))));
  if (comFoco) { // quem usa o teclado continua no mesmo item
    const caixa = achar(`[data-item="${comFoco}"]`);
    (achar('button:enabled', caixa) ?? caixa).focus({ preventScroll: true });
  }
}

/** De onde vem o item que não se compra. */
function seloDo({ dia, etapa, nivel, conquista }) {
  if (conquista) return 'Conquista';
  if (nivel) return `Nível ${nivel}`;
  if (etapa) return 'Passe';
  return dia ? 'Presente' : null;
}

function precoDo(item) {
  const { tem, preco, dia, etapa, nivel, conquista } = item;
  if (tem) return preco === 0 ? 'Vem com a conta' : 'Seu';
  if (preco !== null) return comMoeda(preco, item);
  if (conquista) return `Conquista “${conquista}”`;
  if (nivel) return `Prêmio do nível ${nivel}`;
  return etapa ? `Etapa ${etapa} do passe` : `Presente do dia ${dia}, em dias seguidos`;
}

function botaoDo(item, emUso) {
  let texto = 'Comprar';
  let acao = () => comprar(item);
  if (emUso) {
    texto = 'Em uso';
    acao = null;
  } else if (item.tem) {
    texto = 'Usar';
    acao = () => {
      if (item.tipo === 'retrato') trocarFoto(null); // escolher um retrato tira a foto
      enviar(() => usarItem(item.id), `“${item.nome}” está em uso.`);
    };
  } else if (item.dia) {
    texto = 'Ver presente';
    acao = abrirPresente;
  } else if (item.conquista) {
    return criar('a', { classe: 'botao botao-claro', href: 'conquistas.html', texto: 'Ver conquistas', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (item.preco === null) {
    return criar('a', { classe: 'botao botao-claro', href: item.nivel ? 'passe.html' : 'passe.html#mes', texto: item.nivel ? 'Ver meu nível' : 'Ver o passe', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (naMoeda(item) < item.preco) {
    texto = `Faltam ${comMoeda(arredondar(item.preco - naMoeda(item)), item)}`;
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
  const tenho = naMoeda(item);
  const linha = (nome, valor) => criar('div', {}, criar('dt', { texto: nome }), criar('dd', { texto: comMoeda(valor, item) }));
  const janela = criar('dialog', { classe: 'janela compra', 'aria-labelledby': 'compra-titulo' },
    criar('h2', { id: 'compra-titulo', texto: `Levar “${item.nome}”?` }),
    amostraDoItem(item),
    criar('dl', {}, linha(item.moeda === 'contos' ? 'Na mão' : 'Seu saldo', tenho), linha('Preço', item.preco), linha('Vai sobrar', arredondar(tenho - item.preco))),
    criar('div', { classe: 'acoes' },
      criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Agora não', onclick: () => janela.close() }),
      criar('button', { classe: 'botao', type: 'button', texto: 'Comprar e usar', onclick: () => {
        janela.close();
        if (item.tipo === 'retrato') trocarFoto(null);
        enviar(() => comprarItem(item.id), `“${item.nome}” é seu e já está em uso.`);
      } })),
    criar('p', { classe: 'presente-regra', texto: `${item.moeda === 'contos' ? 'Contos são dinheiro' : 'São fichas'} de mentira. A compra não pode ser desfeita.` }));
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

/** Guarda ou tira a foto deste aparelho e avisa o topo da página. */
function trocarFoto(foto) {
  gravar('foto', foto);
  window.dispatchEvent(new Event('rosto'));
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
    achar('#corredor').append(...[...PRATELEIRAS.map(({ tipo, nome }) => [`prateleira-${tipo}`, nome]), ['fichas', 'Fichas de graça']]
      .map(([id, nome]) => criar('a', { href: `#${id}`, texto: nome })));
    desenhar();
    if (location.hash) achar(location.hash)?.scrollIntoView(); // as prateleiras só existem agora
    achar('#foto').addEventListener('change', async (evento) => {
      const [arquivo] = evento.target.files;
      evento.target.value = ''; // deixa escolher a mesma foto de novo
      if (!arquivo) return;
      try {
        trocarFoto(await prepararFoto(arquivo));
        achar('#recado').textContent = 'Sua foto já está na mesa.';
        desenhar();
      } catch (erro) {
        avisar(erro.message);
      }
    });
    achar('#tirar-foto').addEventListener('click', () => { trocarFoto(null); desenhar(); });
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
