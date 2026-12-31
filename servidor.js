// Servidor local simples, sem instalar nada: entrega os arquivos do site em http://localhost:3000
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = fileURLToPath(new URL('.', import.meta.url));
const PORTA = Number(process.env.PORT) || 3000;

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

const servidor = createServer(async (pedido, resposta) => {
  try {
    const { pathname } = new URL(pedido.url, 'http://localhost');
    const caminho = normalize(join(PASTA, decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    const tipo = TIPOS[extname(caminho)];

    // Só entrega tipos conhecidos e nunca sai da pasta do projeto.
    if (!tipo || !caminho.startsWith(PASTA.endsWith(sep) ? PASTA : PASTA + sep)) throw new Error('não permitido');

    const conteudo = await readFile(caminho);
    resposta.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
    resposta.end(conteudo);
  } catch {
    resposta.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    resposta.end('Página não encontrada.');
  }
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Espadilha aberto em http://localhost:${PORTA}`);
});
