/*
 * Gerador mínimo de planilhas .xlsx (sem bibliotecas externas).
 * Cria um arquivo Excel com uma aba, células coloridas, colunas com largura
 * definida e a primeira coluna/linhas congeladas. O .xlsx é um ZIP de XMLs:
 * aqui o ZIP é montado sem compressão ("store"), o que todo Excel aceita.
 *
 * Uso: Xlsx.build({ sheet: 'Folgas', rows: [[{ v: 'NOME', s: 'head' }, ...]], widths: [28, 8], freeze: { row: 2, col: 1 } })
 *      -> Uint8Array
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Xlsx = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Estilos disponíveis (nome -> índice em cellXfs)
  const FILLS = { head: 'FF1F5FBF', green: 'FF2FC84A', slate: 'FF71879A', dark: 'FF4B5F70', orange: 'FFF2A65A', blue: 'FFA8D8E8', ok: 'FFD7F5DD', today: 'FF0D3F8A' };
  const FILL_IDS = Object.keys(FILLS);
  // fontId: 0 normal, 1 negrito, 2 branco negrito, 3 branco, 4 título, 5 cinza
  const STYLES = {
    text: { font: 0, fill: null, align: 'left' },
    title: { font: 4, fill: null, align: 'left', noBorder: true },
    note: { font: 5, fill: null, align: 'left', noBorder: true },
    head: { font: 2, fill: 'head', align: 'center' },
    headToday: { font: 2, fill: 'today', align: 'center' },
    name: { font: 1, fill: null, align: 'left' },
    EMB: { font: 1, fill: 'green', align: 'center' },
    DSB: { font: 1, fill: 'green', align: 'center' },
    E: { font: 3, fill: 'slate', align: 'center' },
    DOB: { font: 2, fill: 'dark', align: 'center' },
    HTL: { font: 0, fill: 'orange', align: 'center' },
    FER: { font: 0, fill: 'blue', align: 'center' },
    free: { font: 0, fill: null, align: 'center' },
    all: { font: 1, fill: 'ok', align: 'center' },
    part: { font: 5, fill: null, align: 'center' },
  };
  const STYLE_NAMES = Object.keys(STYLES);

  const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function colName(i) {
    let s = '';
    i += 1;
    while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
    return s;
  }

  function stylesXml() {
    const fonts = [
      '<font><sz val="10"/><name val="Arial"/></font>',
      '<font><b/><sz val="10"/><name val="Arial"/></font>',
      '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>',
      '<font><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>',
      '<font><b/><sz val="14"/><name val="Arial"/></font>',
      '<font><sz val="9"/><color rgb="FF666666"/><name val="Arial"/></font>',
    ];
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
      .concat(FILL_IDS.map((k) => `<fill><patternFill patternType="solid"><fgColor rgb="${FILLS[k]}"/><bgColor indexed="64"/></patternFill></fill>`));
    const thin = '<left style="thin"><color rgb="FFC8CDD5"/></left><right style="thin"><color rgb="FFC8CDD5"/></right><top style="thin"><color rgb="FFC8CDD5"/></top><bottom style="thin"><color rgb="FFC8CDD5"/></bottom><diagonal/>';
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>', `<border>${thin}</border>`];
    const xfs = STYLE_NAMES.map((n) => {
      const st = STYLES[n];
      const fillId = st.fill ? 2 + FILL_IDS.indexOf(st.fill) : 0;
      const borderId = st.noBorder ? 0 : 1;
      return `<xf numFmtId="0" fontId="${st.font}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${st.align}" vertical="center"/></xf>`;
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + `<fonts count="${fonts.length}">${fonts.join('')}</fonts>`
      + `<fills count="${fills.length}">${fills.join('')}</fills>`
      + `<borders count="${borders.length}">${borders.join('')}</borders>`
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>';
  }

  function sheetXml(rows, widths, freeze, heights) {
    const cols = widths && widths.length
      ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    let pane = '';
    if (freeze && (freeze.row || freeze.col)) {
      const ref = colName(freeze.col || 0) + ((freeze.row || 0) + 1);
      const attrs = [freeze.col ? `xSplit="${freeze.col}"` : '', freeze.row ? `ySplit="${freeze.row}"` : ''].filter(Boolean).join(' ');
      pane = `<sheetViews><sheetView workbookViewId="0"><pane ${attrs} topLeftCell="${ref}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>`;
    }
    const body = rows.map((row, r) => {
      const ht = heights && heights[r] ? ` ht="${heights[r]}" customHeight="1"` : '';
      const cells = row.map((cell, c) => {
        if (cell == null) return '';
        const c0 = typeof cell === 'object' ? cell : { v: cell };
        const s = Math.max(0, STYLE_NAMES.indexOf(c0.s || 'text'));
        const ref = colName(c) + (r + 1);
        if (c0.v === '' || c0.v == null) return `<c r="${ref}" s="${s}"/>`;
        if (typeof c0.v === 'number') return `<c r="${ref}" s="${s}"><v>${c0.v}</v></c>`;
        return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escXml(c0.v)}</t></is></c>`;
      }).join('');
      return `<row r="${r + 1}"${ht}>${cells}</row>`;
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + pane + cols + `<sheetData>${body}</sheetData>`
      + '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
      + '<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>'
      + '</worksheet>';
  }

  // ---- ZIP (store) ----
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const utf8 = (s) => new TextEncoder().encode(s);

  function zip(files) {
    const parts = [];
    const central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
    const dosDate = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    for (const f of files) {
      const name = utf8(f.name);
      const data = typeof f.data === 'string' ? utf8(f.data) : f.data;
      const crc = crc32(data);
      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // nomes em UTF-8
      local.setUint16(8, 0, true); // store
      local.setUint16(10, dosTime, true);
      local.setUint16(12, dosDate, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      parts.push(new Uint8Array(local.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint16(12, dosTime, true);
      cen.setUint16(14, dosDate, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cenSize = central.reduce((s, p) => s + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cenSize, true);
    end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
    let pos = 0;
    for (const p of all) { out.set(p, pos); pos += p.length; }
    return out;
  }

  function build({ sheet = 'Planilha', rows, widths, freeze, heights }) {
    const name = escXml(String(sheet).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Planilha');
    return zip([
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml(rows, widths, freeze, heights) },
      { name: 'xl/styles.xml', data: stylesXml() },
    ]);
  }

  return { build, colName, crc32, STYLE_NAMES };
});
