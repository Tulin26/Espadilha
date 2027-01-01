// Tela dos amigos. Quem é amigo de quem, os pedidos e os presentes são decididos pelo banco (supabase/amigos.sql); aqui só mostramos.
import { abrirConviteDe, carregarCarteira, lerAmigos, pegarConvites, responderAmigo } from '../banco.js';
import { abrirConvite } from '../convite.js';
import { JOGOS, amostraDoItem } from '../desenhos.js';
import { mostrarPremios } from '../festa.js';
import { montarPagina } from '../layout.js';
import { nivelComRank } from '../regras/nivel.js';
import { rosto } from '../retratos.js';
import { achar, avisar, criar, emContos } from '../util.js';

const nomeDoJogo = Object.fromEntries(JOGOS.map(({ id, nome }) => [id, nome]));
let dados = null;
let ocupado = false;
let tirando = null; // código de quem espera o segundo toque para sair da lista

const botao = (texto, descricao, aoClicar, classe = '') => criar('button', { classe: `botao ${classe}`, type: 'button', texto, 'aria-label': descricao, onclick: aoClicar });

function desenhar() {
  const { codigo, pedidos, lista, convite } = dados;
  const aqui = lista.filter((amigo) => amigo.online || amigo.mesa).length;
  achar('#apoio').textContent = lista.length === 0 ? 'Sua lista está vazia. Mande seu link ou adicione alguém pelo código.'
    : aqui === 0 ? 'Ninguém da sua lista está no site agora.' : aqui === 1 ? '1 amigo está no site agora.' : `${aqui} amigos estão no site agora.`;

  achar('#pedidos').hidden = pedidos.length === 0;
  achar('#pedidos ul').replaceChildren(...pedidos.map((pessoa) => criar('li', {}, rosto(pessoa.visual), dizerNome(pessoa, nivelComRank(pessoa.nivel)),
    botao('Aceitar', `Aceitar ${pessoa.nome}`, () => pedir(() => responderAmigo(pessoa.codigo, true))),
    botao('Recusar', `Recusar ${pessoa.nome}`, () => pedir(() => responderAmigo(pessoa.codigo, false)), 'botao-claro'))));

  desenharPresente(convite);
  achar('#lista').hidden = lista.length === 0;
  achar('#lista ul').replaceChildren(...lista.map(linha));
  achar('#codigos').hidden = false;
  achar('#meu-codigo').replaceChildren(criar('b', { texto: codigo }), criar('small', { texto: 'Copiar' }));
}

const dizerNome = ({ nome }, texto) => criar('span', { classe: 'amigo-nome' }, criar('strong', { texto: nome }), criar('small', { texto }));

function linha(amigo) {
  const { nome, nivel, codigo, online, mesa, visual } = amigo;
  const cheia = mesa && mesa.pessoas >= mesa.lugares;
  const onde = mesa ? `Na mesa de ${nomeDoJogo[mesa.jogo]}${cheia ? ', que está cheia' : mesa.codigo ? '' : ', só para convidados'}` : online ? 'No site agora' : nivelComRank(nivel);
  const vaiTirar = tirando === codigo;
  return criar('li', { classe: mesa || online ? 'aqui' : '' }, rosto(visual), dizerNome(amigo, onde),
    vaiTirar ? botao('Tirar da lista', `Confirmar: tirar ${nome} da lista`, () => pedir(() => responderAmigo(codigo, false)), 'botao-tomate')
      : mesa?.codigo && !cheia ? criar('a', { classe: 'botao', href: `online.html?mesa=${mesa.codigo}`, texto: 'Sentar junto', 'aria-label': `Sentar na mesa de ${nome}` })
        : criar('a', { classe: 'botao botao-claro', href: `boteco.html?bar=${codigo}`, texto: 'Ver boteco', 'aria-label': `Ver o boteco de ${nome}` }),
    criar('button', { classe: 'amigo-tirar', type: 'button', texto: vaiTirar ? 'Não' : '×', 'aria-label': vaiTirar ? `Manter ${nome} na lista` : `Tirar ${nome} da lista`, onclick: () => { tirando = vaiTirar ? null : codigo; desenhar(); } }));
}

