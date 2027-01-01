// Mesas online: o saguão (lista e criação de mesas) e a moldura da mesa.
// O desenho de cada jogo fica em online-jogos.js. As regras rodam no servidor (js/regras/mesa.js).
import { carregarCarteira, denunciarFoto, lerAmigos, pedirAmizade, reagir } from '../banco.js';
import { abrirConvite } from '../convite.js';
import { entregar } from '../crupie.js';
import { JOGOS } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { icone } from '../icones.js';
import { montarPagina } from '../layout.js';
import { lerMesasAbertas, lerMinhaMesa, lerRostos, pedirNaMesa } from '../mesas.js';
import { OPCOES } from '../regras/mesa.js';
import { nivelComRank } from '../regras/nivel.js';
import { REACOES, mostrarReacao } from '../reacoes.js';
import { rosto } from '../retratos.js';
import { tocar } from '../som.js';
import { achar, avisar, criar, emFichas, enquadrarMesa, esperar } from '../util.js';
import { desenharAcoes, desenharMinhasCartas, desenharPalco, guardarRostos, textoDaMesa } from './online-jogos.js';

const INTERVALO_DA_MESA = 1200; // de quanto em quanto tempo pergunta se algo mudou
const INTERVALO_DO_SAGUAO = 4000;
const INTERVALO_DOS_AMIGOS = 15000;
const ENTRE_REACOES = 2200; // o banco ignora quem reage antes disso
const CONVITE = 'espadilha:convite';
const nomeDoJogo = Object.fromEntries(JOGOS.map((jogo) => [jogo.id, jogo.nome]));

const parametros = new URLSearchParams(location.search);
let jogoEscolhido = Object.hasOwn(OPCOES, parametros.get('jogo') ?? '') ? parametros.get('jogo') : 'poker';

let visao = null; // o que o servidor deixa esta pessoa ver; null quando está no saguão
let niveis = {}; // nível da pessoa de cada lugar
let amizades = {}; // por lugar: 'amigos', 'pedido' (eu pedi) ou 'recebido' (pediu para mim)
let reacoesVistas = {}; // a hora da última reação de cada lugar que já apareceu
let amigosLidosEm = 0;
let sentados = ''; // quem estava na mesa da última vez que buscamos os rostos
let codigo = null;
let versao = null;
let diferenca = 0; // relógio do servidor menos o deste aparelho
let ocupado = false; // esperando resposta de um clique
let andando = false;
let acoesDesenhadas = null;
let confirmarSaida = false;
let marcas = []; // números do bingo que a pessoa marcou e o servidor ainda não confirmou: [cartela, número]
let enviandoMarcas = false;
let faltaFestejar = false; // a rodada que está na mesa ainda vai contar quem ganhou

const agora = () => Date.now() + diferenca;

async function iniciar(usuario) {
  for (const botao of document.querySelectorAll('[data-jogo]')) {
    botao.insertAdjacentHTML('afterbegin', icone(botao.dataset.jogo));
    botao.addEventListener('click', () => { jogoEscolhido = botao.dataset.jogo; desenharSaguao(); listarMesas(); });
  }
  achar('#criar').addEventListener('submit', (evento) => {
    evento.preventDefault();
    const dados = new FormData(evento.target);
    pedir({
      acao: 'criar',
      jogo: jogoEscolhido,
      lugares: Number(dados.get('lugares')),
      aposta: Number(dados.get('aposta')),
      robos: dados.has('robos'),
      publica: dados.has('publica'),
    });
  });
  achar('#por-codigo').addEventListener('submit', (evento) => {
    evento.preventDefault();
    pedir({ acao: 'entrar', codigo: new FormData(evento.target).get('codigo') });
  });
  achar('#pronto').addEventListener('click', () => pedir({ acao: 'pronto', pronto: !euNaMesa().pronto }));
  achar('#sair-mesa').addEventListener('click', sairDaMesa);
  achar('#convidar').addEventListener('click', () => abrirConvite({ de: usuario.nome, jogo: visao.jogo, codigo }));
  achar('#chamar').addEventListener('click', () => abrirConvite({ de: usuario.nome }));
  window.addEventListener('ver-foto', abrirFoto);
  achar('#reacoes').append(...REACOES.map(({ id, texto }) => criar('button', { type: 'button', texto, onclick: () => mandarReacao(id) })));
  achar('#reagir').addEventListener('click', () => abrirReacoes(achar('#reacoes').hidden));
  document.addEventListener('click', (evento) => { if (!evento.target.closest('.recado-linha')) abrirReacoes(false); });
  document.addEventListener('keydown', (evento) => { if (evento.key === 'Escape') abrirReacoes(false); });

  desenharSaguao();
  setInterval(desenharTempo, 250);
  const convite = sessionStorage.getItem(CONVITE);
  sessionStorage.removeItem(CONVITE);
  await atualizar();
  if (convite && !visao) await pedir({ acao: 'entrar', codigo: convite });
  acompanhar();
}

