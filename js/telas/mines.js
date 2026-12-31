// Tela do Mines. As regras ficam em js/regras/mines.js.
import { apostar, pagar } from '../banco.js';
import { BOMBA, GEMA } from '../desenhos.js';
import { festejarRodada } from '../festa.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { TOTAL_DE_CASAS, abrirCasa, chanceDaProxima, multiplicador, novaRodada, pagamento, retirar } from '../regras/mines.js';
import { arredondar } from '../regras/carteira.js';
import { tocar } from '../som.js';
import { achar, avisarAoSair, criar, emFichas, enquadrarMesa, vezes } from '../util.js';

let rodada = null; // null antes da primeira aposta
let aposta = null; // { id, valor }
let salvando = false; // true enquanto espera o banco

const jogando = () => rodada?.situacao === 'jogando';

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));
  const minas = achar('#minas');
  const botao = achar('#principal');
  const casas = Array.from({ length: TOTAL_DE_CASAS }, (_, i) => criar('button', {
    classe: 'casa', type: 'button', onclick: () => abrir(i),
  }));
  achar('#campo').append(...casas);

  minas.addEventListener('input', desenharDados);
  botao.addEventListener('click', () => (jogando() ? encerrar(retirar(rodada)) : comecar()));
  avisarAoSair(() => jogando() || salvando);
  mostrarUltimas('mines');
  dizer('Faça sua aposta para liberar o tabuleiro.');
  desenhar();

  async function comecar() {
    const valor = painel.lerValor();
    if (valor === null) return;
    salvando = true;
    desenhar();
    try {
      aposta = { id: await apostar('mines', valor), valor };
    } catch (erro) {
      painel.mostrarErro(erro.message);
      return;
    } finally {
      salvando = false;
      desenhar();
    }
    tocar('ficha');
    rodada = novaRodada(Number(minas.value));
    dizer('Escolha uma casa.');
    desenhar();
    enquadrarMesa();
  }

  function abrir(casa) {
    if (!jogando()) return;
    const depois = abrirCasa(rodada, casa);
    if (depois.situacao !== 'jogando') {
      encerrar(depois);
      return;
    }
    rodada = depois;
    tocar('gema', { tom: 1.06 ** Math.min(rodada.abertas.length, 16) }); // cada casa segura soa mais aguda
    dizer(`Casa segura. Retirando agora, você recebe ${emFichas(premio())}.`);
    desenhar();
  }

  async function encerrar(final) {
    if (final.situacao === 'jogando') return;
    rodada = final;
    salvando = true;
    if (final.situacao === 'explodiu') tocar('mina');
    else festejarRodada(aposta.valor, premio());
    if (final.situacao === 'explodiu') dizer(`Era uma mina. Você perdeu ${emFichas(aposta.valor)}.`, 'perdeu');
    else dizer(`Você retirou ${emFichas(premio())} em ${vezes(pagamento(final))}.`, 'ganhou');
    desenhar();
    await pagar(aposta.id, premio());
    salvando = false;
    desenhar();
  }

  function premio() {
    return arredondar(aposta.valor * pagamento(rodada));
  }

  function dizer(texto, classe = '') {
    const recado = achar('#recado');
    recado.textContent = texto;
    recado.className = `recado ${classe}`;
  }

  function desenhar() {
    casas.forEach((casa, i) => {
      const segura = rodada?.abertas.includes(i);
      const acabou = rodada && !jogando();
      const mina = acabou && rodada.posicoes.includes(i);
      const classe = ['casa', segura && 'segura', mina && 'mina',
        acabou && rodada.explodiuEm === i && 'explodiu',
        acabou && !segura && rodada.explodiuEm !== i && 'revelada'].filter(Boolean).join(' ');

      // Só mexe no que mudou, para a animação não repetir nas casas já abertas.
      if (casa.className !== classe) {
        casa.className = classe;
        casa.innerHTML = mina ? BOMBA : segura ? GEMA : '';
      }
      casa.disabled = !jogando() || segura;
      const estado = mina ? 'mina' : segura ? 'segura' : 'fechada';
      casa.setAttribute('aria-label', `Casa ${i + 1}, ${estado}`);
    });

    painel.travar(jogando() || salvando);
    minas.disabled = jogando() || salvando;
    botao.disabled = salvando || (jogando() && rodada.abertas.length === 0);
    botao.textContent = !jogando() ? 'Apostar' : rodada.abertas.length === 0 ? 'Abra uma casa' : `Retirar ${emFichas(premio())}`;
    botao.classList.toggle('botao-menta', jogando());
    desenharDados();
  }

  function desenharDados() {
    const quantas = Number(minas.value);
    const abertas = jogando() ? rodada.abertas.length : 0;
    achar('#minas-valor').textContent = quantas;
    achar('#agora').textContent = vezes(multiplicador(quantas, abertas));
    achar('#proxima').textContent = vezes(multiplicador(quantas, abertas + 1));
    achar('#chance').textContent = `${Math.round(chanceDaProxima(quantas, abertas) * 100)}%`;
  }
}

if (await montarPagina({ exigeLogin: true })) iniciar();
