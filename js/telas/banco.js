// Tela do banco: câmbio, cofre e mercado. Quem faz as contas de verdade é o banco de dados (supabase/economia.sql).
// Aqui a pessoa vê quanto vai dar antes de confirmar, com as contas de js/regras/economia.js.
import { abrirBanco, guardarNoCofre, negociar, palpitar, trocarFichas } from '../banco.js';
import { MACO_DE_CONTOS } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import {
  FICHAS_POR_CONTO, PALPITE_PAGA, contosParaTrocar, custoDaCompra, fichasParaTrocar, lucroDaPosicao, pontosDoGrafico, valorDaVenda, variacao,
} from '../regras/economia.js';
import { arredondar } from '../regras/carteira.js';
import { criarSVG } from '../tracos.js';
import { achar, avisar, comSinal, contarAte, criar, emContos, emFichas, fichas } from '../util.js';

const VALORES_DO_PALPITE = [5, 20, 100, 500];
const formatoHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const formatoPreco = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

let banco = null;
let proximoPreco = 0; // quando os preços mudam, no relógio deste aparelho
let ocupado = false;
let ida = true; // câmbio: true troca fichas por contos
let aberta = null; // ação com os detalhes à mostra
let quantidade = 1;
let valorDoPalpite = VALORES_DO_PALPITE[0];

// ---------- Conta e balcões ----------

function desenhar() {
  const emAcoes = banco.acoes.reduce((soma, acao) => soma + valorDaVenda(acao.preco, acao.quantidade), 0);
  contarAte(achar('#total'), arredondar(banco.dinheiro + banco.guardado + emAcoes));
  achar('#na-mao').textContent = fichas(banco.dinheiro);
  achar('#no-cofre').textContent = fichas(banco.guardado);
  achar('#em-acoes').textContent = fichas(arredondar(emAcoes));
  achar('#rende').textContent = emContos(banco.rende);
  desenharCambio();
  achar('#acoes').replaceChildren(...banco.acoes.map(linhaDaAcao));
  desenharPalpites();
  achar('#extrato').replaceChildren(...(banco.extrato.length ? banco.extrato.map(({ texto, valor, data }) => criar('li', {},
    criar('span', { texto }, criar('small', { texto: formatoHora.format(new Date(data)) })),
    criar('strong', { classe: valor > 0 ? 'ganhou' : 'perdeu', texto: comSinal(valor) }))) : [criar('li', { classe: 'vazio', texto: 'Nada por aqui ainda. Comece trocando fichas por contos.' })]));
}

function desenharCambio() {
  const limite = ida ? fichasParaTrocar(banco.saldo) : contosParaTrocar(banco.dinheiro);
  const valor = Number(achar('#cambio-valor').value);
  for (const botao of document.querySelectorAll('[data-lado]')) botao.setAttribute('aria-pressed', String((botao.dataset.lado === 'ida') === ida));
  achar('#cambio-rotulo').textContent = ida ? 'Quantas fichas' : 'Quantos contos';
  achar('#cambio-valor').step = ida ? FICHAS_POR_CONTO : 1;
  achar('#cambio-valor').max = limite;
  achar('#cambio-ir').disabled = ocupado || limite === 0;
  achar('#cambio-tudo').disabled = limite === 0;
  if (limite === 0) achar('#cambio-conta').textContent = ida ? `Você tem ${emFichas(banco.saldo)}. Passe de 1.000 para poder trocar.` : 'Você não tem contos inteiros na mão.';
  else if (valor > 0) achar('#cambio-conta').textContent = ida ? `Você recebe ${emContos(valor / FICHAS_POR_CONTO)}.` : `Você recebe ${emFichas(valor * FICHAS_POR_CONTO)}.`;
  else achar('#cambio-conta').textContent = `Dá para trocar até ${ida ? emFichas(limite) : emContos(limite)}.`;
}

