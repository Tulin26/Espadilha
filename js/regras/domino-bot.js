// Robô do dominó. Ele só usa as próprias pedras, a mesa e os números em que os outros passaram.
import { ehCarroca, ladosDaPedra, pontas, somarPedras, timeDe } from './domino.js';
import { sortearSeguro } from './sorteio.js';

/** Devolve { indice, lado } da melhor pedra para quem está na vez. */
export function escolherPedra({ rodada, jogadores }, sortear = sortearSeguro) {
  const { vez, maos, passou } = rodada;
  const mao = maos[vez];
  const [esquerda, direita] = pontas(rodada);
  const opcoes = mao.flatMap((pedra, indice) => ladosDaPedra(rodada, pedra).map((lado) => {
    const sobra = mao.filter((_, i) => i !== indice).flat();
    const encaixe = lado === 'esquerda' ? esquerda : direita;
    const nova = pedra[0] === encaixe ? pedra[1] : pedra[0];
    const abertas = rodada.linha.length === 0 ? pedra : [nova, lado === 'esquerda' ? direita : esquerda];
    let nota = somarPedras([pedra]) * 0.25 + (ehCarroca(pedra) ? 3 : 0) + sortear(); // livra-se das pesadas e das carroças
    for (const numero of abertas) {
      nota += sobra.filter((n) => n === numero).length * 1.1; // deixa aberto o que ainda tem na mão
      for (let i = 0; i < jogadores; i++) {
        if (i !== vez && passou[i].includes(numero)) nota += timeDe(i) === timeDe(vez) ? -2 : 2.5; // aperta o adversário e poupa a dupla
      }
    }
    return { indice, lado, nota };
  }));
  const { indice, lado } = opcoes.reduce((melhor, opcao) => (opcao.nota > melhor.nota ? opcao : melhor));
  return { indice, lado };
}
