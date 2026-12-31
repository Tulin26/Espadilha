// O que dizer sobre uma mão de poker: o nome completo, as cartas que a formam e por que ela ganhou.
import { criarBaralho } from './baralho.js';
import { CATEGORIAS, avaliarMao, compararMaos, forcaDaCarta } from './poker-maos.js';

const NOMES = { 11: ['valete', 'valetes'], 12: ['dama', 'damas'], 13: ['rei', 'reis'], 14: ['ás', 'ases'] };
const um = (forca) => NOMES[forca]?.[0] ?? String(forca);
const varios = (forca) => NOMES[forca]?.[1] ?? String(forca);
const ate = (forca) => (forca === 12 ? 'à dama' : `ao ${um(forca)}`);
const SEQUENCIA = 4;

/** A mão com as cartas que já dá para ver. Com só duas, é um par ou a carta mais alta. */
export function maoAtual(cartas) {
  if (cartas.length >= 5) return avaliarMao(cartas);
  const forcas = cartas.map(forcaDaCarta).sort((a, b) => b - a);
  const categoria = cartas.length === 2 && forcas[0] === forcas[1] ? 1 : 0;
  return { categoria, nome: CATEGORIAS[categoria], desempate: categoria ? [forcas[0]] : forcas, cartas };
}

/** Nome e detalhe: "Dois pares" e "reis e 7". */
export function descreverMao({ categoria, nome, desempate: [a, b], cartas }) {
  const { naipe } = cartas[0];
  const detalhe = [
    () => um(a),
    () => `de ${varios(a)}`,
    () => `${varios(a)} e ${varios(b)}`,
    () => `de ${varios(a)}`,
    () => `do ${a === 5 ? 'ás' : um(a - 4)} ${ate(a)}`,
    () => `de ${naipe}, até ${a === 12 ? 'a' : 'o'} ${um(a)}`,
    () => `${varios(a)} com ${varios(b)}`,
    () => `de ${varios(a)}`,
    () => `de ${naipe}, até ${a === 12 ? 'a' : 'o'} ${um(a)}`,
    () => `de ${naipe}`,
  ][categoria]();
  return { titulo: nome, detalhe };
}

/** A mão no meio de uma frase: "dois pares (reis e 7)", "par de ases". */
export function mao(avaliada) {
  const { titulo, detalhe } = descreverMao(avaliada);
  return `${titulo.toLowerCase()} ${/^(de|do) /.test(detalhe) ? detalhe : `(${detalhe})`}`;
}

/** Só as cartas que formam a mão: no par são duas, na sequência são as cinco. As outras só servem para desempatar. */
export function cartasDaMao({ categoria, desempate, cartas }) {
  if (categoria >= SEQUENCIA && categoria !== 7) return cartas;
  const forcas = desempate.slice(0, categoria === 2 ? 2 : 1);
  return cartas.filter((carta) => forcas.includes(forcaDaCarta(carta)));
}

/** Sequência, flush ou melhor que ficam prontos se vier a carta certa: [{ nome, cartas }], com quantas cartas ajudam. */
export function faltaUma(cartas) {
  if (cartas.length < 5 || cartas.length > 6) return [];
  const atual = avaliarMao(cartas).categoria;
  if (atual >= SEQUENCIA) return [];
  const vistas = new Set(cartas.map((c) => c.valor + c.naipe));
  const contagem = new Map();
  for (const nova of criarBaralho()) {
    if (vistas.has(nova.valor + nova.naipe)) continue;
    const { categoria } = avaliarMao([...cartas, nova]);
    if (categoria !== SEQUENCIA && categoria !== SEQUENCIA + 1 && categoria < 8) continue; // full house e quadra saem de um par, não de "faltar uma"
    contagem.set(categoria, (contagem.get(categoria) ?? 0) + 1);
  }
  return [...contagem].sort((a, b) => b[1] - a[1]).map(([categoria, quantas]) => ({ nome: CATEGORIAS[categoria], cartas: quantas }));
}

/** Se alguém perdeu com a mesma mão, diz qual carta decidiu. Sem isso, parece que o jogo errou. */
export function desempatou(vencedora, perdedoras) {
  const iguais = perdedoras.filter((outra) => mao(outra) === mao(vencedora) && compararMaos(vencedora, outra) > 0);
  if (iguais.length === 0) return '';
  const rival = iguais.reduce((a, b) => (compararMaos(b, a) > 0 ? b : a));
  const onde = vencedora.desempate.findIndex((forca, i) => forca !== rival.desempate[i]);
  return `, no desempate pela carta ${um(vencedora.desempate[onde])}`;
}

