// Sorteio: tudo que é aleatório no site passa por aqui.
// As funções recebem "sortear" como parâmetro para que os testes
// possam usar um sorteio previsível no lugar do verdadeiro.

/** Número aleatório entre 0 (incluso) e 1 (não incluso), como o Math.random, mas mais forte. */
export function sortearSeguro() {
  const numeros = new Uint32Array(1);
  globalThis.crypto.getRandomValues(numeros);
  return numeros[0] / 2 ** 32;
}

/** Inteiro de 0 até limite - 1. */
export function inteiroAte(limite, sortear = sortearSeguro) {
  return Math.floor(sortear() * limite);
}

/** Embaralha uma cópia da lista (algoritmo de Fisher-Yates). */
export function embaralhar(lista, sortear = sortearSeguro) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = inteiroAte(i + 1, sortear);
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}
