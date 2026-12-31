// Missões do dia: três por dia, e um prêmio a mais para quem completa todas.
// Quem conta e paga é o banco (supabase/economia.sql). Aqui só mostramos, na página inicial e na das conquistas.
import { lerMissoes, pegarMissao } from './banco.js';
import { MACO_DE_CONTOS } from './desenhos.js';
import { mostrarPremios } from './festa.js';
import { icone } from './icones.js';
import { achar, avisar, criar, emContos, fichas } from './util.js';

const ICONE_DO_GRUPO = { salao: 'inicio', banco: 'banco' };
/** Cada missão mostra o ícone da página para onde ela leva. */
const iconeDa = ({ grupo, pagina }) => icone(grupo === 'jogo' || pagina === 'online.html' ? pagina.replace('.html', '') : ICONE_DO_GRUPO[grupo]);
const estaPronta = ({ valor, meta, pega }) => !pega && valor >= meta;

/** Preenche a seção com as missões de hoje e cuida dos botões. */
export async function montarMissoes(secao) {
  const lista = criar('ul', { classe: 'missoes-lista' });
  const prazo = criar('span', { classe: 'missoes-prazo' });
  const todas = criar('div', { classe: 'missoes-todas' });
  let missoes = [];
  let acabaEm = 0;
  let buscando = false;

  async function buscar() {
    if (buscando) return;
    buscando = true;
    try {
      const { lista: novas, acaba_em: segundos } = await lerMissoes();
      missoes = novas;
      acabaEm = Date.now() + (segundos + 2) * 1000;
      desenhar();
    } finally {
      buscando = false;
    }
  }

  async function pegar(missao, botao) {
    botao.disabled = true;
    try {
      await pegarMissao(missao.id);
      mostrarPremios({ titulo: missao.grupo === 'bonus' ? 'Três missões completas!' : 'Missão completa!', total: missao.contos, moeda: 'contos', xp: missao.xp });
      await buscar();
    } catch (erro) {
      botao.disabled = false;
      avisar(erro.message);
    }
  }
  const botaoDePegar = (missao) => criar('button', { classe: 'botao', type: 'button', texto: 'Pegar', 'aria-label': `Pegar o prêmio: ${missao.texto}`, onclick: (evento) => pegar(missao, evento.target) });

  function desenhar() {
    lista.replaceChildren(...missoes.filter((missao) => missao.grupo !== 'bonus').map((missao) => {
      const { texto, valor, meta, pega, xp, contos, pagina } = missao;
      return criar('li', { classe: pega ? 'pega' : estaPronta(missao) ? 'pronta' : '' },
        criar('span', { classe: 'missao-icone', html: iconeDa(missao) }),
        criar('div', { classe: 'missao-texto' },
          criar('strong', { texto }),
          criar('small', { texto: `${emContos(contos)} e ${xp} XP` })),
        pega ? criar('span', { classe: 'missao-feita', texto: 'Feita' }) : estaPronta(missao) ? botaoDePegar(missao) : criar('a', { classe: 'botao botao-claro', href: pagina, texto: 'Ir', 'aria-label': `Ir para: ${texto}` }),
        !pega && criar('div', { classe: 'missao-andamento' },
          criar('progress', { max: meta, value: valor, 'aria-label': `Progresso: ${texto}` }), criar('small', { texto: `${fichas(valor)} de ${fichas(meta)}` })));
    }));
    const bonus = missoes.find((missao) => missao.grupo === 'bonus');
    todas.className = `missoes-todas ${bonus.pega ? 'pega' : estaPronta(bonus) ? 'pronta' : ''}`;
    todas.replaceChildren(...[
      criar('span', { classe: 'missao-icone', html: MACO_DE_CONTOS }),
      criar('div', { classe: 'missao-texto' },
        criar('strong', { texto: bonus.pega ? 'Tudo feito por hoje. Amanhã tem mais.' : `Pegue as três e ganhe mais ${emContos(bonus.contos)} e ${bonus.xp} XP` }),
        !bonus.pega && criar('small', { texto: `${bonus.valor} de ${bonus.meta} pegas` })),
      estaPronta(bonus) && botaoDePegar(bonus),
    ].filter(Boolean));
    andar();
  }

  function andar() {
    const minutos = Math.max(0, Math.ceil((acabaEm - Date.now()) / 60000));
    prazo.textContent = minutos >= 60 ? `Trocam em ${Math.floor(minutos / 60)} h ${minutos % 60} min` : `Trocam em ${minutos} min`;
    if (Date.now() > acabaEm && !document.hidden) buscar().catch(console.error); // virou o dia
  }

  await buscar();
  secao.append(criar('header', {}, criar('h2', { texto: 'Missões de hoje' }), prazo), lista, todas);
  secao.hidden = false;
  setInterval(andar, 15000);
  // Voltou de um jogo pelo botão do navegador, ou de outra aba: o progresso pode ter mudado.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) buscar().catch(() => {}); });
  addEventListener('pageshow', (evento) => { if (evento.persisted) buscar().catch(() => {}); });
  if (location.hash === '#missoes') achar('#missoes')?.scrollIntoView();
}
