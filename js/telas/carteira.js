// Tela da carteira: saldo, recarga grátis e histórico.
import { lerCarteira, recarregarFichas } from '../banco.js';
import { JOGOS } from '../desenhos.js';
import { montarPagina, sairDaConta } from '../layout.js';
import { SALDO_INICIAL, arredondar, resumir } from '../regras/carteira.js';
import { achar, avisar, comSinal, criar, fichas } from '../util.js';

const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const nomes = Object.fromEntries(JOGOS.map((jogo) => [jogo.id, jogo.nome]));
const corDo = (valor) => (valor > 0 ? 'ganhou' : valor < 0 ? 'perdeu' : '');

function desenhar() {
  const { saldo, historico } = lerCarteira();
  const filtro = achar('#filtro').value;
  const apostas = historico.filter((aposta) => !filtro || aposta.jogo === filtro);
  const resumo = resumir(apostas);

  achar('#saldo').textContent = fichas(saldo);
  achar('#rodadas').textContent = fichas(resumo.rodadas);
  achar('#apostado').textContent = fichas(resumo.apostado);
  achar('#retorno').textContent = fichas(resumo.retorno);
  achar('#resultado').textContent = comSinal(resumo.resultado);
  achar('#resultado').className = corDo(resumo.resultado);

  const podeRecarregar = saldo < SALDO_INICIAL;
  achar('#recarregar').disabled = !podeRecarregar;
  achar('#aviso-recarga').textContent = podeRecarregar
    ? `Completa seu saldo até ${fichas(SALDO_INICIAL)} fichas, de graça.`
    : `A recarga libera quando você tiver menos de ${fichas(SALDO_INICIAL)} fichas.`;

  achar('#linhas').replaceChildren(...(apostas.length === 0
    ? [criar('tr', {}, criar('td', { classe: 'vazio', colspan: 5, texto: 'Nenhuma aposta por aqui. Escolha um jogo para começar.' }))]
    : apostas.map(criarLinha)));
}

function criarLinha(aposta) {
  const encerrada = aposta.situacao === 'encerrada';
  const resultado = arredondar(aposta.retorno - aposta.apostado);
  return criar('tr', {},
    criar('td', { texto: nomes[aposta.jogo] + (aposta.online ? ' online' : '') }),
    criar('td', { texto: formatoData.format(new Date(aposta.data)) }),
    criar('td', { texto: fichas(aposta.apostado) }),
    criar('td', { texto: encerrada ? fichas(aposta.retorno) : '–' }),
    criar('td', {
      classe: encerrada ? corDo(resultado) : 'vazio',
      texto: encerrada ? comSinal(resultado) : 'Não terminou',
    }));
}

if (await montarPagina({ exigeLogin: true })) {
  achar('#filtro').append(...JOGOS.map((jogo) => criar('option', { value: jogo.id, texto: jogo.nome })));
  achar('#filtro').addEventListener('change', desenhar);
  achar('#recarregar').addEventListener('click', async () => {
    achar('#recarregar').disabled = true;
    try {
      await recarregarFichas();
    } catch (erro) {
      avisar(erro.message);
      desenhar();
    }
  });
  achar('#sair').addEventListener('click', sairDaConta);
  window.addEventListener('carteira', desenhar);
  desenhar();
}
