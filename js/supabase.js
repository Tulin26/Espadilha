// Conexão com o Supabase. A biblioteca é carregada por uma tag <script> em cada página.
import { SUPABASE } from './config.js';

export const SEM_CONEXAO = 'Não foi possível falar com o banco de fichas. Confira sua internet e tente de novo.';

let conexao = null;

export function conectar() {
  if (!window.supabase) throw new Error(SEM_CONEXAO);
  conexao ??= window.supabase.createClient(SUPABASE.url, SUPABASE.chave, {
    auth: { storageKey: 'espadilha:login', detectSessionInUrl: false },
  });
  return conexao;
}
