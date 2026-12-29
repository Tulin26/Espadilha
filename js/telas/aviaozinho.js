// Tela do Aviãozinho. As regras ficam em js/regras/aviaozinho.js.
import { gravar, ler } from '../armazenamento.js';
import { apostar, pagar } from '../banco.js';
import { AVIAO } from '../desenhos.js';
import { montarPagina } from '../layout.js';
import { montarAposta, mostrarUltimas } from '../painel-aposta.js';
import { ALVO_MINIMO, conferirVoo, erroDoAlvo, multiplicadorNoTempo, sortearPonto } from '../regras/aviaozinho.js';
import { arredondar } from '../regras/carteira.js';
import { achar, avisarAoSair, criar, emFichas, vezes } from '../util.js';

const VOOS_GUARDADOS = 14;
const TEMPO_ATE_O_ALTO = 9000; // milissegundos até o avião chegar ao topo do desenho

let voo = null; // { id, valor, ponto, alvo, inicio } enquanto o avião está no ar

function iniciar() {
  const painel = montarAposta(achar('#aposta-espaco'));
  const campoAlvo = achar('#alvo');
  const botao = achar('#principal');
  const dentro = achar('#aviao-dentro');
  dentro.innerHTML = AVIAO;

  botao.addEventListener('click', () => (voo ? retirarAgora() : decolar()));
  campoAlvo.addEventListener('input', () => { achar('#erro-alvo').textContent = ''; });
  avisarAoSair(() => voo !== null);
  mostrarUltimas('aviaozinho');
  desenharVoos();
  desenharAviao(0);
  dizer('Pronto para decolar.');

  function decolar() {
    const valor = painel.lerValor();
    const alvo = campoAlvo.value === '' ? null : campoAlvo.valueAsNumber;
    const erroAlvo = alvo === null ? null : erroDoAlvo(alvo);
    achar('#erro-alvo').textContent = erroAlvo ?? '';
    if (valor === null || erroAlvo) return;

    let id;
    try {
      id = apostar('aviaozinho', valor);
    } catch (erro) {
      painel.mostrarErro(erro.message);
      return;
    }
    voo = { id, valor, ponto: sortearPonto(), alvo: alvo && arredondar(alvo), inicio: performance.now() };

    painel.travar(true);
    campoAlvo.disabled = true;
    botao.classList.add('botao-menta');
    dentro.classList.remove('foi-embora');
    achar('#palco').classList.add('voando');
    achar('#numero').className = '';
    dizer(alvo ? `Retirada automática em ${vezes(alvo)}.` : 'Retire antes que ele suma.');
    requestAnimationFrame(animar);
  }

  /** Roda a cada quadro da animação e pergunta às regras o que aconteceu. */
  function animar(agora) {
    if (!voo) return;
    const tempo = Math.max(agora - voo.inicio, 0);
    const resultado = conferirVoo({ ponto: voo.ponto, atual: multiplicadorNoTempo(tempo), alvo: voo.alvo });
    if (resultado.situacao !== 'voando') {
      pousar(resultado);
      return;
    }
    achar('#numero').textContent = vezes(resultado.multiplicador);
    botao.disabled = resultado.multiplicador < ALVO_MINIMO;
    botao.textContent = `Retirar ${emFichas(arredondar(voo.valor * resultado.multiplicador))}`;
    desenharAviao(tempo);
    requestAnimationFrame(animar);
  }

  function retirarAgora() {
    const atual = multiplicadorNoTempo(performance.now() - voo.inicio);
    const resultado = conferirVoo({ ponto: voo.ponto, atual, alvo: voo.alvo });
    pousar(resultado.situacao === 'voando' ? { situacao: 'retirou', multiplicador: atual } : resultado);
  }

  function pousar({ situacao, multiplicador }) {
    const { id, valor, ponto } = voo;
    voo = null;
    const premio = situacao === 'retirou' ? arredondar(valor * multiplicador) : 0;
    pagar(id, premio);
    gravar('voos', [ponto, ...ler('voos', [])].slice(0, VOOS_GUARDADOS));

    achar('#numero').textContent = vezes(multiplicador);
    if (situacao === 'retirou') {
      dizer(`Você retirou ${emFichas(premio)}. O avião iria até ${vezes(ponto)}.`, 'ganhou');
    } else {
      achar('#numero').className = 'perdeu';
      dizer(`O avião sumiu. Você perdeu ${emFichas(valor)}.`);
    }
    dentro.classList.add('foi-embora');
    achar('#palco').classList.remove('voando');
    botao.classList.remove('botao-menta');
    botao.disabled = false;
    botao.textContent = 'Apostar e decolar';
    painel.travar(false);
    campoAlvo.disabled = false;
    desenharVoos();
  }

  function desenharAviao(tempo) {
    const progresso = Math.min(tempo / TEMPO_ATE_O_ALTO, 1);
    const x = 250 + progresso * 330;
    const chao = 455;
    const balanco = progresso === 1 ? Math.sin(tempo / 380) * 7 : 0;
    const y = chao - progresso ** 1.5 * 215 + balanco;
    const meio = 250 + (x - 250) * 0.6;
    const giro = (Math.atan2(y - chao, x - meio || 1) * 180) / Math.PI;

    achar('#rastro').setAttribute('d', `M60 ${chao}H250Q${meio} ${chao} ${x} ${y}`);
    achar('#aviao').setAttribute('transform', `translate(${x + 26} ${y - 8}) rotate(${giro * 0.75}) scale(1.15)`);
  }

  function desenharVoos() {
    const voos = ler('voos', []);
    achar('#voos').replaceChildren(...voos.map((ponto) => criar('li', { classe: ponto >= 2 ? 'alto' : '', texto: vezes(ponto) })));
  }

  function dizer(texto, classe = '') {
    achar('#recado').textContent = texto;
    achar('#recado').className = `recado ${classe}`;
  }
}

if (montarPagina({ exigeLogin: true })) iniciar();
