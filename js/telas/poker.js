// Tela do Poker. As regras ficam em js/regras/poker.js e os robôs em js/regras/poker-bot.js.
import { apostar, aumentar, lerCarteira, pagar } from '../banco.js';
import { cadeira, encosto, sinalDaVez } from '../cadeiras.js';
import { crupie, entregar, recolher } from '../crupie.js';
import { criarCarta } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { acender, botaoDasMaos, placaDaMao, semMao } from '../mao-poker.js';
import { mostrarUltimas } from '../painel-aposta.js';
import { decidirAcao } from '../regras/poker-bot.js';
import { contarResultado, maoAtual } from '../regras/poker-texto.js';
import { acoesPossiveis, agir, iniciarMao, somarPote } from '../regras/poker.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, esperar, emFichas, enquadrarMesa, fichas } from '../util.js';

const EU = 0; // a pessoa sempre ocupa o assento 0
const ROBOS = ['Dona Lurdes', 'Seu Nonato', 'Tião'];
const BLINDS_POR_PESSOA = 100;

let estado = null;
let botao = 0;
let acoes = []; // última ação de cada assento, em texto
let minhaAposta = null; // { id, total, pilhaInicial }
let salvando = false; // true enquanto espera o banco
let dando = false; // true enquanto as cartas andam

const jogando = () => estado !== null && estado.fase !== 'fim';

function iniciar() {
  achar('.pote-linha').prepend(crupie());
  achar('.pote-linha').append(botaoDasMaos());
  achar('#nova').addEventListener('click', comecar);
  achar('#desistir').addEventListener('click', () => minhaJogada({ tipo: 'desistir' }));
  achar('#pagar').addEventListener('click', () => {
    minhaJogada({ tipo: acoesPossiveis(estado).podePassar ? 'passar' : 'pagar' });
  });
  achar('#aumentar').addEventListener('click', () => minhaJogada({ tipo: 'aumentar', valor: achar('#valor').valueAsNumber }));
  achar('#valor').addEventListener('input', desenharAumento);
  for (const atalho of document.querySelectorAll('[data-pote]')) {
    atalho.addEventListener('click', () => escolherAumento(atalho.dataset.pote));
  }
  avisarAoSair(() => jogando() || salvando || dando);
  mostrarUltimas('poker');
  desenhar();
}

async function comecar() {
  if (salvando) return;
  const blind = Number(achar('#blind').value);
  const pilha = Math.min(Math.floor(lerCarteira().saldo), blind * BLINDS_POR_PESSOA);
  if (pilha < blind) {
    achar('#erro-mesa').textContent = `Esta mesa pede pelo menos ${emFichas(blind)}. Escolha outra ou recarregue na carteira.`;
    return;
  }
  achar('#erro-mesa').textContent = '';

  const jogadores = [{ nome: 'Você', pilha }, ...ROBOS.map((nome) => ({ nome, pilha: blind * BLINDS_POR_PESSOA }))];
  const proximoBotao = (botao + 1) % jogadores.length;
  const mao = iniciarMao({ jogadores, botao: proximoBotao, blind });
  minhaAposta = { id: null, total: 0, pilhaInicial: pilha };
  travar(true);
  try {
    await colocarNoPote(mao.jogadores[EU].total); // o blind, se for a minha vez de pagar
  } catch (erro) {
    achar('#erro-mesa').textContent = erro.message;
    return;
  } finally {
    travar(false);
  }
  recolher(achar('.palco'));
  botao = proximoBotao;
  estado = mao;
  acoes = estado.jogadores.map((j) => (j.total > 0 ? `Blind ${fichas(j.total)}` : ''));
  dizer('O crupiê está dando as cartas.');
  continuar();
}

/** Tira da carteira as fichas que a pessoa acabou de colocar no pote. */
async function colocarNoPote(valor) {
  if (valor === 0) return;
  if (minhaAposta.id === null) minhaAposta.id = await apostar('poker', valor);
  else await aumentar(minhaAposta.id, valor);
  minhaAposta.total += valor;
  tocar('ficha');
}

/** Trava os botões enquanto o banco não responde, para um clique duplo não valer duas vezes. */
function travar(travado) {
  salvando = travado;
  for (const item of document.querySelectorAll('#preparo button, #acoes button, #acoes input')) item.disabled = travado;
}

