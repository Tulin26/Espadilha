// Pequenas funções usadas por várias telas.

const formatoFichas = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const formatoMultiplicador = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fichas = (valor) => formatoFichas.format(valor);
/** Quantidade com o nome certo: "1 ficha" ou "50 fichas". */
export const emFichas = (valor) => `${fichas(valor)} ${valor === 1 ? 'ficha' : 'fichas'}`;
/** Dinheiro de mentira do banco: "1 conto" ou "50 contos". */
export const emContos = (valor) => `${fichas(valor)} ${valor === 1 ? 'conto' : 'contos'}`;
export const vezes = (valor) => `${formatoMultiplicador.format(valor)}x`;

/** Resultado com sinal: +50 ou −20. */
export function comSinal(valor) {
  if (valor === 0) return '0';
  return `${valor > 0 ? '+' : '−'}${fichas(Math.abs(valor))}`;
}

/** Troca o número aos poucos, para a pessoa ver as fichas entrando ou saindo. */
export function contarAte(elemento, valor) {
  const de = elemento.numeroNaTela;
  elemento.numeroNaTela = valor;
  if (de === undefined || de === valor || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    elemento.textContent = fichas(valor);
    return;
  }
  const inicio = performance.now();
  const passo = (agora) => {
    const parte = Math.min((agora - inicio) / 700, 1);
    if (elemento.numeroNaTela !== valor || parte >= 1) return; // chegou outro valor, ou acabou
    elemento.textContent = fichas(Math.round(de + (valor - de) * (1 - (1 - Math.max(parte, 0)) ** 3)));
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
  // O relógio garante o número certo no fim, mesmo se a aba estiver escondida e a animação não rodar.
  setTimeout(() => { if (elemento.numeroNaTela === valor) elemento.textContent = fichas(valor); }, 720);
}

export const esperar = (ms) => new Promise((pronto) => { setTimeout(pronto, ms); });

export const achar = (seletor, dentro = document) => dentro.querySelector(seletor);

/**
 * Cria um elemento. O texto entra por textContent, então nomes digitados
 * pelo usuário nunca são interpretados como HTML.
 */
export function criar(tag, { classe, texto, html, ...atributos } = {}, ...filhos) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (texto !== undefined) elemento.textContent = texto;
  if (html !== undefined) elemento.innerHTML = html; // use só com HTML escrito no próprio código
  for (const [nome, valor] of Object.entries(atributos)) {
    if (nome.startsWith('on')) elemento.addEventListener(nome.slice(2), valor);
    else if (valor === true) elemento.setAttribute(nome, '');
    else if (valor !== false && valor != null) elemento.setAttribute(nome, valor);
  }
  elemento.append(...filhos.filter(Boolean));
  return elemento;
}

/** Pede confirmação do navegador se a pessoa tentar sair no meio de uma rodada. */
export function avisarAoSair(temRodadaAberta) {
  window.addEventListener('beforeunload', (evento) => {
    if (temRodadaAberta()) evento.preventDefault();
  });
}

/**
 * No celular a mesa pode ser maior que a tela, e em pé os controles ficam presos embaixo.
 * Rola a página só o necessário para o fim da mesa, onde estão as cartas da pessoa, ficar à vista.
 */
export function enquadrarMesa(controles = achar('.painel')) {
  if (!matchMedia('(max-width: 960px)').matches) return;
  const { position, bottom } = getComputedStyle(controles);
  const limite = position === 'sticky' && bottom !== 'auto' ? controles.getBoundingClientRect().top : innerHeight;
  const escondido = achar('.palco').getBoundingClientRect().bottom + 6 - limite;
  if (escondido > 1) scrollBy({ top: escondido, behavior: 'smooth' });
}

/** Aviso que aparece por alguns segundos, para problemas que não são de um campo específico. */
export function avisar(texto) {
  achar('#aviso')?.remove();
  const aviso = criar('p', { classe: 'aviso', id: 'aviso', role: 'alert', texto });
  document.body.append(aviso);
  setTimeout(() => aviso.remove(), 12000);
}

/** Mostra as mensagens de erro ao lado de cada campo de um formulário. */
export function mostrarErros(formulario, erros) {
  for (const espaco of formulario.querySelectorAll('[data-erro]')) {
    const mensagem = erros[espaco.dataset.erro] ?? '';
    espaco.textContent = mensagem;
    const campo = formulario.elements[espaco.dataset.erro];
    if (campo) campo.setAttribute('aria-invalid', String(Boolean(mensagem)));
  }
  const primeiro = Object.keys(erros).find((nome) => formulario.elements[nome]);
  if (primeiro) formulario.elements[primeiro].focus();
}
