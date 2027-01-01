import assert from 'node:assert/strict';
import test from 'node:test';
import { posicoesDaLinha } from '../js/pedras.js';
import { criarPedras } from '../js/regras/domino.js';
import { embaralhar } from '../js/regras/sorteio.js';

test('na mesa, as pedras encostam uma na outra, não se cobrem e não passam da borda', () => {
  for (const limite of [7, 8, 13]) {
    for (let n = 0; n < 400; n++) {
      const pedras = embaralhar(criarPedras());
      const inicio = n % 28;
      const caixas = posicoesDaLinha(pedras, inicio, limite).map(({ x, y, giro }) => {
        const [meiaLargura, meiaAltura] = giro === 0 ? [0.5, 1] : [1, 0.5];
        return [x - meiaLargura, x + meiaLargura, y - meiaAltura, y + meiaAltura];
      });
      assert.equal(caixas.length, 28);
      caixas.forEach(([esq, dir, cima, baixo], i) => {
        assert.ok(esq >= -limite - 1 && dir <= limite + 1);
        for (const outra of caixas.slice(i + 1)) assert.ok(dir <= outra[0] || outra[1] <= esq || baixo <= outra[2] || outra[3] <= cima, `pedras uma em cima da outra (limite ${limite})`);
        const proxima = caixas[i + 1];
        if (proxima) assert.ok(dir >= proxima[0] && proxima[1] >= esq && baixo >= proxima[2] && proxima[3] >= cima, 'pedras soltas');
      });
    }
  }
});
