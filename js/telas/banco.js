// Tela do banco, com um assunto em cada aba: trocar, cofre, ações (js/telas/mercado.js) e extrato.
// Quem faz as contas de verdade é o banco de dados (supabase/economia.sql). Aqui a pessoa vê quanto vai dar
// antes de confirmar, com as contas de js/regras/economia.js.
import { abrirBanco, ampliarCofre, guardarNoCofre, trocarFichas } from '../banco.js';
import { MACO_DE_CONTOS } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { arredondar } from '../regras/carteira.js';
import { FICHAS_POR_CONTO, NIVEIS_DO_COFRE, contosParaTrocar, fichasParaTrocar, rendePorHora, valorDaVenda } from '../regras/economia.js';
import { tocar } from '../som.js';
import { achar, avisar, comSinal, contarAte, criar, emContos, emFichas, fichas } from '../util.js';
import { desenharMercado, desenharPalpites } from './mercado.js';

const ABAS = ['trocar', 'cofre', 'acoes', 'extrato'];
const formatoHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const formatoTaxa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const porcento = (taxa) => `${formatoTaxa.format(taxa)}%`;

let banco = null;
let proximaBusca = 0; // quando o preço muda ou o cofre paga, no relógio deste aparelho
let ocupado = false; // true enquanto um pedido da pessoa está no caminho
let buscando = false;
let ida = true; // troca: true vai de fichas para contos
let guardando = true; // cofre: true guarda, false tira
let confirmandoNivel = false; // ampliar o cofre pede um segundo toque

// ---------- Abas ----------

function abrirAba(nome) {
  for (const aba of ABAS) {
    const aberta = aba === nome;
    achar(`#${aba}`).hidden = !aberta;
    achar(`#aba-${aba}`).setAttribute('aria-selected', String(aberta));
    achar(`#aba-${aba}`).tabIndex = aberta ? 0 : -1;
  }
}

function ligarAbas() {
  ABAS.forEach((nome, i) => {
    const botao = achar(`#aba-${nome}`);
    botao.addEventListener('click', () => {
      abrirAba(nome);
      history.replaceState(null, '', `#${nome}`); // recarregar a página volta na mesma aba
    });
    botao.addEventListener('keydown', ({ key }) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[key];
      if (!passo) return;
      const vizinha = achar(`#aba-${ABAS[(i + passo + ABAS.length) % ABAS.length]}`);
      vizinha.focus();
      vizinha.click();
    });
  });
  const pedida = location.hash.slice(1);
  const temContos = banco.dinheiro + banco.guardado > 0 || banco.acoes.some((acao) => acao.quantidade);
  abrirAba(ABAS.includes(pedida) ? pedida : temContos ? 'cofre' : 'trocar');
}

/** As abas somem quando a pessoa rola para baixo e voltam quando ela rola um pouco para cima. */
function esconderAbasAoRolar() {
  const abas = achar('.abas-banco');
  const topo = achar('.topo');
  let antes = scrollY;
  addEventListener('scroll', () => {
    // No iPhone a página passa do fim e volta sozinha. Esse vai e volta não conta.
    const agora = Math.min(Math.max(scrollY, 0), document.documentElement.scrollHeight - innerHeight);
    // Só some depois que o lugar das abas na página já passou, para não deixar um buraco.
    const passou = abas.previousElementSibling.getBoundingClientRect().bottom + abas.offsetHeight < topo.offsetHeight;
    if (passou && Math.abs(agora - antes) < 8) return; // tremida do dedo: espera juntar mais
    abas.classList.toggle('escondida', passou && agora > antes);
    antes = agora;
  }, { passive: true });
  new ResizeObserver(() => { abas.style.top = `${topo.offsetHeight + 8}px`; }).observe(topo); // logo abaixo do topo, que muda de altura no celular
}

// ---------- Desenho ----------

