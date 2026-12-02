// Builds EMS-Architecture-Executive-Summary.docx (A4, 2 pages) from the
// roles / authority / algorithm sections of the full architecture document.
const JSZip = require('jszip');
const fs = require('fs');

const NAVY = '1F3A5F';
const ACCENT = '2E6E8E';
const GREY = '595959';
const LIGHT = 'F2F5F8';
const BORDER = 'C9D3DD';

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function run(text, o = {}) {
  const rPr = [
    o.font ? `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:cs="${o.font}"/>` : '',
    o.b ? '<w:b/>' : '',
    o.i ? '<w:i/>' : '',
    o.color ? `<w:color w:val="${o.color}"/>` : '',
    o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : '',
    o.spacing ? `<w:spacing w:val="${o.spacing}"/>` : '',
  ].join('');
  return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

function para(runs, o = {}) {
  const pPr = [
    o.align ? `<w:jc w:val="${o.align}"/>` : '',
    o.spaceBefore != null || o.spaceAfter != null || o.line
      ? `<w:spacing${o.spaceBefore != null ? ` w:before="${o.spaceBefore}"` : ''}${
          o.spaceAfter != null ? ` w:after="${o.spaceAfter}"` : ''
        }${o.line ? ` w:line="${o.line}" w:lineRule="auto"` : ''}/>`
      : '',
    o.keepNext ? '<w:keepNext/>' : '',
    o.indent ? `<w:ind w:left="${o.indent}"/>` : '',
    o.shading ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.shading}"/>` : '',
    o.borderBottom
      ? `<w:pBdr><w:bottom w:val="single" w:sz="${o.borderBottom.sz || 6}" w:space="2" w:color="${
          o.borderBottom.color || BORDER
        }"/></w:pBdr>`
      : '',
  ].join('');
  const body = Array.isArray(runs) ? runs.join('') : run(runs, o.run || {});
  return `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${body}</w:p>`;
}

const text = (t, o = {}, p = {}) => para([run(t, o)], p);

function heading(t) {
  return para([run(t, { b: true, sz: 23, color: NAVY, spacing: 6 })], {
    spaceBefore: 200,
    spaceAfter: 60,
    keepNext: true,
  });
}

// rows: array of arrays of strings; optional per-cell object {t, b, color}
function table(rows, widths, o = {}) {
  const fs9 = o.sz || 17;
  const cellMar =
    '<w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="90" w:type="dxa"/>' +
    '<w:bottom w:w="45" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar>';
  const borders =
    `<w:tblBorders>` +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
      .map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${BORDER}"/>`)
      .join('') +
    `</w:tblBorders>`;

  const trs = rows
    .map((cells, ri) => {
      const isHead = o.header && ri === 0;
      const tcs = cells
        .map((raw, ci) => {
          const c = typeof raw === 'string' ? { t: raw } : raw;
          const bold = isHead || c.b || (o.col1Bold && ci === 0);
          const color = isHead ? 'FFFFFF' : c.color;
          const fill = isHead ? NAVY : ri % 2 === 0 && o.zebra ? LIGHT : null;
          const pPr =
            `<w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>` +
            `${c.align ? `<w:jc w:val="${c.align}"/>` : ''}</w:pPr>`;
          const rPr =
            `<w:rPr>${bold ? '<w:b/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}` +
            `<w:sz w:val="${fs9}"/><w:szCs w:val="${fs9}"/></w:rPr>`;
          return (
            `<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/>` +
            `${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}` +
            `<w:vAlign w:val="center"/></w:tcPr>` +
            `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${esc(c.t)}</w:t></w:r></w:p></w:tc>`
          );
        })
        .join('');
      const trPr = isHead ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>';
      return `<w:tr>${trPr}${tcs}</w:tr>`;
    })
    .join('');

  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/>` +
    `<w:tblLayout w:type="fixed"/>${borders}${cellMar}</w:tblPr>` +
    `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
    `${trs}</w:tbl>`
  );
}

// ── content ──────────────────────────────────────────────────────────────
const parts = [];

