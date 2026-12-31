// Traços que vários desenhos usam: os quatro naipes, a estrela e a moldura do SVG.

export const CAMINHO_DO_NAIPE = {
  ouros: 'M50 4 88 50 50 96 12 50Z',
  copas: 'M50 92C18 66 6 50 6 32 6 17 17 8 29 8c9 0 17 5 21 14C54 13 62 8 71 8c12 0 23 9 23 24 0 18-12 34-44 60Z',
  espadas: 'M50 5C64 26 92 42 92 63c0 13-9 21-20 21-7 0-13-3-17-8 1 8 4 14 9 19H36c5-5 8-11 9-19-4 5-10 8-17 8C17 84 8 76 8 63 8 42 36 26 50 5Z',
  paus: 'M50 5c12 0 21 9 21 21 0 6-3 12-7 16 3-1 6-2 9-2 12 0 21 9 21 21s-9 21-21 21c-7 0-14-4-18-10 1 9 4 17 9 23H36c5-6 8-14 9-23-4 6-11 10-18 10C15 82 6 73 6 61s9-21 21-21c3 0 6 1 9 2-4-4-7-10-7-16C29 14 38 5 50 5Z',
};

/** Pontos de uma estrela, para explosões e brilhos. */
export function estrela(cx, cy, pontas, fora, dentro) {
  return Array.from({ length: pontas * 2 }, (_, i) => {
    const raio = i % 2 === 0 ? fora : dentro;
    const angulo = (Math.PI * i) / pontas - Math.PI / 2;
    return `${(cx + raio * Math.cos(angulo)).toFixed(1)},${(cy + raio * Math.sin(angulo)).toFixed(1)}`;
  }).join(' ');
}

/** Envolve um desenho escrito no código em um <svg>. O nome sempre aparece em texto ao lado, então o leitor de tela pula. */
export const criarSVG = (quadro, desenho, classe = '') => `<svg class="${classe}" viewBox="${quadro}" aria-hidden="true">${desenho}</svg>`;
