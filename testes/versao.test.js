import assert from 'node:assert/strict';
import test from 'node:test';
import { calcularCodigo } from '../gerar-versao.js';
import { VERSAO } from '../js/versao.js';

test('a versão gravada é a dos arquivos de agora (se falhar, rode "npm run versao")', () => {
  assert.equal(VERSAO.codigo, calcularCodigo());
  assert.match(VERSAO.data, /^\d\d\/\d\d, \d\d:\d\d$/);
});