parts.push(
  para([run('EMPLOYEE MANAGEMENT SYSTEM', { b: true, sz: 15, color: ACCENT, spacing: 60 })], {
    spaceAfter: 40,
  })
);
parts.push(
  para([run('Architecture Executive Summary', { b: true, sz: 36, color: NAVY })], {
    spaceAfter: 40,
    line: 240,
  })
);
parts.push(
  para(
    [run('Roles, authority and the algorithms that drive the system', { sz: 21, color: GREY })],
    { spaceAfter: 60 }
  )
);
parts.push(
  para(
    [
      run('Condensed from ', { sz: 16, color: GREY }),
      run('EMS-Architecture-Roles-and-Algorithms.docx', { sz: 16, color: GREY, i: true }),
      run('  ·  20 November 2026  ·  two-page digest', { sz: 16, color: GREY }),
    ],
    { spaceAfter: 140, borderBottom: { sz: 8, color: NAVY } }
  )
);

parts.push(
  para(
    [
      run(
        'EMS is a three-tier web application — a React single-page front end, an Express REST API and a MongoDB database — that runs a small company\u2019s people operations end to end: staff records, attendance and work-from-home, leave, payroll with PDF pay slips, task assignment, coverage planning, appraisals, complaints, recruitment, assets and audit logging. '
      ),
      run(
        'Three decisions shape everything else: login roles are strictly layered; authority is checked on the route and again on the individual record; and every number the system calculates is read from one editable policy document.',
        { b: true }
      ),
    ],
    { spaceAfter: 40, line: 264 }
  )
);

// 1. Roles
parts.push(heading('1.  The power hierarchy'));
parts.push(
  text(
    'Four login roles exist — admin, hr, manager and employee — plus a second dimension on admin: exactly one administrator is the super admin, enforced by a unique database index.',
    { color: GREY },
    { spaceAfter: 90 }
  )
);

parts.push(
  table(
    [
      ['Level', 'Who they are', 'Defining powers'],
      [
        { t: 'Super admin', b: true },
        'Role admin with the super-admin flag; exactly one account',
        'Everything an admin can do, plus the administrator roster, creating administrators and transferring super-admin authority. Cannot be deactivated or deleted through the interface.',
      ],
      [
        { t: 'Admin', b: true },
        'Executive layer; deliberately has no Employee record',
        'Headcount and organisation masters, user accounts and role changes, working-hours policy, audit logs, asset inventory, full approval override, read-only payroll. Cannot clock in.',
      ],
      [
        { t: 'HR', b: true },
        'Staff specialist with an Employee record',
        'Staff lifecycle (not HR or admin accounts), payroll runs and deletion, recruitment, asset assignment, email outbox, final decisions on every leave/WFH request except their own. Cannot assign work, change policy or master data.',
      ],
      [
        { t: 'Manager', b: true },
        'Line manager with an Employee record',
        'Own department plus direct reports: assign and review work, acknowledge their team\u2019s leave and WFH requests (HR or an admin gives the final decision), approve attendance corrections, run teams, appraisals and progress reviews.',
      ],
      [
        { t: 'Employee', b: true },
        'Self-service user with an Employee record',
        'Own attendance, leave, WFH requests, pay slips, tasks, progress reports, appraisals, complaints, chat, profile and documents.',
      ],
    ],
    [1330, 2480, 6056],
    { header: true, zebra: true, col1Bold: true }
  )
);

parts.push(
  para(
    [
      run('Two structural rules do most of the work. ', { b: true }),
      run(
        'Administrators have no Employee record, so an executive login can never inflate headcount, payroll or attendance — their profile lives on the login itself. And leave/WFH approval is two-stage: the request reaches the reporting manager, HR and the administrator at once, the manager acknowledges it, and HR or an administrator gives the final decision — a manager approval forwards the request but never finalises it. Nobody can approve their own request; admin and HR may override a request routed elsewhere, and the override is written to the audit trail.',
        {}
      ),
    ],
    { spaceBefore: 110, spaceAfter: 40, line: 264 }
  )
);

