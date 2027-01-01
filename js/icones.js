// Ícones pequenos do menu, um para cada jogo ou função. Todos usam um quadro de 48x48.
// Cada um tem forma e cor próprias, para dar para achar o item sem precisar ler.
import { CAMINHO_DO_NAIPE, estrela } from './tracos.js';

const DESENHOS = {
  // ---------- Jogos ----------
  // Bomba com o pavio aceso
  mines: `
    <path d="M28 14c2-8 8-10 13-6" fill="none" stroke="var(--creme)" stroke-width="3" stroke-linecap="round"/>
    <polygon points="${estrela(41, 9, 8, 7, 3)}" fill="var(--gema)"/>
    <rect x="22" y="10" width="11" height="9" rx="2" transform="rotate(20 27 14)" fill="#b3230f"/>
    <circle cx="20" cy="29" r="16" fill="var(--tomate)"/>
    <path d="M10 27c1-5 4-8 8-9" fill="none" stroke="#ffd0c7" stroke-width="3.5" stroke-linecap="round"/>`,
  // Avião de papel
  aviaozinho: `
    <path fill="#4f7fd6" d="M17 27 45 5 21 43Z"/>
    <path fill="var(--creme)" d="M3 20 45 5 17 27Z"/>
    <path fill="#8fb8ff" d="M45 5 24 31 37 40Z"/>`,
  // Máquina com a alavanca
  niquel: `
    <path d="M42 29V13" stroke="#dd9300" stroke-width="4" stroke-linecap="round"/><circle cx="42" cy="11" r="5" fill="var(--tomate)"/>
    <path fill="#a45fd0" d="M4 17a17 11 0 0 1 34 0v24a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/>
    <rect x="7" y="18" width="28" height="15" rx="3" fill="var(--creme)"/><path d="M16.3 18v15M25.7 18v15" stroke="#a45fd0" stroke-width="2"/>
    <path fill="var(--tomate)" d="m11.7 21 3 4.5-3 4.5-3-4.5ZM21 21l3 4.5-3 4.5-3-4.5ZM30.3 21l3 4.5-3 4.5-3-4.5Z"/><rect x="13" y="37" width="16" height="4" rx="2" fill="#4a1f70"/>`,
  // Roda com a bola
  roleta: `
    <circle cx="24" cy="24" r="21" fill="#8a4a1f"/><circle cx="24" cy="24" r="18" fill="var(--creme)"/>
    ${[0, 60, 120, 180, 240, 300].map((graus) => `<path transform="rotate(${graus} 24 24)" fill="${graus % 120 ? '#1b1e54' : 'var(--tomate)'}" d="M24 24 15 8.4a18 18 0 0 1 18 0Z"/>`).join('')}
    <circle cx="24" cy="24" r="8" fill="var(--gema)"/><circle cx="31" cy="12" r="3.6" fill="#fff" stroke="#1b1e54" stroke-width="1.5"/>`,
  // Pinos, com a bolinha caindo
  plinko: `
    ${[[24, 9], [15, 20], [33, 20], [6, 31], [24, 31], [42, 31]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" fill="var(--creme)"/>`).join('')}
    <rect x="2" y="39" width="13" height="7" rx="3" fill="var(--tomate)"/><rect x="17.5" y="39" width="13" height="7" rx="3" fill="var(--gema)"/><rect x="33" y="39" width="13" height="7" rx="3" fill="var(--tomate)"/>
    <circle cx="33" cy="9" r="7" fill="#4fd0e0"/><circle cx="30.5" cy="6.5" r="2" fill="#fff"/>`,
  // Duas cartas, com o 21
  blackjack: `
    <rect x="6" y="8" width="24" height="33" rx="4" transform="rotate(-14 18 24)" fill="var(--menta)"/>
    <rect x="16" y="7" width="26" height="35" rx="4" transform="rotate(7 29 24)" fill="var(--creme)" stroke="var(--noite)" stroke-width="2"/>
    <text x="29" y="31" text-anchor="middle" transform="rotate(7 29 24)" font-family="var(--letra)" font-weight="800" font-size="19" fill="#0d6b4f">21</text>`,
  // Ficha de cassino
  poker: `
    <circle cx="24" cy="24" r="20" fill="#ff9dbb"/>
    <circle cx="24" cy="24" r="16.5" fill="none" stroke="var(--creme)" stroke-width="7" stroke-dasharray="8.6 8.68"/>
    <circle cx="24" cy="24" r="11" fill="var(--creme)"/>
    <path transform="translate(17 17.4) scale(.14)" fill="var(--tomate)" d="${CAMINHO_DO_NAIPE.copas}"/>`,
  // O zap, a carta mais forte do truco
  truco: `
    <polygon points="${estrela(24, 24, 11, 23, 17)}" fill="var(--gema)"/>
    <path transform="translate(12 11.5) scale(.24)" fill="var(--noite)" d="${CAMINHO_DO_NAIPE.paus}"/>`,
  // Pedra de dominó
  domino: `
    <g transform="rotate(24 24 24)"><rect x="13" y="2" width="22" height="44" rx="5" fill="var(--creme)"/><path d="M16 24h16" stroke="#b9a071" stroke-width="2"/>
      ${[[18.5, 8], [24, 13], [29.5, 18], [18.5, 30], [29.5, 30], [18.5, 40], [29.5, 40]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="2.9" fill="${i < 3 ? '#0d7a57' : 'var(--tomate)'}"/>`).join('')}</g>`,
  // Bola de bingo
  bingo: `
    <circle cx="24" cy="24" r="21" fill="var(--tomate)"/><path d="M10 17c2-5 6-8 11-9" fill="none" stroke="#ffb3a6" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="24" cy="25" r="13" fill="var(--creme)"/><text x="24" y="31" text-anchor="middle" font-family="var(--letra)" font-weight="800" font-size="16" fill="var(--noite)">22</text>`,

  // ---------- Páginas ----------
  // Casa
  inicio: `
    <path fill="var(--creme)" d="M9 21 24 9l15 12v19a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3Z"/>
    <path fill="#4a5af0" d="M19 43V31a5 5 0 0 1 10 0v12Z"/>
    <path d="M5 23 24 7l19 16" fill="none" stroke="var(--tomate)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Duas pessoas
  online: `
    <circle cx="33" cy="15" r="7" fill="#8fb8ff"/>
    <path fill="#8fb8ff" d="M22 38c0-9 4-14 11-14s12 5 12 14Z"/>
    <circle cx="17" cy="18" r="8.5" fill="var(--creme)" stroke="var(--noite)" stroke-width="2"/>
    <path fill="var(--creme)" stroke="var(--noite)" stroke-width="2" d="M2 43c0-10 6-15 15-15s15 5 15 15Z"/>`,
  // Dois rostos sorrindo e um coração
  amigos: `
    <circle cx="33" cy="31" r="13" fill="var(--menta)"/><circle cx="16" cy="31" r="14.5" fill="var(--gema)" stroke="var(--noite)" stroke-width="2.5"/>
    <path fill="none" stroke="var(--noite)" stroke-width="2.6" stroke-linecap="round" d="M12 27v3M20 27v3M10.5 35c3 3.8 8 3.8 11 0M35.5 27v3M33 35.5c2.5 1.5 5 1 7-1"/>
    <path transform="translate(18 2) scale(.15)" fill="var(--tomate)" d="${CAMINHO_DO_NAIPE.copas}"/>`,
  // Carteira com uma nota aparecendo
  carteira: `
    <rect x="9" y="7" width="28" height="18" rx="3" transform="rotate(-6 23 16)" fill="var(--menta)"/>
    <rect x="4" y="15" width="39" height="27" rx="6" fill="#c46a2b"/>
    <path d="M9 21h29" stroke="#ffcf9e" stroke-width="2" stroke-linecap="round" stroke-dasharray="4 4"/>
    <rect x="29" y="25" width="17" height="11" rx="5.5" fill="var(--creme)"/>
    <circle cx="35" cy="30.5" r="2.6" fill="#7a3f12"/>`,
  // Troféu
  passe: `
    <path d="M13 11H6c0 9 4 13 10 13M35 11h7c0 9-4 13-10 13" fill="none" stroke="#dd9300" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <path fill="#dd9300" d="M21 28h6v9h-6Z"/>
    <path fill="var(--gema)" d="M12 5h24v14a12 12 0 0 1-24 0Z"/>
    <polygon points="${estrela(24, 17, 5, 7, 3)}" fill="var(--creme)"/>
    <rect x="13" y="36" width="22" height="7" rx="2.5" fill="var(--tomate)"/>`,
  // Letreiro de boteco com o copo de chope
  boteco: `
    <path fill="#8a4a1f" d="M4 20h40v24H4Z"/><path fill="var(--noite)" d="M26 28h12v16H26Z"/><rect x="9" y="27" width="12" height="9" rx="1.5" fill="#ffe08a"/>
    <path fill="var(--menta)" d="M5 12h38l3 10a4 4 0 0 1-8.8 0 4 4 0 0 1-8.8 0 4 4 0 0 1-8.8 0 4 4 0 0 1-8.8 0A4 4 0 0 1 2 22Z"/><path fill="var(--creme)" d="m14 12-2.7 10a4 4 0 0 0 8.5 0L21 12ZM28 12l.5 10a4 4 0 0 0 8.7 0L35 12Z"/>
    <rect x="10" y="2" width="28" height="9" rx="4.5" fill="var(--gema)"/><path d="M15 6.5h18" stroke="#7a4b00" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="4 3"/>`,
  // Barraca com toldo listrado
  loja: `
    <path fill="var(--creme)" d="M8 20h32v20a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3Z"/>
    <path fill="#4a5af0" d="M13 28h9v15h-9ZM26 28h9v8h-9Z"/>
    <path fill="#ff9dbb" d="M7 6h34l4 14a5.25 5.25 0 0 1-10.5 0 5.25 5.25 0 0 1-10.5 0 5.25 5.25 0 0 1-10.5 0A5.25 5.25 0 0 1 3 20Z"/>
    <path fill="var(--tomate)" d="M7 6h8.5l-2 14A5.25 5.25 0 0 1 3 20ZM24 6h8.5l2 14A5.25 5.25 0 0 1 24 20Z"/>`,
  // Banco com colunas
  banco: `
    <path fill="var(--menta)" d="M24 4 45 16v5H3v-5Z"/><path fill="#8cf0cf" d="M24 4 3 16v2L24 8Z"/>
    <path fill="var(--creme)" d="M8 23h7v14H8ZM20.5 23h7v14h-7ZM33 23h7v14h-7Z"/><path fill="var(--menta)" d="M4 37h40v7H4Z"/><circle cx="24" cy="14.5" r="3.2" fill="var(--gema)"/>`,
  // Medalha com fita
  conquistas: `
    <path fill="var(--tomate)" d="M12 3h10l6 17h-9Z"/><path fill="#8fb8ff" d="M36 3H26l-6 17h9Z"/>
    <circle cx="24" cy="31" r="14" fill="#dd9300"/><circle cx="24" cy="30" r="13" fill="var(--gema)"/><polygon points="${estrela(24, 30, 5, 8.5, 3.8)}" fill="var(--creme)"/>`,
  // Pódio
  ranking: `
    <path fill="#8fb8ff" d="M3 28h14v16H5a2 2 0 0 1-2-2Z"/><path fill="#ff9dbb" d="M31 32h14v10a2 2 0 0 1-2 2H31Z"/><path fill="var(--gema)" d="M17 19h14v25H17Z"/>
    <polygon points="${estrela(24, 9.5, 5, 9, 4)}" fill="var(--creme)"/><path d="M22 27.5l2.6-2V36" fill="none" stroke="#7a4b00" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Porta com a seta para fora
  sair: `
    <path fill="#8fb8ff" d="M9 5h17a3 3 0 0 1 3 3v32a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/>
    <path d="M19 24h23M34 15l9 9-9 9" fill="none" stroke="var(--noite)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M19 24h23M34 15l9 9-9 9" fill="none" stroke="var(--tomate)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Porta com a seta para dentro
  entrar: `
    <path fill="#8fb8ff" d="M22 5h17a3 3 0 0 1 3 3v32a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/>
    <path d="M5 24h24M21 15l9 9-9 9" fill="none" stroke="var(--noite)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M5 24h24M21 15l9 9-9 9" fill="none" stroke="var(--menta)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Pessoa com o sinal de mais
  cadastro: `
    <circle cx="19" cy="15" r="9.5" fill="var(--creme)"/>
    <path fill="var(--creme)" d="M2 43c0-11 7-16 17-16s17 5 17 16Z"/>
    <circle cx="36" cy="33" r="11" fill="var(--menta)" stroke="var(--noite)" stroke-width="2"/>
    <path d="M36 27v12M30 33h12" stroke="var(--noite)" stroke-width="3.5" stroke-linecap="round"/>`,
};

/** Ícone de um jogo ou de uma página. O nome já aparece escrito ao lado, por isso o leitor de tela pula o desenho. */
export const icone = (nome) => `<svg class="icone" viewBox="0 0 48 48" aria-hidden="true">${DESENHOS[nome]}</svg>`;
