// Desenho das mesas online: Poker, Blackjack, Truco, Dominó e Bingo.
// "visao" vem do servidor já sem as cartas que esta pessoa não pode ver.
// O Dominó e o Bingo contra o computador usam os mesmos desenhos (sozinho.js).
import { cadeira, encosto, rostoDe, sinalDaVez } from '../cadeiras.js';
import { atualizarCartela, criarBola, criarCartelaNaTela, negarCasa } from '../cartela.js';
import { chegou, crupie, recolher } from '../crupie.js';
import { criarCarta } from '../desenhos.js';
import { acender, botaoDasMaos, placaDaMao, semMao } from '../mao-poker.js';
import { criarPedra, desenharLinha } from '../pedras.js';
import { APELIDOS, LETRAS, MAXIMO_DE_CARTELAS, PARTE_DA_QUINA, TOTAL, letraDaBola } from '../regras/bingo.js';
import { somarMao } from '../regras/blackjack.js';
import { BATIDAS } from '../regras/domino.js';
import { avaliarMao } from '../regras/poker-maos.js';
import { contarResultado, maoAtual } from '../regras/poker-texto.js';
import { NOME_DO_PEDIDO, timeDe } from '../regras/truco.js';
import { tocar } from '../som.js';
import { achar, criar, emFichas, fichas } from '../util.js';

const RESULTADOS = { blackjack: 'Blackjack!', vitoria: 'Ganhou', empate: 'Empatou', derrota: 'Perdeu' };
const vaga = () => criar('div', { classe: 'vaga' });
const juntar = (...classes) => classes.filter(Boolean).join(' ');
let maoNaTela = null;
let rostos = {}; // retrato, moldura e cadeira de quem está em cada lugar

/** online.js busca os rostos quando alguém senta ou sai. */
export const guardarRostos = (novos) => { rostos = novos ?? {}; };

/** Quem está sentado na posição i da partida. O servidor manda o nome, e o lugar vem da lista de pessoas. */
function quemEsta(visao, i) {
  const { nome, robo } = visao.partida.participantes[i];
  const lugar = robo ? i : visao.pessoas.find((pessoa) => pessoa.nome === nome)?.lugar ?? i;
  return { lugar, robo, eu: i === visao.partida.eu, visual: rostos[lugar] };
}

/** Texto que identifica a mão. Não usa o objeto da carta direto, porque o banco pode devolver os campos dela em outra ordem. */
function chaveDaMao(jogo, p) {
  const texto = (carta) => (carta ? `${carta.valor}-${carta.naipe}` : '');
  if (jogo === 'poker') return [jogo, p.botao, ...(p.jogadores[p.eu]?.cartas ?? []).map(texto)].join(' ');
  if (jogo === 'blackjack') return [jogo, texto(p.banca[0]), ...p.maos.map((mao) => texto(mao.cartas[0]))].join(' ');
  return [jogo, texto(p.vira)].join(' '); // dominó e bingo não usam o baralho do crupiê
}

/** "marcar(cartela, numero)" só é usado no bingo. */
export function desenharPalco(palco, visao, marcar) {
  const classes = `palco palco-online palco-${visao.jogo}`;
  if (!visao.partida) {
    palco.className = 'palco palco-online palco-poker palco-vazio'; // sala de espera: a mesa oval serve para todos os jogos
    palco.replaceChildren(crupie(), fileira(Array.from({ length: visao.lugares }, (_, lugar) => lugar), (lugar) => lugarNaEspera(visao, lugar)));
    return;
  }
  // Mão nova: as cartas antigas voltam para o baralho.
  const p = visao.partida;
  const chave = chaveDaMao(visao.jogo, p);
  if (chave !== maoNaTela) {
    maoNaTela = chave;
    recolher(palco);
  }
  palco.className = classes;
  if (visao.jogo === 'bingo') { desenharBingo(palco, visao, p, marcar); return; }
  palco.replaceChildren(...{ poker: palcoDoPoker, blackjack: palcoDoBlackjack, truco: palcoDoTruco, domino: palcoDoDomino }[visao.jogo](visao, p));
}

/** Ordem em que os outros aparecem: a partir de quem joga depois de mim. Quem só assiste vê todos. */
function outros(p) {
  const total = p.participantes.length;
  if (p.eu === -1) return p.participantes.map((_, i) => i);
  return Array.from({ length: total - 1 }, (_, k) => (p.eu + 1 + k) % total);
}

function fileira(indices, desenhar) {
  return criar('div', { classe: 'adversarios', style: `--colunas: ${indices.length}` }, ...indices.map(desenhar));
}

