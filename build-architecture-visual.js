// Rebuilds EMS-Architecture-Roles-and-Algorithms.docx with a beginner-friendly
// visual design: a cover, colour-coded roles, a real hierarchy diagram, a
// three-tier architecture figure, formula cards and step-by-step flows.
// Content is read from the existing document so no text is lost.
const JSZip = require('jszip');
const fs = require('fs');

// ── palette ──────────────────────────────────────────────────────────────
const C = {
  ink: '17243A',
  navy: '1D3557',
  navyDeep: '12263F',
  teal: '2A9D8F',
  tealDeep: '1F7A70',
  blue: '4267A5',
  sky: '7FA8C9',
  muted: '5C6B7F',
  rule: 'DCE4ED',
  tintNavy: 'EEF3F9',
  tintTeal: 'E9F5F3',
  tintAmber: 'FDF4E3',
  tintRed: 'FBECEC',
  amber: 'B7791F',
  red: 'B23A3A',
  code: 'F6F8FB',
};

const FONT = 'Calibri';
const MONO = 'Consolas';
const CONTENT_W = 9638;

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

// ── xml helpers ──────────────────────────────────────────────────────────
function run(text, o = {}) {
  const rPr = [
    o.font || o.mono
      ? `<w:rFonts w:ascii="${o.font || MONO}" w:hAnsi="${o.font || MONO}" w:cs="${o.font || MONO}"/>`
      : '',
    o.b ? '<w:b/>' : '',
    o.i ? '<w:i/>' : '',
    o.caps ? '<w:caps/>' : '',
    o.color ? `<w:color w:val="${o.color}"/>` : '',
    o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '',
    o.spacing ? `<w:spacing w:val="${o.spacing}"/>` : '',
    o.shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shd}"/>` : '',
  ].join('');
  return (
    `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}` +
    `<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`
  );
}

function para(runs, o = {}) {
  const pPr = [
    o.pageBreak ? '<w:pageBreakBefore/>' : '',
    o.keepNext ? '<w:keepNext/>' : '',
    o.keepLines ? '<w:keepLines/>' : '',
    o.tabs || '',
    o.align ? `<w:jc w:val="${o.align}"/>` : '',
    `<w:spacing w:before="${o.before || 0}" w:after="${o.after || 0}" w:line="${o.line || 276}" w:lineRule="auto"/>`,
    o.left != null || o.hanging != null
      ? `<w:ind w:left="${o.left || 0}"${o.hanging != null ? ` w:hanging="${o.hanging}"` : ''}/>`
      : '',
    o.shd ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shd}"/>` : '',
    o.border
      ? `<w:pBdr><w:${o.border.side || 'bottom'} w:val="single" w:sz="${o.border.sz || 6}" w:space="${
          o.border.space || 2
        }" w:color="${o.border.color || C.rule}"/></w:pBdr>`
      : '',
    o.rPr ? `<w:rPr>${o.rPr}</w:rPr>` : '',
  ].join('');
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${(Array.isArray(runs) ? runs : [runs]).join('')}</w:p>`;
}

const text = (t, o = {}, p = {}) => para([run(t, o)], p);
const spacer = (h = 120) => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${h}" w:lineRule="exact"/></w:pPr></w:p>`;

const NO_BORDERS =
  '<w:tblBorders>' +
  ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((s) => `<w:${s} w:val="none" w:sz="0" w:space="0" w:color="auto"/>`)
    .join('') +
  '</w:tblBorders>';

const LIGHT_BORDERS =
  '<w:tblBorders>' +
  `<w:top w:val="single" w:sz="6" w:space="0" w:color="${C.rule}"/>` +
  `<w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
  `<w:bottom w:val="single" w:sz="6" w:space="0" w:color="${C.rule}"/>` +
  `<w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
  `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="${C.rule}"/>` +
  `<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>` +
  '</w:tblBorders>';

