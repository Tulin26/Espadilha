// Tela do nível e do passe do mês. As contas são do banco (supabase/passe.sql); aqui só mostramos.
import { lerCarteira, lerPasse, pegarPasse } from '../banco.js';
import { JOGOS, amostraDoItem } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { achar, avisar, criar, fichas } from '../util.js';

const XP_DA_ETAPA = 100;

let etapas = [];

function desenhar() {
  const { nivel, passe } = lerCarteira();
  desenharNivel(nivel);

  const data = new Date(`${passe.fim}T12:00:00`); // meio-dia, para o fuso não mudar o dia
  const mes = data.toLocaleDateString('pt-BR', { month: 'long' });
  achar('#passe-titulo').textContent = `Passe de ${mes}`;
  achar('#passe-texto').textContent = passe.etapa === etapas.length
    ? `Você completou as ${etapas.length} etapas. O próximo passe começa no dia 1º.`
    : `Faltam ${XP_DA_ETAPA - passe.xp % XP_DA_ETAPA} XP para a etapa ${passe.etapa + 1}. Vai até ${data.getDate()} de ${mes}.`;

  const paraPegar = etapas.slice(passe.pego, passe.etapa);
  achar('#pegar').disabled = paraPegar.length === 0;
  achar('#pegar').textContent = paraPegar.length === 0 ? 'Nada para pegar agora' : `Pegar ${resumo(paraPegar)}`;
  achar('#etapas').replaceChildren(...etapas.map((etapa) => cartaDaEtapa(etapa, passe)));
}

function desenharNivel({ numero, xp, de, ate }) {
  achar('#nivel-numero').textContent = numero;
  achar('#nivel-titulo').textContent = `Nível ${numero}`;
  achar('#nivel-barra').max = ate - de;
  achar('#nivel-barra').value = xp - de;
  achar('#nivel-texto').textContent = `${fichas(xp - de)} de ${fichas(ate - de)} XP. Faltam ${fichas(ate - xp)} para o nível ${numero + 1}.`;
}

function cartaDaEtapa({ etapa, fichas: valor, item }, passe) {
  let classe = '';
  let estado = `${fichas(etapa * XP_DA_ETAPA)} XP`;
  if (etapa <= passe.pego) [classe, estado] = ['pega', 'Pego'];
  else if (etapa <= passe.etapa) [classe, estado] = ['liberada', 'Liberado'];
  else if (etapa === passe.etapa + 1) classe = 'proxima';
  return criar('li', { classe },
    criar('span', { classe: 'numero', texto: `Etapa ${etapa}` }),
    criar('strong', { classe: 'valor', texto: fichas(valor) }, criar('small', { texto: item ? `fichas e “${item.nome}”` : 'fichas' })),
    item && amostraDoItem(item),
    criar('span', { classe: 'estado', texto: estado }));
}

/** "900 fichas" ou "3.500 fichas e 1 item". */
function resumo(lista) {
  const total = lista.reduce((soma, etapa) => soma + etapa.fichas, 0);
  const itens = lista.filter((etapa) => etapa.item).length;
  return `${fichas(total)} fichas${itens ? ` e ${itens} ${itens === 1 ? 'item' : 'itens'}` : ''}`;
}

async function pegar() {
  const { passe } = lerCarteira();
  const lista = etapas.slice(passe.pego, passe.etapa);
  achar('#pegar').disabled = true;
  try {
    await pegarPasse();
    const temItem = lista.some((etapa) => etapa.item);
    achar('#recado').textContent = `Você pegou ${resumo(lista)}.${temItem ? ' Os itens estão na loja, prontos para usar.' : ''}`;
  } catch (erro) {
    avisar(erro.message);
    desenhar();
  }
}

if (await montarPagina({ exigeLogin: true })) {
  try {
    const { etapas: lista, xp } = await lerPasse();
    etapas = lista;
    achar('#xp-jogos').append(...JOGOS.map((jogo) => criar('li', {},
      criar('a', { href: `${jogo.id}.html` },
        criar('span', { classe: `mini cor-${jogo.id}`, 'aria-hidden': 'true', texto: jogo.letra }),
        jogo.nome,
        criar('strong', { texto: `${xp[jogo.id]} XP` })))));
    achar('#pegar').addEventListener('click', pegar);
    window.addEventListener('carteira', desenhar);
    desenhar();
  } catch (erro) {
    avisar(erro.message);
  }
}
