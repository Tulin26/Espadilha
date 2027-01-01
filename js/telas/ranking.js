// Tela do ranking da semana. Quem conta o XP e paga os prêmios é o banco (supabase/ranking.sql); aqui só mostramos.
import { esconderNome, lerRanking, pegarRanking } from '../banco.js';
import { abrirConvite } from '../convite.js';
import { mostrarPremios } from '../festa.js';
import { montarPagina } from '../layout.js';
import { nivelComRank } from '../regras/nivel.js';
import { rosto } from '../retratos.js';
import { achar, avisar, criar, emContos, fichas } from '../util.js';

const VAGAS = 3; // lugares do pódio
let ranking = null;
let acabaEm = 0;
let buscando = false;

async function buscar() {
  if (buscando) return;
  buscando = true;
  try {
    ranking = await lerRanking();
    acabaEm = Date.now() + (ranking.acaba_em + 2) * 1000;
    desenhar();
  } finally {
    buscando = false;
  }
}

function desenhar() {
  const { lista, eu, campeoes, premio, minimo, pessoas, escondido } = ranking;
  achar('#podio').replaceChildren(...Array.from({ length: VAGAS }, (_, i) => degrau(lista[i], i + 1)));
  achar('#lista').replaceChildren(...lista.slice(VAGAS).map(linha));
  achar('#lista').hidden = lista.length <= VAGAS;

  // Quem já aparece na lista não precisa de outra linha: só do recado do que falta para subir.
  const naLista = eu && eu.posicao <= lista.length;
  achar('#eu').hidden = false;
  achar('#eu').replaceChildren(...[
    eu && !naLista && linha(eu),
    criar('p', { texto: recadoPara(eu, pessoas, minimo) }),
  ].filter(Boolean));

  achar('#campeoes').hidden = campeoes.length === 0;
  achar('#campeoes ol').replaceChildren(...campeoes.map((pessoa) => criar('li', { classe: `lugar-${pessoa.posicao}` },
    criar('b', { texto: `${pessoa.posicao}º` }), rosto(pessoa.visual), criar('span', { texto: pessoa.nome }), criar('small', { texto: `${fichas(pessoa.xp)} XP` }))));

  achar('#premio').hidden = !premio;
  if (premio) {
    achar('#premio').replaceChildren(
      criar('p', {}, criar('strong', { texto: `Você ficou em ${premio.posicao}º na semana passada!` }), criar('small', { texto: `Foram ${fichas(premio.xp)} XP. O prêmio espera até domingo.` })),
      criar('button', { classe: 'botao', type: 'button', texto: `Pegar ${emContos(premio.contos)}`, onclick: pegar }));
  }
  achar('#regras').replaceChildren(...[
    'O 1º lugar ganha 500 contos, o 2º ganha 300 e o 3º ganha 200. Do 4º ao 10º são 100 contos para cada um.',
    `Para receber, é preciso ter feito pelo menos ${minimo} XP na semana.`,
    'O XP vem das rodadas, das missões e das conquistas. No empate, fica na frente quem chegou primeiro.',
    'O prêmio aparece aqui na segunda-feira e pode ser pego até o domingo seguinte.',
    'Os outros veem seu primeiro nome, seu nível e seu retrato. Sua foto só aparece nas mesas online, se você deixar.',
  ].map((texto) => criar('li', { texto })));
  achar('#esconder').checked = escondido;
  andar();
}

function recadoPara(eu, pessoas, minimo) {
  if (!eu) return 'Você ainda não ganhou XP nesta semana. Termine uma rodada de qualquer jogo para entrar.';
  if (eu.contos > 0 && eu.xp < minimo) return `Você está em ${eu.posicao}º. Faltam ${fichas(minimo - eu.xp)} XP para valer prêmio.`;
  if (eu.posicao === 1) return pessoas > 1 ? 'Você está na frente. Continue jogando para não perder o lugar.' : 'Por enquanto só você jogou nesta semana. Chame os amigos.';
  return `Você está em ${eu.posicao}º de ${pessoas}. ${eu.falta === 1 ? 'Falta 1 XP' : `Faltam ${fichas(eu.falta)} XP`} para passar quem está na sua frente.`;
}

function degrau(pessoa, posicao) {
  return criar('li', { classe: `lugar-${posicao} ${pessoa?.eu ? 'eu' : ''}` },
    pessoa ? rosto(pessoa.visual) : criar('span', { classe: 'vaga', 'aria-hidden': 'true', texto: '?' }),
    criar('strong', { texto: pessoa ? nomeDe(pessoa) : 'Vaga livre' }),
    criar('span', { classe: 'podio-xp', texto: pessoa ? `${fichas(pessoa.xp)} XP` : '' }),
    criar('div', { classe: 'podio-base' }, criar('b', { texto: `${posicao}º` }), criar('small', { texto: emContos([500, 300, 200][posicao - 1]) })));
}

function linha(pessoa) {
  return criar(pessoa.posicao <= ranking.lista.length ? 'li' : 'div', { classe: `ranking-linha ${pessoa.eu ? 'eu' : ''}` },
    criar('b', { texto: `${pessoa.posicao}º` }),
    rosto(pessoa.visual),
    criar('span', { classe: 'ranking-nome' }, criar('strong', { texto: nomeDe(pessoa) }), criar('small', { texto: nivelComRank(pessoa.nivel) })),
    criar('span', { classe: 'ranking-xp' }, criar('strong', { texto: `${fichas(pessoa.xp)} XP` }), pessoa.contos > 0 && criar('small', { texto: emContos(pessoa.contos) })));
}

const nomeDe = ({ nome, eu }) => (eu ? `${nome} (você)` : nome);

async function pegar(evento) {
  const { contos, posicao } = ranking.premio;
  evento.target.disabled = true;
  try {
    await pegarRanking();
    mostrarPremios({ titulo: `${posicao}º lugar da semana!`, total: contos, moeda: 'contos' });
    await buscar();
  } catch (erro) {
    evento.target.disabled = false;
    avisar(erro.message);
  }
}

function andar() {
  const minutos = Math.max(0, Math.ceil((acabaEm - Date.now()) / 60000));
  const [dias, horas] = [Math.floor(minutos / 1440), Math.floor(minutos / 60) % 24];
  achar('#prazo').textContent = dias > 0 ? `Acaba em ${dias} d ${horas} h.` : horas > 0 ? `Acaba em ${horas} h ${minutos % 60} min.` : `Acaba em ${minutos} min.`;
  if (Date.now() > acabaEm && !document.hidden) buscar().catch(console.error); // virou a semana
}

const usuario = await montarPagina({ exigeLogin: true });
if (usuario) {
  achar('#chamar').addEventListener('click', () => abrirConvite({ de: usuario.nome }));
  achar('#esconder').addEventListener('change', async (evento) => {
    evento.target.disabled = true;
    try {
      await esconderNome(evento.target.checked);
      await buscar();
    } catch (erro) {
      evento.target.checked = !evento.target.checked;
      avisar(erro.message);
    }
    evento.target.disabled = false;
  });
  buscar().then(() => {
    setInterval(andar, 15000);
    setInterval(() => { if (!document.hidden) buscar().catch(() => {}); }, 60000); // os outros continuam jogando
    document.addEventListener('visibilitychange', () => { if (!document.hidden) buscar().catch(() => {}); });
  }).catch((erro) => avisar(erro.message));
}
