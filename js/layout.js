// Partes que se repetem em todas as páginas: menu lateral, topo, menu do celular e rodapé.
import { gravar, ler } from './armazenamento.js';
import { botaoDaVersao, cuidarDaVersao } from './atualizar.js';
import { carregarCarteira, lerMinhaFoto } from './banco.js';
import { meuVisual } from './cadeiras.js';
import { sair, usuarioAtual } from './contas.js';
import { JOGOS, LOGO } from './desenhos.js';
import { guardarConvite, receberConvite } from './chegada.js';
import { avisarPronta, cartaDoNivel, mostrarXpGanho, subirDeNivel } from './festa.js';
import { icone } from './icones.js';
import './instalar.js'; // deixa o site pronto para virar aplicativo
import { montarPresente } from './presente.js';
import { nivelComRank } from './regras/nivel.js';
import { rosto } from './retratos.js';
import { botaoDeSom } from './som.js';
import { achar, avisar, contarAte, criar, fichas } from './util.js';

// Páginas irmãs: aparecem como abas no alto uma da outra.
const ABAS = [
  { 'carteira': 'Fichas', 'banco': 'Banco' },
  { 'online': 'Mesas online', 'amigos': 'Amigos' },
  { 'loja': 'Loja', 'boteco': 'Meu Boteco' },
  { 'passe': 'Passe', 'conquistas': 'Missões', 'ranking': 'Ranking' },
];

/** Liga os itens da loja: as classes vão para o <body>, e css/itens.css faz o resto. Retrato, moldura e cadeira são desenhados na hora. */
function vestir(visual) {
  document.body.className = ['verso', 'mesa', 'aviao'].map((tipo) => visual[tipo]).filter(Boolean).join(' ');
  gravar('visual', visual); // na próxima página, o visual aparece antes de o banco responder
}
vestir(ler('visual', {}));
guardarConvite(); // antes de a página mexer no endereço

let nivelAntes = null;
let prontasAntes = null; // { missoes, conquistas } que esperavam para ser pegas

/** Atualiza o nível no topo, comemora quando ele sobe e marca o link do passe se há prêmio para pegar. */
function mostrarNivel({ nivel, passe, conquistas = 0, missoes = 0, ranking = 0, amigos = 0 }) {
  if (nivel.xp !== nivelAntes?.xp) {
    const lugar = achar('.nivel-topo');
    lugar.setAttribute('aria-label', `${nivelComRank(nivel.numero)}, ${fichas(nivel.xp - nivel.de)} de ${fichas(nivel.ate - nivel.de)} XP`);
    lugar.style.setProperty('--parte', `${((nivel.xp - nivel.de) / (nivel.ate - nivel.de)) * 100}%`);
    lugar.replaceChildren(cartaDoNivel(nivel.numero), criar('span', { texto: `Nível ${nivel.numero}` }));
    if (nivelAntes && nivel.xp > nivelAntes.xp) mostrarXpGanho(lugar, nivel.xp - nivelAntes.xp);
    if (nivelAntes && nivel.numero > nivelAntes.numero) subirDeNivel(nivelAntes.numero, nivel);
  }
  nivelAntes = nivel;
  const temPremio = passe.etapa > passe.pego || nivel.fichas > 0;
  for (const atalho of document.querySelectorAll('nav a[href="passe.html"], .nivel-topo')) {
    // No menu do celular, "Prêmios" vale para o passe, as missões, as conquistas e o ranking.
    atalho.classList.toggle('tem-novidade', temPremio || (conquistas + missoes + ranking > 0 && atalho.closest('.celular') !== null));
  }
  for (const atalho of document.querySelectorAll('a[href="conquistas.html"]:not(.conquista-pronta)')) atalho.classList.toggle('tem-novidade', conquistas + missoes > 0);
  for (const atalho of document.querySelectorAll('nav a[href="ranking.html"]')) atalho.classList.toggle('tem-novidade', ranking > 0);
  for (const atalho of document.querySelectorAll('nav a[href="amigos.html"], .celular a[href="online.html"]')) atalho.classList.toggle('tem-novidade', amigos > 0);
  if (prontasAntes && document.body.dataset.pagina !== 'conquistas') {
    if (missoes > prontasAntes.missoes) avisarPronta('Missão completa!');
    else if (conquistas > prontasAntes.conquistas) avisarPronta('Conquista completa!');
  }
  prontasAntes = { missoes, conquistas };
}

function esquecerFoto() {
  gravar('foto', null);
  gravar('foto-na-mesa', false);
}

/** Traz para este aparelho a foto que a pessoa já mostra nas mesas. */
async function buscarMinhaFoto() {
  try {
    const foto = await lerMinhaFoto();
    if (!foto) return;
    gravar('foto', foto);
    gravar('foto-na-mesa', true);
    window.dispatchEvent(new Event('rosto'));
  } catch (erro) {
    console.error(erro); // sem ela, aparece o retrato
  }
}

