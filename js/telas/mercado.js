// Aba de ações do banco: a lista de empresas, o gráfico e as três coisas que dá para fazer (comprar, vender e palpitar).
// O preço muda a cada minuto. Por isso as linhas não são refeitas: só os números mudam, e o campo onde a pessoa digita continua no lugar.
import { negociar, palpitar } from '../banco.js';
import { arredondar } from '../regras/carteira.js';
import { DIVIDENDOS_ATE, PALPITE_PAGA, custoDaCompra, dividendosPorEmpresa, lucroDaPosicao, pontosDoGrafico, valorDaVenda, variacao } from '../regras/economia.js';
import { criarSVG } from '../tracos.js';
import { achar, criar, emContos, fichas } from '../util.js';

const VALORES_DO_PALPITE = [5, 20, 100, 500];
const LIMITE_DE_ACOES = 100000;
const PERIODOS = { hora: { nome: '1 hora', minutos: 1 }, serie: { nome: '24 horas', minutos: 15 } }; // minutos entre dois pontos do gráfico
const formatoPreco = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emAcoes = (quantas) => `${fichas(quantas)} ${quantas === 1 ? 'ação' : 'ações'}`;

const linhas = new Map(); // id da empresa: { caixa, mostrar }
let banco = null;
let pedidos = null; // { ocupado, enviar } da tela do banco
let aberta = null; // empresa com os detalhes à mostra
let detalhes = null; // { caixa, mostrar } da empresa aberta
let periodo = 'hora';
let valorDoPalpite = VALORES_DO_PALPITE[0];

const acharAcao = (id) => banco.acoes.find((acao) => acao.id === id);

export function desenharMercado(novo, novosPedidos) {
  banco = novo;
  pedidos = novosPedidos;
  if (linhas.size === 0) {
    for (const { id } of banco.acoes) linhas.set(id, criarLinha(id));
    achar('#empresas').replaceChildren(...[...linhas.values()].map(({ caixa }) => caixa));
  }
  for (const [id, linha] of linhas) linha.mostrar(acharAcao(id));
  desenharDividendos();
  detalhes?.mostrar(acharAcao(aberta));
}

/** Quanto as ações da pessoa vão pagar na próxima hora cheia: todas juntas e cada uma. */
function desenharDividendos() {
  const { dividendos, dividendosEm } = banco;
  const { lista, naBolsa, passou } = dividendosPorEmpresa(banco.acoes, dividendos);
  if (lista.length === 0) {
    achar('#dividendos').replaceChildren(criar('p', { texto: 'Compre ações para receber dividendos a cada hora cheia. Na lista abaixo está quanto cada empresa paga.' }));
    return;
  }
  achar('#dividendos').replaceChildren(
    criar('div', { classe: 'dividendos-total' },
      criar('span', { texto: lista.length === 1 ? 'Suas ações pagam' : 'Todas juntas pagam' }),
      criar('strong', { classe: 'ganhou', texto: `+${emContos(dividendos)}` }),
      criar('small', {}, 'por hora. Cai na mão em ', criar('b', { 'data-fim': dividendosEm, texto: '…' }))),
    criar('ul', {}, ...lista.map(({ id, nome, quantidade, dividendo, paga }) => criar('li', {},
      criar('b', { classe: 'sigla', texto: id }),
      criar('span', {}, criar('strong', { texto: nome }), criar('small', { texto: `${emAcoes(quantidade)}, ${formatoPreco.format(dividendo)} cada` })),
      criar('strong', { classe: 'ganhou', texto: `+${formatoPreco.format(paga)}` })))),
    ...(passou ? [criar('p', { classe: 'dividendos-limite', texto: `Você tem ${emContos(naBolsa)} em ações, e só os primeiros ${fichas(DIVIDENDOS_ATE)} pagam. Por isso cada empresa paga só uma parte.` })] : []));
}

export function desenharPalpites({ palpites }) {
  achar('#palpites-area').hidden = palpites.length === 0;
  const situacao = ({ valor, final, retorno, fechaEm }) => {
    if (retorno === null) return criar('strong', {}, 'Fecha em ', criar('span', { 'data-fim': fechaEm, texto: '…' }));
    if (retorno === valor) return criar('strong', { texto: `Empatou em ${formatoPreco.format(final)}, voltou ${emContos(valor)}` });
    return retorno > 0 ? criar('strong', { classe: 'ganhou', texto: `Acertou, +${fichas(arredondar(retorno - valor))}` })
      : criar('strong', { classe: 'perdeu', texto: `Errou, −${fichas(valor)}` });
  };
  achar('#palpites').replaceChildren(...palpites.map((palpite) => criar('li', {},
    criar('span', { texto: `${palpite.acao} ${palpite.direcao === 'sobe' ? '▲ sobe' : '▼ desce'}` }, criar('small', { texto: `${emContos(palpite.valor)}, saindo de ${formatoPreco.format(palpite.antes)}` })),
    situacao(palpite))));
}

