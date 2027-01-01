import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  CDI, FICHAS_POR_CONTO, NIVEIS_DO_COFRE, PALPITE_MAXIMO, PALPITE_PAGA, custoDaCompra, dividendosPorEmpresa, fichasParaTrocar, lucroDaPosicao, pontosDoGrafico, rendePorHora,
  valorDaVenda, variacao,
} from '../js/regras/economia.js';

const sql = readFileSync(new URL('../supabase/economia.sql', import.meta.url), 'utf8');

test('só troca o que passa da recarga grátis, de 10 em 10', () => {
  assert.deepEqual([0, 1000, 1009.99, 1010, 1234.5].map(fichasParaTrocar), [0, 0, 0, 10, 230]);
});

test('comprar e vender pelo mesmo preço perde só a parte da corretora', () => {
  assert.equal(custoDaCompra(40, 10), 400);
  assert.equal(valorDaVenda(40, 10), 396);
  assert.equal(lucroDaPosicao({ preco: 40, quantidade: 10, custo: 400 }), -4);
  assert.equal(lucroDaPosicao({ preco: 0, quantidade: 0, custo: 0 }), 0);
});

test('vender só uma parte conta só a parte do custo', () => {
  assert.equal(lucroDaPosicao({ preco: 50, quantidade: 10, custo: 400 }, 5), 47.5);
});

test('o cofre paga de 101% a 105% do CDI, de 0,5 em 0,5, e fica em 105% do nível 9 em diante', () => {
  assert.deepEqual(NIVEIS_DO_COFRE.map(({ cdi }) => cdi), [101, 101.5, 102, 102.5, 103, 103.5, 104, 104.5, 105, 105, 105, 105, 105, 105, 105]);
  assert.deepEqual(NIVEIS_DO_COFRE.map(({ taxa }) => taxa), [3.03, 3.045, 3.06, 3.075, 3.09, 3.105, 3.12, 3.135, 3.15, 3.15, 3.15, 3.15, 3.15, 3.15, 3.15]);
});

test('o cofre rende por hora só até o limite do nível', () => {
  assert.equal(rendePorHora(1000, 1.1, 2000), 11);
  assert.equal(rendePorHora(2000, 3, 2000), 60);
  assert.equal(rendePorHora(9000, 3, 2000), 60);
  assert.equal(rendePorHora(9000, 3, 10000), 270);
});

test('cada nível do cofre rende mais, custa mais e se paga em menos de dez dias', () => {
  NIVEIS_DO_COFRE.slice(1).forEach((nivel, i) => {
    const antes = NIVEIS_DO_COFRE[i];
    assert.ok(nivel.limite > antes.limite && nivel.custo > antes.custo);
    assert.equal(nivel.custo, nivel.limite * 2);
    const horas = nivel.custo / (rendePorHora(nivel.limite, nivel.taxa, nivel.limite) - rendePorHora(antes.limite, antes.taxa, antes.limite));
    assert.ok(horas < 240, `${nivel.limite}: ${horas} horas`);
  });
});

test('a variação compara o último preço com o primeiro', () => {
  assert.equal(variacao([50, 80, 55]), 10);
  assert.equal(variacao([50, 40]), -20);
  assert.equal(variacao([]), 0);
  assert.equal(variacao(null), 0);
});

test('o gráfico ocupa o quadro todo e não quebra com preço parado', () => {
  assert.deepEqual(pontosDoGrafico([10, 30, 20], 100, 50), [[0, 50], [50, 0], [100, 25]]);
  assert.deepEqual(pontosDoGrafico([7, 7], 100, 50), [[0, 25], [100, 25]]);
  assert.deepEqual(pontosDoGrafico([7], 100, 50), [[100, 25]]);
});

test('os números da tela são os mesmos do banco', () => {
  assert.ok(sql.includes(`p_fichas % ${FICHAS_POR_CONTO} <> 0`) && sql.includes(`p_fichas / ${FICHAS_POR_CONTO}.0`));
  assert.ok(sql.includes(`round(p.valor * ${PALPITE_PAGA}, 2)`));
  assert.ok(sql.includes(`valor > ${PALPITE_MAXIMO} then`));
  assert.ok(sql.includes('* 0.99, 2)'));
  assert.ok(sql.includes(`(array[${NIVEIS_DO_COFRE.map(({ limite }) => limite).join(', ')}])[p_nivel]`));
  assert.ok(sql.includes('public.espadilha_limite_do_cofre(p_nivel) * 2'));
  assert.ok(sql.includes(`check (cofre_nivel between 1 and ${NIVEIS_DO_COFRE.length})`));
  assert.ok(sql.includes(`(array[${NIVEIS_DO_COFRE.map(({ cdi }) => cdi).join(', ')}])[p_nivel] * ${CDI} / 100.0`));
});

