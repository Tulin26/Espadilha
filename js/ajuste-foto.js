// Janela para encaixar a foto na moldura: a pessoa arrasta e aproxima até o rosto ficar no pontilhado.
// Assim o chapéu, os óculos e o colar caem no lugar certo em qualquer foto. O resultado continua sendo só uma imagem de 200x200.
import { rosto } from './retratos.js';
import { criarSVG } from './tracos.js';
import { criar } from './util.js';

const LADO = 200; // tamanho da foto que vai ser guardada
const LADO_DE_TRABALHO = 900; // foto de celular é enorme: diminui antes, para arrastar sem travar
const ZOOM = { menor: 0.5, maior: 4 }; // 1 é a foto cobrindo o quadro todo
const ROSTO = '<ellipse cx="50" cy="48.5" rx="16.5" ry="23.5" fill="none" stroke="#0008" stroke-width="2.4"/><ellipse cx="50" cy="48.5" rx="16.5" ry="23.5" fill="none" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 2.4"/>';

const entre = (valor, menor, maior) => Math.min(Math.max(valor, menor), maior);

/** Abre a imagem escolhida ou a foto já guardada. */
async function abrirImagem(origem) {
  if (origem.type && !origem.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  try {
    const imagem = await createImageBitmap(origem);
    const escala = Math.min(1, LADO_DE_TRABALHO / Math.min(imagem.width, imagem.height));
    const quadro = criar('canvas', { width: Math.round(imagem.width * escala), height: Math.round(imagem.height * escala) });
    const pincel = quadro.getContext('2d');
    pincel.fillStyle = '#fff'; // PNG transparente ficaria preto
    pincel.fillRect(0, 0, quadro.width, quadro.height);
    pincel.imageSmoothingQuality = 'high';
    pincel.drawImage(imagem, 0, 0, quadro.width, quadro.height);
    return quadro;
  } catch {
    throw new Error('Não deu para abrir esta imagem. Tente outra, em JPG ou PNG.');
  }
}

/** Fundo borrado para quando a foto fica menor que o quadro: a própria foto, encolhida a 8x8 e esticada. */
function fundoBorrado(imagem) {
  const fundo = criar('canvas', { width: 8, height: 8 });
  const lado = Math.min(imagem.width, imagem.height);
  fundo.getContext('2d').drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 8, 8);
  return fundo;
}

/**
 * Abre a janela de ajuste. "origem" é um arquivo de imagem (File ou Blob), "visual" é o que a pessoa usa
 * e "pronto" recebe a foto final. Fechar a janela não muda nada.
 * A imagem é desenhada de novo, então os dados escondidos no arquivo, como o lugar onde foi tirada, não vão junto.
 */
export async function ajustarFoto(origem, visual, pronto) {
  const imagem = await abrirImagem(origem);
  const fundo = fundoBorrado(imagem);
  const tela = criar('canvas', { width: LADO * 2, height: LADO * 2 });
  let zoom = 1;
  let [x, y] = [imagem.width / 2, imagem.height / 2]; // ponto da foto que fica no meio do quadro

  const pintar = (quadro) => {
    const pincel = quadro.getContext('2d');
    const lado = quadro.width;
    const escala = (lado / Math.min(imagem.width, imagem.height)) * zoom;
    pincel.imageSmoothingQuality = 'high';
    pincel.drawImage(fundo, 0, 0, lado, lado);
    pincel.drawImage(imagem, lado / 2 - x * escala, lado / 2 - y * escala, imagem.width * escala, imagem.height * escala);
  };
  const mudar = (novoX, novoY, novoZoom = zoom) => {
    zoom = entre(novoZoom, ZOOM.menor, ZOOM.maior);
    x = entre(novoX, 0, imagem.width);
    y = entre(novoY, 0, imagem.height);
    controle.value = Math.log2(zoom);
    pintar(tela);
  };

  const controle = criar('input', { id: 'zoom-da-foto', type: 'range', min: Math.log2(ZOOM.menor), max: Math.log2(ZOOM.maior), step: 0.02, value: 0, oninput: () => mudar(x, y, 2 ** controle.value) });
  const quadro = rosto({ ...visual, foto: tela });
  quadro.removeAttribute('aria-hidden');
  quadro.tabIndex = 0;
  quadro.setAttribute('role', 'group');
  quadro.setAttribute('aria-label', 'Sua foto. Arraste ou use as setas para mover.');
  tela.parentElement.insertAdjacentHTML('beforeend', criarSVG('0 0 100 100', ROSTO, 'por-cima'));

  // Um dedo arrasta e dois aproximam. Tudo é medido em pontos da foto.
  const dedos = new Map();
  const naFoto = (pontos) => pontos / ((tela.clientWidth / Math.min(imagem.width, imagem.height)) * zoom);
  const distancia = () => { const [a, b] = dedos.values(); return Math.hypot(a.x - b.x, a.y - b.y); };
  quadro.addEventListener('pointerdown', (evento) => {
    quadro.setPointerCapture(evento.pointerId);
    if (dedos.size < 2) dedos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
  });
  quadro.addEventListener('pointermove', (evento) => {
    const antes = dedos.get(evento.pointerId);
    if (!antes) return;
    const separacao = dedos.size === 2 ? distancia() : 0;
    dedos.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    mudar(x - naFoto(evento.clientX - antes.x) / dedos.size, y - naFoto(evento.clientY - antes.y) / dedos.size, separacao ? (zoom * distancia()) / separacao : zoom);
  });
  for (const fim of ['pointerup', 'pointercancel']) quadro.addEventListener(fim, (evento) => dedos.delete(evento.pointerId));
  quadro.addEventListener('keydown', (evento) => {
    const [dx, dy] = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[evento.key] ?? [];
    if (dx === undefined) return;
    evento.preventDefault();
    mudar(x - naFoto(dx), y - naFoto(dy));
  });

  const janela = criar('dialog', { classe: 'janela quem-ve ajuste', 'aria-labelledby': 'ajuste-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', texto: '×', 'aria-label': 'Fechar sem mudar a foto', onclick: () => janela.close() }),
    criar('h2', { id: 'ajuste-titulo', texto: 'Encaixe seu rosto' }),
    criar('p', { texto: 'Arraste a foto até o rosto ficar no pontilhado. Assim os acessórios caem no lugar certo.' }),
    quadro,
    criar('label', { for: 'zoom-da-foto', texto: 'Tamanho' }), controle,
    criar('div', { classe: 'acoes' },
      criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Cancelar', onclick: () => janela.close() }),
      criar('button', { classe: 'botao', type: 'button', texto: 'Ficou bom', onclick: () => {
        const final = criar('canvas', { width: LADO, height: LADO });
        pintar(final);
        janela.close();
        pronto(final.toDataURL('image/jpeg', 0.85));
      } })));
  janela.addEventListener('close', () => janela.remove());
  pintar(tela);
  document.body.append(janela);
  janela.showModal();
}
