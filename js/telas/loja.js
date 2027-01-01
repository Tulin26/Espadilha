// Tela da loja. Preços e donos vêm do banco (supabase/economia.sql), e o visual está em css/itens.css e js/retratos.js.
import { LUGARES_DO_CORPO } from '../acessorios.js';
import { ajustarFoto } from '../ajuste-foto.js';
import { gravar, ler } from '../armazenamento.js';
import { comprarItem, lerCarteira, lerLoja, mostrarFoto, recarregarFichas, tirarAcessorio, usarItem } from '../banco.js';
import { cadeira, meuVisual } from '../cadeiras.js';
import { PRESENTE, amostraDoItem, fichasEmpilhadas } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { SALDO_INICIAL, arredondar } from '../regras/carteira.js';
import { PADRAO, desenhoDaCadeira, rosto } from '../retratos.js';
import { achar, avisar, criar, emContos, fichas } from '../util.js';

const PRATELEIRAS = [
  { tipo: 'retrato', nome: 'Retratos' },
  { tipo: 'cabeca', nome: 'Para a cabeça' },
  { tipo: 'rosto', nome: 'Para o rosto' },
  { tipo: 'pescoco', nome: 'Para o pescoço' },
  { tipo: 'moldura', nome: 'Molduras' },
  { tipo: 'cadeira', nome: 'Cadeiras' },
  { tipo: 'verso', nome: 'Versos de carta' },
  { tipo: 'mesa', nome: 'Toalhas de mesa' },
  { tipo: 'aviao', nome: 'Aviões' },
];

const ehAcessorio = (tipo) => LUGARES_DO_CORPO.some((lugar) => lugar.tipo === tipo);

let itens = [];
let ocupado = false; // true enquanto o banco responde
let trocaEm = 0; // quando a vitrine do dia muda

/** Quem está na vitrine do dia custa o preço de hoje. */
const precoDeHoje = ({ hoje, preco }) => hoje ?? preco;
/** Item raro só se compra no dia dele. */
const foraDaVitrine = ({ raro, hoje, tem }) => raro && !tem && hoje === null;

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
  const { foto } = meuVisual();
  achar('#tirar-foto').hidden = achar('#ajustar-foto').hidden = !foto;
  achar('#escolher-foto').textContent = foto ? 'Trocar foto' : 'Usar minha foto';
  achar('#texto-foto').textContent = !foto ? 'Use um retrato da loja ou a sua própria foto. Você escolhe quem pode ver.'
    : ler('foto-na-mesa') ? 'Sua foto aparece para quem estiver na mesma mesa online.' : 'Só você vê a sua foto. Nas mesas online, os outros veem o seu retrato.';
  achar('#bolso-fichas').textContent = fichas(saldo);
  achar('#bolso-contos').textContent = fichas(dinheiro);
}

/** Guarda-roupa: o que a pessoa já tem, para trocar com um toque e ver na hora. */
function desenharGuardaRoupa(visual) {
  const { foto, retrato } = meuVisual();
  const opcao = (nome, usa, desenho, acao) => criar('button', {
    classe: 'roupa', type: 'button', 'aria-label': nome, title: nome, 'aria-pressed': String(usa), 'data-roupa': nome, onclick: acao,
  }, desenho, criar('span', { texto: nome }));
  const comFoco = document.activeElement?.dataset.roupa;
  const provar = (tipo, id) => {
    if (tipo === 'cadeira') return criar('div', { html: desenhoDaCadeira(id) });
    return rosto(tipo === 'retrato' ? { retrato: id } : { retrato, foto, [tipo]: id }); // na foto, se for ela que está em uso
  };
  const fila = (tipo, nome) => {
    const meus = itens.filter((item) => item.tipo === tipo && item.tem);
    return criar('div', { role: 'group', 'aria-label': nome },
      criar('h3', {}, nome, criar('a', { href: `#prateleira-${tipo}`, texto: 'Ver mais', 'aria-label': `Ver mais na loja: ${nome}` })),
      criar('div', { classe: 'roupas' },
        tipo === 'retrato' && foto && opcao('Sua foto', true, rosto({ foto }), ajustarDeNovo),
        ehAcessorio(tipo) && opcao('Nada', !visual[tipo], provar(tipo), () => visual[tipo] && tirar(tipo)),
        ...meus.map((item) => {
          const usa = estaEmUso(item, visual);
          return opcao(item.nome, usa, provar(tipo, item.id), () => !usa && usar(item));
        })));
  };
  const rolagens = [...document.querySelectorAll('.roupas')].map((lista) => lista.scrollLeft);
  achar('#guarda-roupa').replaceChildren(fila('retrato', 'Personagem'), ...[...LUGARES_DO_CORPO].reverse().map(({ tipo, nome }) => fila(tipo, nome)), fila('moldura', 'Moldura'), fila('cadeira', 'Cadeira'));
  document.querySelectorAll('.roupas').forEach((lista, i) => { lista.scrollLeft = rolagens[i] ?? 0; }); // continua onde a pessoa estava
  achar('#aviso-foto').hidden = !foto;
  if (comFoco) achar(`[data-roupa="${comFoco}"]`)?.focus({ preventScroll: true });
}