/** Antes da partida: quem já sentou e as cadeiras que ainda estão livres. */
function lugarNaEspera(visao, lugar) {
  const pessoa = visao.pessoas.find((x) => x.lugar === lugar);
  return criar('div', { classe: 'assento' },
    cadeira(pessoa?.nome, { lugar, eu: pessoa?.eu, robo: pessoa?.robo, visual: rostos[lugar] }),
    criar('div', { classe: 'mao' }),
    criar('span', { classe: 'assento-nome', texto: pessoa ? (pessoa.eu ? 'Você' : pessoa.nome) : 'Livre' }),
    criar('span', { classe: 'assento-acao', texto: pessoa ? (pessoa.pronto ? 'Pronto' : 'Olhando') : visao.robos ? 'ou robô' : '' }));
}

/** De quem o jogo espera uma decisão agora. No truco em duplas, um pedido é respondido por qualquer um dos dois. */
function naVez(visao, p, i) {
  if (visao.fase !== 'jogando' || p.fim) return false;
  const time = p.esperandoOnze ?? (p.pedido ? 1 - p.pedido.de : null);
  return time === null ? p.vez === i : timeDe(i) === time;
}

function nomeDe(p, i, extra) {
  return criar('span', { classe: 'assento-nome', texto: i === p.eu ? 'Você' : p.participantes[i].nome }, extra);
}

const seloDeRobo = (p, i) => p.participantes[i].robo && criar('span', { classe: 'selo-robo', texto: 'robô' });
const sinal = (p, i) => sinalDaVez(i === p.eu ? 'Sua vez' : 'Jogando');

/** Do outro lado da mesa: a pessoa de frente, com as cartas e os textos embaixo. */
const deFrente = (visao, p, i, cartas, ...textos) => [
  sinal(p, i), cadeira(p.participantes[i].nome, quemEsta(visao, i)), seloDeRobo(p, i), cartas, ...textos,
];
/** Do lado de cá: as cartas na mesa e a cadeira de costas, com os textos no encosto. */
const deCostas = (visao, p, i, cartas, ...textos) => [
  sinal(p, i), cartas, encosto(p.participantes[i].nome, quemEsta(visao, i), ...textos, seloDeRobo(p, i)),
];

// ---------- Poker ----------

/** No fim, a melhor mão de quem mostrou as cartas. O servidor manda só o nome dela. */
const maoDe = (p, i) => (p.ganhos && p.jogadores[i].mao ? avaliarMao([...p.jogadores[i].cartas, ...p.cartasDaMesa]) : null);

function palcoDoPoker(visao, p) {
  const eu = p.jogadores[p.eu];
  const minha = eu && !eu.desistiu ? maoAtual([...eu.cartas, ...p.cartasDaMesa]) : null;
  if (!minha) semMao();
  const mostrou = p.jogadores.some((j) => j.mao);
  const vencedoras = mostrou ? (p.potes?.[0].vencedores ?? p.ganhos.flatMap((g, i) => (g > 0 ? [i] : []))).map((i) => maoDe(p, i)) : [];
  const assento = (i) => {
    const jogador = p.jogadores[i];
    const venceu = p.ganhos?.[i] > 0;
    const cartas = jogador.cartas ?? [null, null];
    const desenhos = cartas.map((carta, c) => criarCarta(carta, { lugar: `${i}-${c}`, ordem: p.ganhos && i !== p.eu ? 9 : c }));
    if (venceu && mostrou) acender([maoDe(p, i)], cartas, desenhos, true);
    else if (i === p.eu && minha && !p.ganhos) acender([minha], cartas, desenhos);
    const mao = criar('div', { classe: 'mao' }, ...desenhos);
    if (i === p.eu && minha) mao.append(placaDaMao(cartas, p.cartasDaMesa));
    const pilha = venceu ? `+${emFichas(p.ganhos[i])}` : jogador.pilha === 0 && !p.ganhos ? 'Apostou tudo' : emFichas(jogador.pilha);
    return criar('div', { classe: juntar('assento', naVez(visao, p, i) && 'na-vez', jogador.desistiu && 'desistiu', venceu && 'venceu') }, ...(i === p.eu ? deCostas : deFrente)(visao, p, i,
      mao,
      nomeDe(p, i, p.botao === i && criar('span', { classe: 'dealer', texto: 'D', title: 'Dá as cartas nesta mão' })),
      criar('span', { classe: juntar('assento-pilha', p.ganhos && 'so-depois'), texto: pilha }),
      criar('span', { classe: juntar('assento-acao', p.ganhos && 'so-depois'), texto: jogador.mao ?? p.acoes[i] })));
  };
  const naMesa = p.cartasDaMesa.map((carta, i) => criarCarta(carta, { lugar: `mesa-${i}`, ordem: i }));
  acender(p.ganhos ? vencedoras : minha ? [minha] : [], p.cartasDaMesa, naMesa, mostrou);
  return [
    fileira(outros(p), assento),
    criar('div', { classe: 'centro' },
      criar('div', { classe: 'pote-linha' }, crupie(), criar('span', { classe: 'placa', texto: `Pote ${fichas(p.pote)}` }), botaoDasMaos()),
      criar('div', { classe: 'mesa-cartas' }, ...naMesa, ...Array.from({ length: 5 - naMesa.length }, vaga))),
    p.eu !== -1 && criar('div', { classe: 'voce' }, assento(p.eu)),
  ].filter(Boolean);
}

