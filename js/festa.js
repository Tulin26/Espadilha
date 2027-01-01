// Comemorações: a faixa de quem sobe de nível e a janela que revela o que a pessoa ganhou.
// O desenho e as animações ficam em css/festa.css. Aqui só montamos os elementos.
import { pegarNivel, usarItem } from './banco.js';
import { MACO_DE_CONTOS, amostraDoItem, fichasEmpilhadas, naipe } from './desenhos.js';
import { icone } from './icones.js';
import { arredondar } from './regras/carteira.js';
import { proximoRank, rankDoNivel } from './regras/nivel.js';
import { tocar } from './som.js';
import { achar, avisar, contarAte, criar, fichas } from './util.js';

const TEMPO_DA_FAIXA = 8000;
const NOME_DO_TIPO = { verso: 'Verso de carta', mesa: 'Toalha de mesa', aviao: 'Avião', retrato: 'Retrato', moldura: 'Moldura', cadeira: 'Cadeira', cabeca: 'Acessório', rosto: 'Acessório', pescoco: 'Acessório' };

/** Carta com o número do nível. A cor muda com o rank. */
export function cartaDoNivel(numero) {
  return criar('div', {
    classe: `carta-nivel rank-${rankDoNivel(numero).id}`,
    'aria-hidden': 'true',
    html: `${naipe('espadas')}<b>${Number(numero)}</b>${naipe('espadas')}`,
  });
}

/** Texto curto do prêmio: "900 fichas" ou "3.500 fichas e 1 item". */
export function resumoDoPremio(total, itens) {
  return `${fichas(total)} fichas${itens.length ? ` e ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}` : ''}`;
}

/** Papel picado com os quatro naipes, voando do centro para fora. */
function papelPicado(quantos) {
  const pedacos = Array.from({ length: quantos }, (_, i) => {
    const angulo = (i / quantos) * 2 * Math.PI;
    const forca = 130 + Math.random() * 260;
    const posicao = `--x: ${Math.round(Math.cos(angulo) * forca)}px; --y: ${Math.round(Math.sin(angulo) * forca * 0.7 - 90)}px; --giro: ${Math.round(Math.random() * 900 - 450)}deg; --espera: ${Math.round(Math.random() * 180)}ms`;
    return criar('i', { classe: `papel papel-${i % 5}`, style: posicao, html: i % 2 ? naipe(['ouros', 'espadas', 'copas', 'paus'][(i >> 1) % 4]) : '' });
  });
  return criar('div', { classe: 'papeis', 'aria-hidden': 'true' }, ...pedacos);
}

/**
 * Fim de uma rodada: som, vibração e, em quem ganhou, papel picado e o lucro subindo pela mesa.
 * Quanto maior o prêmio perto da aposta, maior a festa. Receber só a aposta de volta não é comemorado.
 */
export function festejarRodada(apostado, recebido) {
  const lucro = arredondar(recebido - apostado);
  if (lucro === 0) return;
  const grande = recebido >= apostado * 5;
  tocar(lucro < 0 ? 'perdeu' : grande ? 'grande' : 'ganhou');
  if (lucro < 0) return;
  achar('.festa-da-mesa')?.remove();
  const { left, top, width, height } = achar('.palco').getBoundingClientRect();
  // Fica por cima da página, e não dentro da mesa, porque a mesa pode ser redesenhada no meio da festa.
  const festa = criar('div', { classe: `festa-da-mesa ${grande ? 'grande' : ''}`, 'aria-hidden': 'true', style: `left: ${left + scrollX}px; top: ${top + scrollY}px; width: ${width}px; height: ${height}px` },
    papelPicado(grande ? 46 : 18), criar('strong', { texto: `+${fichas(lucro)}` }));
  document.body.append(festa);
  setTimeout(() => festa.remove(), 2700);
}

/**
 * Faixa que atravessa a tela quando a pessoa sobe de nível.
 * Ela não trava a página, porque uma rodada nova pode estar começando. O prêmio também fica guardado na página do passe.
 */