function desenhar() {
  const emAcoes = arredondar(banco.acoes.reduce((soma, acao) => soma + valorDaVenda(acao.preco, acao.quantidade), 0));
  contarAte(achar('#total'), arredondar(banco.dinheiro + banco.guardado + emAcoes));
  achar('#na-mao').textContent = fichas(banco.dinheiro);
  achar('#no-cofre').textContent = fichas(banco.guardado);
  achar('#em-acoes').textContent = fichas(emAcoes);
  desenharTroca();
  desenharCofre();
  desenharMercado(banco, { ocupado, enviar });
  desenharPalpites(banco);
  achar('#movimentos').replaceChildren(...(banco.extrato.length ? banco.extrato.map(({ texto, valor, data }) => criar('li', {},
    criar('span', { texto }, criar('small', { texto: formatoHora.format(new Date(data)) })),
    criar('strong', { classe: valor > 0 ? 'ganhou' : 'perdeu', texto: comSinal(valor) }))) : [criar('li', { classe: 'vazio', texto: 'Nada por aqui ainda. Comece trocando fichas por contos.' })]));
}

/** O máximo que cabe em cada campo, usado pelos botões Metade e Tudo. */
const limites = {
  'cambio-valor': () => (ida ? fichasParaTrocar(banco.saldo) : contosParaTrocar(banco.dinheiro)),
  'cofre-valor': () => (guardando ? banco.dinheiro : banco.guardado),
};
const valorDo = (campo) => achar(`#${campo}`).valueAsNumber || 0;

function desenharTroca() {
  const limite = limites['cambio-valor']();
  const valor = valorDo('cambio-valor');
  achar('#trocar h2').textContent = ida ? 'Trocar fichas por contos' : 'Trocar contos por fichas';
  achar('#cambio-de').textContent = ida ? 'fichas' : 'contos';
  achar('#cambio-para').textContent = ida ? 'contos' : 'fichas';
  achar('#cambio-recebe').textContent = fichas(ida ? valor / FICHAS_POR_CONTO : valor * FICHAS_POR_CONTO);
  achar('#cambio-valor').step = ida ? FICHAS_POR_CONTO : 1;
  achar('#cambio-valor').max = limite;
  achar('#cambio-ir').disabled = ocupado || limite === 0;
  achar('#cambio-conta').textContent = ida
    ? limite === 0 ? `Você tem ${emFichas(banco.saldo)}. As primeiras 1.000 ficam para jogar: ganhe mais e troque o que passar.`
      : `Você tem ${emFichas(banco.saldo)} e pode trocar até ${fichas(limite)}. As primeiras 1.000 ficam para jogar.`
    : limite === 0 ? 'Você não tem contos inteiros na mão.' : `Você pode trocar até ${emContos(limite)}.`;
}

function desenharCofre() {
  const { guardado, dinheiro, taxa, rende } = banco;
  desenharNivelDoCofre();
  const limite = limites['cofre-valor']();
  const valor = valorDo('cofre-valor');
  achar('#guardado').textContent = emContos(guardado);
  const { cdi } = NIVEIS_DO_COFRE[banco.cofre.nivel - 1];
  const [menor, maior] = [NIVEIS_DO_COFRE[0].cdi, NIVEIS_DO_COFRE.at(-1).cdi];
  achar('#taxa').textContent = `${porcento(cdi)} do CDI (${porcento(taxa)} por hora)`;
  achar('#rende').replaceChildren(...(guardado > 0
    ? [`+${emContos(rende)} em `, criar('span', { 'data-fim': banco.pagaEm, texto: '…' })] : ['Guarde contos para começar']));
  achar('#escada').style.width = `${((cdi - menor) / (maior - menor)) * 100}%`;
  achar('#escada-de').textContent = `${porcento(menor)}`;
  achar('#escada-ate').textContent = `${porcento(maior)} do CDI`;
  for (const botao of document.querySelectorAll('[data-cofre]')) botao.setAttribute('aria-pressed', String((botao.dataset.cofre === 'guardar') === guardando));
  achar('#cofre-valor').max = limite;
  achar('#cofre-ir').textContent = guardando ? 'Guardar' : 'Tirar';
  achar('#cofre-ir').disabled = ocupado || limite === 0;
  achar('#cofre-conta').textContent = contaDoCofre({ guardado, dinheiro, taxa, limite, valor });
}