// ---------- Linha de cada empresa ----------

const caminho = (pontos) => pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

function mudanca(serie) {
  const quanto = variacao(serie);
  const [classe, seta] = quanto > 0 ? ['ganhou', '▲'] : quanto < 0 ? ['perdeu', '▼'] : ['', '='];
  return criar('span', { classe: `mudanca ${classe}`, texto: `${seta} ${formatoPreco.format(Math.abs(quanto))}%` });
}

function criarLinha(id) {
  const botao = criar('button', { classe: 'acao-linha', type: 'button', 'aria-expanded': 'false', 'data-acao': id, onclick: () => abrir(aberta === id ? null : id) });
  const caixa = criar('li', {}, botao);
  let precoAntes = null;
  const mostrar = (acao) => {
    const { preco, quantidade, hora } = acao;
    const lucro = lucroDaPosicao(acao);
    // O preço pisca em verde quando sobe e em vermelho quando desce.
    const pisca = precoAntes === null || precoAntes === preco ? '' : preco > precoAntes ? 'subiu' : 'desceu';
    if (precoAntes === preco && botao.dataset.quantidade === String(quantidade)) return;
    precoAntes = preco;
    botao.dataset.quantidade = quantidade;
    botao.replaceChildren(
      criar('b', { classe: 'sigla', texto: id }),
      criar('span', { classe: 'acao-nome' }, criar('strong', { texto: acao.nome }),
        quantidade > 0 && criar('small', {}, `${emAcoes(quantidade)} `, criar('b', { classe: lucro >= 0 ? 'ganhou' : 'perdeu', texto: `${lucro >= 0 ? '+' : '−'}${fichas(Math.abs(lucro))}` })),
        criar('small', { texto: `Paga ${formatoPreco.format(acao.dividendo)} por ação` })),
      criar('span', { classe: 'risco', html: criarSVG('0 -2 100 34', `<path d="${caminho(pontosDoGrafico(hora, 100, 30))}"/>`) }),
      criar('span', { classe: 'acao-preco' }, criar('strong', { classe: pisca, texto: formatoPreco.format(preco) }), mudanca(hora)));
  };
  return { caixa, botao, mostrar };
}

function abrir(id) {
  if (aberta) {
    linhas.get(aberta).caixa.classList.remove('aberta');
    linhas.get(aberta).botao.setAttribute('aria-expanded', 'false');
    detalhes.caixa.remove();
    detalhes = null;
  }
  aberta = id;
  if (!id) return;
  const { caixa, botao } = linhas.get(id);
  detalhes = criarDetalhes(id);
  caixa.classList.add('aberta');
  botao.setAttribute('aria-expanded', 'true');
  caixa.append(detalhes.caixa);
  detalhes.mostrar(acharAcao(id));
  if (caixa.getBoundingClientRect().top < 140) caixa.scrollIntoView(); // fechar a de cima puxou esta para fora da tela
}

// ---------- Detalhes ----------

/** Botões em que só um fica marcado. */
function escolha(rotulo, opcoes, atual, mudar) {
  const caixa = criar('div', { classe: 'lados', role: 'group', 'aria-label': rotulo }, ...Object.entries(opcoes).map(([id, nome]) => criar('button', {
    type: 'button', texto: nome, 'data-opcao': id, 'aria-pressed': String(id === atual),
    onclick: () => {
      for (const botao of caixa.children) botao.setAttribute('aria-pressed', String(botao.dataset.opcao === id));
      mudar(id);
    },
  })));
  return caixa;
}