// ---------- Conversa com o servidor ----------

/** Fica perguntando se há novidade enquanto a página estiver aberta. */
async function acompanhar() {
  while (true) {
    if (!visao) await Promise.all([listarMesas(), listarAmigos()]);
    await esperar(visao ? INTERVALO_DA_MESA : INTERVALO_DO_SAGUAO);
    await atualizar();
  }
}

async function atualizar() {
  const perguntou = versao;
  try {
    const resposta = await lerMinhaMesa(versao);
    if (perguntou !== versao || ocupado) return; // um clique já trouxe algo mais novo
    if (resposta) receber(resposta);
    else if (visao) {
      deixarMesa();
      avisar('Você saiu da mesa, porque ficou um tempo sem jogar ou com a página fechada.');
    }
  } catch (erro) {
    if (visao) avisar(erro.message);
    else console.error(erro);
  }
}

/** Envia um clique da pessoa. */
async function pedir(pedido) {
  if (ocupado) return;
  ocupado = true;
  mostrarErro('');
  travar(true);
  try {
    const resposta = await pedirNaMesa(pedido);
    if (resposta.visao) receber(resposta);
    else deixarMesa();
  } catch (erro) {
    mostrarErro(erro.message);
  } finally {
    ocupado = false;
    travar(false);
  }
}

/** Quando o prazo vence, qualquer um da mesa pode pedir para ela andar. O servidor confere a hora. */
async function andarSeVenceu() {
  if (andando || ocupado || !visao?.prazo) return;
  // Cada pessoa espera um pouco mais que a anterior, para não pedirem todas juntas.
  const minhaPosicao = visao.pessoas.findIndex((p) => p.eu);
  if (agora() < visao.prazo + 100 + minhaPosicao * 600) return;
  andando = true;
  try {
    const resposta = await pedirNaMesa({ acao: 'andar' });
    if (resposta.visao && !ocupado) receber(resposta);
  } catch (erro) {
    console.error(erro);
    await esperar(2000);
  } finally {
    andando = false;
  }
}

function receber(resposta) {
  diferenca = resposta.agora - Date.now();
  if (resposta.niveis) mostrarNiveis(resposta.niveis, resposta.amizades ?? {});
  mostrarReacoes(resposta.reacoes ?? {});
  if (!resposta.visao || (versao !== null && resposta.versao < versao)) return;
  const faseAntes = visao?.fase;
  const eraMinhaVez = visao?.partida?.minhaVez;
  ({ codigo, versao, visao } = resposta);
  if (visao.fase === 'jogando') faltaFestejar = visao.partida.eu !== -1;
  if (visao.partida?.minhaVez && !eraMinhaVez) tocar('vez');
  if (!faseAntes) scrollTo(0, 0); // acabou de sentar
  if (faseAntes !== visao.fase || visao.jogo === 'poker') carregarCarteira().catch(() => {});
  desenharMesa();
  buscarRostos();
}

/** Busca o visual e a foto de todos, só quando muda quem está sentado. */
async function buscarRostos() {
  const agoraSentados = `${codigo} ${visao.pessoas.map((p) => `${p.lugar}-${p.nome}`).join(' ')}`;
  if (agoraSentados === sentados) return;
  sentados = agoraSentados;
  try {
    guardarRostos(await lerRostos());
    if (visao) desenharMesa();
  } catch (erro) {
    console.error(erro); // sem os rostos, cada lugar fica com um retrato padrão
  }
}