// ---------- Blackjack ----------

function palcoDoBlackjack(visao, p) {
  const abertas = p.banca.filter(Boolean);
  const meio = (p.participantes.length - 1) / 2;
  const total = (cartas) => { const { total: soma } = somarMao(cartas); return soma > 21 ? `${soma}, passou` : soma; };
  const assento = (i) => {
    const mao = p.maos[i];
    return criar('div', { classe: juntar('assento', naVez(visao, p, i) && 'na-vez', ['vitoria', 'blackjack'].includes(mao.resultado) && 'venceu'), style: `--curva: ${meio ? ((i - meio) / 2) ** 2 : 0}` }, ...deCostas(visao, p, i,
      criar('div', { classe: 'mao' }, ...mao.cartas.map((carta, c) => criarCarta(carta, { lugar: `${i}-${c}`, ordem: c * 2 }))),
      nomeDe(p, i),
      criar('span', { classe: juntar('assento-pilha', !chegou(`${i}-${mao.cartas.length - 1}`) && 'so-depois'), texto: total(mao.cartas) }),
      criar('span', { classe: juntar('assento-acao', mao.resultado && 'so-depois'), texto: mao.resultado ? RESULTADOS[mao.resultado] : mao.dobrou ? 'Dobrou' : mao.parou ? 'Parou' : '' })));
  };
  return [
    criar('div', { classe: juntar('lado', visao.fase === 'espera' && 'abrindo') },
      sinalDaVez('Vez da banca'), crupie(),
      criar('span', { classe: 'placa' }, 'Banca ', criar('span', { classe: juntar((visao.fase === 'espera' || !chegou('banca-1')) && 'so-depois'), texto: total(abertas) })),
      criar('div', { classe: 'mao' }, ...p.banca.map((carta, c) => criarCarta(carta, { lugar: `banca-${c}`, ordem: c * 2 + 1 })))),
    fileira(p.participantes.map((_, i) => i), assento),
  ];
}

// ---------- Truco e Dominó ----------

/** O que a pessoa do lugar acabou de dizer: "Truco!", "Passo!"... */
const fala = (p, i) => p.fala?.quem === i && criar('span', { classe: 'fala', role: 'status', texto: p.fala.texto });

/** Os pontos dos dois lados, com o aviso do meio. Quem só assiste vê os nomes. */
function placar(p, aviso) {
  const base = Math.max(p.eu, 0);
  const meuTime = timeDe(base);
  const total = p.participantes.length;
  const nomeDoTime = (time) => {
    if (p.eu !== -1) return time === meuTime ? (total === 4 ? 'Nós' : 'Você') : total === 4 ? 'Eles' : p.participantes[1 - base].nome;
    return p.participantes.filter((_, i) => timeDe(i) === time).map((x) => x.nome).join(' e ');
  };
  const pontos = (time) => criar('div', {}, criar('span', { texto: nomeDoTime(time) }), criar('strong', { texto: p.placar[time] }));
  return criar('div', { classe: 'placar' }, pontos(meuTime), criar('div', { classe: 'vale', texto: aviso }), pontos(1 - meuTime));
}