function criarDetalhes(id) {
  const quadro = criar('div', { classe: 'quadro' });
  const paga = criar('p', { classe: 'paga' });
  const area = criar('div', { classe: 'area-do-modo' });
  const modos = { comprar: () => ordem(id, true), vender: () => ordem(id, false), palpite: () => palpite(id) };
  let modo = null;
  let serieNaTela = null;
  const trocarModo = (nome) => {
    modo = modos[nome]();
    area.replaceChildren(modo.caixa);
    modo.mostrar(acharAcao(id));
  };
  const mostrarPaga = ({ dividendo, taxa, quantidade }) => {
    paga.replaceChildren('Dividendo: ', criar('strong', { texto: `${emContos(dividendo)} por ação` }), ` a cada hora (${fichas(taxa)}% do preço).`,
      quantidade ? ` ${quantidade === 1 ? 'A sua ação paga' : `As suas ${emAcoes(quantidade)} pagam`} ${emContos(dividendosPorEmpresa(banco.acoes, banco.dividendos).lista.find((acao) => acao.id === id).paga)}.` : '');
  };
  const mostrarGrafico = (acao) => {
    const chave = periodo + acao[periodo].join();
    if (chave === serieNaTela) return;
    serieNaTela = chave;
    quadro.replaceChildren(grafico(acao));
  };
  const caixa = criar('div', { classe: 'acao-detalhes' },
    criar('div', { classe: 'lado-do-grafico' },
      escolha('Período do gráfico', { hora: PERIODOS.hora.nome, serie: PERIODOS.serie.nome }, periodo, (novo) => { periodo = novo; mostrarGrafico(acharAcao(id)); }), quadro, paga),
    criar('div', { classe: 'lado-da-ordem' }, escolha('O que fazer', { comprar: 'Comprar', vender: 'Vender', palpite: 'Palpite' }, 'comprar', trocarModo), area));
  trocarModo('comprar');
  return { caixa, mostrar: (acao) => { mostrarPaga(acao); mostrarGrafico(acao); modo.mostrar(acao); } };
}

/** Comprar ou vender: a quantidade, quanto dá e um botão só. */
function ordem(id, comprando) {
  const campo = criar('input', { classe: 'campo', id: 'quantidade', type: 'number', inputmode: 'numeric', min: 1, step: 1, value: 1 });
  const conta = criar('p', { classe: 'previa', role: 'status' });
  const botao = criar('button', { classe: `botao botao-largo ${comprando ? 'botao-menta' : 'botao-tomate'}`, type: 'submit' });
  const limite = ({ preco, quantidade }) => (comprando ? Math.min(Math.floor(banco.dinheiro / preco), LIMITE_DE_ACOES - quantidade) : quantidade);
  const mostrar = (acao) => {
    const quantas = campo.valueAsNumber;
    const maximo = limite(acao);
    const valida = Number.isInteger(quantas) && quantas > 0;
    botao.disabled = pedidos.ocupado || !valida || quantas > maximo;
    botao.textContent = `${comprando ? 'Comprar' : 'Vender'} ${valida ? emAcoes(quantas) : ''}`;
    if (maximo === 0) {
      conta.textContent = comprando ? `Uma ação custa ${emContos(acao.preco)}, e você tem ${emContos(banco.dinheiro)} na mão.` : 'Você ainda não tem ações desta empresa.';
    } else if (!valida) {
      conta.textContent = `Você pode ${comprando ? 'comprar' : 'vender'} até ${fichas(maximo)}.`;
    } else if (quantas > maximo) {
      conta.textContent = comprando ? `Com ${emContos(banco.dinheiro)} na mão, dá para comprar até ${fichas(maximo)}.` : `Você só tem ${fichas(maximo)}.`;
    } else if (comprando) {
      const custo = custoDaCompra(acao.preco, quantas);
      // Acima do limite a conta é outra, e quem mostra é o total no alto da aba.
      const naBolsa = banco.acoes.reduce((soma, { preco, quantidade }) => soma + preco * quantidade, custo);
      conta.textContent = `Custa ${emContos(custo)}. Vão sobrar ${emContos(arredondar(banco.dinheiro - custo))} na mão.${naBolsa > DIVIDENDOS_ATE ? '' : ` Dividendos: ${emContos(arredondar(acao.dividendo * quantas))} por hora.`}`;
    } else {
      const lucro = lucroDaPosicao(acao, quantas);
      conta.replaceChildren(`Você recebe ${emContos(valorDaVenda(acao.preco, quantas))}: `,
        criar('strong', { classe: lucro >= 0 ? 'ganhou' : 'perdeu', texto: `${lucro >= 0 ? 'lucro' : 'prejuízo'} de ${fichas(Math.abs(lucro))}.` }));
    }
  };
  const mudar = (parte) => () => { campo.value = Math.max(1, Math.floor(limite(acharAcao(id)) * parte)); mostrar(acharAcao(id)); };
  campo.addEventListener('input', () => mostrar(acharAcao(id)));
  const caixa = criar('form', { classe: 'ordem', onsubmit: (evento) => {
    evento.preventDefault();
    const quantas = campo.valueAsNumber;
    pedidos.enviar(() => negociar(id, comprando ? quantas : -quantas), `Você ${comprando ? 'comprou' : 'vendeu'} ${emAcoes(quantas)} de ${acharAcao(id).nome.replace(/\.$/, '')}.`);
  } },
  criar('label', { for: 'quantidade', texto: 'Quantas ações' }), campo,
  criar('div', { classe: 'atalhos' },
    criar('button', { classe: 'atalho', type: 'button', texto: 'Metade', onclick: mudar(0.5) }),
    criar('button', { classe: 'atalho', type: 'button', texto: comprando ? 'Máximo' : 'Todas', onclick: mudar(1) })),
  conta, botao);
  return { caixa, mostrar };
}