test('a atualização do banco tem as mesmas funções dos outros arquivos', () => {
  const outros = ['banco', 'mesas', 'passe', 'economia', 'ranking', 'amigos', 'carteira'].map((nome) => readFileSync(new URL(`../supabase/${nome}.sql`, import.meta.url), 'utf8')).join('\n');
  const atualiza = readFileSync(new URL('../supabase/atualiza.sql', import.meta.url), 'utf8');
  const funcoes = atualiza.split('create or replace function ').slice(1).map((texto) => texto.split(/\n\n(?=--|create|revoke)/)[0].trim());
  assert.equal(funcoes.length, 1);
  for (const funcao of funcoes) assert.ok(outros.includes(funcao), funcao.slice(0, 60));
});

test('todo dividendo fica abaixo da parte da corretora, para não compensar comprar só na hora do pagamento', () => {
  const taxas = [...sql.matchAll(/^ {2}\('[A-Z]{4}', .*, +([\d.]+)\)[,;]$/gm)].map((achado) => Number(achado[1]));
  assert.equal(taxas.length, 6);
  for (const taxa of taxas) assert.ok(taxa > 0 && taxa < 1, String(taxa));
});

test('todo item novo do banco tem desenho, e todo desenho está no banco', () => {
  const desenhos = ['retratos', 'acessorios'].map((nome) => readFileSync(new URL(`../js/${nome}.js`, import.meta.url), 'utf8')).join('\n');
  const doBanco = [...sql.matchAll(/^ {2}\('((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)'/gm)].map((achado) => achado[1]);
  const desenhados = [...desenhos.matchAll(/^ {2}'((?:retrato|moldura|cadeira|cabeca|rosto|pescoco)-[a-z]+)': (?!\{)/gm)].map((achado) => achado[1]);
  assert.deepEqual(desenhados.sort(), doBanco.sort());
  assert.ok(doBanco.length > 20);
});

test('as missões: uma de cada grupo por dia, com a ordem sem buracos e uma página que existe', () => {
  const missoes = [...sql.matchAll(/^ {2}\('([a-z0-9-]+)', +'(salao|jogo|banco|bonus)', +(\d+), '.*', +'[a-z-]+', +(\d+), +(\d+), +(\d+), +(?:'([^'#]+)[^']*'|null)\)[,;]$/gm)];
  assert.equal(missoes.length, 18);
  for (const grupo of ['salao', 'jogo', 'banco', 'bonus']) {
    const ordens = missoes.filter((missao) => missao[2] === grupo).map((missao) => Number(missao[3]));
    assert.deepEqual(ordens, ordens.map((_, i) => i), grupo);
  }
  for (const [, id, , , meta, xp, contos, pagina] of missoes) {
    assert.ok(meta >= 1 && xp > 0 && contos > 0, id);
    if (pagina) assert.ok(existsSync(new URL(`../${pagina}`, import.meta.url)), pagina);
  }
});

test('as reações que a tela mostra são as que o banco aceita', async () => {
  const amigos = readFileSync(new URL('../supabase/amigos.sql', import.meta.url), 'utf8');
  const tela = readFileSync(new URL('../js/reacoes.js', import.meta.url), 'utf8');
  const doBanco = amigos.match(/p_reacao not in \((.*?)\)/)[1].match(/[a-z]+/g);
  assert.deepEqual([...tela.matchAll(/^ {2}\{ id: '([a-z]+)'/gm)].map((achado) => achado[1]), doBanco);
});

test('cada item raro custa contos e tem o seu dia na vitrine, e só um item é de convite', () => {
  const raros = [...sql.matchAll(/^ {2}\('[a-z-]+', +'[a-z]+', +'[^']+', +(\d+), +'contos', true\)[,;]$/gm)].map((achado) => Number(achado[1]));
  assert.ok(raros.length >= 7 && raros.every((preco) => preco > 0)); // pelo menos uma semana sem repetir
  assert.equal([...sql.matchAll(/^ {2}\('[a-z-]+', +'[a-z]+', +'[^']+', +'contos', true\)[,;]$/gm)].length, 1);
});

test('os dividendos de cada empresa somam o total do banco, também acima do limite', () => {
  const acoes = [
    { id: 'A', preco: 12, dividendo: 0.11, quantidade: 100 },
    { id: 'B', preco: 115.23, dividendo: 0.86, quantidade: 136 },
    { id: 'C', preco: 30, dividendo: 0.2, quantidade: 0 },
  ];
  const pagas = (lista) => dividendosPorEmpresa(lista).map(({ id, paga }) => [id, paga]);
  assert.deepEqual(pagas(acoes), [['B', 116.96], ['A', 11]]);
  assert.deepEqual(pagas(acoes.map((acao) => ({ ...acao, quantidade: acao.quantidade * 1000 }))), [['B', 116960], ['A', 11000]]); // sem limite
  assert.deepEqual(pagas([]), []);
});