async function minhaJogada(acao) {
  if (salvando || dando || estado.vez !== EU) return;
  const opcoes = acoesPossiveis(estado);
  const custo = { desistir: 0, passar: 0, pagar: opcoes.valorParaPagar, aumentar: acao.valor - estado.jogadores[EU].naRodada }[acao.tipo];
  travar(true);
  try {
    await colocarNoPote(custo);
  } catch (erro) {
    dizer(erro.message, 'perdeu'); // pode acontecer se o saldo foi gasto em outra aba
    return;
  } finally {
    travar(false);
  }
  dizer('');
  aplicar(acao);
  continuar();
}

function aplicar(acao) {
  const quem = estado.vez;
  const fase = estado.fase;
  const { valorParaPagar } = acoesPossiveis(estado);
  const primeiraAposta = estado.maiorAposta === 0;
  estado = agir(estado, acao);

  if (estado.fase !== fase && estado.fase !== 'fim') acoes = acoes.map((texto) => (texto === 'Desistiu' ? texto : ''));
  else {
    acoes[quem] = {
      desistir: 'Desistiu',
      passar: 'Passou',
      pagar: `Pagou ${fichas(valorParaPagar)}`,
      aumentar: `${primeiraAposta ? 'Apostou' : 'Foi a'} ${fichas(acao.valor)}`,
    }[acao.tipo];
  }
  if (acao.tipo === 'desistir') acoes[quem] = 'Desistiu';
}

/** Desenha a mesa e espera o crupiê entregar as cartas novas. */
async function mostrar() {
  dando = true;
  desenhar();
  enquadrarMesa();
  await entregar(achar('.palco'));
  dando = false;
  desenhar();
  enquadrarMesa();
}

/** Joga pelos robôs até chegar a vez da pessoa ou a mão acabar. */
async function continuar() {
  await mostrar();
  while (jogando() && estado.vez !== EU) {
    dizer(`Vez de ${estado.jogadores[estado.vez].nome}.`);
    await esperar(estado.jogadores[EU].desistiu ? 250 : 850); // acelera se a pessoa já saiu
    aplicar(decidirAcao(estado));
    await mostrar();
  }
  if (jogando()) dizer('Sua vez.');
  else encerrar();
}

async function encerrar() {
  // O que volta para a carteira: o prêmio e a parte da aposta que ninguém pagou.
  const recebido = estado.jogadores[EU].pilha - (minhaAposta.pilhaInicial - minhaAposta.total);
  const { texto, classe } = contarResultado(estado, EU, fichas);
  const devolvido = minhaAposta.total - estado.jogadores[EU].total;
  dizer(`${texto}${devolvido > 0 ? ` As ${emFichas(devolvido)} que ninguém pagou voltaram.` : ''}`, classe);
  desenhar();

  if (minhaAposta.id === null) return;
  festejarRodada(minhaAposta.total, recebido);
  travar(true);
  await pagar(minhaAposta.id, recebido);
  travar(false);
}

// ---------- Desenho ----------

function desenhar() {
  const minhaVez = jogando() && !dando && estado.vez === EU;
  achar('#preparo').hidden = jogando() || dando;
  achar('#acoes').hidden = !minhaVez;
  achar('#espera').hidden = !(jogando() || dando) || minhaVez;
  achar('#nova').textContent = estado ? 'Jogar outra mão' : 'Jogar uma mão';
  if (minhaVez) desenharAcoes();
  if (!estado) {
    achar('#adversarios').replaceChildren(...ROBOS.map((nome) => criar('div', { classe: 'assento' },
      cadeira(nome, { robo: true }), criar('div', { classe: 'mao' }), criar('span', { classe: 'assento-nome', texto: nome }))));
    achar('#voce').replaceChildren(criar('div', { classe: 'assento' }, criar('div', { classe: 'mao' }), encosto('Você', { eu: true }, criar('span', { classe: 'assento-nome', texto: 'Você' }))));
    achar('#mesa').replaceChildren(...vagas(5));
    return;
  }

  achar('#pote').textContent = fichas(somarPote(estado));
  const naMesa = estado.mesa.map((carta, i) => criarCarta(carta, { lugar: `mesa-${i}`, ordem: i }));
  acender(maosParaAcender(), estado.mesa, naMesa, Boolean(estado.resultado?.mostrar));
  achar('#mesa').replaceChildren(...naMesa, ...vagas(5 - estado.mesa.length));
  achar('#adversarios').replaceChildren(...ROBOS.map((_, i) => assento(i + 1)));
  achar('#voce').replaceChildren(assento(EU));
}