/** Foto de outra pessoa da mesa, maior, com a opção de denunciar. */
function abrirFoto({ detail: { nome, lugar, visual } }) {
  const erro = criar('p', { classe: 'erro', role: 'alert' });
  const denunciar = criar('button', { classe: 'botao botao-tomate', type: 'button', texto: 'Denunciar e esconder', onclick: async () => {
    denunciar.disabled = true;
    try {
      // A pessoa pode ter saído e outra sentado no lugar dela enquanto a janela estava aberta.
      if (visao?.pessoas.find((p) => p.lugar === lugar)?.nome !== nome) throw new Error('Esta pessoa já saiu da mesa.');
      guardarRostos(await denunciarFoto(lugar));
      janela.close();
      if (visao) desenharMesa();
      avisar(`Você não vê mais as fotos de ${nome}. Obrigado por avisar.`);
    } catch (falha) {
      erro.textContent = falha.message;
      denunciar.disabled = false;
    }
  } });
  const janela = criar('dialog', { classe: 'janela quem-ve', 'aria-labelledby': 'foto-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', texto: '×', 'aria-label': 'Fechar', onclick: () => janela.close() }),
    criar('h2', { id: 'foto-titulo', texto: nome }),
    rosto(visual),
    criar('p', { texto: 'A foto tem nudez, ofensa ou é de outra pessoa? Denuncie: ela some para você na hora e, com três denúncias, some para todos.' }),
    erro,
    criar('div', { classe: 'acoes' }, criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Voltar', onclick: () => janela.close() }), denunciar));
  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
}

/** O nível vem do banco a cada pergunta, mesmo quando a mesa não mudou. */
function mostrarNiveis(novos, novasAmizades) {
  if (JSON.stringify([novos, novasAmizades]) === JSON.stringify([niveis, amizades])) return;
  niveis = novos;
  amizades = novasAmizades;
  if (visao) desenharLugares();
}

// ---------- Reações ----------

function abrirReacoes(abrir) {
  achar('#reacoes').hidden = !abrir;
  achar('#reagir').setAttribute('aria-expanded', String(abrir));
}

/** A minha aparece na hora. Os outros recebem na próxima pergunta deles ao banco. */
function mandarReacao(id) {
  abrirReacoes(false);
  const botao = achar('#reagir');
  if (botao.disabled || !visao) return;
  botao.disabled = true;
  setTimeout(() => { botao.disabled = false; }, ENTRE_REACOES);
  mostrarReacao(achar('.palco-moldura'), euNaMesa().lugar, id, 'Você');
  reagir(id).catch((erro) => avisar(erro.message));
}

function mostrarReacoes(novas) {
  for (const [lugar, { id, em }] of Object.entries(novas)) {
    if (reacoesVistas[lugar] === em) continue;
    reacoesVistas[lugar] = em;
    const pessoa = visao?.pessoas.find((p) => p.lugar === Number(lugar));
    if (pessoa && !pessoa.eu) mostrarReacao(achar('.palco-moldura'), lugar, id, pessoa.nome);
  }
}

function deixarMesa() {
  visao = null;
  versao = null;
  codigo = null;
  faltaFestejar = false;
  confirmarSaida = false;
  amizades = {};
  reacoesVistas = {};
  amigosLidosEm = 0;
  abrirReacoes(false);
  scrollTo(0, 0);
  carregarCarteira().catch(() => {});
  desenharSaguao();
  listarMesas();
}

// ---------- Saguão ----------

function desenharSaguao() {
  achar('#saguao').hidden = Boolean(visao);
  achar('#mesa').hidden = !visao;
  if (visao) return;
  for (const botao of document.querySelectorAll('[data-jogo]')) botao.setAttribute('aria-pressed', String(botao.dataset.jogo === jogoEscolhido));

  const opcoes = OPCOES[jogoEscolhido];
  const textoDosLugares = (n) => {
    if (['truco', 'domino'].includes(jogoEscolhido)) return n === 2 ? 'Um contra um' : 'Duplas, dois contra dois';
    return n === 1 ? '1 pessoa' : `${n} pessoas`;
  };
  achar('#lugares').replaceChildren(...opcoes.lugares.map((n) => criar('option', { value: n, texto: textoDosLugares(n) })));
  achar('#lugares').value = { poker: 4, blackjack: 3, truco: 4, domino: 4, bingo: 4 }[jogoEscolhido];
  achar('#rotulo-aposta').textContent = { poker: 'Blinds', blackjack: 'Aposta por rodada', truco: 'Aposta por partida', domino: 'Aposta por partida', bingo: 'Preço de cada cartela' }[jogoEscolhido];
  achar('#aposta').replaceChildren(...opcoes.apostas.map((valor) => criar('option', { value: valor, texto: textoDaAposta(jogoEscolhido, valor) })));
}

const textoDaAposta = (jogo, valor) => (jogo === 'poker' ? `Blinds ${valor / 2} e ${valor}` : emFichas(valor));

async function listarMesas() {
  const jogo = jogoEscolhido;
  let mesas;
  try {
    mesas = await lerMesasAbertas(jogo);
  } catch (erro) {
    mesas = null;
    console.error(erro);
  }
  if (visao || jogo !== jogoEscolhido) return;
  achar('#abertas').replaceChildren(...(mesas?.length ? mesas.map(linhaDaMesa) : [criar('li', {
    classe: 'vazio',
    texto: mesas ? `Nenhuma mesa de ${nomeDoJogo[jogo]} aberta agora. Crie uma e chame os amigos pelo código.` : 'Não foi possível buscar as mesas. Tentando de novo…',
  })]));
}

/** Amigos que estão em uma mesa aberta, com o botão para sentar junto. Sem eles, esta parte não aparece. */
async function listarAmigos() {
  if (Date.now() - amigosLidosEm < INTERVALO_DOS_AMIGOS) return;
  amigosLidosEm = Date.now();
  try {
    const { lista } = await lerAmigos();
    if (visao) return;
    const jogando = lista.filter(({ mesa }) => mesa?.codigo);
    achar('#amigos-jogando').hidden = jogando.length === 0;
    achar('#mesas-dos-amigos').replaceChildren(...jogando.map(({ nome, visual, mesa }) => criar('li', {},
      rosto(visual),
      criar('span', { texto: `${nome} está no ${nomeDoJogo[mesa.jogo]}, ${mesa.pessoas} de ${mesa.lugares} lugares` }),
      criar('button', { classe: 'botao', type: 'button', disabled: mesa.pessoas >= mesa.lugares, 'data-sempre-travado': mesa.pessoas >= mesa.lugares ? 'sim' : null,
        texto: mesa.pessoas >= mesa.lugares ? 'Cheia' : 'Sentar', 'aria-label': `Sentar na mesa de ${nome}`, onclick: () => pedir({ acao: 'entrar', codigo: mesa.codigo }) }))));
  } catch (erro) {
    console.error(erro); // sem os amigos, o saguão funciona igual
  }
}

function linhaDaMesa(mesa) {
  return criar('li', {},
    criar('strong', { texto: mesa.codigo }),
    criar('span', { texto: `${mesa.pessoas} de ${mesa.lugares} lugares · ${textoDaAposta(jogoEscolhido, mesa.aposta)}${mesa.robos ? ' · com robôs' : ''}` }),
    criar('button', { classe: 'botao', type: 'button', texto: 'Sentar', onclick: () => pedir({ acao: 'entrar', codigo: mesa.codigo }) }));
}

// ---------- Mesa ----------

const euNaMesa = () => visao.pessoas.find((p) => p.eu);

function desenharMesa() {
  achar('#saguao').hidden = true;
  achar('#mesa').hidden = false;
  achar('#nome-do-jogo').textContent = nomeDoJogo[visao.jogo];
  achar('#codigo').textContent = codigo;
  achar('#valor-da-mesa').textContent = `${textoDaAposta(visao.jogo, visao.aposta)}${visao.jogo === 'bingo' ? ' por cartela' : ''}`;
  confirmarSaida = false;
  achar('#sair-mesa').textContent = 'Sair da mesa';

  const { pronto } = euNaMesa();
  const jogandoAgora = visao.fase === 'jogando' && visao.partida.eu !== -1;
  const botao = achar('#pronto');
  botao.hidden = (jogandoAgora && visao.jogo !== 'poker') || (visao.jogo === 'bingo' && !pronto); // no bingo, os botões das cartelas fazem este papel
  botao.classList.toggle('botao-claro', pronto);
  if (visao.jogo === 'poker') botao.textContent = pronto ? 'Parar depois desta mão' : 'Quero jogar';
  else botao.textContent = pronto ? 'Cancelar' : `Apostar ${emFichas(visao.aposta)}`;
  if (pronto && visao.fase === 'espera' && !visao.partida) botao.textContent = 'Cancelar';

  desenharLugares();
  desenharPalco(achar('#palco'), comMinhasMarcas(), marcarNumero);
  desenharMinhasCartas(achar('#minhas-cartas'), visao, enviarJogada);
  entregar(achar('#palco'));

  // Só refaz os botões se a jogada mudou, para não mexer na barra de aposta que a pessoa está arrastando.
  const chave = `${visao.jogada}-${visao.fase}-${visao.partida?.minhaVez}-${pronto}-${codigo}`;
  if (chave !== acoesDesenhadas) {
    acoesDesenhadas = chave;
    desenharAcoes(achar('#acoes'), visao, enviarJogada, (cartelas) => pedir({ acao: 'pronto', pronto: true, cartelas }));
    mostrarAcoes();
  }
  travar(ocupado);
  desenharTempo();
}

/** Na vez da pessoa, a página rola até os botões e as cartas dela ficarem à vista. */
function mostrarAcoes() {
  const p = visao.partida;
  // No truco, quando é só escolher a carta, e no dominó, as da pessoa já estão à vista.
  const soCarta = visao.jogo === 'domino' || (visao.jogo === 'truco' && !p?.pedido && p?.esperandoOnze === null);
  if (p?.minhaVez && !soCarta) achar('#acoes').scrollIntoView({ block: 'nearest' });
  if (p?.minhaVez && achar('#acoes').hasChildNodes()) enquadrarMesa(achar('#acoes'));
}

/** A "jogada" vai junto para o servidor ignorar um clique repetido. */
const enviarJogada = (jogar) => pedir({ acao: 'jogar', jogada: visao.jogada, jogar });

/** A visão do servidor mais o que a pessoa acabou de marcar, para a marca aparecer na hora do toque. */
function comMinhasMarcas() {
  if (visao.jogo !== 'bingo' || !visao.partida) return visao;
  marcas = visao.fase === 'jogando' ? marcas.filter(([cartela, numero]) => visao.partida.minhas[cartela]?.includes(numero) && !visao.partida.marcas[cartela].includes(numero)) : [];
  return { ...visao, partida: { ...visao.partida, marcas: visao.partida.marcas.map((lista, i) => [...lista, ...marcas.filter(([cartela]) => cartela === i).map(([, numero]) => numero)]) } };
}

/** No bingo, a pessoa não espera a resposta para marcar o próximo: o que ela toca durante um envio vai junto no seguinte. */
async function marcarNumero(cartela, numero) {
  marcas.push([cartela, numero]);
  desenharPalco(achar('#palco'), comMinhasMarcas(), marcarNumero);
  if (enviandoMarcas) return;
  enviandoMarcas = true;
  let falhas = 0;
  while (marcas.length > 0 && visao?.fase === 'jogando') {
    const numeros = [...marcas];
    try {
      const resposta = await pedirNaMesa({ acao: 'jogar', jogada: visao.jogada, jogar: { tipo: 'marcar', numeros } });
      if (resposta.visao) receber(resposta);
      marcas = marcas.filter((marca) => !numeros.includes(marca));
      falhas = 0;
    } catch (erro) {
      console.error(erro);
      if (++falhas === 3) { // a marca some da cartela, e a pessoa pode tocar de novo
        marcas = [];
        if (visao?.fase === 'jogando') mostrarErro(erro.message);
      } else await esperar(700);
    }
  }
  enviandoMarcas = false;
  if (visao) desenharMesa();
}

function desenharLugares() {
  achar('#sentados').replaceChildren(...Array.from({ length: visao.lugares }, (_, lugar) => linhaDoLugar(lugar)));
}

function linhaDoLugar(lugar) {
  const pessoa = visao.pessoas.find((p) => p.lugar === lugar);
  const emDuplas = ['truco', 'domino'].includes(visao.jogo) && visao.lugares === 4;
  const linha = criar('li', { classe: pessoa?.eu ? 'eu' : '' });
  if (emDuplas) linha.append(criar('span', { classe: `dupla dupla-${lugar % 2}`, texto: `Dupla ${lugar % 2 + 1}` }));
  linha.append(criar('span', { classe: pessoa ? 'nome' : 'vazio', texto: pessoa ? `${pessoa.nome}${pessoa.eu ? ' (você)' : ''}` : visao.robos ? 'Livre ou robô' : 'Livre' }));
  if (pessoa && niveis[lugar]) achar('.nome', linha).append(criar('small', { texto: nivelComRank(niveis[lugar]) }));
  if (pessoa && !pessoa.eu) linha.append(botaoDeAmizade(lugar, pessoa.nome));
  if (pessoa) linha.append(criar('span', { classe: pessoa.pronto ? 'ganhou' : 'vazio', texto: pessoa.pronto ? 'Pronto' : 'Olhando' }));
  else if (emDuplas && visao.fase === 'espera') {
    linha.append(criar('button', { classe: 'atalho', type: 'button', texto: 'Trocar', 'aria-label': `Trocar para o lugar ${lugar + 1}, da dupla ${lugar % 2 + 1}`, onclick: () => pedir({ acao: 'lugar', lugar }) }));
  }
  return linha;
}

/** Pede amizade a quem está na mesa, ou diz em que pé ela está. */
function botaoDeAmizade(lugar, nome) {
  const situacao = amizades[lugar];
  if (situacao === 'amigos' || situacao === 'pedido') return criar('small', { classe: 'amizade', texto: situacao === 'amigos' ? 'Amigo' : 'Pedido enviado' });
  return criar('button', { classe: 'atalho', type: 'button', texto: situacao === 'recebido' ? 'Aceitar amigo' : '+ Amigo', 'aria-label': situacao === 'recebido' ? `Aceitar a amizade de ${nome}` : `Pedir amizade para ${nome}`, onclick: async (evento) => {
    evento.target.disabled = true;
    try {
      // A pessoa pode ter saído e outra sentado no lugar dela.
      if (visao?.pessoas.find((p) => p.lugar === lugar)?.nome !== nome) throw new Error('Esta pessoa já saiu da mesa.');
      amizades = { ...amizades, [lugar]: await pedirAmizade(lugar) };
    } catch (erro) {
      avisar(erro.message);
    }
    if (visao) desenharLugares();
  } });
}

/** Recado principal, com a contagem do tempo. Roda várias vezes por segundo. */
function desenharTempo() {
  if (!visao) return;
  andarSeVenceu();
  const recado = achar('#recado');
  const segundos = visao.prazo ? Math.max(0, Math.ceil((visao.prazo - agora()) / 1000)) : null;
  // O servidor manda o resultado junto com as últimas cartas: espera elas abrirem para contar quem ganhou.
  const abrindo = visao.fase === 'espera' && achar('#palco').classList.contains('dando');
  if (faltaFestejar && visao.fase === 'espera' && !abrindo) festejar();
  const { texto, classe = '', contar = false } = abrindo ? { texto: 'Abrindo as cartas…' } : textoDaMesa(visao);
  const completo = contar && segundos !== null ? `${texto} ${segundos} s` : texto;
  if (recado.textContent !== completo) recado.textContent = completo;
  recado.className = `recado ${classe}`;
  recado.classList.toggle('apressado', Boolean(visao.partida?.minhaVez) && segundos !== null && segundos <= 7);
}

function festejar() {
  faltaFestejar = false;
  const lucro = visao.partida?.participantes[visao.partida.eu]?.lucro ?? 0;
  const base = visao.jogo === 'poker' ? visao.aposta * 10 : visao.aposta; // no poker, a aposta da mesa é só o blind
  festejarRodada(base, base + lucro);
}

function sairDaMesa() {
  const { partida } = visao;
  const perderia = visao.fase === 'jogando' && partida.eu !== -1;
  if (perderia && !confirmarSaida) {
    confirmarSaida = true;
    achar('#sair-mesa').textContent = 'Sair e perder a aposta?';
    return;
  }
  pedir({ acao: 'sair' });
}

function travar(travado) {
  for (const item of document.querySelectorAll('#saguao button, #mesa .painel :is(button, input), #palco button')) {
    item.disabled = travado || item.dataset.sempreTravado === 'sim';
  }
}

function mostrarErro(texto) {
  for (const espaco of document.querySelectorAll('[data-erro-mesa]')) espaco.textContent = texto;
}

if (parametros.has('mesa')) {
  sessionStorage.setItem(CONVITE, parametros.get('mesa')); // sobrevive à tela de login
  history.replaceState(null, '', location.pathname); // recarregar a página não senta de novo
}
const usuario = await montarPagina({ exigeLogin: true });
if (usuario) iniciar(usuario);
