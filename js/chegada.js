// Quem chega pelo link de um amigo. O código do amigo fica guardado até a pessoa entrar ou criar a conta,
// e aí o site pergunta se ela quer ser amiga dele. Quem decide se vale o presente é o banco (supabase/amigos.sql).
import { gravar, ler } from './armazenamento.js';
import { abrirConviteDe, carregarCarteira } from './banco.js';
import { rosto } from './retratos.js';
import { SEM_CONEXAO } from './supabase.js';
import { achar, avisar, criar, emContos } from './util.js';

const VALIDADE = 7 * 24 * 60 * 60 * 1000;

/** Guarda o código que veio no endereço: "de", nos convites, ou "bar", no link de um boteco. */
export function guardarConvite() {
  const parametros = new URLSearchParams(location.search);
  const codigo = (parametros.get('de') ?? parametros.get('bar') ?? '').trim().toUpperCase();
  if (/^[0-9A-F]{8}$/.test(codigo)) gravar('convite', { codigo, em: Date.now() });
  if (!parametros.has('de')) return;
  parametros.delete('de');
  history.replaceState(null, '', `${location.pathname}${parametros.size ? `?${parametros}` : ''}${location.hash}`);
}

const conviteGuardado = () => {
  const convite = ler('convite');
  return convite && Date.now() - convite.em < VALIDADE ? convite.codigo : null;
};
/** Tem convite esperando a pessoa entrar? */
export const temConvite = () => conviteGuardado() !== null;

/** Depois de entrar: mostra de quem é o convite e pergunta. */
export async function receberConvite() {
  const codigo = conviteGuardado();
  if (!codigo) return;
  let quem;
  try {
    quem = await abrirConviteDe(codigo);
  } catch (erro) {
    if (erro.message !== SEM_CONEXAO) gravar('convite', null); // o código não existe: não pergunta de novo
    return;
  }
  if (quem.eu || (quem.amigos && !quem.presente)) gravar('convite', null);
  else perguntar(codigo, quem);
}

function perguntar(codigo, { nome, visual, presente, rodadas, contos, item }) {
  const erro = criar('p', { classe: 'erro', role: 'alert' });
  const aceitar = criar('button', { classe: 'botao', type: 'button', texto: 'Aceitar', onclick: async () => {
    aceitar.disabled = true;
    try {
      await abrirConviteDe(codigo, true);
      janela.close();
      avisar(presente ? `Você e ${nome} agora são amigos. Jogue ${rodadas} rodadas para liberar o presente dos dois.` : `Você e ${nome} agora são amigos.`);
      carregarCarteira().catch(() => {});
    } catch (falha) {
      erro.textContent = falha.message;
      aceitar.disabled = false;
    }
  } });
  const janela = criar('dialog', { classe: 'janela quem-ve', 'aria-labelledby': 'chegada-titulo' },
    criar('h2', { id: 'chegada-titulo', texto: `${nome} te chamou` }),
    rosto(visual),
    presente && criar('p', { classe: 'chegada-presente' }, criar('strong', { texto: 'Tem presente para os dois' }), `Jogue ${rodadas} rodadas de qualquer jogo. Cada um ganha ${emContos(contos)} e a moldura “${item}”.`),
    criar('p', { texto: 'Aceite para virarem amigos. Um vê quando o outro está no site e em que mesa online está.' }),
    erro,
    criar('div', { classe: 'acoes' }, criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Agora não', onclick: () => janela.close() }), aceitar));
  janela.addEventListener('close', () => { gravar('convite', null); janela.remove(); });
  document.body.append(janela);
  // No primeiro acesso do dia, o presente abre antes: uma janela de cada vez.
  const outra = achar('dialog[open]');
  if (outra) outra.addEventListener('close', () => janela.showModal(), { once: true });
  else janela.showModal();
}