function cellXml(c, width, opts) {
  const fill = c.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : '';
  const bw = c.borderLeft
    ? `<w:tcBorders><w:left w:val="single" w:sz="24" w:space="0" w:color="${c.borderLeft}"/></w:tcBorders>`
    : '';
  const margin = `<w:tcMar><w:top w:w="${c.padTop != null ? c.padTop : opts.padTop}" w:type="dxa"/><w:left w:w="${
    c.padLeft != null ? c.padLeft : opts.padLeft
  }" w:type="dxa"/><w:bottom w:w="${c.padBottom != null ? c.padBottom : opts.padTop}" w:type="dxa"/><w:right w:w="${
    c.padRight != null ? c.padRight : opts.padLeft
  }" w:type="dxa"/></w:tcMar>`;
  const paras = (c.paras || [[run(c.t || '', c.run || {})]])
    .map((pRuns) =>
      para(pRuns, {
        align: c.align || opts.align || 'left',
        line: c.line || opts.line || 240,
        after: c.after != null ? c.after : 0,
        before: c.before != null ? c.before : 0,
      })
    )
    .join('');
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>` +
    `${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}${bw}${fill}${margin}` +
    `<w:vAlign w:val="${c.valign || 'top'}"/></w:tcPr>${paras || '<w:p/>'}</w:tc>`
  );
}

// rows: array of arrays of string | {t,fill,color,b,align,sz,font,span,...}
function tbl(rows, widths, opts = {}) {
  const o = {
    padTop: 80,
    padLeft: 110,
    borders: 'light',
    line: 240,
    ...opts,
  };
  const total = widths.reduce((a, b) => a + b, 0);
  const scaled = o.width ? widths : widths;
  const trs = rows
    .map((cells, ri) => {
      const isHead = o.header && ri === 0;
      const tcs = cells
        .map((raw, ci) => {
          const c = typeof raw === 'string' ? { t: raw } : raw;
          if (isHead && !c.fill) c.fill = o.headFill || C.navy;
          if (isHead && !c.color && !c.fill) c.color = 'FFFFFF';
          if (isHead && o.headColor && !c.color) c.color = o.headColor;
          if (isHead) c.b = true;
          c.run = {
            b: c.b,
            i: c.i,
            color: isHead ? c.color || 'FFFFFF' : c.color,
            sz: c.sz || o.sz || 17,
            font: c.font,
            shd: c.runShd,
          };
          if (c.t == null) c.t = '';
          return cellXml(c, scaled[ci] || 0, o);
        })
        .join('');
      const trPr =
        (isHead ? '<w:trPr><w:tblHeader/>' : '<w:trPr>') +
        `${o.noSplit === false ? '' : '<w:cantSplit/>'}` +
        `${isHead && o.headRowHeight ? `<w:trHeight w:val="${o.headRowHeight}" w:hRule="atLeast"/>` : ''}</w:trPr>`;
      return `<w:tr>${trPr}${tcs}</w:tr>`;
    })
    .join('');
  const borders = o.borders === 'none' ? NO_BORDERS : LIGHT_BORDERS;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/>` +
    `<w:jc w:val="${o.align || 'left'}"/>` +
    `<w:tblLayout w:type="fixed"/>${borders}` +
    `<w:tblCellMar><w:top w:w="${o.padTop}" w:type="dxa"/><w:left w:w="${o.padLeft}" w:type="dxa"/>` +
    `<w:bottom w:w="${o.padTop}" w:type="dxa"/><w:right w:w="${o.padLeft}" w:type="dxa"/></w:tblCellMar>` +
    `</w:tblPr><w:tblGrid>${scaled.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${trs}</w:tbl>`
  );
}

// ── components ───────────────────────────────────────────────────────────
function h1(num, title) {
  const table = tbl(
    [
      [
        {
          t: num,
          fill: C.navy,
          color: 'FFFFFF',
          b: true,
          sz: 22,
          align: 'center',
          valign: 'center',
          padTop: 120,
          padBottom: 120,
          padLeft: 0,
          padRight: 0,
        },
        {
          t: title,
          color: C.navy,
          b: true,
          sz: 34,
          valign: 'center',
          padTop: 80,
          padBottom: 80,
          padLeft: 200,
        },
      ],
    ],
    [760, 8878],
    { borders: 'none', noSplit: false }
  );
  return (
    `<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>` +
    table +
    `<w:p><w:pPr><w:spacing w:before="60" w:after="0" w:line="20" w:lineRule="exact"/>` +
    `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="${C.teal}"/></w:pBdr></w:pPr></w:p>` +
    spacer(120)
  );
}

function h2(title) {
  return para([run(title, { b: true, sz: 24, color: C.navy })], {
    before: 300,
    after: 110,
    keepNext: true,
    left: 170,
    border: { side: 'left', sz: 18, color: C.teal, space: 8 },
    line: 264,
  });
}

function body(runs, o = {}) {
  return para(runs, { before: 0, after: 150, line: 288, ...o });
}

function bullet(runs) {
  const lead = run('•', { b: true, color: C.teal, sz: 20 });
  const tab = '<w:r><w:tab/></w:r>';
  return para(
    [lead, tab, ...runs],
    {
      after: 90,
      line: 288,
      left: 340,
      hanging: 340,
      tabs: '<w:tabs><w:tab w:val="left" w:pos="340"/></w:tabs>',
    }
  );
}

function callout(label, bodyText, tone) {
  const t =
    tone === 'amber'
      ? { accent: C.amber, fill: C.tintAmber, color: '8A5A10' }
      : tone === 'red'
      ? { accent: C.red, fill: C.tintRed, color: '8E2B2B' }
      : { accent: C.teal, fill: C.tintTeal, color: C.tealDeep };
  return tbl(
    [
      [
        {
          paras: [
            [run(label, { b: true, sz: 15, color: t.color, caps: true, spacing: 30 })],
            [run(bodyText, { sz: 19, color: C.ink })],
          ],
          fill: t.fill,
          borderLeft: t.accent,
          padTop: 140,
          padBottom: 150,
          padLeft: 220,
          padRight: 200,
          line: 288,
        },
      ],
    ],
    [CONTENT_W],
    { borders: 'none' }
  );
}

function figureCaption(label, caption) {
  return para(
    [
      run(label + '  ', { b: true, sz: 15, color: C.tealDeep, caps: true, spacing: 20 }),
      run(caption, { sz: 17, color: C.muted, i: true }),
    ],
    { before: 90, after: 90, line: 264 }
  );
}

// a labelled diagram card: title strip + optional rows
function diagramCard(title, sub, rows, fill) {
  const inner = [
    {
      paras: [
        [run(title, { b: true, sz: 17, color: 'FFFFFF', caps: true, spacing: 24 })],
        ...(sub ? [[run(sub, { sz: 16, color: 'D8E4F0' })]] : []),
      ],
      fill: C.navy,
      padTop: 130,
      padBottom: 130,
      padLeft: 200,
      padRight: 200,
    },
    {
      paras: rows,
      fill: fill || 'FFFFFF',
      padTop: 160,
      padBottom: 160,
      padLeft: 220,
      padRight: 220,
      line: 276,
    },
  ];
  return tbl(
    [[{ paras: [], fill: C.navy, padTop: 0, padBottom: 0 }], [inner[0]], [inner[1]]].slice(1),
    [CONTENT_W],
    { borders: 'light' }
  );
}