function palcoDoTruco(visao, p) {
  const base = Math.max(p.eu, 0);
  const meuTime = timeDe(base);
  const total = p.participantes.length;
  const vaza = p.vazas.at(-1);
  // Entre uma vaza e outra, mostra as cartas da que acabou de fechar.
  const mostrarVaza = vaza && p.cartasDaMesa.every((carta) => !carta);
  const cartas = mostrarVaza ? vaza.cartas : p.cartasDaMesa;

  const assento = (i) => criar('div', { classe: juntar('assento', `time-${timeDe(i) === meuTime ? 'nosso' : 'deles'}`, naVez(visao, p, i) && 'na-vez') }, ...deFrente(visao, p, i,
    criar('div', { classe: 'mao' }, ...p.cartas[i].map((carta, c) => criarCarta(carta, { lugar: `${i}-${c}`, ordem: c }))),
    nomeDe(p, i),
    fala(p, i) || criar('span', { classe: 'assento-acao', texto: total === 4 && p.eu !== -1 && timeDe(i) === meuTime ? 'Sua dupla' : '' })));

  const naMesa = (i) => {
    const venceu = mostrarVaza && vaza.vencedor === timeDe(i);
    // A carta sai da mão de quem jogou: a minha, pelo valor; a dos outros, é a última da mão.
    const de = cartas[i] && (i === p.eu && !p.maoDeFerro ? `minha-${cartas[i].valor}-${cartas[i].naipe}` : `${i === p.eu ? 'minha' : i}-${p.cartas[i].length}`);
    return criar('figure', { classe: juntar(`posicao-${(i - base + total) % total}`, venceu && 'venceu') },
      cartas[i] ? marcarManilha(criarCarta(cartas[i], { lugar: `mesa-${cartas[i].valor}-${cartas[i].naipe}`, ordem: 9, de }), cartas[i], p) : vaga(),
      criar('figcaption', { texto: i === p.eu ? 'Você' : p.participantes[i].nome }));
  };
  const vira = criar('figure', { classe: 'posicao-vira' }, marcarManilha(criarCarta(p.vira, { lugar: 'vira', ordem: 9 }), p.vira, p), criar('figcaption', { texto: 'Vira' }));

  const classeDaVaza = (vencedor) => (vencedor === undefined ? '' : vencedor === 'empate' ? 'empate' : vencedor === meuTime ? 'minha' : 'dele');

  return [
    crupie(),
    placar(p, `Mão vale ${p.valor}`),
    fileira(outros(p).reverse(), assento), // quem joga depois de mim fica à direita
    criar('div', { classe: `mesa-truco de-${total}` }, ...p.participantes.map((_, i) => naMesa(i)), vira),
    criar('div', { classe: 'vazas', role: 'img', 'aria-label': `${p.vazas.length} vazas jogadas` }, ...[0, 1, 2].map((i) => criar('i', { classe: classeDaVaza(p.vazas[i]?.vencedor) }))),
    p.eu !== -1 && criar('div', { classe: juntar('minhas', naVez(visao, p, p.eu) && 'na-vez') }, sinal(p, p.eu), fala(p, p.eu),
      criar('div', { classe: 'mao', id: 'minhas-cartas' }), encosto('Você', quemEsta(visao, p.eu), nomeDe(p, p.eu))),
  ].filter(Boolean);
}

function marcarManilha(elemento, carta, p) {
  if (carta?.valor === p.manilha) elemento.classList.add('eh-manilha');
  return elemento;
}

// ---------- Dominó ----------

let linhaNaTela = []; // as pedras desenhadas da última vez, para saber qual acabou de entrar

function palcoDoDomino(visao, p) {
  const meuTime = timeDe(Math.max(p.eu, 0));
  const total = p.participantes.length;
  const linha = p.linha.map((x) => x.pedra);
  const entrouUma = linhaNaTela.length > 0 ? linha.length === linhaNaTela.length + 1 : linha.length === 1;
  const nova = !entrouUma ? null : linha.length > 1 && String(linha[0]) !== String(linhaNaTela[0]) ? 0 : linha.length - 1;
  linhaNaTela = linha;
  if (nova !== null) tocar('pedra');

  const assento = (i) => criar('div', { classe: juntar('assento', `time-${timeDe(i) === meuTime ? 'nosso' : 'deles'}`, naVez(visao, p, i) && 'na-vez', p.fim?.quem === i && 'bateu') }, ...deFrente(visao, p, i,
    criar('div', { classe: juntar('mao', 'pedras-dele', p.maos[i].length > 9 && 'muitas') }, ...p.maos[i].map((pedra) => criarPedra(pedra))),
    nomeDe(p, i),
    fala(p, i) || criar('span', { classe: 'assento-acao', texto: total === 4 && p.eu !== -1 && timeDe(i) === meuTime ? 'Sua dupla' : '' })));

  const aviso = p.pontas.length === 0 ? 'Até 5 pontos' : `Pontas ${p.pontas[0]} e ${p.pontas[1]}${total === 2 ? ` · Monte ${p.monte}` : ''}`;
  return [
    placar(p, aviso),
    fileira(outros(p).reverse(), assento), // quem joga depois de mim fica à direita
    desenharLinha(p.linha, p.inicio, { limite: matchMedia('(max-width: 600px)').matches ? 7 : 13, nova }),
    p.eu !== -1 && criar('div', { classe: juntar('minhas', naVez(visao, p, p.eu) && 'na-vez', p.fim?.quem === p.eu && 'bateu') }, sinal(p, p.eu), fala(p, p.eu),
      criar('div', { id: 'minhas-cartas' }), encosto('Você', quemEsta(visao, p.eu), nomeDe(p, p.eu))),
  ].filter(Boolean);
}

let escolhida = null; // { jogada, indice } da pedra que serve nos dois lados, enquanto a pessoa escolhe um