function desenharNivelDoCofre() {
  const { guardado, dinheiro, cofre: { nivel, limite, proximo, custo } } = banco;
  const falta = proximo ? arredondar(custo - dinheiro - guardado) : 0;
  const passou = arredondar(guardado - limite);
  achar('#nivel-nome').textContent = `Cofre nível ${nivel}`;
  achar('#nivel-limite').textContent = `rende até ${emContos(limite)}`;
  achar('#nivel-barra').value = Math.min(guardado / limite, 1);
  const situacao = passou > 0 ? `Está cheio: ${emContos(passou)} ${passou === 1 ? 'está guardado' : 'estão guardados'}, mas sem render.` : '';
  let plano = 'Este é o último nível.';
  if (proximo && falta > 0) plano = `O nível ${nivel + 1} paga ${porcento(NIVEIS_DO_COFRE[nivel].cdi)} do CDI, rende até ${emContos(proximo)} e custa ${emContos(custo)}. Faltam ${emContos(falta)}.`;
  else if (proximo) plano = `O nível ${nivel + 1} paga ${porcento(NIVEIS_DO_COFRE[nivel].cdi)} do CDI e rende até ${emContos(proximo)}.${custo > dinheiro ? ` Saem ${dinheiro > 0 ? `${emContos(dinheiro)} da mão e ` : ''}${emContos(arredondar(custo - dinheiro))} do cofre, sem mexer no tempo do pagamento.` : ''}`;
  achar('#nivel-texto').textContent = `${situacao} ${plano}`.trim();
  achar('#niveis').replaceChildren(...NIVEIS_DO_COFRE.map((cada, i) => criar('tr', i + 1 === nivel ? { 'aria-current': 'true' } : {},
    criar('th', { scope: 'row', texto: String(i + 1) }),
    criar('td', {}, criar('strong', { texto: `${porcento(cada.cdi)} do CDI` }), criar('small', { texto: `${porcento(cada.taxa)} por hora` })),
    criar('td', { texto: fichas(cada.limite) }),
    criar('td', { texto: i < nivel ? (i + 1 === nivel ? 'Atual' : 'Pago') : fichas(cada.custo) }))));
  const botao = achar('#ampliar');
  botao.hidden = !proximo || falta > 0;
  botao.disabled = ocupado;
  botao.textContent = confirmandoNivel ? `Confirmar: pagar ${emContos(custo)}` : `Ampliar por ${emContos(custo)}`;
}

/** Uma frase com o que acontece se a pessoa confirmar. */
function contaDoCofre({ guardado, dinheiro, taxa, limite, valor }) {
  if (limite === 0) return guardando ? 'Você não tem contos na mão. Troque fichas ou venda ações.' : 'O cofre está vazio.';
  if (valor <= 0) return guardando ? `Você tem ${emContos(dinheiro)} na mão.` : `Você pode tirar até ${emContos(guardado)}.`;
  if (valor > limite) return guardando ? `Na mão você só tem ${emContos(dinheiro)}.` : `No cofre você só tem ${emContos(guardado)}.`;
  const sobra = arredondar(guardando ? guardado + valor : guardado - valor);
  if (sobra === 0) return 'O cofre fica vazio e para de render.';
  const { limite: rendeAte } = banco.cofre;
  const limitado = sobra > rendeAte ? ` No nível ${banco.cofre.nivel}, só os primeiros ${fichas(rendeAte)} contos rendem.` : '';
  return `O cofre fica com ${emContos(sobra)} e passa a render ${emContos(rendePorHora(sobra, taxa, rendeAte))} por hora.${limitado}`;
}

// ---------- Pedidos ----------

function receber(novo) {
  const agora = Date.now();
  banco = { ...novo, proximoPreco: agora + (novo.proximo + 1) * 1000, pagaEm: agora + (novo.paga_em + 1) * 1000, dividendosEm: agora + (novo.dividendos_em + 1) * 1000 };
  banco.palpites = novo.palpites.map((palpite) => ({ ...palpite, fechaEm: agora + (palpite.falta + 1) * 1000 }));
  proximaBusca = novo.guardado > 0 ? Math.min(banco.proximoPreco, banco.pagaEm) : banco.proximoPreco;
}

/** Faz o que a pessoa pediu. "mensagem" pode ser um texto ou uma função que recebe o banco de antes e o de depois. */
async function enviar(pedido, mensagem) {
  if (ocupado) return false;
  ocupado = true;
  desenhar();
  let deuCerto = true;
  try {
    const antes = banco;
    receber(await pedido());
    avisar(typeof mensagem === 'function' ? mensagem(antes, banco) : mensagem);
  } catch (erro) {
    deuCerto = false;
    avisar(erro.message);
  }
  ocupado = false;
  desenhar();
  return deuCerto;
}