/** Põe em uso um item que a pessoa já tem. Escolher um retrato tira a foto. */
const usar = (item) => enviar(async () => {
  if (item.tipo === 'retrato') await tirarFoto();
  await usarItem(item.id);
}, `“${item.nome}” está em uso.`);

const tirar = (tipo) => enviar(() => tirarAcessorio(tipo), 'Acessório guardado. Ele continua seu.');

/** Quanto a pessoa tem na moeda do item, e o preço por extenso. */
const naMoeda = ({ moeda }) => (moeda === 'contos' ? lerCarteira().dinheiro : lerCarteira().saldo);
const comMoeda = (valor, { moeda }) => (moeda === 'contos' ? emContos(valor) : `${fichas(valor)} fichas`);

/** Sem nada escolhido, vale o padrão do tipo ou, nos outros, o clássico, que é o item de preço 0. */
function estaEmUso({ id, tipo, preco }, visual) {
  if (tipo === 'retrato' && meuVisual().foto) return false;
  if (ehAcessorio(tipo)) return id === visual[tipo]; // dá para ficar sem nenhum
  return id === (visual[tipo] ?? PADRAO[tipo] ?? (preco === 0 ? id : null));
}

/** Três itens que mudam todo dia: um raro e dois com desconto. */
function desenharVitrine() {
  const deHoje = itens.filter((item) => item.hoje !== null).sort((a, b) => b.raro - a.raro);
  achar('#vitrine-do-dia').hidden = deHoje.length === 0;
  if (deHoje.length === 0) return;
  trocaEm = Date.now() + (deHoje[0].acaba_em + 2) * 1000;
  contarVitrine();
  const { visual } = lerCarteira();
  achar('#itens-do-dia').replaceChildren(...deHoje.map((item) => criar('article', { classe: `item ${item.raro ? 'raro' : ''}` },
    criar('span', { classe: 'selo', texto: item.raro ? 'Raro' : '30% a menos' }),
    amostraDoItem(item),
    criar('h3', { texto: item.nome }),
    criar('p', { classe: 'item-preco' }, item.tem ? 'Seu' : criar('b', { texto: comMoeda(item.hoje, item) }), !item.tem && !item.raro && criar('s', { texto: fichas(item.preco), 'aria-label': `antes ${fichas(item.preco)}` }),
      item.raro && !item.tem && criar('small', { texto: `Depois de hoje, só volta em ${emDias(item.volta_em)}.` })),
    botaoDo(item, estaEmUso(item, visual)))));
}
const emDias = (dias) => (dias === 1 ? '1 dia' : `${dias} dias`);

function contarVitrine() {
  const minutos = Math.max(0, Math.ceil((trocaEm - Date.now()) / 60000));
  achar('#troca-da-vitrine').textContent = minutos >= 60 ? `Troca em ${Math.floor(minutos / 60)} h ${minutos % 60} min` : `Troca em ${minutos} min`;
}