/** No dominó, joga-se tocando na pedra. Se ela serve em duas pontas diferentes, a pessoa escolhe em qual. */
function desenharMinhasPedras(espaco, visao, jogar) {
  const p = visao.partida;
  const mao = p.maos[p.eu];
  if (escolhida?.jogada !== visao.jogada || !p.minhaVez) escolhida = null;
  const mandar = (indice, lado) => { escolhida = null; jogar({ tipo: 'pedra', indice, lado }); };
  const tocou = (indice, lados) => {
    if (lados.length < 2 || p.pontas[0] === p.pontas[1]) { mandar(indice, lados.at(-1)); return; }
    escolhida = escolhida?.indice === indice ? null : { jogada: visao.jogada, indice };
    desenharMinhasPedras(espaco, visao, jogar);
  };
  espaco.className = juntar('mao minhas-pedras', p.minhaVez && 'escolhendo');
  espaco.style.setProperty('--por-linha', Math.max(7, mao.length > 8 ? Math.ceil(mao.length / 2) : mao.length));
  espaco.replaceChildren(
    escolhida ? criar('div', { classe: 'escolher-ponta' }, ...['esquerda', 'direita'].map((lado, i) => criar('button', {
      classe: 'botao', type: 'button', texto: `Encostar no ${p.pontas[i]}`, onclick: () => mandar(escolhida.indice, lado),
    }))) : '',
    ...mao.map((pedra, indice) => {
      const lados = p.minhaVez ? p.lados[indice] : [];
      return criarPedra(pedra, {
        tag: 'button', type: 'button', classe: juntar(lados.length > 0 && 'serve', escolhida?.indice === indice && 'escolhida'),
        disabled: lados.length === 0, 'data-sempre-travado': lados.length === 0 ? 'sim' : null,
        onclick: () => tocou(indice, lados),
      });
    }));
}

// ---------- Bingo ----------

let bingoNaTela = null; // { visao, marcar, bola, premios } do último desenho

/** As cartelas ficam na tela a rodada inteira, e só o resto é refeito: assim nenhum toque se perde no meio de um desenho. */
function desenharBingo(palco, visao, p, marcar) {
  const bola = p.sairam.at(-1) ?? null;
  const premios = Number(Boolean(p.quina)) + Number(Boolean(p.bingo));
  const antes = bingoNaTela;
  bingoNaTela = { visao, marcar, bola, premios };
  const nova = !antes || antes.bola !== bola;
  if (antes && premios > antes.premios) tocar('gema');
  else if (antes && nova && bola) tocar('bola', { tom: 1 + (bola % 5) / 12 });

  const chave = JSON.stringify(p.minhas);
  let cartelas = achar('.cartelas', palco);
  if (!cartelas || cartelas.dataset.chave !== chave) {
    cartelas = criar('div', { classe: `cartelas de-${p.minhas.length}`, 'data-chave': chave, hidden: p.minhas.length === 0 },
      ...p.minhas.map((cartela, i) => criarCartelaNaTela(cartela, i, (numero, casa) => tocarNaCasa(i, numero, casa))));
    palco.replaceChildren(cartelas);
  }
  const acabou = visao.fase !== 'jogando';
  p.minhas.forEach((cartela, i) => {
    const minha = (premio) => premio?.ganhadores.find((g) => g.quem === p.eu && g.cartela === i)?.linha;
    atualizarCartela(cartelas.children[i], cartela, { marcados: p.marcas[i], linha: minha(p.bingo) ?? minha(p.quina) ?? null, esquecidos: acabou ? p.sairam : [], parada: acabou });
  });
  for (const parte of [...palco.children]) if (parte !== cartelas) parte.remove();
  cartelas.before(topoDoBingo(p, bola, nova));
  cartelas.after(quadroDoBingo(p), genteDoBingo(visao, p));
}

/** Número que já saiu ganha a marca. O que não saiu balança. */
function tocarNaCasa(cartela, numero, casa) {
  const { visao: { fase, partida: p }, marcar } = bingoNaTela;
  if (fase !== 'jogando' || p.marcas[cartela].includes(numero)) return;
  if (!p.sairam.includes(numero)) { negarCasa(casa); tocar('parou'); return; }
  tocar('pedra');
  marcar(cartela, numero);
}

function topoDoBingo(p, bola, nova) {
  const premio = (nome, parte, saiu) => criar('div', { classe: juntar('bingo-premio', saiu && 'saiu') },
    criar('span', { texto: nome }), criar('strong', { texto: fichas(p.bolo * parte) }), criar('small', { texto: saiu ? maiuscula(quemGanhou(p, saiu)) : 'em jogo' }));
  return criar('div', { classe: 'bingo-topo' },
    criar('div', { classe: 'bingo-bolas', role: 'img', 'aria-label': bola ? `Bola ${letraDaBola(bola)} ${bola}, a de número ${p.sairam.length}` : 'Nenhuma bola saiu ainda' },
      bola ? criarBola(bola, juntar('bola-da-vez', nova && 'caindo')) : criar('span', { classe: 'bola bola-da-vez bola-girando', texto: '?' }),
      criar('div', { classe: 'bolas-antes' }, ...p.sairam.slice(-6, -1).reverse().map((numero) => criarBola(numero)))),
    criar('div', { classe: 'bingo-premios' }, premio('Quina', PARTE_DA_QUINA, p.quina), premio('Bingo', 1 - PARTE_DA_QUINA, p.bingo)));
}

