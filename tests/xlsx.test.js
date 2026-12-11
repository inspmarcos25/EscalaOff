const test = require('node:test');
const assert = require('node:assert');
const Xlsx = require('../js/xlsx.js');

test('crc32 confere com o valor conhecido', () => {
  assert.strictEqual(Xlsx.crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('gera um .xlsx (zip) com as partes obrigatórias', () => {
  const bytes = Xlsx.build({ sheet: 'Escala', rows: [[{ v: 'NOME', s: 'head' }, { v: 'SEX', s: 'head' }], [{ v: 'Ana', s: 'name' }, { v: 'EMB', s: 'EMB' }], [{ v: 'Total' }, { v: 3 }]], widths: [20, 7], freeze: { row: 1, col: 1 } });
  assert.deepStrictEqual([...bytes.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const text = new TextDecoder().decode(bytes);
  for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml']) assert.ok(text.includes(part), part);
  assert.ok(text.includes('<v>3</v>'));
  assert.ok(text.includes('state="frozen"'));
});

test('nomes de colunas', () => {
  assert.strictEqual(Xlsx.colName(0), 'A');
  assert.strictEqual(Xlsx.colName(25), 'Z');
  assert.strictEqual(Xlsx.colName(26), 'AA');
  assert.strictEqual(Xlsx.colName(365), 'NB');
});
