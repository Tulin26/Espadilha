// No poker, mostra a mão que a pessoa está formando, acende as cartas que a formam e abre a lista com todas as mãos.
// Serve para o jogo contra o computador e para as mesas online. Os textos vêm de js/regras/poker-texto.js.
import { criarCarta } from './desenhos.js';
import { CATEGORIAS } from './regras/poker-maos.js';
import { GUIA, cartasDaMao, descreverMao, faltaUma, maoAtual } from './regras/poker-texto.js';
import { criar } from './util.js';

const chave = (carta) => carta && `${carta.valor}-${carta.naipe}`;
let minhaCategoria = null; // para a lista marcar onde a pessoa está

/** Placa ao lado das cartas da pessoa: nome da mão, força de 1 a 10 e o que falta para melhorar. */
export function placaDaMao(minhas, mesa) {
  const avaliada = maoAtual([...minhas, ...mesa]);
  minhaCategoria = avaliada.categoria;
  const { titulo, detalhe } = descreverMao(avaliada);
  const daMesa = avaliada.categoria > 0 && mesa.length > 0 && cartasDaMao(avaliada).every((carta) => mesa.some((outra) => chave(outra) === chave(carta)));
  const falta = faltaUma([...minhas, ...mesa]).slice(0, 2).map(({ nome }) => nome.toLowerCase());
  const extra = falta.length ? `Falta 1 para ${falta.join(' ou ')}` : daMesa ? 'Está na mesa: vale para todos' : '';
  return criar('button', { classe: 'minha-mao so-depois', type: 'button', 'aria-label': `Sua mão: ${titulo} ${detalhe}. ${extra}. Ver todas as mãos`, onclick: abrirMaos },
    criar('strong', { texto: titulo }),
    criar('span', { texto: detalhe.split(',')[0] }), // cabe no celular; o detalhe todo sai no fim da mão
    criar('span', { classe: 'forca', 'aria-hidden': 'true' }, ...CATEGORIAS.map((_, i) => criar('i', { classe: i <= avaliada.categoria ? 'cheia' : '' }))),
    extra && criar('small', { texto: extra }));
}

/**
 * Acende as cartas que formam a mão. "cartas" e "elementos" andam juntos.
 * No fim da rodada (apagar = true), escurece as que não entraram na mão vencedora.
 */
export function acender(avaliadas, cartas, elementos, apagar = false) {
  const acesas = new Set(avaliadas.flatMap(cartasDaMao).map(chave));
  elementos.forEach((elemento, i) => {
    if (!cartas[i]) return;
    const dentro = acesas.has(chave(cartas[i]));
    elemento.classList.toggle('na-mao', dentro);
    elemento.classList.toggle('fora-da-mao', apagar && !dentro);
  });
}

export const botaoDasMaos = () => criar('button', { classe: 'atalho botao-maos', type: 'button', texto: 'Ver mãos', 'aria-haspopup': 'dialog', onclick: abrirMaos });

/** Quem não está com cartas não tem mão para marcar na lista. */
export const semMao = () => { minhaCategoria = null; };

function abrirMaos() {
  const janela = criar('dialog', { classe: 'janela maos', 'aria-labelledby': 'maos-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', texto: '×', 'aria-label': 'Fechar', onclick: () => janela.close() }),
    criar('h2', { id: 'maos-titulo', texto: 'Mãos do poker' }),
    criar('p', { texto: 'Da mais forte para a mais fraca. Vale a melhor mão de cinco cartas, entre as suas duas e as cinco da mesa.' }),
    criar('ol', {}, ...GUIA.map(({ categoria, texto, cartas }) => {
      const minha = categoria === minhaCategoria;
      const desenhos = cartas.map((carta) => criarCarta(carta));
      acender([maoAtual(cartas)], cartas, desenhos, true);
      return criar('li', { classe: minha ? 'minha' : '', 'aria-current': minha ? 'true' : null },
        criar('div', { classe: 'maos-cartas', 'aria-hidden': 'true' }, ...desenhos),
        criar('div', {}, criar('h3', { texto: CATEGORIAS[categoria] }, minha && criar('span', { classe: 'maos-sua', texto: 'Você tem' })), criar('p', { texto })));
    })),
    criar('p', { classe: 'maos-regra', texto: 'Com mãos iguais, ganha quem tem as cartas mais altas. O naipe não desempata: se tudo for igual, o pote é dividido.' }));
  janela.addEventListener('close', () => janela.remove());
  janela.addEventListener('click', (evento) => { if (evento.target === janela) janela.close(); });
  document.body.append(janela);
  janela.showModal();
  janela.querySelector('.minha')?.scrollIntoView({ block: 'center' });
}