/** Todas as bolas que já saíram, para achar na cartela o que passou. */
const quadroDoBingo = (p) => criar('div', { classe: 'bingo-quadro', role: 'img', 'aria-label': `Já saíram: ${p.sairam.toSorted((a, b) => a - b).join(', ') || 'nenhuma'}` },
  ...[...LETRAS].flatMap((letra, l) => [criar('b', { classe: `bola-${letra}`, texto: letra }),
    ...Array.from({ length: 15 }, (_, i) => l * 15 + i + 1).map((numero) => criar('i', { classe: p.sairam.includes(numero) ? 'saiu' : '', texto: numero }))]));

function genteDoBingo(visao, p) {
  const gente = [...p.participantes.keys()].sort((a, b) => p.cartelas[a].faltam - p.cartelas[b].faltam);
  return criar('ul', { classe: 'bingo-gente', 'aria-label': 'Quem está jogando' }, ...gente.map((i) => {
    const { quantas, faltam } = p.cartelas[i];
    return criar('li', { classe: juntar(i === p.eu && 'eu', p.bingo?.ganhadores.some((g) => g.quem === i) && 'ganhou-bingo') },
      rostoDe(p.participantes[i].nome, quemEsta(visao, i)),
      criar('span', {}, criar('b', { texto: i === p.eu ? 'Você' : p.participantes[i].nome }),
        criar('small', { texto: `${quantas} ${quantas === 1 ? 'cartela' : 'cartelas'} · ${faltam === 0 ? 'bingo!' : faltam === 1 ? 'falta 1' : `faltam ${faltam}`}` })));
  }));
}

// ---------- Botões ----------

const botao = (texto, classe, aoClicar) => criar('button', { classe: `botao ${classe}`, type: 'button', texto, onclick: aoClicar });

/** No bingo, comprar as cartelas já avisa que a pessoa quer jogar. */
export const botoesDasCartelas = (preco, comprar) => Array.from({ length: MAXIMO_DE_CARTELAS }, (_, i) => i + 1).map((quantas) =>
  criar('button', { classe: `botao botao-cartela ${quantas > 1 ? 'botao-claro' : ''}`, type: 'button', onclick: () => comprar(quantas) },
    criar('b', { texto: `${quantas} ${quantas === 1 ? 'cartela' : 'cartelas'}` }), criar('small', { texto: preco === null ? '' : emFichas(preco * quantas) })));

/** jogar(acao) envia a jogada ao servidor, e comprar(quantas) pede as cartelas do bingo. */
export function desenharAcoes(espaco, visao, jogar, comprar) {
  const p = visao.partida;
  espaco.replaceChildren();
  if (visao.jogo === 'bingo') {
    if (!visao.pessoas.find((x) => x.eu).pronto && (visao.fase === 'espera' || p.eu === -1)) espaco.append(...botoesDasCartelas(visao.aposta, comprar));
    return;
  }
  if (!p?.minhaVez) return;
  espaco.append(...{ poker: acoesDoPoker, blackjack: acoesDoBlackjack, truco: acoesDoTruco, domino: () => [] }[visao.jogo](p, jogar));
}

function acoesDoPoker(p, jogar) {
  const { opcoes } = p;
  const botoes = [
    botao('Desistir', 'botao-tomate', () => jogar({ tipo: 'desistir' })),
    botao(opcoes.podePassar ? 'Passar' : `Pagar ${fichas(opcoes.valorParaPagar)}`, '', () => jogar({ tipo: opcoes.podePassar ? 'passar' : 'pagar' })),
  ];
  if (!opcoes.podeAumentar) return botoes;

  const { aumentoMinimo: minimo, aumentoMaximo: maximo } = opcoes;
  const saida = criar('output', { for: 'valor' });
  const barra = criar('input', { type: 'range', id: 'valor', min: minimo, max: maximo, value: minimo, oninput: () => mostrar() });
  const enviar = botao('', 'botao-claro botao-largo', () => jogar({ tipo: 'aumentar', valor: barra.valueAsNumber }));
  const mostrar = () => {
    const valor = barra.valueAsNumber;
    saida.textContent = fichas(valor);
    enviar.textContent = valor === maximo ? 'Apostar tudo' : `${p.maiorAposta === 0 ? 'Apostar' : 'Aumentar para'} ${fichas(valor)}`;
  };
  const atalho = (texto, valor) => criar('button', {
    classe: 'atalho', type: 'button', texto,
    onclick: () => { barra.value = Math.min(Math.max(Math.round(valor), minimo), maximo); mostrar(); },
  });
  mostrar();
  return [...botoes, criar('div', { classe: 'inteiro' },
    criar('label', { classe: 'linha-rotulo', for: 'valor' }, 'Aumentar para ', saida),
    barra,
    criar('div', { classe: 'aposta-atalhos' }, atalho('Mín.', minimo), atalho('½ pote', p.maiorAposta + p.pote / 2), atalho('Pote', p.maiorAposta + p.pote), atalho('Tudo', maximo)),
    enviar)];
}

