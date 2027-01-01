// Painel de aposta usado ao lado dos jogos e lista das últimas rodadas.
import { lerCarteira } from './banco.js';
import { arredondar, erroDaAposta } from './regras/carteira.js';
import { achar, comSinal, criar, fichas } from './util.js';

/**
 * Preenche o painel com o campo de aposta e os atalhos.
 * Devolve funções para ler o valor, travar o painel e mostrar erros.
 */
export function montarAposta(espaco, { inicial = 10, rotulo = 'Aposta em fichas' } = {}) {
  const campo = criar('input', {
    type: 'number', id: 'aposta', min: 1, step: 'any', value: inicial, inputmode: 'decimal', 'aria-describedby': 'erro-aposta',
  });
  const erro = criar('p', { classe: 'erro', id: 'erro-aposta', role: 'alert' });
  const mudar = (valor) => {
    campo.value = Math.max(1, arredondar(valor));
    erro.textContent = '';
  };
  const atalho = (texto, descricao, aoClicar) => criar('button', {
    classe: 'atalho', type: 'button', texto, 'aria-label': descricao, onclick: aoClicar,
  });

  espaco.append(
    criar('label', { for: 'aposta', texto: rotulo }),
    criar('div', { classe: 'aposta-linha' },
      campo,
      atalho('½', 'Metade da aposta', () => mudar(campo.valueAsNumber / 2 || 1)),
      atalho('2x', 'Dobro da aposta', () => mudar(campo.valueAsNumber * 2 || 1))),
    criar('div', { classe: 'aposta-atalhos' },
      ...[10, 50, 100, 500].map((valor) => atalho(String(valor), `Apostar ${valor} fichas`, () => mudar(valor)))),
    erro,
  );
  campo.addEventListener('input', () => { erro.textContent = ''; });

  return {
    /** Valor digitado, ou null se for inválido (e já mostra o motivo). */
    lerValor() {
      const valor = campo.valueAsNumber;
      erro.textContent = erroDaAposta(valor, lerCarteira().saldo) ?? '';
      return erro.textContent ? null : arredondar(valor);
    },
    mostrarErro(mensagem) { erro.textContent = mensagem; },
    travar(travado) {
      for (const item of espaco.querySelectorAll('input, button')) item.disabled = travado;
      espaco.closest('.painel').classList.toggle('rodando', travado); // no celular, esconde a aposta durante a rodada
    },
  };
}

/** Lista das últimas rodadas do jogador neste jogo, atualizada sozinha. */
export function mostrarUltimas(jogo) {
  const espaco = achar('#ultimas');
  const desenhar = () => {
    const rodadas = lerCarteira().historico
      .filter((aposta) => aposta.jogo === jogo && aposta.situacao === 'encerrada')
      .slice(0, 8);
    espaco.replaceChildren(...(rodadas.length === 0
      ? [criar('li', { classe: 'vazio', texto: 'Suas rodadas aparecem aqui.' })]
      : rodadas.map((aposta) => {
        const saldo = arredondar(aposta.retorno - aposta.apostado);
        const classe = saldo > 0 ? 'ganhou' : saldo < 0 ? 'perdeu' : '';
        return criar('li', { classe, texto: comSinal(saldo), title: `Apostou ${fichas(aposta.apostado)}, voltaram ${fichas(aposta.retorno)}` });
      })));
  };
  window.addEventListener('carteira', desenhar);
  desenhar();
}
