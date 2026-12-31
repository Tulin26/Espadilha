// Transforma o site em aplicativo (PWA): registra o sw.js e cuida do botão "Instalar o aplicativo".
// No Android e no computador o próprio navegador instala. No iPhone só a pessoa pode, então mostramos o caminho.
import { achar, criar } from './util.js';

const jaInstalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPad se apresenta como Mac
const ehCelular = () => ehIphone() || /android/i.test(navigator.userAgent);

let convite = null; // pedido de instalação que o navegador entrega quando aceita instalar
let botao = null;

window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault(); // guarda para abrir quando a pessoa tocar no botão
  convite = evento;
  mostrarBotao();
});
window.addEventListener('appinstalled', () => {
  convite = null;
  if (botao) botao.hidden = true;
});

navigator.serviceWorker?.register('sw.js').catch((erro) => console.warn('O aplicativo não ficou pronto para instalar.', erro));

/** Liga o botão de instalar. Ele só aparece para quem ainda não está no aplicativo e consegue instalar. */
export function ligarInstalacao(elemento) {
  botao = elemento;
  botao.addEventListener('click', instalar);
  mostrarBotao();
}

function mostrarBotao() {
  if (botao) botao.hidden = jaInstalado() || !(convite || ehCelular());
}

async function instalar() {
  if (!convite) {
    mostrarPassos();
    return;
  }
  const pedido = convite;
  convite = null; // cada convite só pode ser usado uma vez
  await pedido.prompt();
}

const PASSOS = {
  iphone: [
    'Abra este site no Safari. Se você veio pelo Instagram ou WhatsApp, escolha abrir no navegador.',
    'Toque em Compartilhar, o quadrado com uma seta para cima.',
    'Escolha “Adicionar à Tela de Início” e confirme em Adicionar.',
  ],
  android: [
    'Abra este site no Chrome. Se você veio pelo Instagram ou WhatsApp, escolha abrir no navegador.',
    'Toque nos três pontinhos, no canto de cima.',
    'Escolha “Instalar aplicativo” ou “Adicionar à tela inicial”.',
  ],
};

function mostrarPassos() {
  const janela = criar('dialog', { classe: 'janela', 'aria-labelledby': 'instalar-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', 'aria-label': 'Fechar', texto: '×', onclick: () => janela.close() }),
    criar('h2', { id: 'instalar-titulo', texto: 'Instale em três passos' }),
    criar('ol', { classe: 'passos' }, ...PASSOS[ehIphone() ? 'iphone' : 'android'].map((texto) => criar('li', {}, criar('span', { texto })))),
    criar('button', { classe: 'botao botao-largo', type: 'button', texto: 'Entendi', onclick: () => janela.close() }));
  janela.addEventListener('click', (evento) => { if (evento.target === janela) janela.close(); });
  janela.addEventListener('close', () => janela.remove());
  achar('body').append(janela);
  janela.showModal();
}
