/**
 * AVANTE Crew — Zero-Dependency Pure-JS PDF 1.4 Maritime CV Generator
 * Generates a real binary %PDF-1.4 Blob directly in the browser for GitHub Pages / Static Mode.
 */

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 40;
const CONTENT_W = 515;

const COLORS = {
  abyssNavy: '0.039 0.094 0.169',
  bridgeSlate: '0.067 0.145 0.251',
  cerulean: '0.000 0.486 0.639',
  crimson: '0.855 0.008 0.008',
  emerald: '0.059 0.616 0.431',
  amber: '0.851 0.541 0.086',
  chartPaper: '0.957 0.965 0.973',
  rowAlt: '0.973 0.980 0.988',
  borderLight: '0.847 0.878 0.910',
  white: '1.000 1.000 1.000',
  textDark: '0.063 0.125 0.200',
  textMuted: '0.353 0.420 0.490',
  steelGrey: '0.494 0.502 0.502',
  headerSub: '0.780 0.835 0.898',
  headerRank: '0.549 0.831 0.933',
  badgeSub: '0.839 0.894 0.941',
};

const LABELS = {
  es: {
    subtitle: 'CURRICULUM MARITIMO ESTANDARIZADO INEA / STCW',
    summary: 'RESUMEN EJECUTIVO',
    personal: 'DATOS DE IDENTIDAD Y EMBARQUE',
    nationality: 'Nacionalidad',
    homePort: 'Puerto Base',
    phone: 'Teléfono',
    email: 'Correo',
    passport: 'Pasaporte',
    seamansBook: 'Cédula de Marino',
    english: 'Nivel de Inglés',
    totalSea: 'Tiempo Embarcado',
    months: 'meses',
    education: 'FORMACIÓN ACADÉMICA Y NÁUTICA',
    seaService: 'MATRIZ DE SERVICIO EN EL MAR (SEA SERVICE MATRIX)',
    vessel: 'Buque',
    company: 'Armador / Empresa',
    rank: 'Rango',
    type: 'Tipo',
    specs: 'GT / Potencia',
    period: 'Período',
    monthsCol: 'Meses',
    compliance: 'DOCUMENTOS REGLAMENTARIOS Y CUMPLIMIENTO STCW / INEA',
    certCode: 'Código',
    docName: 'Documento / Certificado',
    authority: 'Autoridad',
    expiry: 'Vencimiento',
    status: 'Estado',
    languages: 'IDIOMAS Y COMPETENCIAS',
    references: 'REFERENCIAS MARÍTIMAS VERIFICABLES',
    readyBadge: 'APTO PARA EMBARQUE',
    reviewBadge: 'REVISIÓN DOCUMENTAL',
    statusLabels: {
      valid: 'VIGENTE',
      expiring: 'POR VENCER',
      expired: 'VENCIDO',
      missing: 'FALTANTE',
    },
    footer: 'AVANTE Bureau Shipping Corporación, C.A. • Go Avante Full Ahead • Documento oficial AVANTE Crew',
  },
  en: {
    subtitle: 'STANDARDIZED MARITIME CV — INEA / STCW COMPLIANCE',
    summary: 'EXECUTIVE SUMMARY',
    personal: 'IDENTITY & EMBARKATION DATA',
    nationality: 'Nationality',
    homePort: 'Home Port',
    phone: 'Phone',
    email: 'Email',
    passport: 'Passport',
    seamansBook: 'Seaman’s Book',
    english: 'English Level',
    totalSea: 'Total Sea Service',
    months: 'months',
    education: 'MARITIME & ACADEMIC EDUCATION',
    seaService: 'SEA SERVICE MATRIX',
    vessel: 'Vessel',
    company: 'Company',
    rank: 'Rank',
    type: 'Type',
    specs: 'GT / Engine',
    period: 'Period',
    monthsCol: 'Months',
    compliance: 'REGULATORY DOCUMENTS & STCW / INEA COMPLIANCE',
    certCode: 'Code',
    docName: 'Document / Certificate',
    authority: 'Authority',
    expiry: 'Expiry',
    status: 'Status',
    languages: 'LANGUAGES & SKILLS',
    references: 'MARITIME REFERENCES',
    readyBadge: 'READY TO BOARD',
    reviewBadge: 'COMPLIANCE REVIEW',
    statusLabels: {
      valid: 'VALID',
      expiring: 'EXPIRING',
      expired: 'EXPIRED',
      missing: 'MISSING',
    },
    footer: 'AVANTE Bureau Shipping Corporación, C.A. • Go Avante Full Ahead • Official AVANTE Crew Dossier',
  },
};

