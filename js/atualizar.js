// Mantém o aplicativo na versão mais nova. O celular guarda a tela aberta por muito tempo e, quando a pessoa volta,
// mostra a mesma de antes, sem buscar nada. Aqui a página compara a versão dela (js/versao.js) com a que está no ar.
import { avisar, criar } from './util.js';
import { VERSAO } from './versao.js';

const ESPERA = 2 * 60 * 1000; // com a tela aberta, confere a cada 2 minutos
const TENTATIVA = 'versao-tentada'; // evita recarregar sem parar se a versão nova não chegar

let adiada = false; // a pessoa fechou o aviso: nesta página, ele não volta

/** O código da versão que está no ar agora, sem usar nada guardado no aparelho. */
async function versaoNoAr() {
  const resposta = await fetch('js/versao.js', { cache: 'no-store' });
  return resposta.ok ? /codigo: '(\w+)'/.exec(await resposta.text())?.[1] : undefined;
}

/** Busca de novo os arquivos que esta página usa, para nenhum sair da memória do aparelho, e recarrega. */
async function atualizar() {
  document.body.inert = true; // ninguém começa uma rodada que vai se perder
  avisar('Atualizando para a versão nova…');
  const usados = performance.getEntriesByType('resource').map(({ name }) => name).filter((endereco) => endereco.startsWith(location.origin) && /\.(js|css)$/.test(endereco));
  const pagina = location.href.split('#')[0];
  const buscas = [...new Set([pagina, ...usados])].map((endereco) => fetch(endereco, { cache: 'reload' }));
  await Promise.race([Promise.allSettled(buscas), new Promise((pronto) => { setTimeout(pronto, 6000); })]);
  location.reload();
}

/** Recarregar sozinho só quando não atrapalha: nada digitado e nenhuma janela aberta. */
let digitou = false;
addEventListener('input', () => { digitou = true; }, true);
const livre = () => !document.querySelector('dialog[open]')
  && !(digitou && [...document.querySelectorAll('input, textarea')].some((campo) => campo.value !== campo.defaultValue));

function mostrarBarra() {
  if (adiada || document.querySelector('.versao-nova')) return;
  const barra = criar('div', { classe: 'versao-nova', role: 'status' },
    criar('span', { texto: 'Saiu uma versão nova.' }),
    criar('button', { classe: 'botao', type: 'button', texto: 'Atualizar', onclick: atualizar }),
    criar('button', { classe: 'versao-depois', type: 'button', 'aria-label': 'Atualizar depois', texto: '×', onclick: () => { adiada = true; barra.remove(); } }));
  document.body.append(barra);
}

/** Quando sozinho() diz que sim, a página se atualiza sem perguntar. Senão, só mostra o aviso com o botão. */
async function conferir(sozinho) {
  const nova = await versaoNoAr().catch(() => undefined); // sem internet: fica para a próxima
  if (!nova || nova === VERSAO.codigo) return;
  if (sozinho() && livre() && sessionStorage.getItem(TENTATIVA) !== nova) {
    sessionStorage.setItem(TENTATIVA, nova);
    atualizar();
  } else mostrarBarra();
}

/** "emJogo" diz se a página pode ter uma rodada aberta: nela, a pessoa escolhe a hora de atualizar. */
export function cuidarDaVersao(emJogo) {
  const abriu = Date.now();
  conferir(() => !emJogo || Date.now() - abriu < 1500); // a página acabou de abrir: se a resposta vem logo, nenhuma rodada começou
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(() => !emJogo); });
  addEventListener('pageshow', (evento) => { if (evento.persisted) conferir(() => !emJogo); });
  setInterval(() => { if (!document.hidden) conferir(() => false); }, ESPERA);
}

/** Botão do rodapé: mostra de quando é a versão e procura uma mais nova. */
export const botaoDaVersao = () => criar('button', {
  classe: 'versao', type: 'button', texto: `Versão de ${VERSAO.data}. Procurar atualização`,
  onclick: async () => {
    const nova = await versaoNoAr().catch(() => undefined);
    if (!nova) avisar('Não deu para conferir agora. Veja a internet e tente de novo.');
    else if (nova === VERSAO.codigo) avisar('Você já está na versão mais nova.');
    else atualizar();
  },
});
