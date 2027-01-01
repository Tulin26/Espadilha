// Reações das mesas online: a pessoa toca em uma, e ela aparece num balão em cima do lugar dela para todos da mesa.
// São frases prontas, para ninguém escrever ofensa. O banco só aceita estas (espadilha_reagir, em supabase/amigos.sql).
import { tocar } from './som.js';
import { achar, criar } from './util.js';

export const REACOES = [
  { id: 'chora', texto: 'Chora!' },
  { id: 'truco', texto: 'Truco!' },
  { id: 'forte', texto: 'Tô forte!' },
  { id: 'boa', texto: 'Boa!' },
  { id: 'eita', texto: 'Eita!' },
  { id: 'sorte', texto: 'Que sorte!' },
  { id: 'risada', texto: 'Kkkkk' },
  { id: 'bora', texto: 'Bora logo!' },
  { id: 'valeu', texto: 'Valeu!' },
];
const NA_TELA = 3200; // quanto tempo o balão fica

/** Mostra o balão em cima de quem está no lugar. A mesa é redesenhada a cada jogada, por isso o balão fica por fora dela. */
export function mostrarReacao(moldura, lugar, id, nome) {
  const reacao = REACOES.find((item) => item.id === id);
  const quem = achar(`[data-sentado='${lugar}']`, moldura);
  if (!reacao) return;
  achar(`.reacao[data-de='${lugar}']`, moldura)?.remove();
  const balao = criar('span', { classe: `reacao reacao-${id}`, 'data-de': lugar, role: 'status', texto: quem ? reacao.texto : `${nome}: ${reacao.texto}` });
  moldura.append(balao);
  if (quem) { // em cima do rosto da pessoa, sem sair da mesa. Quem só está olhando fica sem cadeira: o balão vai no alto, com o nome
    const [caixa, rosto] = [moldura.getBoundingClientRect(), (achar('.rosto', quem) ?? quem).getBoundingClientRect()];
    const metade = balao.offsetWidth / 2 + 6;
    balao.style.left = `${Math.min(Math.max(rosto.left + rosto.width / 2 - caixa.left, metade), caixa.width - metade)}px`;
    balao.style.top = `${Math.max(rosto.top - caixa.top + 4, achar('#palco', moldura).offsetTop + balao.offsetHeight)}px`;
  }
  tocar('bola', { tom: 1.2 });
  setTimeout(() => balao.remove(), NA_TELA);
}