export function subirDeNivel(antes, nivel) {
  achar('.subida')?.remove();
  const rank = rankDoNivel(nivel.numero);
  const proximo = proximoRank(rank);
  const falta = proximo && proximo.desde - nivel.numero;

  const pegar = criar('button', { classe: 'botao', type: 'button', texto: `Pegar ${resumoDoPremio(nivel.fichas, nivel.itens)}` });
  const faixa = criar('div', { classe: 'subida' },
    criar('div', { classe: 'subida-faixa' }),
    papelPicado(40),
    criar('div', { classe: 'subida-centro' },
      criar('div', { classe: 'subida-carta' }, criar('div', { classe: 'virada' }, cartaDoNivel(antes), cartaDoNivel(nivel.numero))),
      criar('div', { classe: 'subida-texto' },
        criar('div', { role: 'status' },
          criar('strong', { texto: `Nível ${nivel.numero}!` }),
          criar('span', { texto: rank !== rankDoNivel(antes) ? `Você subiu para o rank ${rank.nome}!` : proximo ? `Rank ${rank.nome}. ${falta === 1 ? 'Falta 1 nível' : `Faltam ${falta} níveis`} para ${proximo.nome}.` : `Rank ${rank.nome}, o mais alto do jogo.` })),
        pegar)));

  const fechar = () => {
    clearTimeout(relogio);
    document.removeEventListener('pointerdown', tocouFora);
    faixa.classList.add('saindo');
    setTimeout(() => faixa.remove(), 400);
  };
  // Some sozinha depois de um tempo, ou assim que a pessoa volta a mexer no jogo.
  const relogio = setTimeout(fechar, TEMPO_DA_FAIXA);
  const tocouFora = (evento) => { if (evento.target !== pegar) fechar(); };
  document.addEventListener('pointerdown', tocouFora);

  pegar.addEventListener('click', async () => {
    clearTimeout(relogio);
    pegar.disabled = true;
    try {
      await pegarNivel();
      // Nas mesas online o tempo está correndo: em vez da janela, só um recado.
      if (document.body.dataset.pagina !== 'online') mostrarPremios({ titulo: `Prêmio do nível ${nivel.numero}`, total: nivel.fichas, itens: nivel.itens });
      else avisar(`Você pegou ${resumoDoPremio(nivel.fichas, nivel.itens)}.`);
    } catch (erro) {
      avisar(erro.message);
    }
    fechar();
  });
  document.body.append(faixa);
  tocar('grande', { daqui: 900 }); // junto com a virada da carta
}

/** Etiqueta "+25 XP" que sobe do nível, no topo da página. */
export function mostrarXpGanho(lugar, quanto) {
  const etiqueta = criar('span', { classe: 'xp-ganho', 'aria-hidden': 'true', texto: `+${quanto} XP` });
  lugar.append(etiqueta);
  setTimeout(() => etiqueta.remove(), 1800);
}

/** Recado no canto quando uma conquista ou missão fica pronta. Leva para a página onde se pega o prêmio. */
export function avisarPronta(titulo) {
  achar('.conquista-pronta')?.remove();
  const recado = criar('a', { classe: 'conquista-pronta', href: 'conquistas.html', role: 'status', html: icone('conquistas') },
    criar('span', {}, criar('strong', { texto: titulo }), criar('small', { texto: 'Toque para pegar o prêmio' })));
  document.body.append(recado);
  tocar('premio', { daqui: 700 }); // depois do som da rodada
  setTimeout(() => recado.remove(), 7000);
}

/** Janela que conta as fichas e vira uma carta para cada item ganho. */
export function mostrarPremios({ titulo, total = 0, moeda = 'fichas', xp = 0, itens = [] }) {
  const valor = criar('strong', { texto: '0' });
  const erro = criar('p', { classe: 'erro', role: 'alert' });
  const janela = criar('dialog', { classe: 'janela premio', 'aria-labelledby': 'premio-titulo' },
    papelPicado(itens.length ? 44 : 24),
    criar('h2', { id: 'premio-titulo', texto: titulo }),
    total > 0 && criar('p', { classe: 'premio-fichas', 'aria-label': `Você ganhou ${fichas(total)} ${moeda}` },
      criar('span', { html: moeda === 'contos' ? MACO_DE_CONTOS : fichasEmpilhadas(Math.min(15, 4 + Math.round(total / 500))) }), valor, criar('small', { texto: xp ? `${moeda} e ${fichas(xp)} XP` : moeda })),
    itens.length > 0 && criar('ul', { classe: 'premio-itens' }, ...itens.map((item, i) => cartaRevelada(item, i, erro))),
    itens.length > 0 && criar('p', { classe: 'premio-regra', texto: 'Itens ganhos ficam guardados na loja. Dá para trocar quando quiser.' }),
    erro,
    criar('button', { classe: `botao botao-largo ${itens.length ? 'botao-claro' : ''}`, type: 'button', texto: 'Continuar', onclick: () => janela.close() }));

  janela.addEventListener('close', () => janela.remove());
  document.body.append(janela);
  janela.showModal();
  tocar('premio');
  contarAte(valor, 0);
  contarAte(valor, total);
}

function cartaRevelada(item, posicao, erro) {
  const usar = criar('button', { classe: 'botao', type: 'button', texto: 'Usar agora', 'aria-label': `Usar agora: ${item.nome}` });
  usar.addEventListener('click', async () => {
    usar.disabled = true;
    erro.textContent = '';
    try {
      await usarItem(item.id);
      usar.textContent = 'Em uso';
    } catch (falha) {
      erro.textContent = falha.message;
      usar.disabled = false;
    }
  });
  return criar('li', { style: `--i: ${posicao}` },
    criar('div', { classe: 'revelada' },
      criar('div', { classe: 'virada' },
        criar('div', { classe: 'carta carta-verso verso-classico' }),
        criar('div', { classe: 'revelada-frente' }, amostraDoItem(item), criar('strong', { texto: item.nome }), criar('small', { texto: NOME_DO_TIPO[item.tipo] })))),
    usar);
}
