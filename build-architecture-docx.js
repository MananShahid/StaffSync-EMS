// Rebuilds EMS-Architecture-Roles-and-Algorithms.docx (the plain, non-visual
// architecture document) from architecture-content.json. The template supplies
// styles, header, footer and page setup; the body is regenerated so the document
// always matches the current system description.
const fs = require('fs');
const JSZip = require('jszip');

const TEMPLATE = 'EMS-Architecture-Roles-and-Algorithms.docx';
const CONTENT = 'architecture-content.json';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function runXml(r) {
  if (!r?.text) return '';
  const rPr = [
    r.mono ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '',
    r.bold ? '<w:b/>' : '',
    r.italic ? '<w:i/>' : '',
    r.color ? `<w:color w:val="${esc(r.color)}"/>` : '',
    r.size ? `<w:sz w:val="${esc(r.size)}"/><w:szCs w:val="${esc(r.size)}"/>` : '',
  ].join('');
  const text = String(r.text)
    .split('\n')
    .map((line, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${esc(line)}</w:t>`)
    .join('');
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}${text}</w:r>`;
}

function paraXml(block) {
  const style =
    block.style === 'Heading1' || block.style === 'Heading2' || block.style === 'Heading3'
      ? `<w:pStyle w:val="${block.style}"/>`
      : block.style === 'ListBullet'
        ? '<w:pStyle w:val="ListBullet"/>'
        : '';
  const runs = (block.runs || []).map(runXml).join('') || '<w:r><w:t xml:space="preserve"></w:t></w:r>';
  return `<w:p>${style ? `<w:pPr>${style}</w:pPr>` : ''}${runs}</w:p>`;
}

function cellPara(text, opts = {}) {
  const rPr =
    (opts.mono ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>' : '') +
    (opts.bold ? '<w:b/>' : '') +
    `<w:sz w:val="${opts.mono ? 16 : 18}"/>`;
  const body = String(text ?? '')
    .split('\n')
    .map(
      (line) =>
        `<w:p><w:r><w:rPr>${rPr}</w:rPr>` +
        `<w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`
    )
    .join('');
  return body || '<w:p/>';
}

function tableXml(block) {
  const widths = block.widths || [];
  const spans = block.spans || [];
  const grid = widths.map((w) => `<w:gridCol w:w="${Math.round(Number(w) || 0)}"/>`).join('');
  const rows = (block.rows || [])
    .map((row, r) => {
      const header = r === 0 && (block.rows || []).length > 1;
      const cells = (row || [])
        .map((cell, c) => {
          const span = Math.round(Number(spans[r]?.[c]) || 1);
          const width = Math.round(
            Array.from({ length: span }, (_, k) => Number(widths[c + k]) || 0).reduce((a, b) => a + b, 0)
          );
          const shade = header ? '<w:shd w:val="clear" w:color="auto" w:fill="EEF3F9"/>' : '';
          return (
            `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
            `${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${shade}</w:tcPr>` +
            `${cellPara(cell, { bold: header })}</w:tc>`
          );
        })
        .join('');
      return `<w:tr>${header ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells}</w:tr>`;
    })
    .join('');
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="D0D7E2"/>`)
      .join('') +
    '</w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="90" w:type="dxa"/>' +
    '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    `<w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl><w:p/>`
  );
}

(async () => {
  const blocks = JSON.parse(fs.readFileSync(CONTENT, 'utf8'));
  const zip = await JSZip.loadAsync(fs.readFileSync(TEMPLATE));
  const original = await zip.file('word/document.xml').async('string');

  const declarationEnd = original.indexOf('?>');
  const rootStart = original.indexOf('<w:document', declarationEnd);
  const openTag = original.slice(0, original.indexOf('>', rootStart) + 1);
  const sectPr = (original.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/) || [''])[0];

  const body = blocks
    .map((b) => {
      const pageBreak = b.style === 'Heading1' && b.text === 'Contents' ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '';
      return pageBreak + (b.type === 'table' ? tableXml(b) : paraXml(b));
    })
    .join('');
  const documentXml = `${openTag}<w:body>${body}${sectPr}</w:body></w:document>`;

  zip.file('word/document.xml', documentXml);
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync(TEMPLATE, buf);
  console.log(`written ${TEMPLATE} — ${buf.length} bytes · ${blocks.length} blocks`);
})();