function desenharPalpites() {
  const situacao = ({ valor, final, retorno, falta }) => {
    if (retorno === null) return ['', falta > 0 ? `Fecha em ${Math.ceil(falta / 60)} min` : 'Fechando'];
    if (retorno === valor) return ['', `Empatou em ${formatoPreco.format(final)}, voltou ${emContos(valor)}`];
    return retorno > 0 ? ['ganhou', `Acertou, +${fichas(arredondar(retorno - valor))}`] : ['perdeu', `Errou, −${fichas(valor)}`];
  };
  achar('#palpites').replaceChildren(...(banco.palpites.length ? banco.palpites.map((palpite) => {
    const [classe, texto] = situacao(palpite);
    return criar('li', {},
      criar('span', { texto: `${palpite.acao} ${palpite.direcao === 'sobe' ? '▲ sobe' : '▼ desce'}` }, criar('small', { texto: `${emContos(palpite.valor)}, saindo de ${formatoPreco.format(palpite.antes)}` })),
      criar('strong', { classe, texto }));
  }) : [criar('li', { classe: 'vazio', texto: 'Abra uma empresa no mercado e diga se o preço sobe ou desce.' })]));
}

// ---------- Mercado ----------

function mudanca(serie) {
  const quanto = variacao(serie);
  const [classe, seta] = quanto > 0 ? ['ganhou', '▲'] : quanto < 0 ? ['perdeu', '▼'] : ['', '='];
  return criar('span', { classe: `mudanca ${classe}`, texto: `${seta} ${formatoPreco.format(Math.abs(quanto))}%` });
}

const caminho = (pontos) => pontos.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

function linhaDaAcao(acao) {
  const mostrando = aberta === acao.id;
  const linha = criar('button', { classe: 'acao-linha', type: 'button', 'aria-expanded': String(mostrando), 'data-acao': acao.id, onclick: () => abrir(mostrando ? null : acao.id) },
    criar('b', { classe: 'sigla', texto: acao.id }),
    criar('span', { classe: 'acao-nome' }, criar('strong', { texto: acao.nome }), criar('small', { texto: acao.quantidade ? `Você tem ${fichas(acao.quantidade)}` : acao.frase })),
    criar('span', { classe: 'risco', html: criarSVG('0 -2 100 34', `<path d="${caminho(pontosDoGrafico(acao.serie, 100, 30))}"/>`) }),
    criar('span', { classe: 'acao-preco' }, criar('strong', { texto: formatoPreco.format(acao.preco) }), mudanca(acao.serie)));
  return criar('li', { classe: mostrando ? 'aberta' : '' }, linha, mostrando && detalhes(acao));
}

function abrir(id) {
  aberta = id;
  quantidade = 1;
  desenhar();
  achar(`[data-acao="${id}"]`)?.focus({ preventScroll: true });
}