const WINANSI_SPECIAL = {
  '\u20AC': 0x80,
  '\u201A': 0x82,
  '\u0192': 0x83,
  '\u201E': 0x84,
  '\u2026': 0x85,
  '\u2020': 0x86,
  '\u2021': 0x87,
  '\u02C6': 0x88,
  '\u2030': 0x89,
  '\u0160': 0x8A,
  '\u2039': 0x8B,
  '\u0152': 0x8C,
  '\u017D': 0x8E,
  '\u2018': 0x91,
  '\u2019': 0x92,
  '\u201C': 0x93,
  '\u201D': 0x94,
  '\u2022': 0x95,
  '\u2013': 0x96,
  '\u2014': 0x97,
  '\u02DC': 0x98,
  '\u2122': 0x99,
  '\u0161': 0x9A,
  '\u203A': 0x9B,
  '\u0153': 0x9C,
  '\u017E': 0x9E,
  '\u0178': 0x9F,
};

function normalizeUnicodeToWinAnsi(text) {
  return String(text ?? '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/[\r\n\t]+/g, ' ');
}

function encodeWinAnsiPdfLiteral(text) {
  const clean = normalizeUnicodeToWinAnsi(text);
  let out = '';
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const code = ch.charCodeAt(0);
    let byte = 0x3F; // '?'
    if (code >= 0x20 && code <= 0x7E) {
      byte = code;
    } else if (code >= 0xA0 && code <= 0xFF) {
      byte = code;
    } else if (WINANSI_SPECIAL[ch] !== undefined) {
      byte = WINANSI_SPECIAL[ch];
    } else {
      const ascii = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const aCode = ascii.charCodeAt(0);
      byte = aCode >= 0x20 && aCode <= 0x7E ? aCode : 0x20;
    }
    if (byte === 0x28 || byte === 0x29 || byte === 0x5C) {
      out += `\\${String.fromCharCode(byte)}`;
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return out;
}

function toBytes(latin1String) {
  const arr = new Uint8Array(latin1String.length);
  for (let i = 0; i < latin1String.length; i += 1) {
    arr[i] = latin1String.charCodeAt(i) & 0xff;
  }
  return arr;
}

function n(val) {
  return Number(val).toFixed(2);
}

function toPdfY(topY) {
  return PAGE_H - topY;
}

function estTextWidth(text, fontSize, bold = false) {
  const factor = bold ? 0.54 : 0.50;
  return String(text || '').length * fontSize * factor;
}

function truncateToWidth(text, maxWidth, fontSize, bold = false) {
  const str = String(text ?? '');
  if (estTextWidth(str, fontSize, bold) <= maxWidth) return str;
  const maxChars = Math.max(2, Math.floor(maxWidth / (fontSize * (bold ? 0.54 : 0.50))) - 2);
  return str.length > maxChars ? `${str.slice(0, maxChars)}...` : str;
}

function wrapText(text, maxWidth, fontSize, bold = false) {
  const words = normalizeUnicodeToWinAnsi(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estTextWidth(candidate, fontSize, bold) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function statusRgb(status) {
  if (status === 'valid') return COLORS.emerald;
  if (status === 'expiring') return COLORS.amber;
  return COLORS.crimson;
}

class PdfCanvasBuilder {
  constructor(footerText) {
    this.pages = [[]];
    this.y = 40;
    this.footerText = footerText;
  }

  get cmds() {
    return this.pages[this.pages.length - 1];
  }

  addPage() {
    this.drawFooter();
    this.pages.push([]);
    this.y = 44;
  }

  ensureSpace(neededHeight) {
    if (this.y + neededHeight > 775) {
      this.addPage();
    }
  }

  fillRect(x, topY, w, h, rgb) {
    const y = PAGE_H - topY - h;
    this.cmds.push(`${rgb} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`);
  }

  line(x1, topY1, x2, topY2, rgb, width = 0.6) {
    this.cmds.push(
      `${rgb} RG ${n(width)} w ${n(x1)} ${n(toPdfY(topY1))} m ${n(x2)} ${n(toPdfY(topY2))} l S`
    );
  }

  text(str, x, topY, { size = 9, bold = false, rgb = COLORS.textDark, maxWidth = null, align = 'left' } = {}) {
    const content = maxWidth ? truncateToWidth(str, maxWidth, size, bold) : String(str ?? '');
    let drawX = x;
    if (maxWidth && align === 'center') {
      const w = estTextWidth(content, size, bold);
      drawX = x + Math.max(0, (maxWidth - w) / 2);
    }
    const baseY = toPdfY(topY + size * 0.85);
    const fontRef = bold ? '/F2' : '/F1';
    this.cmds.push(
      `BT ${fontRef} ${n(size)} Tf ${rgb} rg 1 0 0 1 ${n(drawX)} ${n(baseY)} Tm (${encodeWinAnsiPdfLiteral(content)}) Tj ET`
    );
  }

  drawSectionHeader(title) {
    this.ensureSpace(38);
    this.y += 8;
    const y = this.y;
    this.fillRect(MARGIN_X, y, CONTENT_W, 18, COLORS.chartPaper);
    this.fillRect(MARGIN_X, y, 4, 18, COLORS.cerulean);
    this.text(title, MARGIN_X + 10, y + 4, { size: 9.5, bold: true, rgb: COLORS.abyssNavy, maxWidth: 495 });
    this.y = y + 24;
  }

  drawFooter() {
    const footY = 796;
    this.line(MARGIN_X, footY - 6, PAGE_W - MARGIN_X, footY - 6, COLORS.borderLight, 0.5);
    this.text(this.footerText, MARGIN_X, footY, {
      size: 7.5,
      bold: false,
      rgb: COLORS.steelGrey,
      maxWidth: CONTENT_W,
      align: 'center',
    });
  }
}

/**
 * Synchronously build a valid binary %PDF-1.4 Blob for an AVANTE seafarer dossier.
 * @param {object} dossier
 * @param {'es'|'en'} [lang='es']
 * @returns {Blob}
 */
export function buildMaritimeCvPdfBlob(dossier, lang = 'es') {
  const isEn = lang === 'en';
  const L = LABELS[isEn ? 'en' : 'es'];
  const pdf = new PdfCanvasBuilder(L.footer);

  // 1. Top Naval Header Bar
  pdf.fillRect(0, 0, PAGE_W, 92, COLORS.abyssNavy);
  pdf.fillRect(0, 92, PAGE_W, 4, COLORS.crimson);

  pdf.text('AVANTE', 40, 18, { size: 15, bold: true, rgb: COLORS.white });
  pdf.text('CREW', 105, 18, { size: 15, bold: true, rgb: COLORS.cerulean });
  pdf.text(L.subtitle, 40, 38, { size: 8, bold: false, rgb: COLORS.headerSub });

  pdf.text(dossier?.fullName || 'Seafarer', 40, 52, { size: 15.5, bold: true, rgb: COLORS.white, maxWidth: 355 });
  pdf.text(`${dossier?.rank || ''}  •  ${dossier?.department || ''}`, 40, 72, {
    size: 10,
    bold: true,
    rgb: COLORS.headerRank,
    maxWidth: 355,
  });

  // Readiness badge on header right
  const summary = dossier?.complianceSummary || { percent: 100, readyToBoard: true };
  const badgeRgb = summary.readyToBoard ? COLORS.emerald : COLORS.amber;
  pdf.fillRect(410, 24, 145, 48, COLORS.bridgeSlate);
  pdf.fillRect(410, 24, 5, 48, badgeRgb);
  pdf.text(`${summary.percent ?? 100}%`, 424, 29, { size: 16, bold: true, rgb: COLORS.white });
  pdf.text(summary.readyToBoard ? L.readyBadge : L.reviewBadge, 424, 52, {
    size: 7.5,
    bold: true,
    rgb: COLORS.badgeSub,
    maxWidth: 124,
  });

  pdf.y = 104;

  // 2. Identity & Contact Grid
  pdf.drawSectionHeader(L.personal);
  const gridTop = pdf.y;
  const totalMonths = (dossier?.seaService || []).reduce((s, r) => s + Number(r.months || 0), 0);

  const leftPairs = [
    [L.nationality, dossier?.nationality || 'Venezolana'],
    [L.homePort, dossier?.homePort || 'Puerto Ordaz'],
    [L.email, dossier?.email || '-'],
    [L.phone, dossier?.phone || '-'],
  ];
  const rightPairs = [
    [L.seamansBook, dossier?.seamansBookNumber || '-'],
    [L.passport, dossier?.passportNumber || '-'],
    [L.english, `${dossier?.englishLevel || 'B1'} (Marlins ${dossier?.marlinsScore || 0}%)`],
    [L.totalSea, `${totalMonths.toFixed(1)} ${L.months}`],
  ];

  leftPairs.forEach(([k, v], idx) => {
    const rowY = gridTop + idx * 14;
    pdf.text(`${k}:`, 44, rowY, { size: 8.5, bold: true, rgb: COLORS.textMuted, maxWidth: 88 });
    pdf.text(String(v), 134, rowY, { size: 8.5, bold: false, rgb: COLORS.textDark, maxWidth: 158 });
  });
  rightPairs.forEach(([k, v], idx) => {
    const rowY = gridTop + idx * 14;
    pdf.text(`${k}:`, 300, rowY, { size: 8.5, bold: true, rgb: COLORS.textMuted, maxWidth: 98 });
    pdf.text(String(v), 400, rowY, { size: 8.5, bold: false, rgb: COLORS.textDark, maxWidth: 152 });
  });
  pdf.y = gridTop + 60;

  // 3. Executive Summary
  if (dossier?.summary) {
    pdf.drawSectionHeader(L.summary);
    const lines = wrapText(dossier.summary, 505, 9, false);
    for (const line of lines) {
      pdf.ensureSpace(14);
      pdf.text(line, 44, pdf.y, { size: 9, bold: false, rgb: COLORS.textDark });
      pdf.y += 12.5;
    }
  }

  // 4. Education
  if (Array.isArray(dossier?.education) && dossier.education.length > 0) {
    pdf.drawSectionHeader(L.education);
    for (const edu of dossier.education) {
      pdf.ensureSpace(26);
      pdf.text(`• ${edu.institution || ''}`, 44, pdf.y, { size: 9, bold: true, rgb: COLORS.textDark, maxWidth: 505 });
      pdf.y += 12;
      pdf.text(`  ${edu.degree || ''}${edu.year ? ` (${edu.year})` : ''}`, 44, pdf.y, {
        size: 8.5,
        bold: false,
        rgb: COLORS.textMuted,
        maxWidth: 505,
      });
      pdf.y += 14;
    }
  }

  // 5. Sea Service Matrix Table
  pdf.drawSectionHeader(L.seaService);
  const ssCols = [44, 142, 236, 320, 392, 458, 522];
  const ssWidths = [94, 90, 80, 68, 62, 60, 32];

  const drawSeaServiceHeader = () => {
    pdf.ensureSpace(34);
    const hy = pdf.y;
    pdf.fillRect(MARGIN_X, hy, CONTENT_W, 16, COLORS.bridgeSlate);
    [L.vessel, L.company, L.rank, L.type, L.specs, L.period, L.monthsCol].forEach((h, i) => {
      pdf.text(h, ssCols[i], hy + 4, { size: 7.5, bold: true, rgb: COLORS.white, maxWidth: ssWidths[i] });
    });
    pdf.y = hy + 18;
  };
  drawSeaServiceHeader();

  for (const [idx, row] of (dossier?.seaService || []).entries()) {
    if (pdf.y + 18 > 775) {
      pdf.addPage();
      drawSeaServiceHeader();
    }
    const ry = pdf.y;
    if (idx % 2 === 1) {
      pdf.fillRect(MARGIN_X, ry - 1, CONTENT_W, 17, COLORS.rowAlt);
    }
    const specs = [row.grossTonnage, row.enginePower].filter(Boolean).join(' / ') || '-';
    const period = `${String(row.startDate || '').slice(0, 7)} -> ${String(row.endDate || '').slice(0, 7)}`;
    const cells = [
      row.vesselName || '-',
      row.company || '-',
      row.rankServed || '-',
      row.vesselType || '-',
      specs,
      period,
      String(row.months ?? ''),
    ];
    cells.forEach((val, i) => {
      pdf.text(String(val), ssCols[i], ry + 3, { size: 7.5, bold: false, rgb: COLORS.textDark, maxWidth: ssWidths[i] });
    });
    pdf.y = ry + 17;
  }

  // 6. Regulatory Documents & STCW / INEA Compliance Table
  pdf.drawSectionHeader(L.compliance);
  const docCols = [44, 114, 336, 408, 480];
  const docWidths = [66, 218, 68, 68, 70];

  const drawDocsHeader = () => {
    pdf.ensureSpace(34);
    const dy = pdf.y;
    pdf.fillRect(MARGIN_X, dy, CONTENT_W, 16, COLORS.bridgeSlate);
    [L.certCode, L.docName, L.authority, L.expiry, L.status].forEach((h, i) => {
      pdf.text(h, docCols[i], dy + 4, { size: 7.5, bold: true, rgb: COLORS.white, maxWidth: docWidths[i] });
    });
    pdf.y = dy + 18;
  };
  drawDocsHeader();

  const docsToPrint =
    Array.isArray(dossier?.documents) && dossier.documents.length > 0
      ? dossier.documents
      : dossier?.complianceMatrix || [];

  for (const [idx, item] of docsToPrint.entries()) {
    if (pdf.y + 16 > 775) {
      pdf.addPage();
      drawDocsHeader();
    }
    const ry = pdf.y;
    if (idx % 2 === 1) {
      pdf.fillRect(MARGIN_X, ry - 1, CONTENT_W, 16, COLORS.rowAlt);
    }
    pdf.text(item.certCode || '-', docCols[0], ry + 3.5, { size: 7.5, bold: true, rgb: COLORS.textDark, maxWidth: docWidths[0] });
    pdf.text(item.docName || '-', docCols[1], ry + 3.5, { size: 7.5, bold: false, rgb: COLORS.textDark, maxWidth: docWidths[1] });
    pdf.text(item.authority || '-', docCols[2], ry + 3.5, { size: 7.5, bold: false, rgb: COLORS.textDark, maxWidth: docWidths[2] });
    pdf.text(item.expiryDate || '-', docCols[3], ry + 3.5, { size: 7.5, bold: false, rgb: COLORS.textDark, maxWidth: docWidths[3] });

    const st = item.status || 'valid';
    pdf.fillRect(docCols[4], ry + 1.5, 68, 12, statusRgb(st));
    pdf.text(L.statusLabels[st] || st.toUpperCase(), docCols[4], ry + 3.8, {
      size: 6.5,
      bold: true,
      rgb: COLORS.white,
      maxWidth: 68,
      align: 'center',
    });

    pdf.y = ry + 16;
  }

  // 7. Languages & Skills
  if ((dossier?.languages && dossier.languages.length > 0) || (dossier?.skills && dossier.skills.length > 0)) {
    pdf.drawSectionHeader(L.languages);
    const langsText = (dossier.languages || []).map((l) => `${l.language}: ${l.level}`).join('   •   ');
    if (langsText) {
      for (const line of wrapText(langsText, 505, 8.5, true)) {
        pdf.ensureSpace(13);
        pdf.text(line, 44, pdf.y, { size: 8.5, bold: true, rgb: COLORS.textDark });
        pdf.y += 12;
      }
      pdf.y += 2;
    }
    if (Array.isArray(dossier.skills) && dossier.skills.length > 0) {
      for (const line of wrapText(dossier.skills.join('  •  '), 505, 8.5, false)) {
        pdf.ensureSpace(13);
        pdf.text(line, 44, pdf.y, { size: 8.5, bold: false, rgb: COLORS.textMuted });
        pdf.y += 12;
      }
    }
  }

  // 8. References
  if (Array.isArray(dossier?.references) && dossier.references.length > 0) {
    pdf.drawSectionHeader(L.references);
    for (const ref of dossier.references) {
      const refLine = `• ${ref.name || ''} — ${ref.role || ''} (${ref.company || ''}) • Tel: ${ref.phone || '-'}`;
      for (const line of wrapText(refLine, 505, 8.5, false)) {
        pdf.ensureSpace(13);
        pdf.text(line, 44, pdf.y, { size: 8.5, bold: false, rgb: COLORS.textDark });
        pdf.y += 12;
      }
    }
  }

  pdf.drawFooter();

  // Assemble valid PDF 1.4 document with exact xref offsets
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  // Fixed object numbers 1..5
  addObj(''); // 1: Catalog (placeholder)
  addObj(''); // 2: Pages (placeholder)
  addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); // 3: F1
  addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); // 4: F2
  addObj(
    `<< /Title (${encodeWinAnsiPdfLiteral(`AVANTE Crew CV — ${dossier?.fullName || 'Seafarer'}`)}) /Author (${encodeWinAnsiPdfLiteral('AVANTE Bureau Shipping Corporación, C.A.')}) /Subject (${encodeWinAnsiPdfLiteral(L.subtitle)}) >>`
  ); // 5: Info

  const pageIds = [];
  for (const pageCmds of pdf.pages) {
    const streamBody = pageCmds.join('\n');
    const contentId = addObj(`<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(PAGE_W)} ${n(PAGE_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(`${pageId} 0 R`);
  }

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageIds.join(' ')}] /Count ${pageIds.length} >>`;

  let docStr = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(docStr.length);
    docStr += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = docStr.length;
  docStr += `xref\n0 ${objects.length + 1}\n`;
  docStr += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    docStr += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  docStr += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Blob([toBytes(docStr)], { type: 'application/pdf' });
}