// 2. Authority matrix
parts.push(heading('2.  Authority at a glance'));
parts.push(
  text(
    'All = every record  ·  Scoped = own department, direct reports and self  ·  Own = the caller\u2019s own records  ·  \u2014 = not available',
    { sz: 15, color: GREY, i: true },
    { spaceAfter: 90 }
  )
);

parts.push(
  table(
    [
      ['Feature', 'Admin', 'HR', 'Manager', 'Employee'],
      ['Employee directory and org chart', 'All', 'All', 'Scoped', '\u2014'],
      ['Create / edit employee records', 'All staff roles', 'Employee & manager only', '\u2014', '\u2014'],
      ['User accounts, roles, deletion', 'Yes', '\u2014', '\u2014', '\u2014'],
      ['Administrator roster', 'Super admin only', '\u2014', '\u2014', '\u2014'],
      ['Working-hours policy', 'Read + write', 'Read', 'Read', 'Read'],
      ['Clock in / clock out', '\u2014 (no record)', 'Yes', 'Yes', 'Yes'],
      ['Organisation attendance', 'All', 'All', 'Scoped', '\u2014'],
      ['Leave and WFH approvals', 'Final decision', 'Final decision (except own)', 'Stage 1 acknowledgement', '\u2014'],
      ['Payroll generation', 'Read-only', 'Yes', '\u2014', '\u2014'],
      ['Pay slips', 'All', 'All', 'Own', 'Own'],
      ['Assign work / recommend assignee', 'Yes', '\u2014', 'Scoped', '\u2014'],
      ['Close or reopen a task', 'Yes', 'Own tasks only', 'Assigner only', '\u2014'],
      ['Appraisals', 'Review all', 'Review all', 'Review team', 'Submit own'],
      ['Complaints', 'Review + resolve', 'Review + resolve', 'Submit own', 'Submit own'],
      ['Audit logs  ·  asset inventory CRUD', 'Yes', '\u2014', '\u2014', '\u2014'],
      ['Recruitment pipeline  ·  email outbox', 'Yes', 'Yes', '\u2014', '\u2014'],
    ],
    [3566, 1500, 1720, 1560, 1520],
    { header: true, zebra: true }
  )
);

// 3. Enforcement
parts.push(
  para(
    [
      run('Enforcement runs in four layers: ', { b: true }),
      run(
        'a route guard decides which endpoints a role may call at all; scoped queries narrow every list to the manager\u2019s department, direct reports and self; the approval controllers re-derive whether the caller is the approver named on that request, refuse self-approval and refuse requests past their start date; and the navigation simply hides what a role cannot open. The interface is treated as a convenience, never as the security boundary.',
        {}
      ),
    ],
    { spaceBefore: 120, spaceAfter: 40, line: 264 }
  )
);

// 4. Algorithms
parts.push(heading('3.  The key algorithms'));
parts.push(
  text(
    'Every figure the system shows is produced by one of these calculations. Attendance, payroll, coverage and reports all read the same working-hours policy, so a change to office hours or leave entitlement flows through the whole system.',
    { color: GREY },
    { spaceAfter: 90 }
  )
);

