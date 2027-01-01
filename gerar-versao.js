// Carimba a versão do site em js/versao.js: um código feito do conteúdo dos arquivos e a data.
// Rode "npm run versao" antes de publicar. O teste em testes/versao.test.js avisa quando alguém esquece.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PASTA = new URL('.', import.meta.url);
const ARQUIVO = new URL('js/versao.js', PASTA);

/** O código muda quando qualquer página, estilo ou script do site muda. */
export function calcularCodigo() {
  const raiz = readdirSync(PASTA).filter((nome) => nome.endsWith('.html') || nome === 'sw.js' || nome === 'manifest.webmanifest');
  const pastas = ['css', 'js'].flatMap((pasta) => readdirSync(new URL(`${pasta}/`, PASTA), { recursive: true }).map((nome) => `${pasta}/${nome.replaceAll('\\', '/')}`));
  const nomes = [...raiz, ...pastas].filter((nome) => /\.\w+$/.test(nome) && nome !== 'js/versao.js').sort();
  const soma = createHash('sha256');
  for (const nome of nomes) soma.update(`${nome}\n${readFileSync(new URL(nome, PASTA), 'utf8').replaceAll('\r\n', '\n')}\n`);
  return soma.digest('hex').slice(0, 10);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const codigo = calcularCodigo();
  if (readFileSync(ARQUIVO, 'utf8').includes(`'${codigo}'`)) console.log('A versão já está em dia.');
  else {
    const data = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
    writeFileSync(ARQUIVO, `// Escrito por gerar-versao.js. Não mude à mão: rode "npm run versao".\nexport const VERSAO = { codigo: '${codigo}', data: '${data}' };\n`);
    console.log(`Versão ${codigo}, de ${data}.`);
  }
}
