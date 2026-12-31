// Partes que se repetem em todas as páginas: menu lateral, topo, menu do celular e rodapé.
import { gravar, ler } from './armazenamento.js';
import { carregarCarteira } from './banco.js';
import { sair, usuarioAtual } from './contas.js';
import { JOGOS, LOGO } from './desenhos.js';
import { cartaDoNivel, mostrarXpGanho, subirDeNivel } from './festa.js';
import { icone } from './icones.js';
import './instalar.js'; // deixa o site pronto para virar aplicativo
import { montarPresente } from './presente.js';
import { achar, avisar, contarAte, criar, fichas } from './util.js';

/** Liga os itens da loja: as classes vão para o <body>, e css/itens.css faz o resto. */
function vestir(visual) {
  document.body.className = Object.values(visual).join(' ');
  gravar('visual', visual); // na próxima página, o visual aparece antes de o banco responder
}
vestir(ler('visual', {}));

let nivelAntes = null;

/** Atualiza o nível no topo, comemora quando ele sobe e marca o link do passe se há prêmio para pegar. */
function mostrarNivel({ nivel, passe }) {
  if (nivel.xp !== nivelAntes?.xp) {
    const lugar = achar('.nivel-topo');
    lugar.setAttribute('aria-label', `Nível ${nivel.numero}, ${fichas(nivel.xp - nivel.de)} de ${fichas(nivel.ate - nivel.de)} XP`);
    lugar.style.setProperty('--parte', `${((nivel.xp - nivel.de) / (nivel.ate - nivel.de)) * 100}%`);
    lugar.replaceChildren(cartaDoNivel(nivel.numero), criar('span', { texto: `Nível ${nivel.numero}` }));
    if (nivelAntes && nivel.xp > nivelAntes.xp) mostrarXpGanho(lugar, nivel.xp - nivelAntes.xp);
    if (nivelAntes && nivel.numero > nivelAntes.numero) subirDeNivel(nivelAntes.numero, nivel);
  }
  nivelAntes = nivel;
  const temPremio = passe.etapa > passe.pego || nivel.fichas > 0;
  for (const atalho of document.querySelectorAll('nav a[href="passe.html"], .nivel-topo')) atalho.classList.toggle('tem-novidade', temPremio);
}

/**
 * Monta a moldura em volta do <main> da página.
 * Com exigeLogin, quem não entrou vai para a tela de login, e a página só começa depois que
 * as fichas chegam do banco. Devolve o usuário, ou null se não der para continuar.
 */
export async function montarPagina({ exigeLogin = false } = {}) {
  const pagina = document.body.dataset.pagina;
  let usuario = null;
  try {
    usuario = await usuarioAtual();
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
  });

  document.body.prepend(
    criar('a', { classe: 'pular', href: '#conteudo', texto: 'Ir para o conteúdo' }),
    menuLateral(pagina, usuario),
    topo(pagina, usuario),
  );
  document.body.append(rodape(), menuDoCelular(pagina, usuario));
  if (!usuario) return null;

  try {
    const carteira = carregarCarteira();
    if (exigeLogin) await carteira;
    else carteira.catch((erro) => avisar(erro.message));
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
    criar('p', { classe: 'menu-titulo', texto: 'Conta' }),
  );
  if (usuario) {
    navegacao.append(
      link('carteira.html', `${icone('carteira')}Carteira`, pagina === 'carteira'),
      link('passe.html', `${icone('passe')}Nível e passe`, pagina === 'passe'),
      link('loja.html', `${icone('loja')}Loja`, pagina === 'loja'),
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
    criar('span', { classe: 'ola', texto: `Oi, ${usuario.nome.split(' ')[0]}` }),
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
      link('index.html#jogos', 'Jogos', emJogo || pagina === 'inicio', ''),
      link('online.html', 'Online', pagina === 'online', ''),
      link('passe.html', 'Passe', pagina === 'passe', ''),
      link('loja.html', 'Loja', pagina === 'loja', ''),
      link('carteira.html', 'Carteira', pagina === 'carteira', ''),
    );
  } else {
    menu.append(
      link('index.html', 'Início', pagina === 'inicio', ''),
      link('index.html#jogos', 'Jogos', emJogo, ''),
      link('online.html', 'Online', pagina === 'online', ''),
      link('entrar.html', 'Entrar', pagina === 'entrar' || pagina === 'cadastro', ''),
    );
  }
  return menu;
}

function rodape() {
  return criar('footer', { classe: 'rodape', html: `
    <span class="maiores">18+</span>
    <p><strong>Isto é um simulador de estudo.</strong> As fichas são fictícias, não valem dinheiro e não podem ser compradas,
    sacadas ou trocadas por prêmios. Na loja, elas só mudam o visual dos jogos. O site não tem ligação com nenhuma casa de apostas.
    Se o jogo virou problema para você ou alguém próximo, procure o CAPS da sua cidade ou ligue 188 (CVV).</p>` });
}

export async function sairDaConta() {
  await sair();
  location.href = 'index.html';
}