function detalhes(acao) {
  const cabem = Math.min(Math.floor(banco.dinheiro / acao.preco), 100000 - acao.quantidade);
  const campo = criar('input', { id: 'quantidade', type: 'number', inputmode: 'numeric', min: 1, step: 1, value: quantidade });
  const comprar = criar('button', { classe: 'botao botao-menta', type: 'button', onclick: () => enviar(() => negociar(acao.id, quantidade), `Você comprou ${fichas(quantidade)} ${acao.id}.`) });
  const vender = criar('button', { classe: 'botao botao-tomate', type: 'button', onclick: () => enviar(() => negociar(acao.id, -quantidade), `Você vendeu ${fichas(quantidade)} ${acao.id}.`) });
  const conferir = () => { // os botões mostram o total enquanto a pessoa muda a quantidade
    const valida = Number.isInteger(quantidade) && quantidade > 0;
    comprar.disabled = ocupado || !valida || quantidade > cabem;
    vender.disabled = ocupado || !valida || quantidade > acao.quantidade;
    comprar.replaceChildren('Comprar', criar('small', { texto: valida ? emContos(custoDaCompra(acao.preco, quantidade)) : '' }));
    vender.replaceChildren('Vender', criar('small', { texto: valida ? emContos(valorDaVenda(acao.preco, quantidade)) : '' }));
  };
  const mudar = (nova) => { quantidade = nova; campo.value = nova; conferir(); };
  campo.addEventListener('input', () => { quantidade = campo.valueAsNumber; conferir(); });
  conferir();

  const lucro = lucroDaPosicao(acao);
  const palpite = (direcao, texto, classe) => criar('button', {
    classe: `botao ${classe}`, type: 'button', texto, disabled: ocupado || banco.dinheiro < valorDoPalpite,
    onclick: () => enviar(() => palpitar(acao.id, direcao, valorDoPalpite), `Palpite feito: ${acao.id} ${direcao}. O resultado sai em até 10 minutos.`),
  });
  return criar('div', { classe: 'acao-detalhes' },
    grafico(acao),
    criar('div', { classe: 'acao-lados' },
      criar('div', { classe: 'negociar' },
        criar('p', { classe: 'posicao' }, acao.quantidade
          ? `Você tem ${fichas(acao.quantidade)}. Se vender agora, ${lucro >= 0 ? 'lucra' : 'perde'} `
          : `Dá para comprar até ${fichas(cabem)} com o que está na mão.`,
        acao.quantidade > 0 && criar('strong', { classe: lucro >= 0 ? 'ganhou' : 'perdeu', texto: `${emContos(Math.abs(lucro))}.` })),
        criar('label', { for: 'quantidade', texto: 'Quantas ações' }),
        criar('div', { classe: 'campo-valor' }, campo,
          criar('button', { classe: 'atalho', type: 'button', texto: '+10', onclick: () => mudar((quantidade || 0) + 10) }),
          acao.quantidade > 0 && criar('button', { classe: 'atalho', type: 'button', texto: 'Todas', 'aria-label': 'Todas as que eu tenho', onclick: () => mudar(acao.quantidade) }),
          cabem > 0 && criar('button', { classe: 'atalho', type: 'button', texto: 'Máx.', 'aria-label': 'O máximo que dá para comprar', onclick: () => mudar(cabem) })),
        criar('div', { classe: 'dois' }, comprar, vender)),
      criar('div', { classe: 'palpitar' },
        criar('p', { texto: `Palpite rápido: quem acerta recebe ${fichas(PALPITE_PAGA)} vezes o valor. Fecha entre 5 e 10 minutos.` }),
        criar('div', { classe: 'valores', role: 'group', 'aria-label': 'Valor do palpite em contos' }, ...VALORES_DO_PALPITE.map((valor) => criar('button', {
          classe: 'atalho', type: 'button', texto: fichas(valor), 'aria-pressed': String(valor === valorDoPalpite), onclick: () => { valorDoPalpite = valor; desenhar(); },
        }))),
        criar('div', { classe: 'dois' }, palpite('sobe', '▲ Sobe', 'botao-claro'), palpite('desce', '▼ Desce', 'botao-claro')),
        banco.dinheiro < valorDoPalpite && criar('p', { classe: 'vazio', texto: `Faltam contos na mão para um palpite de ${fichas(valorDoPalpite)}.` }))));
}

/** Gráfico das últimas 24 horas. Ao passar o dedo ou o mouse, mostra o preço daquele momento. */
function grafico({ nome, serie, preco }) {
  const [L, A] = [600, 160];
  const pontos = pontosDoGrafico(serie, L, A);
  const [maior, menor] = [Math.max(...serie), Math.min(...serie)];
  const dica = criar('output', { classe: 'dica', hidden: true });
  const quadro = criar('div', { classe: 'grafico', role: 'img', 'aria-label': `${nome} nas últimas 24 horas: começou em ${formatoPreco.format(serie[0])}, agora está em ${formatoPreco.format(preco)}. Mínimo ${formatoPreco.format(menor)}, máximo ${formatoPreco.format(maior)}.`,
    html: `<svg viewBox="0 0 ${L} ${A}" preserveAspectRatio="none" aria-hidden="true">
      <path class="grade" d="M0 0H${L}M0 ${A / 2}H${L}M0 ${A}H${L}"/><path class="area" d="${caminho(pontos)}V${A}H0Z"/><path class="linha" d="${caminho(pontos)}"/></svg><i class="mira" hidden></i>` },
  criar('span', { classe: 'maximo', texto: formatoPreco.format(maior) }), criar('span', { classe: 'minimo', texto: formatoPreco.format(menor) }), dica);
  const mira = achar('.mira', quadro);
  quadro.addEventListener('pointermove', (evento) => {
    const caixa = quadro.getBoundingClientRect();
    const i = Math.round(Math.min(Math.max((evento.clientX - caixa.left) / caixa.width, 0), 1) * (serie.length - 1));
    const [x, y] = pontos[i];
    const minutos = (serie.length - 1 - i) * 15;
    mira.hidden = dica.hidden = false;
    mira.style.cssText = `left: ${(x / L) * 100}%; --y: ${(y / A) * 100}%`;
    dica.style.left = `clamp(56px, ${(x / L) * 100}%, 100% - 56px)`;
    dica.textContent = `${formatoPreco.format(serie[i])} · ${minutos === 0 ? 'agora' : minutos < 60 ? `há ${minutos} min` : `há ${fichas(Math.floor(minutos / 60))} h${minutos % 60 ? ` ${minutos % 60}` : ''}`}`;
  });
  quadro.addEventListener('pointerleave', () => { mira.hidden = dica.hidden = true; });
  return criar('figure', {}, quadro, criar('figcaption', {}, criar('span', { texto: 'há 24 h' }), criar('span', { texto: 'agora' })));
}