// ── content model ────────────────────────────────────────────────────────
const M = JSON.parse(fs.readFileSync('architecture-content.json', 'utf8'));

// Re-emit source runs with the new type system, keeping bold/italic/code cues.
function runsOf(runs, o = {}) {
  return runs
    .map((r) => {
      let t = r.text;
      if (!t) return '';
      if (r.mono) {
        return run(t, {
          mono: true,
          sz: 15,
          color: C.navyDeep,
          shd: 'EDF1F7',
        });
      }
      return run(t, {
        b: r.bold,
        i: r.italic,
        sz: o.sz || 20,
        color: o.color || C.ink,
      });
    })
    .join('');
}

const plain = (b) => b.runs.map((r) => r.text).join('');
const norm = (s) => s.replace(/\s+/g, ' ').trim();

// ── build ────────────────────────────────────────────────────────────────
const parts = [];
const P = (x) => parts.push(x);

// ===== COVER =============================================================
P(spacer(600));
P(
  para(
    [run('EMPLOYEE MANAGEMENT SYSTEM', { b: true, sz: 16, color: C.teal, caps: true, spacing: 80 })],
    { after: 120, line: 240 }
  )
);
P(
  para([run('Architecture Handbook', { b: true, sz: 56, color: C.navy })], {
    after: 40,
    line: 232,
  })
);
P(
  para([run('Roles, authority and the algorithms behind every feature', { sz: 26, color: C.muted })], {
    after: 240,
    line: 288,
  })
);

// hero band
P(
  tbl(
    [
      [
        {
          paras: [
            [run('A visual guide for new readers', { b: true, sz: 20, color: 'FFFFFF' })],
            [
              run(
                'Who can do what, how the system is put together, and the exact rules it calculates with — rebuilt from the code as it exists today.',
                { sz: 18, color: 'D6E2EF' }
              ),
            ],
          ],
          fill: C.navyDeep,
          padTop: 280,
          padBottom: 280,
          padLeft: 260,
          padRight: 320,
          line: 300,
        },
      ],
    ],
    [CONTENT_W],
    { borders: 'none' }
  )
);
P(spacer(220));

// KPI row
const kpis = [
  ['5', 'levels of authority'],
  ['22', 'data collections'],
  ['38', 'features by role'],
  ['17', 'indexed algorithms'],
];
P(
  tbl(
    [
      kpis.map((k) => ({
        paras: [
          [run(k[0], { b: true, sz: 40, color: C.tealDeep })],
          [run(k[1], { b: true, sz: 15, color: C.muted, caps: true, spacing: 24 })],
        ],
        fill: C.tintNavy,
        padTop: 180,
        padBottom: 180,
        padLeft: 170,
        padRight: 120,
        align: 'left',
        line: 240,
      })),
    ],
    [2409, 2409, 2410, 2410],
    { borders: 'none', padLeft: 0 }
  )
);
P(spacer(300));

// what this document answers
P(
  tbl(
    [
      [
        { t: 'What this document answers', color: C.navy, b: true, sz: 17, caps: true, spacing: 24, span: 2, padTop: 0 },
      ],
      [
        { t: 'Who may do what', b: true, sz: 18, fill: C.tintTeal, padTop: 110 },
        {
          t: 'The five authorities, what each one owns, and the feature-by-feature permission matrix.',
          sz: 18,
          fill: 'FFFFFF',
          padTop: 110,
        },
      ],
      [
        { t: 'How it is built', b: true, sz: 18, fill: C.tintTeal, padTop: 110 },
        {
          t: 'The three tiers, the request path, the data model and a plain-English walk through every feature.',
          sz: 18,
          fill: 'FFFFFF',
          padTop: 110,
        },
      ],
      [
        { t: 'How it calculates', b: true, sz: 18, fill: C.tintTeal, padTop: 110 },
        {
          t: 'Every formula in a box: lateness, leave days, payroll, the recommender, coverage and reports.',
          sz: 18,
          fill: 'FFFFFF',
          padTop: 110,
        },
      ],
    ],
    [2350, 7288],
    { borders: 'light', padLeft: 160 }
  )
);
P(spacer(300));

// metadata
P(
  tbl(
    [
      ['Document type', 'Reverse-engineered technical analysis of the codebase as it exists today'],
      ['Scope', 'backend/src (API, controllers, models, utilities) and frontend/src (single-page app)'],
      ['Stack', 'React 18 + Vite 6 + Recharts · Node/Express 4 + Mongoose 8 + MongoDB · JWT cookie auth'],
      ['Prepared', '20 November 2026 · by Buffy (coding agent)'],
      ['Source of truth', 'The code itself; where comments and code disagree, the code is described'],
    ],
    [1900, 7738],
    { borders: 'light', padLeft: 160, sz: 17 }
  )
);

// ===== CONTENTS ==========================================================
P(para([], { pageBreak: true, after: 0 }));
P(spacer(200));
P(
  para([run('CONTENTS', { b: true, sz: 16, color: C.teal, caps: true, spacing: 80 })], { after: 60 })
);
P(
  para([run('What is in this handbook', { b: true, sz: 40, color: C.navy })], {
    after: 80,
    line: 240,
  })
);
P(
  para(
    [run('Fourteen sections. Read the first two for orientation, then jump to whatever you need.', { sz: 20, color: C.muted })],
    { after: 260, border: { side: 'bottom', sz: 8, color: C.teal, space: 10 } }
  )
);