/** Palpite: aposta rápida em sobe ou desce. */
function palpite(id) {
  const aviso = criar('p', { classe: 'previa', role: 'status' });
  const botao = (direcao, texto, classe) => criar('button', { classe: `botao ${classe}`, type: 'button', texto,
    onclick: () => pedidos.enviar(() => palpitar(id, direcao, valorDoPalpite), `Palpite feito: ${id} ${direcao}. O resultado sai em até 2 minutos.`) });
  const direcoes = [botao('sobe', '▲ Sobe', 'botao-menta'), botao('desce', '▼ Desce', 'botao-tomate')];
  const mostrar = () => {
    const falta = banco.dinheiro < valorDoPalpite;
    for (const direcao of direcoes) direcao.disabled = pedidos.ocupado || falta;
    aviso.textContent = falta ? `Você tem ${emContos(banco.dinheiro)} na mão. Faltam contos para este palpite.` : `Se acertar, você recebe ${emContos(arredondar(valorDoPalpite * PALPITE_PAGA))}. Se errar, perde ${fichas(valorDoPalpite)}.`;
  };
  const valores = Object.fromEntries(VALORES_DO_PALPITE.map((valor) => [valor, fichas(valor)]));
  const caixa = criar('div', { classe: 'ordem' },
    criar('p', { texto: 'O preço vai estar maior ou menor daqui a 2 minutos?' }),
    criar('span', { classe: 'rotulo', texto: 'Quantos contos' }),
    escolha('Valor do palpite em contos', valores, String(valorDoPalpite), (valor) => { valorDoPalpite = Number(valor); mostrar(); }),
    aviso, criar('div', { classe: 'dois' }, ...direcoes));
  return { caixa, mostrar };
}

// ---------- Gráfico ----------

/** Quanto tempo faz, em minutos ou horas. */
function haQuanto(minutos) {
  if (minutos === 0) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  return `há ${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60}` : ''}`;
}

/** Gráfico do período escolhido. Ao passar o dedo ou o mouse, mostra o preço daquele momento. */
function grafico(acao) {
  const serie = acao[periodo];
  const { nome, minutos } = PERIODOS[periodo];
  const [L, A] = [600, 160];
  const pontos = pontosDoGrafico(serie, L, A);
  const [maior, menor] = [Math.max(...serie), Math.min(...serie)];
  const dica = criar('output', { classe: 'dica', hidden: true });
  const quadro = criar('div', { classe: 'grafico', role: 'img', 'aria-label': `${acao.nome} em ${nome}: começou em ${formatoPreco.format(serie[0])}, agora está em ${formatoPreco.format(acao.preco)}. Mínimo ${formatoPreco.format(menor)}, máximo ${formatoPreco.format(maior)}.`,
    html: `<svg viewBox="0 0 ${L} ${A}" preserveAspectRatio="none" aria-hidden="true">
      <path class="grade" d="M0 0H${L}M0 ${A / 2}H${L}M0 ${A}H${L}"/><path class="area" d="${caminho(pontos)}V${A}H0Z"/><path class="linha" d="${caminho(pontos)}"/></svg><i class="mira" hidden></i>` },
  criar('span', { classe: 'maximo', texto: formatoPreco.format(maior) }), criar('span', { classe: 'minimo', texto: formatoPreco.format(menor) }), dica);
  const mira = achar('.mira', quadro);
  quadro.addEventListener('pointermove', (evento) => {
    const caixa = quadro.getBoundingClientRect();
    const i = Math.round(Math.min(Math.max((evento.clientX - caixa.left) / caixa.width, 0), 1) * (serie.length - 1));
    const [x, y] = pontos[i];
    mira.hidden = dica.hidden = false;
    mira.style.cssText = `left: ${(x / L) * 100}%; --y: ${(y / A) * 100}%`;
    dica.style.left = `clamp(56px, ${(x / L) * 100}%, 100% - 56px)`;
    dica.textContent = `${formatoPreco.format(serie[i])} · ${haQuanto((serie.length - 1 - i) * minutos)}`;
  });
  quadro.addEventListener('pointerleave', () => { mira.hidden = dica.hidden = true; });
  return criar('figure', {}, quadro, criar('figcaption', {}, criar('span', { texto: haQuanto((serie.length - 1) * minutos) }), criar('span', { texto: 'agora' })));
}
