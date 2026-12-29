// Tela do nível e do passe do mês. As contas são do banco (supabase/passe.sql); aqui só mostramos.
import { lerCarteira, lerPasse, pegarNivel, pegarPasse } from '../banco.js';
import { JOGOS, amostraDoItem, fichasEmpilhadas } from '../desenhos.js';
import { cartaDoNivel, mostrarPremios, resumoDoPremio } from '../festa.js';
import { montarPagina } from '../layout.js';
import { PATENTES, patenteDoNivel } from '../regras/nivel.js';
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
  achar('#nivel-carta').replaceChildren(cartaDoNivel(numero));
  achar('#nivel-titulo').textContent = `Nível ${numero}, ${patenteDoNivel(numero).nome}`;
  achar('#nivel-barra').max = ate - de;
  achar('#nivel-barra').value = xp - de;
  achar('#nivel-texto').textContent = `${fichas(xp - de)} de ${fichas(ate - de)} XP. Faltam ${fichas(ate - xp)} XP para o nível ${numero + 1}, que dá ${fichas(proximo)} fichas.`;
  achar('#pegar-nivel').hidden = total === 0;
  achar('#pegar-nivel').textContent = `Pegar ${resumoDoPremio(total, itens)}`;

  // Marcos: a primeira patente e todos os níveis que dão item.
  const marcos = [{ nivel: PATENTES[0].desde }, ...niveis];
  achar('#marcos').replaceChildren(...marcos.map((marco) => cartaDoMarco(marco, numero)));
}

function cartaDoMarco({ nivel, item }, atual) {
  const patente = PATENTES.find(({ desde }) => desde === nivel);
  const falta = nivel - atual;
  return criar('li', { classe: falta <= 0 ? 'alcancado' : '' },
    cartaDoNivel(nivel),
    item && amostraDoItem(item),
    criar('div', { classe: 'marco-texto' },
      criar('strong', { texto: patente ? patente.nome : `Nível ${nivel}` }),
      criar('small', { texto: item ? `Dá o item “${item.nome}”` : 'Todo mundo começa aqui' }),
      criar('small', { classe: 'estado', texto: falta <= 0 ? 'Alcançado' : falta === 1 ? 'Falta 1 nível' : `Faltam ${falta} níveis` })));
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
      criar('a', { href: `${jogo.id}.html` },
        criar('span', { classe: `mini cor-${jogo.id}`, 'aria-hidden': 'true', texto: jogo.letra }),
        jogo.nome,
        criar('strong', { texto: `${dados.xp[jogo.id]} XP` })))));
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