const toc = M.filter((b) => b.style === 'Heading1').map((b) => plain(b)).filter((t) => t !== 'Contents');
const tocRows = [];
for (let i = 0; i < 7; i++) {
  const mk = (item) => {
    const m = item.match(/^(\d+)\.\s*(.*)$/);
    const a = item.match(/^Appendix ([A-C]) —\s*(.*)$/);
    const num = m ? m[1].padStart(2, '0') : a ? a[1] : '·';
    const title = m ? m[2] : a ? a[2] : item;
    return {
      paras: [
        [
          run(num + '   ', { b: true, sz: 20, color: C.teal }),
          run(title, { b: true, sz: 19, color: C.navy }),
        ],
      ],
      padTop: 120,
      padBottom: 120,
      padRight: 160,
    };
  };
  tocRows.push([mk(toc[i]), toc[i + 7] ? mk(toc[i + 7]) : { t: '' }]);
}
P(tbl(tocRows, [4819, 4819], { borders: 'light', padLeft: 40, sz: 19 }));
P(spacer(360));

// how to read key
P(
  para([run('How to read this document', { b: true, sz: 26, color: C.navy })], {
    before: 120,
    after: 60,
  })
);
P(
  para(
    [run('Colour is the navigation aid: it tells you what kind of information you are looking at.', { sz: 19, color: C.muted, i: true })],
    { after: 160 }
  )
);
const key = [
  ['Navy', 'Roles and authority — who is allowed to do it', C.navy, 'FFFFFF'],
  ['Teal', 'How it actually works — behaviour and rules', C.teal, 'FFFFFF'],
  ['Amber', 'Read with care — notes, limits and soft spots', C.amber, 'FFFFFF'],
  ['Mono', 'The exact formula or technical identifier', C.navyDeep, 'FFFFFF'],
];
P(
  tbl(
    [
      key.map((k) => ({
        paras: [
          [run(k[0], { b: true, sz: 17, color: k[3], caps: true, spacing: 30 })],
          [run(k[1], { sz: 17, color: C.ink })],
        ],
        fill: k[2],
        padTop: 150,
        padBottom: 150,
        padLeft: 140,
        padRight: 100,
        line: 250,
      })),
    ],
    [2409, 2409, 2410, 2410],
    { borders: 'none' }
  )
);
P(spacer(240));
P(
  callout(
    'Reading note',
    'Sections 5–7 answer the role/authority part of the request; sections 7–8 cover the models and algorithms behind each feature; sections 2–3 and 10 cover the high-level and low-level architecture.',
    'teal'
  )
);

// ===== SECTIONS ==========================================================
// index ranges taken from the source document
function sourceSlice(from, to) {
  return M.slice(from, to);
}

const sectionDefs = [
  { start: 25, end: 30 }, // 1 executive summary
  { start: 30, end: 49 }, // 2
  { start: 49, end: 70 }, // 3
  { start: 70, end: 75 }, // 4
  { start: 75, end: 88 }, // 5
  { start: 88, end: 91 }, // 6
  { start: 91, end: 220 }, // 7
  { start: 220, end: 222 }, // 8
  { start: 222, end: 231 }, // 9
  { start: 231, end: 240 }, // 10
  { start: 240, end: 252 }, // 11
  { start: 252, end: 254 }, // appendix A
  { start: 254, end: 256 }, // B
  { start: 256, end: 260 }, // C
];

let currentSection = '';
let prevHeading = '';

function headingLabel(block) {
  const t = plain(block);
  return t;
}

