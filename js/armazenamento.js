// Pequenas lembranças guardadas só neste navegador (localStorage), como os últimos voos do Aviãozinho
// e o visual em uso.
// Contas e fichas não ficam aqui: elas estão no Supabase.
const PREFIXO = 'espadilha:';

export function ler(chave, padrao = null) {
  try {
    const texto = localStorage.getItem(PREFIXO + chave);
    return texto === null ? padrao : JSON.parse(texto);
  } catch {
    return padrao;
  }
}

export function gravar(chave, valor) {
  try {
    localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
  } catch (erro) {
    console.warn('O navegador não deixou guardar uma lembrança.', erro);
  }
}
