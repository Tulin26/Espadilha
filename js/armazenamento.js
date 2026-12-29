// Único lugar que conversa com o localStorage do navegador.
// Para trocar por um banco de verdade (como o Supabase), comece por este arquivo, contas.js e banco.js.
const PREFIXO = 'espadilha:';

export function ler(chave, padrao = null) {
  try {
    const texto = localStorage.getItem(PREFIXO + chave);
    return texto === null ? padrao : JSON.parse(texto);
  } catch (erro) {
    console.warn(`Não foi possível ler "${chave}".`, erro);
    return padrao;
  }
}

export function gravar(chave, valor) {
  try {
    localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch {
    throw new Error('O navegador não deixou salvar os dados. Saia da aba anônima ou libere espaço e tente de novo.');
  }
}

export function apagar(chave) {
  localStorage.removeItem(PREFIXO + chave);
}