function desenhar() {
  desenharVitrine();
  const { visual } = lerCarteira();
  desenharFichas(lerCarteira());
  desenharLugar(lerCarteira());
  desenharGuardaRoupa(visual);
  const comFoco = document.activeElement?.closest('#prateleiras [data-item]')?.dataset.item;
  achar('#prateleiras').replaceChildren(...PRATELEIRAS.map(({ tipo, nome }) => criar('section', { id: `prateleira-${tipo}` },
    criar('h2', { texto: nome }),
    criar('div', { classe: 'prateleira' }, ...itens.filter((item) => item.tipo === tipo).map((item) => {
      const emUso = estaEmUso(item, visual);
      return criar('article', { classe: `item ${emUso ? 'em-uso' : ''}`, tabindex: -1, 'data-item': item.id },
        seloDo(item) && criar('span', { classe: 'selo', texto: seloDo(item) }),
        amostraDoItem(item),
        criar('h3', { texto: item.nome }),
        criar('p', { classe: 'item-preco', texto: precoDo(item) }, !item.tem && item.hoje !== null && !item.raro && criar('s', { texto: fichas(item.preco), 'aria-label': `antes ${fichas(item.preco)}` })),
        botaoDo(item, emUso));
    })))));
  if (comFoco) { // quem usa o teclado continua no mesmo item
    const caixa = achar(`[data-item="${comFoco}"]`);
    (achar('button:enabled', caixa) ?? caixa).focus({ preventScroll: true });
  }
}

/** De onde vem o item que não se compra. */
function seloDo({ dia, etapa, nivel, conquista, raro, hoje, convite }) {
  if (raro) return 'Raro';
  if (hoje !== null) return 'Hoje 30% a menos';
  if (convite) return 'Convite';
  if (conquista) return 'Conquista';
  if (nivel) return `Nível ${nivel}`;
  if (etapa) return 'Passe';
  return dia ? 'Presente' : null;
}

function precoDo(item) {
  const { tem, preco, dia, etapa, nivel, conquista, convite } = item;
  if (tem) return preco === 0 ? 'Vem com a conta' : 'Seu';
  if (preco !== null) return comMoeda(precoDeHoje(item), item);
  if (convite) return 'Traga um amigo novo';
  if (conquista) return `Conquista “${conquista}”`;
  if (nivel) return `Prêmio do nível ${nivel}`;
  return etapa ? `Etapa ${etapa} do passe` : `Presente do dia ${dia}, em dias seguidos`;
}