/** O retrato no topo. Só redesenha quando a pessoa troca alguma coisa. */
function mostrarRosto() {
  const lugar = achar('.meu-rosto');
  const visual = meuVisual();
  const chave = JSON.stringify([visual.retrato, visual.moldura, visual.cabeca, visual.rosto, visual.pescoco, visual.foto]);
  if (!lugar || lugar.dataset.chave === chave) return;
  lugar.dataset.chave = chave;
  lugar.replaceChildren(rosto(visual));
}

/**
 * Monta a moldura em volta do <main> da página.
 * Com exigeLogin, quem não entrou vai para a tela de login, e a página só começa depois que
 * as fichas chegam do banco. Devolve o usuário, ou null se não der para continuar.
 */
export async function montarPagina({ exigeLogin = false } = {}) {
  const pagina = document.body.dataset.pagina;
  cuidarDaVersao(pagina === 'online' || JOGOS.some((jogo) => jogo.id === pagina));
  let usuario = null;
  try {
    usuario = await usuarioAtual();
    if (usuario && ler('dono') !== usuario.email) { // outra conta neste aparelho não vê a foto da anterior
      esquecerFoto();
      gravar('dono', usuario.email);
      buscarMinhaFoto();
    }
  } catch (erro) {
    avisar(erro.message);
    if (exigeLogin) return null;
  }
  if (exigeLogin && !usuario) {
    location.replace(`entrar.html?voltar=${encodeURIComponent(pagina)}`);
    return null;
  }

  if (!usuario) vestir({});
  window.addEventListener('carteira', (evento) => {
    vestir(evento.detail.visual);
    mostrarNivel(evento.detail);
    mostrarRosto();
  });
  window.addEventListener('rosto', mostrarRosto); // trocou a foto (js/telas/loja.js)

  document.body.prepend(
    criar('a', { classe: 'pular', href: '#conteudo', texto: 'Ir para o conteúdo' }),
    menuLateral(pagina, usuario),
    topo(pagina, usuario),
  );
  document.body.append(rodape(), menuDoCelular(pagina, usuario));
  for (const cabeca of document.querySelectorAll('.jogo-cabeca')) cabeca.append(botaoDeSom());
  if (!usuario) return null;
  mostrarRosto();
  const irmas = ABAS.find((grupo) => pagina in grupo);
  if (irmas) achar('main').prepend(criar('nav', { classe: 'abas', 'aria-label': 'Páginas parecidas' }, ...Object.entries(irmas).map(([id, nome]) => link(`${id}.html`, nome, pagina === id, ''))));

  try {
    const carteira = carregarCarteira();
    if (exigeLogin) await carteira;
    else carteira.catch((erro) => avisar(erro.message));
    carteira.then(receberConvite).catch(() => {});
  } catch (erro) {
    avisar(erro.message);
    return null;
  }
  // Ao voltar para esta aba, atualiza o saldo: ele pode ter mudado em outra aba ou aparelho.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) carregarCarteira().catch(() => {});
  });
  return usuario;
}

function link(href, conteudo, ativo, classe = 'menu-item') {
  return criar('a', { classe, href, html: conteudo, 'aria-current': ativo ? 'page' : null });
}

function menuLateral(pagina, usuario) {
  const menu = criar('aside', { classe: 'lateral' });
  const navegacao = criar('nav', { 'aria-label': 'Menu principal' });
  navegacao.append(
    link('index.html', `${icone('inicio')}Início`, pagina === 'inicio'),
    criar('p', { classe: 'menu-titulo', texto: 'Jogos' }),
    ...JOGOS.map((jogo) => link(
      `${jogo.id}.html`,
      `${icone(jogo.id)}${jogo.nome}`,
      pagina === jogo.id,
    )),
    link('online.html', `${icone('online')}Mesas online`, pagina === 'online'),
    ...(usuario ? [link('amigos.html', `${icone('amigos')}Amigos`, pagina === 'amigos')] : []),
    criar('p', { classe: 'menu-titulo', texto: 'Conta' }),
  );
  if (usuario) {
    navegacao.append(
      link('carteira.html', `${icone('carteira')}Carteira`, pagina === 'carteira'),
      link('banco.html', `${icone('banco')}Banco`, pagina === 'banco'),
      link('passe.html', `${icone('passe')}Nível e passe`, pagina === 'passe'),
      link('conquistas.html', `${icone('conquistas')}Missões`, pagina === 'conquistas'),
      link('ranking.html', `${icone('ranking')}Ranking`, pagina === 'ranking'),
      link('loja.html', `${icone('loja')}Loja`, pagina === 'loja'),
      link('boteco.html', `${icone('boteco')}Meu Boteco`, pagina === 'boteco'),
      criar('button', { classe: 'menu-item', type: 'button', html: `${icone('sair')}Sair`, onclick: sairDaConta }),
    );
  } else {
    navegacao.append(
      link('entrar.html', `${icone('entrar')}Entrar`, pagina === 'entrar'),
      link('cadastro.html', `${icone('cadastro')}Criar conta`, pagina === 'cadastro'),
    );
  }
  menu.append(marca(), navegacao, criar('p', { classe: 'lateral-aviso', texto: 'Fichas sem valor. Só para maiores de 18.' }));
  return menu;
}