/** Frase do fim da mão, para quem está no lugar "eu". Usa os totais já sem a parte da aposta que voltou. */
export function contarResultado({ jogadores, resultado }, eu, fichas) {
  const { ganhos, maos, potes } = resultado;
  const [principal] = potes;
  const nomes = (lista) => lista.map((i) => jogadores[i].nome).join(' e ');
  const comQual = (i) => (maos[i] ? ` com ${mao(maos[i])}${desempatou(maos[i], Object.entries(maos).filter(([j]) => !(ganhos[j] > 0)).map(([, m]) => m))}` : '');
  const pus = jogadores[eu].total;
  const lucro = ganhos[eu] - pus;

  if (ganhos[eu] > 0) {
    const saldo = lucro > 0 ? `lucro de ${fichas(lucro)}` : lucro < 0 ? `prejuízo de ${fichas(-lucro)}` : 'ficou no zero a zero';
    const outros = principal.vencedores.filter((i) => i !== eu);
    let comeco = `Você ganhou${comQual(eu)}.`;
    if (potes.some((pote) => !pote.vencedores.includes(eu))) comeco = `Você levou uma parte do pote${comQual(eu)}.`;
    else if (outros.length > 0) comeco = `Empate${comQual(eu)}: você dividiu o pote com ${nomes(outros)}.`;
    return { texto: `${comeco} Pôs ${fichas(pus)} e recebeu ${fichas(ganhos[eu])}: ${saldo}.`, classe: lucro >= 0 ? 'ganhou' : 'perdeu' };
  }
  const todos = ganhos.flatMap((ganho, i) => (ganho > 0 ? [i] : []));
  const quem = principal.vencedores.length > 1 ? `${nomes(principal.vencedores)} empataram${comQual(principal.vencedores[0])}`
    : `${nomes(principal.vencedores)} ganhou${comQual(principal.vencedores[0])}`;
  const resto = todos.length > principal.vencedores.length ? `, e ${nomes(todos.filter((i) => !principal.vencedores.includes(i)))} levou o pote paralelo` : '';
  return { texto: `${quem}${resto}.${pus > 0 ? ` Você perdeu ${fichas(pus)}.` : ''}`, classe: pus > 0 ? 'perdeu' : '' };
}

// ---------- Guia das mãos ----------
// Da mais forte para a mais fraca, com um exemplo de cinco cartas.
const NAIPE = { c: 'copas', e: 'espadas', o: 'ouros', p: 'paus' };
const ler = (texto) => texto.split(' ').map((t) => ({ valor: t.slice(0, -1), naipe: NAIPE[t.at(-1)] }));
export const GUIA = [
  { categoria: 9, texto: 'Do 10 ao ás, tudo do mesmo naipe. É a mão mais forte que existe.', cartas: ler('10c Jc Qc Kc Ac') },
  { categoria: 8, texto: 'Cinco cartas seguidas do mesmo naipe.', cartas: ler('5e 6e 7e 8e 9e') },
  { categoria: 7, texto: 'Quatro cartas de mesmo valor.', cartas: ler('Ke Kc Ko Kp 3o') },
  { categoria: 6, texto: 'Uma trinca e um par juntos.', cartas: ler('Qe Qo Qp 8c 8p') },
  { categoria: 5, texto: 'Cinco cartas do mesmo naipe, em qualquer ordem.', cartas: ler('Ao Jo 8o 6o 2o') },
  { categoria: 4, texto: 'Cinco cartas seguidas, de naipes diferentes. O ás vale antes do 2 ou depois do rei.', cartas: ler('5e 6c 7p 8o 9e') },
  { categoria: 3, texto: 'Três cartas de mesmo valor.', cartas: ler('7e 7c 7p Ko 2p') },
  { categoria: 2, texto: 'Dois pares diferentes.', cartas: ler('Je Jc 4o 4p Ae') },
  { categoria: 1, texto: 'Duas cartas de mesmo valor.', cartas: ler('10e 10o Kp 6c 3e') },
  { categoria: 0, texto: 'Nenhuma combinação: vale a carta mais alta.', cartas: ler('Ae Qo 9p 5c 2e') },
];
