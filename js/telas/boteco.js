// Tela do Meu Boteco: o bar da pessoa, com as melhorias à venda, ou o de um amigo, quando ela chega pelo link.
// Preços, visitas e brindes são decididos pelo banco (supabase/boteco.sql); aqui só mostramos.
import { abrirBoteco, brindar, lerCarteira, melhorarBoteco } from '../banco.js';
import { desenharBoteco } from '../boteco.js';
import { abrirConvite } from '../convite.js';
import { montarPagina } from '../layout.js';
import { rosto } from '../retratos.js';
import { tocar } from '../som.js';
import { achar, avisar, criar, emContos, fichas } from '../util.js';

const CONVITE = 'espadilha:boteco';
const NIVEIS = 4;
const PECA = { letreiro: 'Letreiro', balcao: 'Balcão', mesas: 'Mesas', jukebox: 'Música', diversao: 'Diversão', luzes: 'Luzes' };

let bar = null; // o boteco que está na tela
let ocupado = false;

function mostrar(novo) {
  const mesmo = bar?.codigo === novo.codigo;
  const antes = Object.fromEntries((mesmo ? bar.pecas : novo.pecas).map(({ id, nivel }) => [id, nivel]));
  bar = novo;
  achar('#nome').textContent = bar.meu ? 'Meu Boteco' : `Boteco de ${bar.nome}`;
  achar('#apoio').textContent = textoDeApoio();
  achar('#cena').innerHTML = desenharBoteco(bar, { vagas: bar.meu });
  for (const { id, nivel } of bar.pecas) if (nivel > antes[id]) achar(`.peca-${id}`).classList.add('nova');
  achar('#botoes').replaceChildren(...(bar.meu
    ? [criar('button', { classe: 'botao', type: 'button', texto: 'Chamar amigos', onclick: () => abrirConvite({ de: usuario.nome, boteco: bar }) })]
    : [
      criar('button', { classe: 'botao', type: 'button', disabled: bar.brindou, texto: bar.brindou ? 'Brinde de hoje deixado' : 'Deixar um brinde', onclick: deixarBrinde }),
      criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Ir para o meu boteco', onclick: () => visitar(null) }),
    ]));
  achar('#meu').hidden = !bar.meu;
  if (bar.meu) mostrarMeu();
}

function textoDeApoio() {
  if (!bar.meu) return bar.brindou ? `${bar.nome} vai ver que você passou. Amanhã dá para brindar de novo.` : `O brinde é por conta da casa: ${bar.nome} ganha ${emContos(bar.brinde)} e você não gasta nada.`;
  const tudo = bar.pecas.length * NIVEIS;
  return bar.total === 0 ? 'O ponto é seu, mas está vazio. Compre a primeira peça e chame os amigos.'
    : bar.total === tudo ? 'Está completo. Não falta nada neste bar.' : `${bar.total} de ${tudo} melhorias prontas.`;
}