/** O presente que os dois ganham quando o amigo novo joga. */
function desenharPresente({ rodadas, contos, maximo, item, lista, prontos }) {
  achar('#presente').hidden = false;
  achar('#presente-item').replaceChildren(amostraDoItem(item));
  achar('#presente-texto').textContent = `Chame alguém que ainda não joga aqui. Quando a pessoa criar a conta pelo seu link e terminar ${rodadas} rodadas, cada um de vocês ganha ${emContos(contos)} e a moldura “${item.nome}”.`;
  achar('#convidados').replaceChildren(...lista.map((convite) => {
    const pronto = convite.rodadas >= rodadas;
    const falta = `${convite.rodadas} de ${rodadas} rodadas`;
    return criar('li', { classe: convite.pego ? 'pego' : pronto ? 'pronto' : '' },
      criar('span', { texto: convite.eu_chamei ? convite.nome : `${convite.nome} te chamou` }),
      criar('small', { texto: convite.pego ? 'Presente pego' : pronto ? 'Presente pronto' : convite.eu_chamei ? falta : `Você jogou ${falta}` }),
      criar('i', { 'aria-hidden': 'true', style: `--parte: ${(convite.rodadas / rodadas) * 100}%` }));
  }));
  achar('#pegar').hidden = prontos === 0;
  achar('#pegar').textContent = prontos === 1 ? 'Pegar o presente' : `Pegar ${prontos} presentes`;
  achar('#chamar').classList.toggle('botao-claro', prontos > 0);
  achar('#presente-regra').textContent = `Você ganha por até ${maximo} amigos. A moldura vem só na primeira vez; depois, são ${emContos(contos)} por amigo.`;
}

/** Faz um pedido por vez. A resposta pode trazer a lista nova. */
async function pedir(tarefa) {
  if (ocupado) return;
  ocupado = true;
  try {
    const resposta = await tarefa();
    dados = resposta?.lista ? resposta : await lerAmigos();
    tirando = null;
    carregarCarteira().catch(() => {}); // apaga o aviso do menu
  } catch (erro) {
    avisar(erro.message);
  }
  ocupado = false;
  if (dados) desenhar();
}

async function pegar() {
  const { prontos, contos, item } = dados.convite;
  await pedir(async () => {
    await pegarConvites();
    mostrarPremios({ titulo: 'Presente de convite', total: prontos * contos, moeda: 'contos', itens: item.tem ? [] : [item] });
  });
}

const usuario = await montarPagina({ exigeLogin: true });
if (usuario) {
  achar('#chamar').addEventListener('click', () => abrirConvite({ de: usuario.nome }));
  achar('#pegar').addEventListener('click', pegar);
  achar('#meu-codigo').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(dados.codigo);
      achar('#meu-codigo small').textContent = 'Copiado';
    } catch {
      avisar(`Passe este código para seus amigos: ${dados.codigo}`);
    }
  });
  achar('#adicionar').addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const formulario = evento.target;
    achar('#erro').textContent = '';
    await pedir(async () => {
      try {
        const quem = await abrirConviteDe(new FormData(formulario).get('codigo'), true);
        formulario.reset();
        avisar(`${quem.nome} agora é seu amigo.`);
      } catch (erro) {
        achar('#erro').textContent = erro.message;
      }
    });
  });
  await pedir(() => null);
  if (location.hash) achar(location.hash)?.scrollIntoView(); // as partes só aparecem agora
  setInterval(() => { // quem está no site muda o tempo todo
    if (document.hidden || ocupado || tirando) return;
    lerAmigos().then((novos) => { if (!ocupado && !tirando) { dados = novos; desenhar(); } }).catch(() => {});
  }, 20000);
}