function botaoDo(item, emUso) {
  let texto = 'Comprar';
  let acao = () => comprar(item);
  if (emUso && ehAcessorio(item.tipo)) {
    texto = 'Tirar';
    acao = () => tirar(item.tipo);
  } else if (emUso) {
    texto = 'Em uso';
    acao = null;
  } else if (item.tem) {
    texto = 'Usar';
    acao = () => usar(item);
  } else if (item.dia) {
    texto = 'Ver presente';
    acao = abrirPresente;
  } else if (foraDaVitrine(item)) {
    texto = `Na vitrine em ${emDias(item.volta_em)}`;
    acao = null;
  } else if (item.convite) {
    return criar('a', { classe: 'botao botao-claro', href: 'amigos.html#presente', texto: 'Ver como ganhar', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (item.conquista) {
    return criar('a', { classe: 'botao botao-claro', href: 'conquistas.html', texto: 'Ver conquistas', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (item.preco === null) {
    return criar('a', { classe: 'botao botao-claro', href: item.nivel ? 'passe.html' : 'passe.html#mes', texto: item.nivel ? 'Ver meu nível' : 'Ver o passe', 'aria-label': `Ver como ganhar: ${item.nome}` });
  } else if (naMoeda(item) < precoDeHoje(item)) {
    texto = `Faltam ${comMoeda(arredondar(precoDeHoje(item) - naMoeda(item)), item)}`;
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
    criar('dl', {}, linha(item.moeda === 'contos' ? 'Na mão' : 'Seu saldo', tenho), linha(item.hoje !== null ? 'Preço de hoje' : 'Preço', precoDeHoje(item)), linha('Vai sobrar', arredondar(tenho - precoDeHoje(item)))),
    criar('div', { classe: 'acoes' },
      criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Agora não', onclick: () => janela.close() }),
      criar('button', { classe: 'botao', type: 'button', texto: 'Comprar e usar', onclick: () => {
        janela.close();
        enviar(async () => {
          await comprarItem(item.id, precoDeHoje(item));
          if (item.tipo === 'retrato') await tirarFoto();
        }, `“${item.nome}” é seu e já está em uso.`);
      } })),
    criar('p', { classe: 'presente-regra', texto: `${item.moeda === 'contos' ? 'Contos são dinheiro' : 'São fichas'} de mentira. A compra não pode ser desfeita.` }));
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

/** Guarda ou tira a foto deste aparelho e avisa o topo da página. */
function guardarFoto(foto, naMesa) {
  gravar('foto', foto);
  gravar('foto-na-mesa', naMesa);
  window.dispatchEvent(new Event('rosto'));
}

/** Volta para o retrato. Se a foto aparecia nas mesas, ela também sai do banco. */
async function tirarFoto() {
  if (ler('foto-na-mesa')) await mostrarFoto(null);
  guardarFoto(null, false);
}

/** Pergunta quem pode ver a foto antes de guardar. */
function escolherQuemVe(foto) {
  const escolher = (naMesa) => {
    janela.close();
    enviar(async () => {
      if (naMesa || ler('foto-na-mesa')) await mostrarFoto(naMesa ? foto : null);
      guardarFoto(foto, naMesa);
    }, naMesa ? 'Sua foto já aparece para quem estiver na mesma mesa.' : 'Sua foto está pronta. Só você vê.');
  };
  const janela = criar('dialog', { classe: 'janela quem-ve', 'aria-labelledby': 'quem-ve-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', texto: '×', 'aria-label': 'Fechar sem usar a foto', onclick: () => janela.close() }),
    criar('h2', { id: 'quem-ve-titulo', texto: 'Quem pode ver?' }),
    rosto({ ...meuVisual(), foto }),
    criar('div', { classe: 'quem-ve-opcoes' },
      criar('button', { classe: 'botao', type: 'button', onclick: () => escolher(true) }, 'Todos na mesa', criar('small', { texto: 'Quem jogar online com você vê. A foto fica guardada na sua conta.' })),
      criar('button', { classe: 'botao botao-claro', type: 'button', onclick: () => escolher(false) }, 'Só eu', criar('small', { texto: 'Fica neste aparelho. Os outros veem o seu retrato.' }))),
    criar('p', { classe: 'presente-regra', texto: 'Use uma foto sua, sem nudez nem ofensa. Com três denúncias, ela sai da mesa e não dá para mostrar outra.' }));
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

/** Encaixa de novo a foto que já está em uso. Quem podia ver continua podendo. */
async function ajustarDeNovo() {
  try {
    const guardada = await (await fetch(ler('foto'))).blob();
    await ajustarFoto(guardada, meuVisual(), (foto) => enviar(async () => {
      const naMesa = ler('foto-na-mesa');
      if (naMesa) await mostrarFoto(foto);
      guardarFoto(foto, Boolean(naMesa));
    }, 'Foto ajustada.'));
  } catch (erro) {
    avisar(erro.message);
  }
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
    itens = await lerLoja().catch(() => itens); // o preço pode ter mudado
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
    setInterval(() => {
      contarVitrine();
      if (!ocupado && !document.hidden && Date.now() > trocaEm) enviar(() => {}, 'A vitrine trocou: tem três itens novos.'); // passou da meia-noite
    }, 20000);
    if (location.hash) achar(location.hash)?.scrollIntoView(); // as prateleiras só existem agora
    achar('#foto').addEventListener('change', async (evento) => {
      const [arquivo] = evento.target.files;
      evento.target.value = ''; // deixa escolher a mesma foto de novo
      if (!arquivo) return;
      try {
        await ajustarFoto(arquivo, meuVisual(), escolherQuemVe);
      } catch (erro) {
        avisar(erro.message);
      }
    });
    achar('#ajustar-foto').addEventListener('click', ajustarDeNovo);
    achar('#tirar-foto').addEventListener('click', () => enviar(tirarFoto, 'Você voltou para o retrato.'));
    window.addEventListener('rosto', desenhar); // a foto da conta pode chegar depois da página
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
