// Tela do nível e do passe do mês. As contas são do banco (supabase/passe.sql); aqui só mostramos.
import { lerCarteira, lerPasse, pegarNivel, pegarPasse } from '../banco.js';
import { JOGOS, amostraDoItem, emblemaDoRank, fichasEmpilhadas } from '../desenhos.js';
import { cartaDoNivel, mostrarPremios, resumoDoPremio } from '../festa.js';
import { icone } from '../icones.js';
import { montarPagina } from '../layout.js';
import { RANKS, faixaDoRank, proximoRank, rankDoNivel } from '../regras/nivel.js';
import { achar, avisar, criar, fichas } from '../util.js';

const XP_DA_ETAPA = 100;

let etapas = [];
let niveis = []; // níveis que dão um item

function desenhar() {
  const { nivel, passe } = lerCarteira();
  desenharNivel(nivel);

  const data = new Date(`${passe.fim}T12:00:00`); // meio-dia, para o fuso não mudar o dia
  const mes = data.toLocaleDateString('pt-BR', { month: 'long' });
  achar('#passe-titulo').textContent = `Passe de ${mes}`;
  achar('#passe-prazo').textContent = `Vai até ${data.getDate()} de ${mes}`;
  achar('#passe-texto').textContent = passe.etapa === etapas.length
    ? `Você completou as ${etapas.length} etapas. O próximo passe começa no dia 1º.`
    : `Faltam ${XP_DA_ETAPA - passe.xp % XP_DA_ETAPA} XP para a etapa ${passe.etapa + 1}.`;

  const paraPegar = etapas.slice(passe.pego, passe.etapa);
  achar('#pegar').disabled = paraPegar.length === 0;
  achar('#pegar').textContent = paraPegar.length === 0 ? 'Nada para pegar agora' : `Pegar ${resumoDoPremio(...somar(paraPegar))}`;
  achar('#etapas').replaceChildren(...etapas.map((etapa) => cartaDaEtapa(etapa, passe)));
}

function desenharNivel({ numero, xp, de, ate, fichas: total, itens, proximo }) {
  const rank = rankDoNivel(numero);
  const depois = proximoRank(rank);
  achar('#nivel-carta').replaceChildren(cartaDoNivel(numero));
  achar('#nivel-titulo').textContent = `Nível ${numero}`;
  achar('#nivel-rank').className = `etiqueta-rank rank-${rank.id}`;
  achar('#nivel-rank').textContent = `Rank ${rank.nome}`;
  achar('#rank-texto').textContent = depois ? `${faltam(depois.desde - numero)} para o rank ${depois.nome}.` : 'Você está no rank mais alto do jogo.';
  achar('#nivel-barra').max = ate - de;
  achar('#nivel-barra').value = xp - de;
  achar('#nivel-texto').textContent = `${fichas(xp - de)} de ${fichas(ate - de)} XP. Faltam ${fichas(ate - xp)} XP para o nível ${numero + 1}, que dá ${fichas(proximo)} fichas.`;
  achar('#pegar-nivel').hidden = total === 0;
  achar('#pegar-nivel').textContent = `Pegar ${resumoDoPremio(total, itens)}`;

  achar('#ranks').replaceChildren(...RANKS.map((cada) => linhaDoRank(cada, rank, numero)));
}

const faltam = (niveisQueFaltam) => (niveisQueFaltam === 1 ? 'Falta 1 nível' : `Faltam ${niveisQueFaltam} níveis`);

/** Um rank da lista: o emblema, de que nível a que nível vai, o item que ele dá e se a pessoa já chegou. */
function linhaDoRank(rank, atual, numero) {
  const item = niveis.find(({ nivel }) => nivel === rank.desde)?.item;
  const [classe, estado] = rank === atual ? ['atual', 'Você está aqui'] : numero > rank.desde ? ['alcancado', 'Alcançado'] : ['', faltam(rank.desde - numero)];
  return criar('li', { classe: `rank-${rank.id} ${classe}`, 'aria-current': rank === atual ? 'true' : null },
    criar('div', { classe: 'emblema', html: emblemaDoRank(rank) }),
    criar('div', { classe: 'rank-nome' }, criar('strong', { texto: rank.nome }), criar('span', { texto: faixaDoRank(rank) }), criar('small', { classe: 'estado', texto: estado })),
    item && criar('div', { classe: 'rank-item' }, amostraDoItem(item), criar('small', { texto: item.nome })));
}

function cartaDaEtapa({ etapa, fichas: valor, item }, passe) {
  let classe = '';
  let estado = `${fichas(etapa * XP_DA_ETAPA)} XP`;
  if (etapa <= passe.pego) [classe, estado] = ['pega', 'Pego'];
  else if (etapa <= passe.etapa) [classe, estado] = ['liberada', 'Liberado'];
  else if (etapa === passe.etapa + 1) classe = 'proxima';
  // Na próxima etapa, o fundo enche conforme a pessoa ganha XP.
  const parte = classe === 'proxima' ? `--parte: ${passe.xp % XP_DA_ETAPA}%` : null;
  return criar('li', { classe: `${classe} ${item ? 'com-item' : ''}`, style: parte },
    item && amostraDoItem(item),
    criar('span', { classe: 'numero', texto: `Etapa ${etapa}` }),
    !item && criar('div', { classe: 'montinho', 'aria-hidden': 'true', html: fichasEmpilhadas(Math.round(etapa * 0.75)) }), // quanto mais longe, mais fichas
    criar('strong', { classe: 'valor', texto: fichas(valor) }, criar('small', { texto: item ? `fichas e “${item.nome}”` : 'fichas' })),
    criar('span', { classe: 'estado', texto: estado }));
}

/** Soma várias etapas: devolve [total de fichas, itens]. */
const somar = (lista) => [
  lista.reduce((soma, etapa) => soma + etapa.fichas, 0),
  lista.filter((etapa) => etapa.item).map((etapa) => etapa.item),
];

/** Faz o pedido ao banco e mostra a janela com o que a pessoa ganhou. */
async function pegar(botao, pedir, titulo, total, itens) {
  botao.disabled = true;
  try {
    await pedir();
    mostrarPremios({ titulo, total, itens });
  } catch (erro) {
    avisar(erro.message);
  }
  botao.disabled = false;
  desenhar();
}

if (await montarPagina({ exigeLogin: true })) {
  try {
    const dados = await lerPasse();
    etapas = dados.etapas;
    niveis = dados.niveis;
    achar('#xp-jogos').append(...JOGOS.map((jogo) => criar('li', {},
      criar('a', { href: `${jogo.id}.html`, html: icone(jogo.id) },
        criar('span', { texto: jogo.nome }), criar('strong', { texto: `${dados.xp[jogo.id]} XP` })))));
    achar('#pegar').addEventListener('click', (evento) => {
      const { passe } = lerCarteira();
      pegar(evento.currentTarget, pegarPasse, 'Prêmios do passe', ...somar(etapas.slice(passe.pego, passe.etapa)));
    });
    achar('#pegar-nivel').addEventListener('click', (evento) => {
      const { nivel } = lerCarteira();
      pegar(evento.currentTarget, pegarNivel, `Prêmio do nível ${nivel.numero}`, nivel.fichas, nivel.itens);
    });
    window.addEventListener('carteira', desenhar);
    desenhar();
  } catch (erro) {
    avisar(erro.message);
  }
}