function renderTable(b, tableIndex) {
  const rows = b.rows;
  const head = rows[0].map((r) => norm(r));
  const joinHead = head.join('|');

  // 1x1 callouts
  if (rows.length === 1 && rows[0].length === 1) {
    const t = norm(rows[0][0]);
    const m = t.match(/^(Reading note|Important observation|Persistence note|Demo nuance)\.\s*([\s\S]*)$/i);
    const label = m ? m[1].toUpperCase() : 'NOTE';
    const rest = m ? m[2] : t;
    const tone = /important|persistence/i.test(label) ? 'amber' : 'teal';
    return callout(label, rest, tone);
  }

  // role table (5.1)
  if (joinHead.startsWith('Level|Identity in the model')) {
    const roleFill = {
      'Super admin': { fill: C.navyDeep, color: 'FFFFFF' },
      Admin: { fill: C.navy, color: 'FFFFFF' },
      HR: { fill: C.teal, color: 'FFFFFF' },
      Manager: { fill: C.blue, color: 'FFFFFF' },
      Employee: { fill: C.sky, color: C.navyDeep },
    };
    const out = rows.map((r, ri) => {
      if (ri === 0)
        return [
          { t: 'Level', padTop: 100 },
          { t: 'Who they are', padTop: 100 },
          { t: 'Where they sit', padTop: 100 },
          { t: 'What they can do', padTop: 100 },
        ];
      const name = norm(r[0]);
      const rl = roleFill[name] || { fill: C.navy, color: 'FFFFFF' };
      return [
        {
          t: name,
          b: true,
          sz: 18,
          fill: rl.fill,
          color: rl.color,
          padTop: 130,
          padBottom: 130,
          valign: 'center',
        },
        { t: r[1], sz: 17, padTop: 110, padBottom: 110 },
        { t: r[2], sz: 17, color: C.muted, padTop: 110, padBottom: 110 },
        { t: r[3], sz: 17, padTop: 110, padBottom: 110 },
      ];
    });
    out[0].forEach((c) => {
      c.fill = C.navy;
      c.color = 'FFFFFF';
      c.b = true;
      c.sz = 16;
    });
    return tbl(out, [1320, 2350, 1750, 4218], { borders: 'light' });
  }

  // authority matrix
  if (joinHead.startsWith('Feature|Admin|HR|Manager|Employee')) {
    const roleHead = [
      { t: 'Feature', fill: C.navy, color: 'FFFFFF' },
      { t: 'Admin', fill: C.navy, color: 'FFFFFF' },
      { t: 'HR', fill: C.teal, color: 'FFFFFF' },
      { t: 'Manager', fill: C.blue, color: 'FFFFFF' },
      { t: 'Employee', fill: C.sky, color: C.navyDeep },
    ];
    const out = [roleHead];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      out.push(
        r.map((v, ci) => {
          const t = norm(v);
          const token = /^(All|Scoped|Own|—|Yes|Read)$/.test(t);
          const map = { All: C.navy, Scoped: C.tealDeep, Own: C.muted, '—': 'AEBACB', Yes: C.navy, Read: C.muted };
          return ci === 0
            ? {
                t,
                b: true,
                sz: 16,
                padTop: 95,
                padBottom: 95,
                after: 0,
              }
            : {
                t,
                sz: token ? 16 : 15,
                b: token,
                color: map[t],
                align: token ? 'center' : 'left',
                padTop: 95,
                padBottom: 95,
                fill: token ? (t === '—' ? 'F7F9FC' : null) : null,
              };
        })
      );
    }
    return tbl(out, [3132, 1560, 1560, 1560, 1826], { borders: 'light' });
  }

  // generic header-driven table
  const out = rows.map((r, ri) => {
    const isHead = ri === 0;
    return r.map((v, ci) => {
      const base = {
        t: norm(v) === '' ? '' : v,
        sz: isHead ? 16 : 16,
        b: isHead || ci === 0,
        padTop: isHead ? 100 : 80,
        padBottom: isHead ? 100 : 80,
        color: isHead ? 'FFFFFF' : ci === 0 ? C.navy : C.ink,
        fill: isHead ? C.navy : null,
        valign: isHead ? 'center' : 'top',
      };
      if (!isHead && ci === 0) base.b = true;
      return base;
    });
  });
  // widths
  let widths;
  if (b.widths && b.widths.every(Boolean) && b.widths.length === rows[0].length) {
    const sum = b.widths.reduce((a, c) => a + c, 0);
    widths = b.widths.map((w) => Math.floor((w / sum) * CONTENT_W));
    const diff = CONTENT_W - widths.reduce((a, c) => a + c, 0);
    widths[widths.length - 1] += diff;
  } else {
    widths = rows[0].map(() => Math.floor(CONTENT_W / rows[0].length));
  }

  // special widths for big tables
  if (joinHead === 'Model|Purpose|Key fields|Indexes / constraints') widths = [1600, 1700, 4138, 2200];
  if (joinHead === 'Method|Path|Guard|Purpose') widths = [780, 3690, 1500, 3668];
  if (joinHead === 'Variable|Used by|Purpose / default') widths = [2500, 2000, 5138];
  if (joinHead === 'Process|Port|Notes') widths = [2200, 900, 6538];
  if (joinHead === 'Path|Responsibility') widths = [2650, 6988];

  // per-table details
  if (joinHead === 'Method|Path|Guard|Purpose') {
    const methodColor = { GET: C.tealDeep, POST: C.blue, PUT: C.amber, PATCH: C.amber, DELETE: C.red };
    for (let i = 1; i < out.length; i++) {
      const m = norm(rows[i][0]);
      out[i][0] = {
        t: m,
        b: true,
        sz: 15,
        font: MONO,
        color: methodColor[m] || C.navy,
        padTop: 60,
        padBottom: 60,
      };
      out[i][1] = { t: rows[i][1], sz: 15, font: MONO, color: C.navyDeep, padTop: 60, padBottom: 60 };
      out[i][2] = { t: rows[i][2], sz: 14, color: C.muted, padTop: 60, padBottom: 60 };
      out[i][3] = { t: rows[i][3], sz: 15, padTop: 60, padBottom: 60 };
    }
  }
  if (joinHead === 'Model|Purpose|Key fields|Indexes / constraints') {
    for (let i = 1; i < out.length; i++) {
      out[i][0] = { t: norm(rows[i][0]), b: true, sz: 16, color: C.navy, padTop: 90, padBottom: 90 };
    }
  }
  return tbl(out, widths, { borders: 'light' });
}