// ---------- Pedidos ----------

function receber(novo) {
  banco = novo;
  proximoPreco = Date.now() + (novo.proximo + 1) * 1000;
}

async function enviar(pedido, mensagem) {
  if (ocupado) return false;
  ocupado = true;
  desenhar();
  let deuCerto = true;
  try {
    receber(await pedido());
    achar('#recado').textContent = mensagem;
  } catch (erro) {
    deuCerto = false;
    avisar(erro.message);
  }
  ocupado = false;
  desenhar();
  return deuCerto;
}

/** Conta o tempo até o próximo preço e busca de novo quando ele chega. */
async function andarRelogio() {
  const falta = Math.max(0, Math.ceil((proximoPreco - Date.now()) / 1000));
  achar('#relogio').textContent = `${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, '0')}`;
  // Não redesenha enquanto a pessoa digita a quantidade, para o campo não sumir debaixo do dedo.
  if (falta > 0 || ocupado || document.hidden || document.activeElement?.id === 'quantidade') return;
  ocupado = true;
  try {
    receber(await abrirBanco());
  } catch (erro) {
    console.error(erro);
    proximoPreco = Date.now() + 30000; // sem internet: tenta de novo daqui a pouco
  }
  ocupado = false;
  desenhar();
}

function ligar() {
  const valorDo = (seletor) => achar(seletor).valueAsNumber;
  for (const botao of document.querySelectorAll('[data-lado]')) {
    botao.addEventListener('click', () => { ida = botao.dataset.lado === 'ida'; achar('#cambio-valor').value = ''; desenharCambio(); });
  }
  achar('#cambio-valor').addEventListener('input', desenharCambio);
  achar('#cambio-tudo').addEventListener('click', () => {
    achar('#cambio-valor').value = ida ? fichasParaTrocar(banco.saldo) : contosParaTrocar(banco.dinheiro);
    desenharCambio();
  });
  achar('#cambio').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valor = valorDo('#cambio-valor');
    const quantas = ida ? valor : -valor * FICHAS_POR_CONTO;
    const deu = await enviar(() => trocarFichas(quantas), ida ? `Trocado: entraram ${emContos(valor / FICHAS_POR_CONTO)}.` : `Trocado: entraram ${emFichas(valor * FICHAS_POR_CONTO)}.`);
    if (deu) { achar('#cambio-valor').value = ''; desenharCambio(); }
  });
  achar('#cofre-tudo').addEventListener('click', () => { achar('#cofre-valor').value = banco.dinheiro || banco.guardado; });
  achar('#cofre').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valor = valorDo('#cofre-valor');
    const guardar = evento.submitter?.value !== 'tirar';
    const deu = await enviar(() => guardarNoCofre(guardar ? valor : -valor), guardar ? `${emContos(valor)} no cofre.` : `${emContos(valor)} de volta na mão.`);
    if (deu) achar('#cofre-valor').value = '';
  });
  setInterval(andarRelogio, 1000);
}

if (await montarPagina({ exigeLogin: true })) {
  try {
    achar('#cofre-desenho').innerHTML = MACO_DE_CONTOS;
    receber(await abrirBanco());
    desenhar();
    ligar();
  } catch (erro) {
    avisar(erro.message);
  }
}