function acoesDoBlackjack(p, jogar) {
  return [
    botao('Pedir', '', () => jogar({ tipo: 'pedir' })),
    botao('Parar', 'botao-tomate', () => jogar({ tipo: 'parar' })),
    p.podeDobrar && botao('Dobrar', 'botao-claro inteiro', () => jogar({ tipo: 'dobrar' })),
  ].filter(Boolean);
}

function acoesDoTruco(p, jogar) {
  const seguinte = p.seguinte && `Pedir ${NOME_DO_PEDIDO[p.seguinte].toLowerCase()}`;
  if (p.esperandoOnze !== null) {
    return [
      botao('Jogar valendo 3', '', () => jogar({ tipo: 'onze', joga: true })),
      botao('Correr', 'botao-claro', () => jogar({ tipo: 'onze', joga: false })),
    ];
  }
  if (p.pedido) {
    return [
      botao('Aceitar', '', () => jogar({ tipo: 'responder', resposta: 'aceitar' })),
      botao('Correr', 'botao-claro', () => jogar({ tipo: 'responder', resposta: 'correr' })),
      seguinte && botao(seguinte, 'botao-tomate inteiro', () => jogar({ tipo: 'responder', resposta: 'aumentar' })),
    ].filter(Boolean);
  }
  return p.podePedir ? [botao(seguinte, 'botao-tomate inteiro', () => jogar({ tipo: 'pedir' }))] : [];
}

/** No truco e no dominó, joga-se tocando na carta ou na pedra. */
export function desenharMinhasCartas(espaco, visao, jogar) {
  if (!espaco) return; // só existe no truco e no dominó, para quem está jogando
  if (visao.jogo === 'domino') {
    desenharMinhasPedras(espaco, visao, jogar);
    return;
  }
  const p = visao.partida;
  const possoJogar = p.minhaVez && !p.pedido && p.esperandoOnze === null;
  espaco.replaceChildren(...p.cartas[p.eu].map((carta, i) => marcarManilha(criarCarta(carta, {
    tag: 'button',
    type: 'button',
    lugar: carta ? `minha-${carta.valor}-${carta.naipe}` : `minha-${i}`,
    ordem: i,
    disabled: !possoJogar,
    'data-sempre-travado': possoJogar ? null : 'sim',
    onclick: () => jogar({ tipo: 'carta', indice: i }),
  }), carta, p)));
}

// ---------- Recado principal ----------

/** Texto do momento. Com "contar", a tela põe os segundos que faltam no fim. */
export function textoDaMesa(visao) {
  const p = visao.partida;
  if (visao.fase === 'espera') return textoDaEspera(visao, p);
  const nome = (i) => p.participantes[i].nome;

  if (visao.jogo === 'bingo') return textoDoBingo(p);
  if (visao.jogo === 'domino') {
    if (p.fim) return { texto: textoDoFimDaRodada(p, nome) };
    if (p.semPedra && p.vez === p.eu) return { texto: p.monte > 0 ? 'Nenhuma pedra sua serve. Comprando do monte…' : 'Nenhuma pedra sua serve. Você passa a vez.' };
    if (p.minhaVez && p.linha.length === 0) return { texto: 'Você abre a rodada. Toque na pedra acesa.', contar: true };
  }
  if (visao.jogo === 'truco') {
    if (p.fim) return { texto: textoDoFimDaMao(p, nome) };
    if (p.esperandoOnze !== null) return { texto: p.minhaVez ? 'Vocês têm 11 pontos. Vão jogar esta mão?' : 'O time com 11 pontos está decidindo se joga.', contar: true };
    if (p.pedido) {
      const pedido = NOME_DO_PEDIDO[p.pedido.valor].toLowerCase();
      return { texto: p.minhaVez ? `Pediram ${pedido}. E aí?` : `Pediram ${pedido}. Esperando a resposta.`, contar: true };
    }
    if (p.minhaVez && p.maoDeFerro) return { texto: 'Mão de ferro: escolha uma carta no escuro.', contar: true };
  }
  return { texto: p.minhaVez ? 'Sua vez de jogar.' : `Vez de ${nome(p.vez)}.`, contar: !p.participantes[p.vez].robo };
}