// monospace / diagram blocks
function renderMono(b, idx) {
  const t = b.text;

  // 1. component view
  if (t.includes('Browser (Chromium)')) {
    const layer = (label, sub, body1, fill, color) =>
      tbl(
        [
          [
            {
              paras: [
                [run(label, { b: true, sz: 18, color, caps: true, spacing: 40 })],
                [run(sub, { sz: 15, color, i: true })],
              ],
              fill,
              padTop: 150,
              padBottom: 150,
              padLeft: 220,
              valign: 'center',
            },
            {
              paras: body1.map((l) => [run(l, { sz: 16, color: C.ink })]),
              fill: 'FFFFFF',
              padTop: 150,
              padBottom: 150,
              padLeft: 220,
              line: 264,
            },
          ],
        ],
        [2500, 7138],
        { borders: 'light' }
      );
    const arrow = (label) =>
      para([run('▼  ', { sz: 14, color: C.teal }), run(label, { sz: 16, color: C.muted, i: true })], {
        before: 80,
        after: 80,
        left: 220,
      });

    P(
      layer(
        '1 · Browser',
        'React 18 single-page app',
        [
          'AuthContext → /api/auth/*  (session, login, logout, tour)',
          'DataContext → notifications, chat unread, pending leave, revision stamp',
          '32 feature pages → /api/* with fetch(credentials: "include")',
          'Vite dev server :5173 · proxies /api and /uploads → :5000',
        ],
        C.tintNavy,
        C.navy
      )
    );
    P(arrow('HTTPS · httpOnly ems_token cookie carrying a JWT'));
    P(
      layer(
        '2 · API',
        'Express 4 on :5000, bound to 0.0.0.0',
        [
          'cors(CLIENT_URL || true, credentials: true) → express.json(2 MB) → cookie-parser',
          '/uploads → express.static(backend/uploads)',
          '/api → single route table → protect → requireRole / requireSuperAdmin',
          '→ controller (record-level scoping, rules, audit) → Mongoose model',
        ],
        C.tintTeal,
        C.tealDeep
      )
    );
    P(arrow('Queries and populated documents'));
    P(
      layer(
        '3 · Database',
        'MongoDB through mongodb-memory-server',
        [
          'Project-local data directory: backend/data/ems/mongodb',
          'Storage engine wiredTiger · database name ems',
          'Used when MONGO_URI is unset; 22 collections, no database-level foreign keys',
        ],
        C.tintNavy,
        C.navy
      )
    );
    P(spacer(160));
    P(
      para(
        [
          run('ALSO CONNECTED   ', { b: true, sz: 15, color: C.muted, caps: true, spacing: 30 }),
          run('SMTP → real mail, otherwise the email outbox   ·   Gemini (optional) → narrative reports   ·   pdfkit → pay-slip PDFs   ·   Cloudinary config exists but is unused', {
            sz: 16,
            color: C.muted,
          }),
        ],
        { after: 60, left: 140 }
      )
    );
    return figureCaption('Figure 1', 'The three tiers, and the path a request takes from the browser to the database.');
  }

  // 2. relationship summary
  if (t.startsWith('User 1')) {
    const rows = [
      ['User', '1 → 0..1', 'Employee', 'Administrator logins intentionally have no Employee record'],
      ['Employee', '0..1 → 1', 'Department', 'Linked by department name, not by id'],
      ['Employee', '0..1 → 1', 'Designation', 'Job title; a designation belongs to one department'],
      ['Employee', '* → 0..1', 'Employee', 'reportingManager — the self-reference that builds the org tree'],
      ['Department', '0..1 → 1', 'Employee', 'The department manager, who must hold a manager login'],
      ['Employee', '1 → *', 'Attendance, leave, payroll…', 'Attendance, attendance requests, WFH, leave, balances, payroll, reports, appraisals, complaints'],
      ['Team', '* → 1', 'Employee', 'A lead, plus a many-to-many member list'],
      ['Asset', '1 → *', 'Assignments', 'Each assignment points at an Employee, with optional assignedBy / returnedBy User'],
      ['Task', '* → 1', 'User', 'assignedTo and assignedBy; each task has many TaskUpdate entries'],
      ['Candidate', '0..1 → 1', 'Employee', 'hiredEmployee is filled when a candidate is hired'],
    ];
    P(
      tbl(
        [
          ['From', 'Cardinality', 'To', 'What the link means'],
          ...rows.map((r) => [
            { t: r[0], b: true, color: C.navy, sz: 16 },
            { t: r[1], b: true, color: C.tealDeep, sz: 15, font: MONO, align: 'center' },
            { t: r[2], b: true, color: C.navyDeep, sz: 16 },
            { t: r[3], sz: 16 },
          ]),
        ],
        [1650, 1150, 2400, 4438],
        { borders: 'light' }
      )
    );
    return figureCaption('Figure 2', 'How the collections connect. "1 → *" means one record owns many; "0..1" means the link is optional.');
  }

  // 3. power hierarchy
  if (t.includes('SUPER ADMIN')) {
    const tier = (name, width, fill, color, sub, badge) =>
      tbl(
        [
          [
            {
              paras: [
                [run(name, { b: true, sz: 22, color, caps: true, spacing: 40 })],
                [run(sub, { sz: 15, color: color === 'FFFFFF' ? 'DCE6F2' : C.muted })],
              ],
              fill,
              padTop: 150,
              padBottom: 150,
              align: 'center',
              valign: 'center',
              line: 250,
            },
          ],
        ],
        [width],
        { borders: 'none', align: 'center', padLeft: 0 }
      );
    const link = (label) =>
      para([run('▼   ', { sz: 16, color: C.teal, b: true }), run(label, { sz: 15, color: C.muted, i: true })], {
        align: 'center',
        before: 70,
        after: 70,
      });

    P(
      diagramCard('Figure 3 · The power hierarchy', 'Five levels of authority. Each box can do everything below it, plus its own powers.', [
        [run('Read it from the top down: the higher the box, the wider the authority.', { sz: 17, color: C.muted, i: true })],
      ])
    );
    P(spacer(140));
    P(tier('Super admin', 4600, C.navyDeep, 'FFFFFF', 'Exactly one account · enforced by a unique index', '1'));
    P(link('creates administrators · transfers super-admin authority'));
    P(
      tier(
        'Admin',
        5600,
        C.navy,
        'FFFFFF',
        'Policy · user accounts · org masters · payroll read-only · full approval override · no Employee record',
        '2'
      )
    );
    P(link('gives the final decision on leave/WFH · full override'));
    P(tier('HR', 5000, C.teal, 'FFFFFF', 'Payroll runs · recruitment · assets · staff lifecycle · every approval queue', '3'));
    P(link('gives the final decision on every leave/WFH request · HR’s own leave goes to admin'));
    P(
      tier('Manager', 5000, C.blue, 'FFFFFF', 'Own department + direct reports · assigns work · acknowledges team leave/WFH · approves corrections', '4')
    );
    P(link('acknowledges team leave/WFH first · HR or an admin gives the final decision'));
    P(
      tier('Employee', 4600, C.sky, C.navyDeep, 'Self-service · own attendance, leave, WFH, pay slips, tasks, reports, profile', '5')
    );
    P(spacer(220));

    // approval chain strip
    P(
      para([run('THE APPROVAL CHAIN — TWO STAGES', { b: true, sz: 15, color: C.muted, caps: true, spacing: 30 })], {
        before: 80,
        after: 90,
      })
    );
    const chain = ['Employee request', 'Manager acknowledges', 'HR / Admin — final decision'];
    P(
      tbl(
        [
          chain.map((s, i) => ({
            paras: [
              [run(s, { b: true, sz: 16, color: i === 0 ? C.navyDeep : 'FFFFFF' })],
              [
                run(
                  i === 0 ? 'starts here' : i === chain.length - 1 ? 'final decision' : 'forwards to HR/admin',
                  { sz: 14, color: i === 0 ? C.muted : 'D8E4F0' }
                ),
              ],
            ],
            fill: i === 0 ? C.tintNavy : i === chain.length - 1 ? C.tealDeep : C.navy,
            padTop: 130,
            padBottom: 130,
            align: 'center',
            line: 240,
          })),
        ],
        [3210, 3210, 3218],
        { borders: 'none' }
      )
    );
    P(
      para(
        [run('Nobody can approve their own request. A manager approval only forwards the request to HR/admin; the final decision — and every stage of it — is written to the audit trail.', { sz: 17, color: C.muted, i: true })],
        { before: 100, after: 60 }
      )
    );
    return '';
  }

  // 6. formula blocks
  if (/cutoffMinutes|^days = number|^dailyRate|^skillScore|^for each working day|^metrics =/.test(t)) {
    const label = (currentSection || '').replace(/^\d+(\.\d+)?\s*/, '');
    return tbl(
      [
        [
          {
            paras: [
              [run('FORMULA · ' + label.toUpperCase(), { b: true, sz: 14, color: C.tealDeep, caps: true, spacing: 30 })],
              ...t.split('\n').map((l) => [run(l === '' ? ' ' : l, { mono: true, sz: 15, color: C.navyDeep })]),
            ],
            fill: C.code,
            borderLeft: C.teal,
            padTop: 150,
            padBottom: 160,
            padLeft: 220,
            padRight: 200,
            line: 240,
          },
        ],
      ],
      [CONTENT_W],
      { borders: 'none' }
    );
  }

  // 4. step flows
  if (t.includes('→')) {
    const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((line, i) => {
      const segs = line.split('→');
      const runs = [];
      segs.forEach((seg, si) => {
        runs.push(run(seg.trim(), { sz: 17, color: C.ink }));
        if (si < segs.length - 1) runs.push(run('  →  ', { b: true, sz: 17, color: C.teal }));
      });
      return [
        {
          t: String(i + 1).padStart(2, '0'),
          b: true,
          sz: 15,
          color: 'FFFFFF',
          fill: i === 0 ? C.navy : C.teal,
          align: 'center',
          padTop: 110,
          valign: 'center',
          padLeft: 0,
          padRight: 0,
        },
        { paras: [runs], padTop: 110, padBottom: 110, sz: 17 },
      ];
    });
    return tbl(rows, [600, 9038], { borders: 'none', padLeft: 160 });
  }

  return '';
}