/** Durante a mão, a da pessoa. No fim, a de quem ganhou o pote principal. */
function maosParaAcender() {
  const { resultado, jogadores } = estado;
  if (resultado) return resultado.mostrar ? resultado.potes[0].vencedores.map((i) => resultado.maos[i]) : [];
  return jogadores[EU].desistiu ? [] : [maoAtual([...jogadores[EU].cartas, ...estado.mesa])];
}

const vagas = (quantas) => Array.from({ length: quantas }, () => criar('div', { classe: 'vaga' }));

function assento(i) {
  const jogador = estado.jogadores[i];
  const fim = estado.resultado;
  const mostrar = i === EU || (fim?.mostrar && !jogador.desistiu);
  const classes = ['assento', estado.vez === i && 'na-vez', jogador.desistiu && 'desistiu', fim?.ganhos[i] > 0 && 'venceu'];

  const souEu = i === EU;
  const venceu = fim?.ganhos[i] > 0;
  const nome = criar('span', { classe: 'assento-nome', texto: jogador.nome });
  if (estado.botao === i) nome.append(criar('span', { classe: 'dealer', texto: 'D', title: 'Dá as cartas nesta mão' }));
  const desenhos = jogador.cartas.map((carta, c) => criarCarta(carta, { oculta: !mostrar, lugar: `${i}-${c}`, ordem: mostrar && !souEu ? 9 : c }));
  if (fim?.mostrar && venceu) acender([fim.maos[i]], jogador.cartas, desenhos, true);
  else if (souEu && !fim && !jogador.desistiu) acender([maoAtual([...jogador.cartas, ...estado.mesa])], jogador.cartas, desenhos);
  const cartas = criar('div', { classe: 'mao' }, ...desenhos);
  if (souEu && !jogador.desistiu) cartas.append(placaDaMao(jogador.cartas, estado.mesa));
  else if (souEu) semMao();

  const pilha = venceu ? `+${emFichas(fim.ganhos[i])}` : jogador.pilha === 0 && jogando() ? 'Apostou tudo' : emFichas(jogador.pilha);
  const textos = [
    nome,
    criar('span', { classe: `assento-pilha ${fim ? 'so-depois' : ''}`, texto: pilha }),
    criar('span', { classe: `assento-acao ${fim ? 'so-depois' : ''}`, texto: fim?.maos[i]?.nome ?? acoes[i] }),
  ];
  return criar('div', { classe: classes.filter(Boolean).join(' ') },
    sinalDaVez(i === EU ? 'Sua vez' : 'Jogando'),
    ...(i === EU ? [cartas, encosto(jogador.nome, { eu: true }, ...textos)] : [cadeira(jogador.nome, { robo: true }), cartas, ...textos]));
}

function desenharAcoes() {
  const opcoes = acoesPossiveis(estado);
  achar('#pagar').textContent = opcoes.podePassar ? 'Passar' : `Pagar ${fichas(opcoes.valorParaPagar)}`;
  achar('#aumento').hidden = !opcoes.podeAumentar;
  if (!opcoes.podeAumentar) return;
  const campo = achar('#valor');
  campo.min = opcoes.aumentoMinimo;
  campo.max = opcoes.aumentoMaximo;
  campo.value = opcoes.aumentoMinimo;
  desenharAumento();
}

function escolherAumento(parteDoPote) {
  const opcoes = acoesPossiveis(estado);
  const desejado = parteDoPote === 'tudo'
    ? opcoes.aumentoMaximo
    : estado.maiorAposta + Math.round(somarPote(estado) * Number(parteDoPote));
  achar('#valor').value = Math.min(Math.max(desejado, opcoes.aumentoMinimo), opcoes.aumentoMaximo);
  desenharAumento();
}

function desenharAumento() {
  const valor = achar('#valor').valueAsNumber;
  achar('#valor-texto').textContent = fichas(valor);
  const tudo = valor === acoesPossiveis(estado).aumentoMaximo;
  const verbo = estado.maiorAposta === 0 ? 'Apostar' : 'Aumentar para';
  achar('#aumentar').textContent = tudo ? 'Apostar tudo' : `${verbo} ${fichas(valor)}`;
}

function dizer(texto, classe = '') {
  achar('#recado').textContent = texto;
  achar('#recado').className = `recado ${classe}`;
}

if (await montarPagina({ exigeLogin: true })) iniciar();