function textoDaEspera(visao, p) {
  const eu = visao.pessoas.find((x) => x.eu);
  const contar = visao.prazo !== null;
  const lucro = p && p.eu !== -1 ? p.participantes[p.eu].lucro : null;
  if (visao.jogo === 'poker' && p?.potes && lucro !== null && lucro !== undefined) {
    const jogadores = p.jogadores.map((jogador, i) => ({ total: jogador.total, nome: i === p.eu ? 'Você' : p.participantes[i].nome }));
    const maos = Object.fromEntries(p.jogadores.flatMap((_, i) => (maoDe(p, i) ? [[i, maoDe(p, i)]] : [])));
    const { texto, classe } = contarResultado({ jogadores, resultado: { ganhos: p.ganhos, potes: p.potes, maos } }, p.eu, fichas);
    return { texto: `${texto}${contar ? ' Próxima em' : ''}`, classe, contar };
  }
  if (lucro !== null && lucro !== undefined) {
    const resultado = lucro > 0 ? `Você ganhou ${emFichas(lucro)}.` : lucro < 0 ? `Você perdeu ${emFichas(-lucro)}.` : 'Você não ganhou nem perdeu fichas.';
    const seguinte = contar ? ' Próxima em' : '';
    const quem = visao.jogo === 'bingo' ? `${textoDoFimDoBingo(p)} ` : '';
    return { texto: `${quem}${resultado}${seguinte}`, classe: lucro > 0 ? 'ganhou' : lucro < 0 ? 'perdeu' : '', contar };
  }
  if (contar) return { texto: 'Começa em', contar };
  if (!eu.pronto) return { texto: visao.pessoas.length === 1 ? 'Chame os amigos pelo código e avise quando quiser jogar.' : 'Avise quando quiser jogar.' };
  return { texto: 'Falta gente para começar. Chame os amigos pelo código.' };
}

const juntarNomes = new Intl.ListFormat('pt-BR');
const quemGanhou = (p, { ganhadores }) => juntarNomes.format([...new Set(ganhadores.map((g) => g.quem))].map((i) => (i === p.eu ? 'você' : p.participantes[i].nome)));
const maiuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);
/** "premio" é 'quina' ou 'bingo'. */
function quemFez(p, premio) {
  const quem = quemGanhou(p, p[premio]);
  return quem === 'você' ? `Você fez ${premio}!` : `${maiuscula(premio)} de ${quem}!`;
}

function textoDoFimDoBingo(p) {
  const quem = p.bingo ? quemFez(p, 'bingo') : 'Ninguém encheu a cartela, e o dinheiro do bingo voltou.';
  const bronha = { bingo: 'Você comeu bronha: o bingo era seu, e faltou marcar.', quina: 'Você comeu bronha: a quina era sua, e faltou marcar.' }[p.bronha];
  return bronha ? `${quem} ${bronha}` : quem;
}

function textoDoBingo(p) {
  if (p.sairam.length === 0) return { texto: 'A primeira bola já vem. Toque nos números que saírem.' };
  const bola = p.sairam.at(-1);
  const canto = `${letraDaBola(bola)} ${bola}`;
  if (p.bingo) return { texto: `${quemFez(p, 'bingo')} Conferindo as cartelas…`, classe: p.bingo.ganhadores.some((g) => g.quem === p.eu) ? 'ganhou' : '' };
  if (p.quina?.bola === bola) return { texto: `${canto}! ${quemFez(p, 'quina')}`, classe: p.quina.ganhadores.some((g) => g.quem === p.eu) ? 'ganhou' : '' };
  if (p.sairam.length === TOTAL) return { texto: `${canto}, a última bola. Confira o que você não marcou!` };
  return { texto: APELIDOS[bola] ? `${canto}: ${APELIDOS[bola]}!` : `${canto}!` };
}

function textoDoFimDaRodada(p, nome) {
  const { vencedor, pontos, tipo, quem, somas } = p.fim;
  const duplas = p.participantes.length === 4;
  if (vencedor === null) return `Jogo fechado, com ${somas[0]} pontos na mão para cada lado. Ninguém marcou.`;
  const nosso = p.eu !== -1 && timeDe(p.eu) === vencedor;
  const marcou = nosso ? (duplas ? 'Vocês marcaram' : 'Você marcou') : duplas ? 'Eles marcaram' : `${nome(vencedor)} marcou`;
  const ponto = `${pontos} ${pontos === 1 ? 'ponto' : 'pontos'}`;
  if (tipo === 'fechado') return `Jogo fechado: ${somas[vencedor]} a ${somas[1 - vencedor]} na mão. ${p.eu === -1 && duplas ? `A dupla de ${nome(vencedor)} marcou` : marcou} ${ponto}.`;
  const batida = `${BATIDAS[tipo].nome} ${quem === p.eu ? 'sua' : `de ${nome(quem)}`}.`;
  return p.eu === -1 ? `${batida} Vale ${ponto}.` : `${batida} ${marcou} ${ponto}.`;
}

function textoDoFimDaMao(p, nome) {
  const { vencedor, pontos, motivo } = p.fim;
  if (vencedor === null) return 'Tudo empatado. Ninguém marcou ponto.';
  const ponto = `${pontos} ${pontos === 1 ? 'ponto' : 'pontos'}`;
  const quem = p.participantes.length === 4 ? `A dupla de ${nome(vencedor)}` : nome(vencedor);
  const nosso = p.eu !== -1 && timeDe(p.eu) === vencedor;
  if (motivo === 'correu') return nosso ? `Eles correram. Vocês marcaram ${ponto}.` : `${quem} marcou ${ponto}: o outro lado correu.`;
  return nosso ? `A mão é de vocês: ${ponto}.` : `${quem} levou a mão: ${ponto}.`;
}