// section 6 legend chips
function legendChips() {
  const chips = [
    ['All', 'every record in the system', C.navy, 'FFFFFF'],
    ['Scoped', 'own department + direct reports + self', C.tealDeep, 'FFFFFF'],
    ['Own', 'only the caller’s own records', C.muted, 'FFFFFF'],
    ['—', 'not available for this role', 'AEBACB', 'FFFFFF'],
  ];
  return tbl(
    [
      chips.map((ch) => ({
        paras: [
          [run(ch[0], { b: true, sz: 17, color: ch[3], caps: true, spacing: 20 })],
          [run(ch[1], { sz: 15, color: C.ink })],
        ],
        fill: ch[2],
        padTop: 120,
        padBottom: 120,
        padLeft: 130,
        line: 240,
      })),
    ],
    [1800, 3600, 2400, 1838],
    { borders: 'none', padLeft: 0 }
  );
}

// ── walk the sections ────────────────────────────────────────────────────
let blockIndex = 0;
const blocks = [];
M.forEach((b, i) => blocks[i] = b);

function renderRange(from, to) {
  for (let i = from; i < to; i++) {
    const b = blocks[i];
    if (!b) continue;

    if (b.type === 'table') {
      const html = renderTable(b, i);
      if (html) P(html);
      P(spacer(140));
      continue;
    }

    const t = plain(b);
    const style = b.style;

    if (style === 'Heading1') {
      const m = t.match(/^(\d+)\.\s*(.*)$/);
      const a = t.match(/^Appendix ([A-C]) —\s*(.*)$/);
      currentSection = t;
      if (m) P(h1(m[1].padStart(2, '0'), m[2]));
      else if (a) P(h1(a[1], a[2]));
      else P(h1('·', t));
      continue;
    }

    if (style === 'Heading2') {
      currentSection = t;
      prevHeading = t;
      P(h2(t));
      continue;
    }

    // 6 legend
    if (/^Legend: All = every record/.test(t)) {
      P(legendChips());
      P(spacer(160));
      continue;
    }

    const mono = b.runs.some((r) => r.mono);
    if (mono) {
      const html = renderMono(b, i);
      if (html) {
        P(html);
        P(spacer(160));
      }
      continue;
    }

    // numbered step list
    if (style === 'ListBullet' && /^\d+\.\s/.test(t)) {
      // gather the run of numbered bullets
      let j = i;
      const steps = [];
      while (
        j < to &&
        blocks[j] &&
        blocks[j].type === 'p' &&
        blocks[j].style === 'ListBullet' &&
        /^\d+\.\s/.test(plain(blocks[j]))
      ) {
        const txt = plain(blocks[j]).replace(/^\d+\.\s*/, '');
        steps.push(txt);
        j++;
      }
      const rows = steps.map((s, si) => {
        const nm = s.match(/^([^—]+)—\s*([\s\S]*)$/);
        return [
          {
            t: String(si + 1),
            b: true,
            sz: 17,
            color: 'FFFFFF',
            fill: si === 0 ? C.navy : C.teal,
            align: 'center',
            padTop: 120,
            padBottom: 120,
            padLeft: 0,
            padRight: 0,
            valign: 'center',
          },
          nm
            ? {
                paras: [[run(nm[1], { b: true, sz: 18, color: C.navy }), run(' — ' + nm[2], { sz: 18, color: C.ink })]],
                padTop: 120,
                padBottom: 120,
              }
            : { t: s, sz: 18, padTop: 120, padBottom: 120 },
        ];
      });
      P(tbl(rows, [700, 8938], { borders: 'light', padLeft: 160 }));
      P(spacer(160));
      i = j - 1;
      continue;
    }

    if (style === 'ListBullet') {
      P(bullet([runsOf(b.runs)]));
      continue;
    }

    // normal paragraph
    P(body([runsOf(b.runs)]));
  }
}