const alg = (name, rule) => [{ t: name, b: true }, rule];
parts.push(
  table(
    [
      ['Algorithm', 'Rule applied by the system'],
      alg(
        'Lateness',
        'Cut-off = office start + grace period (09:00 + 15 = 09:15).  Minutes late = max(0, clock-in \u2212 cut-off); the day is \u201clate\u201d only when that is above zero, otherwise \u201cpresent\u201d.'
      ),
      alg(
        'Hours worked and overtime',
        'Minutes worked = clock-out \u2212 clock-in.  Overtime = max(0, minutes worked \u2212 480 standard minutes). Both are recomputed by one shared function, so self-service and admin corrections can never disagree.'
      ),
      alg(
        'Business-day leave count',
        'Count the dates in the requested range whose weekday is not a configured weekend day. Zero counted days, a past start date or a reversed range is rejected, as is a request that overlaps an existing pending or approved leave.'
      ),
      alg(
        'Approval routing',
        'The request reaches the reporting manager, HR and the administrator at once. The manager acknowledges it (stage 1): approval forwards it to HR/admin, rejection ends it. HR or an administrator gives the final decision (stage 2). Self-approval is refused and decisions after the start date are refused.'
      ),
      alg(
        'Payroll',
        'Daily rate = base salary \u00f7 22 working days; hourly = daily \u00f7 8.  Gross = base + overtime hours \u00d7 hourly \u00d7 1.5 + allowances.  Net = gross \u2212 (unpaid leave days \u00d7 daily rate + late count \u00d7 penalty). Generation is all-or-nothing per month.'
      ),
      alg(
        'Assignee recommendation',
        'Score out of 100 = 55 \u00d7 skills matched + 30 \u00d7 workload (1 \u2212 active tasks \u00f7 busiest candidate) + 15 \u00d7 availability (1.0 free, 0.45 pending leave, 0 approved leave over the due-date window). Ties go to fewer active tasks, then name.'
      ),
      alg(
        'Coverage status',
        'For each working day and department: minimum required = max(1, ceiling(headcount \u00d7 minimum coverage %)). \u201cGap\u201d when available staff fall below it; \u201cat risk\u201d when subtracting pending leave would; otherwise \u201ccovered\u201d.'
      ),
      alg(
        'Progress metrics',
        'Attendance rate = (present + late) \u00f7 (present + late + absent).  Concerns are raised for more than two late days, any absence, or more open tasks than the greater of completed tasks and three. A rule engine writes the narrative; an optional AI call only rephrases it.'
      ),
      alg(
        'Deletion cascade',
        'Removing an account returns its assets, dissolves teams it led, clears reporting lines, deletes its attendance, leave, payroll and report history, and re-attributes the tasks it assigned or reviewed to the acting administrator so other people\u2019s work stays valid.'
      ),
    ],
    [2210, 7656],
    { header: true, zebra: true, col1Bold: true }
  )
);

parts.push(
  para(
    [
      run('Bottom line.  ', { b: true }),
      run(
        'Authority is layered rather than shared: one super admin sets the rules, admins own policy and accounts, HR owns payroll and the staff lifecycle, managers own their department, and employees act only on their own records — with every override recorded.',
        { i: true }
      ),
    ],
    { spaceBefore: 160, spaceAfter: 0, line: 264, shading: LIGHT }
  )
);

// ── docx package ─────────────────────────────────────────────────────────
const documentXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ` +
  `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<w:body>${parts.join('')}` +
  `<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>` +
  `<w:pgSz w:w="11906" w:h="16838"/>` +
  `<w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="600" w:footer="600" w:gutter="0"/>` +
  `<w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr>` +
  `</w:body></w:document>`;

const stylesXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:docDefaults><w:rPrDefault><w:rPr>` +
  `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>` +
  `<w:sz w:val="19"/><w:szCs w:val="19"/>` +
  `<w:color w:val="333333"/></w:rPr></w:rPrDefault>` +
  `<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault>` +
  `</w:docDefaults>` +
  `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
  `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/>` +
  `<w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/>` +
  `<w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
  `</w:styles>`;

const footerXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
  `<w:p><w:pPr><w:jc w:val="center"/><w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="${BORDER}"/></w:pBdr>` +
  `<w:spacing w:before="60" w:after="0"/></w:pPr>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr>` +
  `<w:t xml:space="preserve">EMS Architecture \u2014 Executive Summary  \u00b7  Page </w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:t>1</w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr>` +
  `<w:t xml:space="preserve"> of </w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:instrText xml:space="preserve"> NUMPAGES </w:instrText></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:t>2</w:t></w:r>` +
  `<w:r><w:rPr><w:color w:val="${GREY}"/><w:sz w:val="15"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>` +
  `</w:p></w:ftr>`;

const contentTypes =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
  `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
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
  `</Relationships>`;

const coreXml =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
  `xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ` +
  `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
  `<dc:title>EMS Architecture \u2014 Executive Summary</dc:title>` +
  `<dc:subject>Roles, authority and key algorithms</dc:subject>` +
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
  word.file('footer1.xml', footerXml);
  word.folder('_rels').file('document.xml.rels', docRels);

  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync('EMS-Architecture-Executive-Summary.docx', buf);
  console.log('written', buf.length, 'bytes');
})();