function mostrarMeu() {
  const { dinheiro } = bar;
  achar('#conta').replaceChildren('Você tem ', criar('strong', { texto: emContos(dinheiro) }), ' na mão. O que está no cofre precisa ser tirado antes, no Banco.');
  achar('#pecas').replaceChildren(...bar.pecas.map((peca) => {
    const proxima = bar.precos?.[peca.id];
    const falta = proxima ? Math.max(0, Math.round((proxima.preco - dinheiro) * 100) / 100) : 0;
    return criar('li', {},
      criar('div', { classe: 'peca-topo' }, criar('h3', { texto: PECA[peca.id] }),
        criar('span', { classe: 'peca-niveis', role: 'img', 'aria-label': `Nível ${peca.nivel} de ${NIVEIS}` }, ...Array.from({ length: NIVEIS }, (_, i) => criar('i', { classe: i < peca.nivel ? 'tem' : '' })))),
      criar('p', { texto: peca.nivel ? `Agora: ${peca.nome}` : 'Ainda não tem' }),
      proxima
        ? criar('button', { classe: 'botao', type: 'button', disabled: falta > 0, onclick: () => melhorar(peca.id, proxima) }, criar('span', { texto: proxima.nome }), criar('small', { texto: falta > 0 ? `${emContos(proxima.preco)}, faltam ${fichas(falta)}` : emContos(proxima.preco) }))
        : criar('p', { classe: 'peca-completa', texto: 'No nível máximo' }));
  }));

  const hoje = Math.min(bar.brindes_hoje, bar.pagos) * bar.brinde;
  achar('#sem-visitas').textContent = bar.visitas.length ? `Brindes de hoje: ${bar.brindes_hoje}, que renderam ${emContos(hoje)}. Os primeiros ${bar.pagos} do dia pagam ${emContos(bar.brinde)} cada.`
    : `Ninguém ainda. Mande o link para os amigos: cada brinde deixa ${emContos(bar.brinde)} para você, até ${bar.pagos} por dia.`;
  achar('#visitas').replaceChildren(...bar.visitas.map((v) => criar('li', {}, rosto(v.visual), criar('span', {}, criar('strong', { texto: v.nome }),
    criar('small', { texto: v.hoje ? 'Brindou hoje' : v.brindes === 0 ? 'Só deu uma olhada' : `${v.brindes} ${v.brindes === 1 ? 'brinde' : 'brindes'}` })))));
  achar('#sem-amigos').textContent = bar.amigos.length ? '' : 'Quando você abrir o link de um amigo, o boteco dele fica guardado aqui.';
  achar('#amigos').replaceChildren(...bar.amigos.map((amigo) => criar('li', {}, criar('button', { type: 'button', onclick: () => visitar(amigo.codigo) }, rosto(amigo.visual), criar('span', {}, criar('strong', { texto: `Boteco de ${amigo.nome}` }),
    criar('small', { texto: `${amigo.total} melhorias${amigo.brindou ? '' : ', falta o brinde de hoje'}` }))))));
}

/** Faz um pedido por vez e mostra a resposta. Devolve se deu certo. */
async function pedir(tarefa) {
  if (ocupado) return false;
  ocupado = true;
  achar('#conteudo').setAttribute('aria-busy', 'true');
  try {
    mostrar(await tarefa());
    return true;
  } catch (erro) {
    avisar(erro.message);
    return false;
  } finally {
    ocupado = false;
    achar('#conteudo').removeAttribute('aria-busy');
  }
}

async function melhorar(id, { nivel }) {
  if (!await pedir(() => melhorarBoteco(id, nivel))) return;
  tocar('premio');
  achar('#cena').scrollIntoView({ block: 'center', behavior: 'smooth' }); // a peça nova aparece no desenho
}

async function deixarBrinde() {
  if (!await pedir(() => brindar(bar.codigo))) return;
  tocar('ganhou');
  achar('#cena').append(criar('strong', { classe: 'saude', 'aria-hidden': 'true', texto: 'Saúde!' }));
}

async function visitar(codigo) {
  if (await pedir(() => abrirBoteco(codigo))) scrollTo({ top: 0 });
}

const parametros = new URLSearchParams(location.search);
if (parametros.has('bar')) {
  sessionStorage.setItem(CONVITE, parametros.get('bar')); // sobrevive à tela de login
  history.replaceState(null, '', location.pathname);
}
const usuario = await montarPagina({ exigeLogin: true });
if (usuario) {
  const convite = sessionStorage.getItem(CONVITE);
  sessionStorage.removeItem(CONVITE);
  if (!(convite && await pedir(() => abrirBoteco(convite)))) await pedir(() => abrirBoteco());
  achar('#visitar').addEventListener('submit', (evento) => {
    evento.preventDefault();
    visitar(achar('#codigo').value.trim());
  });
  // Os contos podem mudar fora daqui, como no presente do topo.
  window.addEventListener('carteira', () => {
    if (!bar?.meu || ocupado || lerCarteira().dinheiro === bar.dinheiro) return;
    bar.dinheiro = lerCarteira().dinheiro;
    mostrarMeu();
  });
}