sectionDefs.forEach((s) => renderRange(s.start, s.end));

// ── docx package ─────────────────────────────────────────────────────────
const documentXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<w:body>${parts.join('')}` +
  `<w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId2"/>` +
  `<w:pgSz w:w="11906" w:h="16838"/>` +
  `<w:pgMar w:top="1180" w:right="1134" w:bottom="1080" w:left="1134" w:header="520" w:footer="520" w:gutter="0"/>` +
  `<w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>` +
  `</w:body></w:document>`;

const stylesXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:docDefaults><w:rPrDefault><w:rPr>` +
  `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>` +
  `<w:sz w:val="20"/><w:szCs w:val="20"/><w:color w:val="${C.ink}"/></w:rPr></w:rPrDefault>` +
  `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault>` +
  `</w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/>` +
  `<w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>` +
  `<w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
  `</w:styles>`;

const headerXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="${CONTENT_W}"/></w:tabs>` +
  `<w:spacing w:before="0" w:after="60"/>` +
  `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${C.rule}"/></w:pBdr></w:pPr>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:t>EMS · Architecture Handbook</w:t></w:r>` +
  `<w:r><w:tab/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:t>Roles · Authority · Algorithms</w:t></w:r>` +
  `</w:p></w:hdr>`;

const footerXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:p><w:pPr><w:jc w:val="center"/>` +
  `<w:spacing w:before="60" w:after="0"/></w:pPr>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr>` +
  `<w:t xml:space="preserve">Page </w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:t>1</w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:t xml:space="preserve"> of </w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:t>40</w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${C.muted}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
  `</w:p></w:ftr>`;

const contentTypes =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Default Extension="png" ContentType="image/png"/>` +
  `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
  `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
  `<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>` +
  `<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` +
  `<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>` +
  `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>` +
  `</Types>`;

const rootRels =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>` +
  `</Relationships>`;

const docRels =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
  `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>` +
  `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>` +
  `</Relationships>`;

const coreXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
  `xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ` +
  `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
  `<dc:title>EMS Architecture — Roles, Authority and Algorithms</dc:title>` +
  `<dc:subject>Visual architecture handbook</dc:subject>` +
  `<dc:creator>EMS Project</dc:creator>` +
  `<cp:lastModifiedBy>EMS Project</cp:lastModifiedBy>` +
  `<dcterms:created xsi:type="dcterms:W3CDTF">2026-11-20T00:00:00Z</dcterms:created>` +
  `<dcterms:modified xsi:type="dcterms:W3CDTF">2026-11-20T00:00:00Z</dcterms:modified>` +
  `</cp:coreProperties>`;

const appXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
  `<Application>Microsoft Office Word</Application><Company>EMS</Company></Properties>`;

(async () => {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypes);
  zip.folder('_rels').file('.rels', rootRels);
  zip.folder('docProps').file('core.xml', coreXml);
  zip.folder('docProps').file('app.xml', appXml);
  const word = zip.folder('word');
  word.file('document.xml', documentXml);
  word.file('styles.xml', stylesXml);
  word.file('header1.xml', headerXml);
  word.file('footer1.xml', footerXml);
  word.folder('_rels').file('document.xml.rels', docRels);

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const out = 'EMS-Architecture-Roles-and-Algorithms-Visual.docx';
  fs.writeFileSync(out, buf);
  console.log('written ' + out + ' — ' + buf.length + ' bytes');
  console.log('paragraphs ' + parts.length + ' · xml ' + documentXml.length);
})();