function marca() {
  return criar('a', { classe: 'marca', href: 'index.html', 'aria-label': 'Espadilha, página inicial', html: `${LOGO}<span>Espadilha</span>` });
}

function topo(pagina, usuario) {
  const barra = criar('header', { classe: 'topo' }, marca(), criar('a', { // a seta só aparece no celular, durante o jogo (css/celular.css)
    classe: 'voltar', href: 'index.html#jogos', 'aria-label': 'Voltar para os jogos', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  }));
  if (!usuario) {
    barra.append(
      criar('a', { classe: 'botao botao-claro', href: 'entrar.html', texto: 'Entrar' }),
      criar('a', { classe: 'botao', href: 'cadastro.html', texto: 'Criar conta' }),
    );
    return barra;
  }

  const valor = criar('strong', { texto: '…' }); // o saldo chega do banco logo depois
  window.addEventListener('carteira', (evento) => contarAte(valor, evento.detail.saldo));

  barra.append(
    criar('a', { classe: 'meu-lugar-topo', href: 'loja.html#seu-lugar', 'aria-label': 'Trocar retrato, moldura e cadeira' },
      criar('span', { classe: 'meu-rosto' }), criar('span', { classe: 'ola', texto: usuario.nome.split(' ')[0] })),
    criar('a', { classe: 'nivel-topo', href: 'passe.html' }),
    montarPresente(pagina),
    criar('a', { classe: 'saldo', href: 'carteira.html', 'aria-label': 'Abrir carteira' },
      criar('span', { classe: 'ficha', 'aria-hidden': 'true' }), valor, criar('span', { classe: 'saldo-rotulo', texto: 'fichas' })),
  );
  return barra;
}

function menuDoCelular(pagina, usuario) {
  const emJogo = JOGOS.some((jogo) => jogo.id === pagina);
  const menu = criar('nav', { classe: 'celular', 'aria-label': 'Menu do celular' });
  if (usuario) { // cabem cinco: para o início, o caminho é o logo no topo
    menu.append(
      link('index.html#jogos', `${icone('inicio')}Jogos`, emJogo || pagina === 'inicio', ''),
      link('online.html', `${icone('online')}Online`, pagina === 'online' || pagina === 'amigos', ''), // os amigos ficam na aba ao lado
      link('banco.html', `${icone('banco')}Banco`, pagina === 'banco' || pagina === 'carteira', ''), // a carteira fica na aba ao lado
      link('loja.html', `${icone('loja')}Loja`, pagina === 'loja' || pagina === 'boteco', ''), // o boteco também é uma aba
      link('passe.html', `${icone('passe')}Prêmios`, ['passe', 'conquistas', 'ranking'].includes(pagina), ''), // as três são abas
    );
  } else {
    menu.append(
      link('index.html', `${icone('inicio')}Início`, pagina === 'inicio', ''),
      link('index.html#jogos', `${icone('poker')}Jogos`, emJogo, ''),
      link('online.html', `${icone('online')}Online`, pagina === 'online', ''),
      link('entrar.html', `${icone('entrar')}Entrar`, pagina === 'entrar' || pagina === 'cadastro', ''),
    );
  }
  return menu;
}

function rodape() {
  const pe = criar('footer', { classe: 'rodape', html: `
    <span class="maiores">18+</span>
    <p><strong>Isto é um simulador de estudo.</strong> As fichas são fictícias, não valem dinheiro e não podem ser compradas,
    sacadas ou trocadas por prêmios. Os contos do banco e as ações do mercado também são de mentira, e na loja tudo só muda o visual. O site não tem ligação com nenhuma casa de apostas.
    Se o jogo virou problema para você ou alguém próximo, procure o CAPS da sua cidade ou ligue 188 (CVV).</p>` });
  pe.append(botaoDeSom(), botaoDaVersao());
  return pe;
}

export async function sairDaConta() {
  esquecerFoto(); // a foto é de quem estava usando, e outra pessoa pode entrar neste aparelho
  gravar('dono', null);
  await sair();
  location.href = 'index.html';
}
