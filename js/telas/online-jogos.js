// Desenho das mesas online: Poker, Blackjack e Truco.
// "visao" vem do servidor já sem as cartas que esta pessoa não pode ver.
import { cadeira, encosto, sinalDaVez } from '../cadeiras.js';
import { chegou, crupie, recolher } from '../crupie.js';
import { criarCarta } from '../desenhos.js';
import { acender, botaoDasMaos, placaDaMao, semMao } from '../mao-poker.js';
import { somarMao } from '../regras/blackjack.js';
import { avaliarMao } from '../regras/poker-maos.js';
import { contarResultado, maoAtual } from '../regras/poker-texto.js';
import { NOME_DO_PEDIDO, timeDe } from '../regras/truco.js';
import { criar, emFichas, fichas } from '../util.js';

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
  return [jogo, texto(p.vira)].join(' ');
}

export function desenharPalco(palco, visao) {
  const classes = `palco palco-online palco-${visao.jogo}`;
  if (!visao.partida) {
    palco.className = 'palco palco-online palco-poker palco-vazio'; // sala de espera: a mesa oval serve para os três jogos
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
  palco.replaceChildren(...{ poker: palcoDoPoker, blackjack: palcoDoBlackjack, truco: palcoDoTruco }[visao.jogo](visao, p));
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
    cadeira(pessoa?.nome, { lugar, eu: pessoa?.eu, visual: rostos[lugar] }),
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

// ---------- Truco ----------

function palcoDoTruco(visao, p) {
  const base = Math.max(p.eu, 0);
  const meuTime = timeDe(base);
  const total = p.participantes.length;
  const vaza = p.vazas.at(-1);
  // Entre uma vaza e outra, mostra as cartas da que acabou de fechar.
  const mostrarVaza = vaza && p.cartasDaMesa.every((carta) => !carta);
  const cartas = mostrarVaza ? vaza.cartas : p.cartasDaMesa;

  const fala = (i) => p.fala?.quem === i && criar('span', { classe: 'fala', role: 'status', texto: p.fala.texto });
  const assento = (i) => criar('div', { classe: juntar('assento', `time-${timeDe(i) === meuTime ? 'nosso' : 'deles'}`, naVez(visao, p, i) && 'na-vez') }, ...deFrente(visao, p, i,
    criar('div', { classe: 'mao' }, ...p.cartas[i].map((carta, c) => criarCarta(carta, { lugar: `${i}-${c}`, ordem: c }))),
    nomeDe(p, i),
    fala(i) || criar('span', { classe: 'assento-acao', texto: total === 4 && p.eu !== -1 && timeDe(i) === meuTime ? 'Sua dupla' : '' })));

  const naMesa = (i) => {
    const venceu = mostrarVaza && vaza.vencedor === timeDe(i);
    // A carta sai da mão de quem jogou: a minha, pelo valor; a dos outros, é a última da mão.
    const de = cartas[i] && (i === p.eu && !p.maoDeFerro ? `minha-${cartas[i].valor}-${cartas[i].naipe}` : `${i === p.eu ? 'minha' : i}-${p.cartas[i].length}`);
    return criar('figure', { classe: juntar(`posicao-${(i - base + total) % total}`, venceu && 'venceu') },
      cartas[i] ? marcarManilha(criarCarta(cartas[i], { lugar: `mesa-${cartas[i].valor}-${cartas[i].naipe}`, ordem: 9, de }), cartas[i], p) : vaga(),
      criar('figcaption', { texto: i === p.eu ? 'Você' : p.participantes[i].nome }));
  };
  const vira = criar('figure', { classe: 'posicao-vira' }, marcarManilha(criarCarta(p.vira, { lugar: 'vira', ordem: 9 }), p.vira, p), criar('figcaption', { texto: 'Vira' }));

  const pontos = (time, nome) => criar('div', {}, criar('span', { texto: nome }), criar('strong', { texto: p.placar[time] }));
  const nomeDoTime = (time) => {
    if (p.eu !== -1) return time === meuTime ? (total === 4 ? 'Nós' : 'Você') : total === 4 ? 'Eles' : p.participantes[1 - base].nome;
    return p.participantes.filter((_, i) => timeDe(i) === time).map((x) => x.nome).join(' e ');
  };
  const classeDaVaza = (vencedor) => (vencedor === undefined ? '' : vencedor === 'empate' ? 'empate' : vencedor === meuTime ? 'minha' : 'dele');

  return [
    crupie(),
    criar('div', { classe: 'placar' }, pontos(meuTime, nomeDoTime(meuTime)), criar('div', { classe: 'vale', texto: `Mão vale ${p.valor}` }), pontos(1 - meuTime, nomeDoTime(1 - meuTime))),
    fileira(outros(p).reverse(), assento), // quem joga depois de mim fica à direita
    criar('div', { classe: `mesa-truco de-${total}` }, ...p.participantes.map((_, i) => naMesa(i)), vira),
    criar('div', { classe: 'vazas', role: 'img', 'aria-label': `${p.vazas.length} vazas jogadas` }, ...[0, 1, 2].map((i) => criar('i', { classe: classeDaVaza(p.vazas[i]?.vencedor) }))),
    p.eu !== -1 && criar('div', { classe: juntar('minhas', naVez(visao, p, p.eu) && 'na-vez') }, sinal(p, p.eu), fala(p.eu),
      criar('div', { classe: 'mao', id: 'minhas-cartas' }), encosto('Você', { eu: true }, nomeDe(p, p.eu))),
  ].filter(Boolean);
}

function marcarManilha(elemento, carta, p) {
  if (carta?.valor === p.manilha) elemento.classList.add('eh-manilha');
  return elemento;
}

// ---------- Botões ----------

const botao = (texto, classe, aoClicar) => criar('button', { classe: `botao ${classe}`, type: 'button', texto, onclick: aoClicar });

/** jogar(acao) envia a jogada ao servidor. */
export function desenharAcoes(espaco, visao, jogar) {
  const p = visao.partida;
  espaco.replaceChildren();
  if (!p?.minhaVez) return;
  espaco.append(...{ poker: acoesDoPoker, blackjack: acoesDoBlackjack, truco: acoesDoTruco }[visao.jogo](p, jogar));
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

/** No truco, joga-se tocando na carta. */
export function desenharMinhasCartas(espaco, visao, jogar) {
  if (!espaco) return; // só existe no truco, para quem está jogando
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
    return { texto: `${resultado}${seguinte}`, classe: lucro > 0 ? 'ganhou' : lucro < 0 ? 'perdeu' : '', contar };
  }
  if (contar) return { texto: 'Começa em', contar };
  if (!eu.pronto) return { texto: visao.pessoas.length === 1 ? 'Chame os amigos pelo código e avise quando quiser jogar.' : 'Avise quando quiser jogar.' };
  return { texto: 'Falta gente para começar. Chame os amigos pelo código.' };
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