/** Anda com todas as contagens da tela e busca de novo quando o preço muda ou o cofre paga. */
async function andarRelogio() {
  const agora = Date.now();
  achar('#relogio').dataset.fim = banco.proximoPreco;
  for (const contagem of document.querySelectorAll('[data-fim]')) {
    const falta = Math.max(0, Math.floor((contagem.dataset.fim - agora) / 1000));
    contagem.textContent = `${Math.floor(falta / 60)}:${String(falta % 60).padStart(2, '0')}`;
  }
  if (agora < proximaBusca || buscando || ocupado || document.hidden) return;
  buscando = true;
  try {
    const ultimo = banco.extrato[0]?.data ?? '';
    receber(await abrirBanco());
    desenhar();
    const caiu = (comeco) => banco.extrato.find(({ texto, data }) => texto.startsWith(comeco) && data > ultimo)?.valor;
    const [cofre, dividendos] = [caiu('O cofre rendeu'), caiu('Dividendos')];
    const avisos = [cofre && `O cofre rendeu ${emContos(cofre)}, que já estão dentro dele.`, dividendos && `Caíram ${emContos(dividendos)} de dividendos na sua mão.`].filter(Boolean);
    if (avisos.length) avisar(avisos.join(' '));
  } catch (erro) {
    console.error(erro);
    proximaBusca = Date.now() + 15000; // sem internet: tenta de novo daqui a pouco
  }
  buscando = false;
}

function ligar() {
  const limpar = (campo) => { achar(`#${campo}`).value = ''; desenhar(); };
  achar('#inverter').addEventListener('click', () => { ida = !ida; limpar('cambio-valor'); });
  for (const botao of document.querySelectorAll('[data-cofre]')) {
    botao.addEventListener('click', () => { guardando = botao.dataset.cofre === 'guardar'; limpar('cofre-valor'); });
  }
  achar('#cambio-valor').addEventListener('input', desenharTroca);
  achar('#cofre-valor').addEventListener('input', desenharCofre);
  for (const botao of document.querySelectorAll('[data-parte]')) {
    botao.addEventListener('click', () => {
      const { campo, parte } = botao.dataset;
      const passo = campo === 'cofre-valor' ? 0.01 : Number(achar('#cambio-valor').step);
      // Arredonda para baixo no passo do campo: 10 fichas, 1 conto ou 1 centavo.
      const valor = Number(parte) === 1 ? limites[campo]() : arredondar(Math.floor((limites[campo]() * parte) / passo + 1e-6) * passo);
      achar(`#${campo}`).value = valor || '';
      desenhar();
    });
  }
  achar('#ampliar').addEventListener('click', async () => {
    confirmandoNivel = !confirmandoNivel;
    if (confirmandoNivel) desenhar();
    else if (await enviar(ampliarCofre, (_, { cofre }) => `Cofre no nível ${cofre.nivel}: agora paga ${porcento(NIVEIS_DO_COFRE[cofre.nivel - 1].cdi)} do CDI e rende até ${emContos(cofre.limite)}.`)) tocar('premio');
  });
  achar('#cambio').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valor = valorDo('cambio-valor');
    const deu = await enviar(() => trocarFichas(ida ? valor : -valor * FICHAS_POR_CONTO), ida ? `Pronto: entraram ${emContos(valor / FICHAS_POR_CONTO)}.` : `Pronto: entraram ${emFichas(valor * FICHAS_POR_CONTO)}.`);
    if (deu) limpar('cambio-valor');
  });
  achar('#cofre-form').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const valor = valorDo('cofre-valor');
    const deu = await enviar(() => guardarNoCofre(guardando ? valor : -valor), (antes, depois) => guardando
      ? `${emContos(valor)} no cofre.` : `${emContos(arredondar(depois.dinheiro - antes.dinheiro))} de volta na mão.`);
    if (deu) limpar('cofre-valor');
  });
  setInterval(andarRelogio, 1000);
}

if (await montarPagina({ exigeLogin: true })) {
  try {
    achar('#cofre-desenho').innerHTML = MACO_DE_CONTOS;
    receber(await abrirBanco());
    ligarAbas();
    esconderAbasAoRolar();
    desenhar();
    ligar();
    andarRelogio();
  } catch (erro) {
    avisar(erro.message);
  }
}
