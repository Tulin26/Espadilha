// Convite para os amigos: uma imagem feita na hora, com o código da mesa, e os botões para mandar pelo WhatsApp.
// A imagem é desenhada no próprio aparelho (canvas) e não passa por nenhum servidor nosso.
import { JOGOS, LOGO, desenhoDoJogo } from './desenhos.js';
import { ALTURA, LARGURA, desenharBoteco, linhasDoLetreiro } from './boteco.js';
import { lerCarteira } from './banco.js';
import { avisar, criar } from './util.js';

const LADO = 1080; // tamanho da imagem, em pixels
const COR_DO_JOGO = { mines: '#f4472e', aviaozinho: '#8fb8ff', niquel: '#d9a5f5', roleta: '#ff8a5c', plinko: '#4fd0e0', blackjack: '#2cc295', poker: '#ff9dbb', truco: '#3145e6', domino: '#a6de7e', bingo: '#ffc226' };

/**
 * Abre a janela do convite. "de" é o nome de quem convida.
 * Com "jogo" e "codigo", o convite é para uma mesa online. Com "boteco", é para visitar o bar. Sem eles, é para conhecer o site.
 * O link sempre leva o código de quem convida, para quem chega virar amigo (js/chegada.js).
 */
export async function abrirConvite({ de, jogo = null, codigo = null, boteco = null }) {
  const nome = de.trim().split(/\s+/)[0].slice(0, 16);
  const nomeDoJogo = JOGOS.find(({ id }) => id === jogo)?.nome;
  const meuCodigo = lerCarteira().codigo;
  const endereco = `${location.origin}/${boteco ? `boteco.html?bar=${boteco.codigo}` : `${codigo ? `online.html?mesa=${codigo}` : '?'}${meuCodigo ? `${codigo ? '&' : ''}de=${meuCodigo}` : ''}`}`;
  const texto = `${codigo ? `${nome} te chamou para uma mesa de ${nomeDoJogo} no Espadilha. O código é ${codigo}.` : boteco ? `${nome} te chamou para conhecer o boteco que montou no Espadilha. Passe lá e deixe um brinde!` : `${nome} te chamou para jogar no Espadilha: poker, truco, dominó, bingo e mais. Crie a conta pelo link e jogue 5 rodadas: vocês dois ganham um item de presente.`} As fichas são de mentira, sem dinheiro real. Para maiores de 18.\n${endereco}`;

  const imagem = criar('img', { classe: 'convite-imagem', width: LADO, height: LADO, alt: codigo ? `Convite de ${nome} para ${nomeDoJogo}, com o código ${codigo}` : boteco ? `Convite de ${nome} para visitar o boteco` : `Convite de ${nome} para o Espadilha` });
  const botoes = criar('div', { classe: 'convite-botoes' });
  const janela = criar('dialog', { classe: 'janela convite', 'aria-labelledby': 'convite-titulo' },
    criar('button', { classe: 'janela-fechar', type: 'button', texto: '×', 'aria-label': 'Fechar', onclick: () => janela.close() }),
    criar('h2', { id: 'convite-titulo', texto: codigo ? 'Chame para a mesa' : boteco ? 'Chame para o boteco' : 'Chame os amigos' }),
    imagem, botoes);
  document.body.append(janela);
  janela.showModal();

  let arquivo = null;
  try {
    arquivo = new File([await desenharConvite({ nome, jogo, nomeDoJogo, codigo, boteco })], 'convite-espadilha.png', { type: 'image/png' });
    imagem.src = URL.createObjectURL(arquivo);
  } catch (erro) {
    console.error(erro); // sem a imagem, o convite vai só com o texto e o link
    imagem.hidden = true;
  }
  janela.addEventListener('close', () => { URL.revokeObjectURL(imagem.src); janela.remove(); });

  // O WhatsApp só recebe imagem de um site pelo menu de compartilhar do aparelho. Onde ele não existe, vai o link, que mostra a própria prévia.
  const daParaMandar = arquivo && navigator.canShare?.({ files: [arquivo] });
  const whatsapp = criar('a', { classe: `botao ${daParaMandar ? 'botao-claro' : ''}`, href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener', texto: daParaMandar ? 'WhatsApp, só o link' : 'Mandar pelo WhatsApp' });
  const mandar = criar('button', { classe: 'botao', type: 'button', texto: 'Mandar com a imagem', onclick: async () => {
    try {
      await navigator.share({ files: [arquivo], text: texto });
    } catch (erro) {
      if (erro.name !== 'AbortError') avisar('O aparelho não deixou mandar a imagem. Use o botão do link.'); // AbortError é quem desistiu
    }
  } });
  const copiar = criar('button', { classe: 'botao botao-claro', type: 'button', texto: 'Copiar o link', onclick: async () => {
    try {
      await navigator.clipboard.writeText(endereco);
      copiar.textContent = 'Link copiado';
      setTimeout(() => { copiar.textContent = 'Copiar o link'; }, 2500);
    } catch {
      avisar(codigo ? `Passe este código para seus amigos: ${codigo}` : `Passe este endereço para seus amigos: ${endereco}`);
    }
  } });
  if (daParaMandar) botoes.append(mandar, criar('p', { texto: 'Na lista que abrir, escolha o WhatsApp.' }));
  botoes.append(whatsapp, copiar);
  if (arquivo && !daParaMandar) botoes.append(criar('a', { classe: 'botao botao-claro', href: imagem.src, download: arquivo.name, texto: 'Baixar a imagem' }));
}

/** Transforma um desenho SVG do site em imagem. Fora da página ele não enxerga as cores do CSS, por isso elas vão escritas. */
async function carregarDesenho(svg, tamanho, altura = tamanho) {
  const estilo = getComputedStyle(document.documentElement);
  const pronto = svg
    .replace(/var\((--[\w-]+)\)/g, (_, cor) => estilo.getPropertyValue(cor).trim().replaceAll('"', "'"))
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${tamanho}" height="${altura}" `);
  const imagem = new Image();
  imagem.src = `data:image/svg+xml,${encodeURIComponent(pronto)}`;
  await imagem.decode();
  return imagem;
}

async function desenharConvite({ nome, jogo, nomeDoJogo, codigo, boteco }) {
  const TITULO = "Shrikhand, Georgia, serif";
  const LETRA = "'Schibsted Grotesk', 'Segoe UI', sans-serif";
  const cartas = jogo ? [jogo] : boteco ? [] : ['truco', 'bingo', 'poker'];
  const ALTURA_DO_BAR = Math.round(LADO * ALTURA / LARGURA);
  const bar = boteco && await carregarDesenho(desenharBoteco(boteco, { comNome: false }), LADO, ALTURA_DO_BAR);
  const [logo, ...artes] = await Promise.all([
    carregarDesenho(LOGO, 110), ...cartas.map((id) => carregarDesenho(desenhoDoJogo(id), 400)),
    document.fonts.load(`400 100px Shrikhand`), document.fonts.load(`800 60px 'Schibsted Grotesk'`),
  ]);
  const tela = criar('canvas', { width: LADO, height: LADO });
  const c = tela.getContext('2d');

  // Fundo azul com os losangos do verso das cartas
  const luz = c.createRadialGradient(780, 130, 60, 780, 130, 1200);
  luz.addColorStop(0, '#5a6cff');
  luz.addColorStop(0.4, '#3145e6');
  luz.addColorStop(0.9, '#1a2394');
  c.fillStyle = luz;
  c.fillRect(0, 0, LADO, LADO);
  c.strokeStyle = '#fff3da1f';
  c.lineWidth = 2.5;
  for (let x = 27; x < LADO + 27; x += 54) {
    for (let y = 27; y < LADO + 27; y += 54) {
      c.beginPath();
      c.moveTo(x, y - 25); c.lineTo(x + 25, y); c.lineTo(x, y + 25); c.lineTo(x - 25, y);
      c.closePath();
      c.stroke();
    }
  }

  const escrever = (conteudo, x, y, tamanho, { fonte = LETRA, peso = 800, cor = '#fff3da', largura = LADO - 120, lado = 'left' } = {}) => {
    c.font = `${peso} ${tamanho}px ${fonte}`;
    const medida = c.measureText(conteudo).width;
    if (medida > largura) c.font = `${peso} ${Math.floor(tamanho * largura / medida)}px ${fonte}`; // nome comprido fica menor, sem sair da imagem
    c.textAlign = lado;
    c.fillStyle = cor;
    c.fillText(conteudo, x, y);
  };
  const quadro = (x, y, largura, altura, raio, cor) => {
    c.fillStyle = cor;
    c.beginPath();
    c.roundRect(x, y, largura, altura, raio);
    c.fill();
  };
  const comSombra = (desenhar) => {
    c.save();
    c.shadowColor = '#0007';
    c.shadowBlur = 34;
    c.shadowOffsetY = 14;
    desenhar();
    c.restore();
  };

  const subida = boteco ? 24 : 0; // com o desenho do bar, sobra menos espaço em cima
  c.drawImage(logo, 54, 50 - subida);
  escrever('Espadilha', 176, 128 - subida, 66, { fonte: TITULO, peso: 400 });

  if (boteco) {
    escrever(`${nome} te chamou`, 60, 184, 50, { fonte: TITULO, peso: 400, cor: '#ffc226', largura: LADO - 120 });
    c.drawImage(bar, 0, 962 - ALTURA_DO_BAR, LADO, ALTURA_DO_BAR);
    // O nome é escrito aqui porque, dentro do desenho, a letra do site não carrega.
    const escala = LADO / LARGURA;
    if (boteco.pecas.some(({ id, nivel }) => id === 'letreiro' && nivel > 0)) {
      linhasDoLetreiro(boteco.nome).forEach(([linha, tamanho], i) => escrever(linha, LADO / 2, 962 - ALTURA_DO_BAR + (106 + i * 45) * escala, tamanho * escala, { fonte: TITULO, peso: 400, lado: 'center' }));
    }
  }

  // Uma carta por jogo
  const carta = (id, arte, x, y, giro, largura) => {
    const altura = largura * 1.42;
    c.save();
    c.translate(x, y);
    c.rotate(giro * Math.PI / 180);
    comSombra(() => quadro(-largura / 2, -altura / 2, largura, altura, largura * 0.09, '#fff3da'));
    const { nome: titulo, letra } = JOGOS.find((item) => item.id === id);
    escrever(letra, -largura * 0.42, -altura * 0.38, largura * 0.14, { cor: '#0d0f30' });
    escrever(titulo, -largura * 0.27, -altura * 0.38, largura * 0.125, { fonte: TITULO, peso: 400, cor: '#0d0f30', largura: largura * 0.66 });
    quadro(-largura * 0.44, -altura * 0.34, largura * 0.88, altura * 0.79, largura * 0.05, COR_DO_JOGO[id]);
    c.drawImage(arte, -largura * 0.4, -altura * 0.34 + (altura * 0.79 - largura * 0.8) / 2, largura * 0.8, largura * 0.8);
    c.restore();
  };
  if (jogo) carta(jogo, artes[0], 800, 372, 7, 350);
  cartas.slice(jogo ? 1 : 0).forEach((id, i) => carta(id, artes[i], 612 + i * 138, 385 + Math.abs(i - 1) * 24, (i - 1) * 13, 270));

  const largura = jogo ? 530 : 400;
  if (!boteco) {
    escrever(nome, 60, 330, 104, { fonte: TITULO, peso: 400, cor: '#ffc226', largura });
    escrever('te chamou', 60, 432, 82, { fonte: TITULO, peso: 400, largura });
    escrever(jogo ? `para o ${nomeDoJogo}!` : 'para jogar!', 60, 528, 82, { fonte: TITULO, peso: 400, largura });
  }

  if (codigo) {
    escrever('Código da mesa', LADO / 2, 726, 44, { lado: 'center', peso: 700 });
    [...codigo].forEach((letra, i) => {
      const x = LADO / 2 + (i - (codigo.length - 1) / 2) * 164;
      comSombra(() => quadro(x - 70, 752, 140, 168, 20, '#fff3da'));
      escrever(letra, x, 876, 112, { lado: 'center', cor: '#0d0f30' });
    });
  } else if (!boteco) {
    comSombra(() => quadro(60, 742, LADO - 120, 150, 30, '#ffc226'));
    escrever('Comece com 1.000 fichas grátis', LADO / 2, 836, 56, { lado: 'center', cor: '#0d0f30', largura: LADO - 200 });
  }

  quadro(0, 962, LADO, 118, 0, '#0d0f30');
  escrever(location.host, 60, 1034, 40, { largura: 470 });
  escrever('Fichas de mentira · 18+', LADO - 60, 1034, 36, { lado: 'right', peso: 600, cor: '#bcc2f2', largura: 460 });

  return new Promise((pronto, falhou) => { tela.toBlob((blob) => (blob ? pronto(blob) : falhou(new Error('A imagem não ficou pronta.'))), 'image/png'); });
}
