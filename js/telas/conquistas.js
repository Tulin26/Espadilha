// Tela das conquistas. O progresso e os prêmios vêm do banco (supabase/economia.sql); aqui só mostramos.
import { lerConquistas, pegarConquista } from '../banco.js';
import { amostraDoItem } from '../desenhos.js';
import { mostrarPremios } from '../festa.js';
import { icone } from '../icones.js';
import { montarPagina } from '../layout.js';
import { montarMissoes } from '../missoes.js';
import { achar, avisar, criar, emContos, fichas } from '../util.js';

const GRUPOS = [
  { id: 'salao', nome: 'No salão', icone: 'inicio' },
  { id: 'jogos', nome: 'Em cada jogo', icone: 'truco' },
  { id: 'online', nome: 'Com os amigos', icone: 'online' },
  { id: 'banco', nome: 'No banco e na loja', icone: 'banco' },
];

let conquistas = [];
const estaPronta = ({ valor, meta, pega }) => !pega && valor >= meta;

/** "20 XP e 10 contos". As de nível não dão XP, para uma não puxar a outra. */
const premioDe = ({ xp, contos }) => [xp && `${fichas(xp)} XP`, emContos(contos)].filter(Boolean).join(' e ');

function desenhar() {
  const prontas = conquistas.filter(estaPronta);
  achar('#resumo').textContent = `Você completou ${conquistas.filter((c) => c.pega).length} de ${conquistas.length}. Cada uma dá XP, contos ou um item.`;
  achar('#pegar-tudo').disabled = prontas.length === 0;
  achar('#pegar-tudo').textContent = prontas.length > 1 ? `Pegar os ${prontas.length} prêmios` : prontas.length === 1 ? 'Pegar o prêmio' : 'Nada para pegar agora';
  achar('#grupos').replaceChildren(...GRUPOS.map((grupo) => criar('section', {},
    criar('h2', { html: icone(grupo.icone) }, grupo.nome),
    criar('ul', {}, ...conquistas.filter((c) => c.grupo === grupo.id).map(cartao)))));
}

function cartao(conquista) {
  const { nome, texto, valor, meta, pega, item } = conquista;
  const pronta = estaPronta(conquista);
  return criar('li', { classe: pega ? 'pega' : pronta ? 'pronta' : '' },
    item ? amostraDoItem(item) : criar('div', { classe: 'medalha', 'aria-hidden': 'true', html: icone('conquistas') }),
    criar('div', { classe: 'conquista-texto' },
      criar('h3', { texto: nome }),
      criar('p', { texto }),
      criar('p', { classe: 'conquista-premio', texto: item ? `${premioDe(conquista)}, mais “${item.nome}”` : premioDe(conquista) })),
    pronta
      ? criar('button', { classe: 'botao', type: 'button', texto: 'Pegar', 'aria-label': `Pegar o prêmio de ${nome}`, onclick: () => pegar([conquista]) })
      : criar('div', { classe: 'andamento' },
        !pega && criar('progress', { max: meta, value: valor, 'aria-label': `Progresso de ${nome}` }),
        criar('small', { texto: pega ? 'Completa' : `${fichas(valor)} de ${fichas(meta)}` })));
}

/** Pega uma ou todas e mostra a janela com a soma. */
async function pegar(quais) {
  for (const botao of document.querySelectorAll('.grupos .botao, #pegar-tudo')) botao.disabled = true;
  try {
    await pegarConquista(quais.length === 1 ? quais[0].id : null);
    const somar = (campo) => quais.reduce((soma, conquista) => soma + conquista[campo], 0);
    mostrarPremios({
      titulo: quais.length === 1 ? quais[0].nome : `${quais.length} conquistas`,
      total: somar('contos'), moeda: 'contos', xp: somar('xp'), itens: quais.map((c) => c.item).filter(Boolean),
    });
    conquistas = await lerConquistas();
  } catch (erro) {
    avisar(erro.message);
  }
  desenhar();
}

if (await montarPagina({ exigeLogin: true })) {
  montarMissoes(achar('#missoes')).catch((erro) => avisar(erro.message));
  try {
    conquistas = await lerConquistas();
    achar('#pegar-tudo').addEventListener('click', () => pegar(conquistas.filter(estaPronta)));
    desenhar();
  } catch (erro) {
    avisar(erro.message);
  }
}
