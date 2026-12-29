import path from 'node:path';
import zlib from 'node:zlib';
import AdmZip from 'adm-zip';

const IMO_COURSE_RULES = [
  {
    code: 'INEA-CM',
    name: 'Cédula de Marino (Seaman’s Book)',
    authority: 'INEA',
    category: 'Identidad Marítima',
    patterns: [/c[eé]dula de marino/i, /seaman['’]?s?\s*book/i, /libreta de embarque/i, /inea-cm/i],
  },
  {
    code: 'INEA-TIT',
    name: 'Título / Refrendo de Competencia INEA',
    authority: 'INEA',
    category: 'Titulación',
    patterns: [/t[ií]tulo\s+(?:de\s+)?(?:capit[aá]n|jefe|primer|segundo|oficial|motorista|marinero|inea)/i, /refrendo\s+inea/i, /certificate of competency/i, /\bCOC\b/i, /stcw\s+(?:ii|iii)\/\d/i],
  },
  {
    code: 'INEA-MED',
    name: 'Certificado Médico Marítimo INEA',
    authority: 'INEA',
    category: 'Salud',
    patterns: [/certificado m[eé]dico mar[ií]timo/i, /examen m[eé]dico inea/i, /medical fitness/i, /mlc\s*2006\s*medical/i, /aptitud psicof[ií]sica/i],
  },
  {
    code: 'PASAPORTE',
    name: 'Pasaporte Vigente',
    authority: 'INEA',
    category: 'Viaje',
    patterns: [/pasaporte/i, /passport/i],
  },
  {
    code: 'FIEBRE-AMARILLA',
    name: 'Certificado Internacional Fiebre Amarilla',
    authority: 'INEA',
    category: 'Salud',
    patterns: [/fiebre amarilla/i, /yellow fever/i],
  },
  {
    code: 'OMI 1.13',
    name: 'Primeros Auxilios Básicos (OMI 1.13)',
    authority: 'OMI/STCW',
    category: 'STCW Básico',
    patterns: [/omi\s*1\.13/i, /imo\s*1\.13/i, /primeros auxilios b[aá]sicos/i, /elementary first aid/i],
  },
  {
    code: 'OMI 1.19',
    name: 'Suficiencia en Técnicas de Supervivencia Personal (OMI 1.19)',
    authority: 'OMI/STCW',
    category: 'STCW Básico',
    patterns: [/omi\s*1\.19/i, /imo\s*1\.19/i, /supervivencia personal/i, /personal survival techniques/i, /\bPST\b/i],
  },
  {
    code: 'OMI 1.20',
    name: 'Prevención y Lucha Contra Incendios (OMI 1.20)',
    authority: 'OMI/STCW',
    category: 'STCW Básico',
    patterns: [/omi\s*1\.20/i, /imo\s*1\.20/i, /(?:prevenci[oó]n y )?lucha contra incendios(?: b[aá]sic[ao])?/i, /fire prevention and fire fighting/i, /\bFPFF\b/i],
  },
  {
    code: 'OMI 1.21',
    name: 'Seguridad Personal y Responsabilidad Social (OMI 1.21)',
    authority: 'OMI/STCW',
    category: 'STCW Básico',
    patterns: [/omi\s*1\.21/i, /imo\s*1\.21/i, /seguridad personal y responsabilidad social/i, /personal safety and social responsibilities/i, /\bPSSR\b/i],
  },
  {
    code: 'OMI 1.38',
    name: 'Sensibilización sobre Protección Marítima (OMI 1.38)',
    authority: 'OMI/STCW',
    category: 'Protección PBIP',
    patterns: [/omi\s*1\.38/i, /imo\s*1\.38/i, /sensibilizaci[oó]n.*protecci[oó]n mar[ií]tima/i, /security awareness/i, /\bPSA\b/i],
  },
  {
    code: 'OMI 1.23',
    name: 'Embarcaciones de Supervivencia y Botes de Rescate (OMI 1.23)',
    authority: 'OMI/STCW',
    category: 'STCW Avanzado',
    patterns: [/omi\s*1\.23/i, /imo\s*1\.23/i, /embarcaciones de supervivencia/i, /botes de rescate(?! r[aá]pidos)/i, /proficiency in survival craft/i, /\bPSCRB\b/i],
  },
  {
    code: 'OMI 1.25',
    name: 'Botes de Rescate Rápidos (OMI 1.25)',
    authority: 'OMI/STCW',
    category: 'STCW Avanzado',
    patterns: [/omi\s*1\.25/i, /imo\s*1\.25/i, /botes de rescate r[aá]pidos/i, /fast rescue boats/i, /\bFRB\b/i],
  },
  {
    code: 'OMI 1.30',
    name: 'Oficial de Protección del Buque (OMI 1.30 / SSO)',
    authority: 'OMI/STCW',
    category: 'Protección PBIP',
    patterns: [/omi\s*1\.30/i, /imo\s*1\.30/i, /oficial de protecci[oó]n del buque/i, /ship security officer/i, /\bSSO\b/i],
  },
  {
    code: 'OMI 2.03',
    name: 'Lucha Contra Incendios Avanzado (OMI 2.03)',
    authority: 'OMI/STCW',
    category: 'STCW Avanzado',
    patterns: [/omi\s*2\.03/i, /imo\s*2\.03/i, /incendios avanzado/i, /advanced fire fighting/i, /\bAFF\b/i],
  },
  {
    code: 'OMI 2.07',
    name: 'Gestión de Recursos de Sala de Máquinas (OMI 2.07 / ERM)',
    authority: 'OMI/STCW',
    category: 'Especialización',
    patterns: [/omi\s*2\.07/i, /imo\s*2\.07/i, /recursos de (?:sala de )?m[aá]quinas/i, /engine room resource management/i, /\bERM\b/i],
  },
  {
    code: 'OMI 1.01',
    name: 'Formación Básica en Buques Tanque Petroleros/Quimiqueros (OMI 1.01)',
    authority: 'OMI/STCW',
    category: 'Tanqueros',
    patterns: [/omi\s*1\.01/i, /imo\s*1\.01/i, /b[aá]sic[ao].*(?:buques )?tanque/i, /basic oil and chemical tanker/i, /familiarizaci[oó]n.*tanquero/i],
  },
  {
    code: 'OMI 1.02',
    name: 'Formación Avanzada en Buques Tanque Petroleros (OMI 1.02)',
    authority: 'OMI/STCW',
    category: 'Tanqueros',
    patterns: [/omi\s*1\.02/i, /imo\s*1\.02/i, /avanzad[ao].*petrolero/i, /advanced oil tanker/i],
  },
  {
    code: 'OMI 1.03',
    name: 'Formación Avanzada en Buques Quimiqueros (OMI 1.03)',
    authority: 'OMI/STCW',
    category: 'Tanqueros',
    patterns: [/omi\s*1\.03/i, /imo\s*1\.03/i, /omi\s*1\.04/i, /avanzad[ao].*quimiquero/i, /advanced chemical tanker/i],
  },
  {
    code: 'OMI 1.05',
    name: 'Formación Avanzada en Buques Gaseros (OMI 1.05)',
    authority: 'OMI/STCW',
    category: 'Tanqueros',
    patterns: [/omi\s*1\.05/i, /imo\s*1\.05/i, /omi\s*1\.06/i, /gasero/i, /liquefied gas tanker/i, /\bLNG\b|\bLPG\b/i],
  },
  {
    code: 'GMDSS',
    name: 'Operador General GMDSS (SMSSM)',
    authority: 'OMI/STCW',
    category: 'Comunicaciones',
    patterns: [/\bGMDSS\b/i, /\bSMSSM\b/i, /operador general.*socorro/i, /\bGOC\b/i],
  },
  {
    code: 'ECDIS',
    name: 'Sistema de Cartas Electrónicas ECDIS (OMI 1.27)',
    authority: 'OMI/STCW',
    category: 'Navegación',
    patterns: [/\bECDIS\b/i, /omi\s*1\.27/i, /cartas electr[oó]nicas/i],
  },
  {
    code: 'MARLINS',
    name: 'Evaluación de Inglés Marítimo Marlins',
    authority: 'Empresa',
    category: 'Idiomas',
    patterns: [/marlins/i, /ingl[eé]s mar[ií]timo/i],
  },
];

const VESSEL_TYPE_RULES = [
  { standard: 'Oil Tanker', patterns: [/oil tanker/i, /buque tanque petrolero/i, /petrolero/i, /crude carrier/i, /aframax/i, /suezmax/i, /\bM\/T\b/i] },
  { standard: 'Chemical Tanker', patterns: [/chemical tanker/i, /quimiquero/i] },
  { standard: 'LPG/LNG Carrier', patterns: [/lpg/i, /lng/i, /gasero/i, /gas carrier/i] },
  { standard: 'Bulk Carrier', patterns: [/bulk carrier/i, /granelero/i, /mineralero/i, /panamax/i, /handymax/i] },
  { standard: 'Ro-Ro', patterns: [/ro-?ro/i, /ferry/i, /carga rodada/i, /car carrier/i] },
  { standard: 'Tug / Offshore', patterns: [/ahts/i, /offshore/i, /remolcador/i, /\btug\b/i, /psv/i, /supply vessel/i] },
  { standard: 'General Cargo', patterns: [/general cargo/i, /carga general/i, /multiprop[oó]sito/i, /multipurpose/i, /portacontenedores/i, /container/i] },
];

const RANK_RULES = [
  { standard: 'Capitán de Altura', department: 'Cubierta', patterns: [/capit[aá]n de altura/i, /\bmaster\b/i, /\bcaptain\b/i] },
  { standard: 'Primer Oficial de Navegación', department: 'Cubierta', patterns: [/primer oficial de navegaci[oó]n/i, /primer oficial de cubierta/i, /chief mate/i, /chief officer/i] },
  { standard: 'Segundo Oficial de Cubierta', department: 'Cubierta', patterns: [/segundo oficial de cubierta/i, /segundo oficial de navegaci[oó]n/i, /2nd officer/i, /second officer/i, /second mate/i] },
  { standard: 'Jefe de Máquinas', department: 'Máquinas', patterns: [/jefe de m[aá]quinas/i, /chief engineer/i] },
  { standard: 'Primer Oficial de Máquinas', department: 'Máquinas', patterns: [/primer oficial de m[aá]quinas/i, /1st assistant engineer/i, /first engineer/i] },
  { standard: 'Segundo Ingeniero', department: 'Máquinas', patterns: [/segundo ingeniero/i, /segundo oficial de m[aá]quinas/i, /2nd engineer/i, /second engineer/i] },
  { standard: 'Oficial Electrotécnico (ETO)', department: 'Electrotecnia', patterns: [/electrot[eé]cnico/i, /\bETO\b/, /electro-technical officer/i] },
  { standard: 'Contramaestre (Bosun)', department: 'Cubierta', patterns: [/contramaestre/i, /\bbosun\b/i, /boatswain/i] },
  { standard: 'Motorista de Primera', department: 'Máquinas', patterns: [/motorista/i, /\boiler\b/i, /\bmotorman\b/i] },
  { standard: 'Marinero de Guardia (AB)', department: 'Cubierta', patterns: [/marinero de guardia/i, /able seaman/i, /\bAB\b/] },
];

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Extract plain text from a DOCX buffer using adm-zip.
 */
export function extractTextFromDocx(buffer) {
  const zip = new AdmZip(buffer);
  const entry = zip.getEntry('word/document.xml');
  if (!entry) {
    throw new Error('El archivo DOCX no contiene word/document.xml válido.');
  }
  const xml = entry.getData().toString('utf8');
  const withBreaks = xml
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ');
  const stripped = withBreaks.replace(/<[^>]+>/g, '');
  return decodeXmlEntities(stripped)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodePdfLiteralString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') { out += '\n'; i += 1; }
      else if (next === 'r') { out += '\r'; i += 1; }
      else if (next === 't') { out += '\t'; i += 1; }
      else if (next === '(' || next === ')' || next === '\\') { out += next; i += 1; }
      else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
        out += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i += 1;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodePdfHexString(hex) {
  const clean = hex.replace(/\s+/g, '');
  if (!clean) return '';
  const padded = clean.length % 2 === 0 ? clean : `${clean}0`;
  const bytes = Buffer.from(padded, 'hex');
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    // UTF-16BE
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  // Single-byte or 2-byte unflagged UTF-16BE heuristic (PDFKit Identity-H / WinAnsi)
  let zeroHigh = 0;
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    if (bytes[i] === 0) zeroHigh += 1;
  }
  if (bytes.length >= 4 && zeroHigh > bytes.length / 4) {
    let out = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return bytes.toString('latin1');
}

function extractOperatorsFromContentStream(streamText) {
  const chunks = [];
  // Match text operators: (...) Tj, [...] TJ, <...> Tj
  const tokenRegex = /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|<([0-9A-Fa-f\s]+)>\s*Tj|\[((?:[^\[\]]|\((?:\\.|[^\\()])*\))*)\]\s*TJ|\b(?:T\*|Td|TD)\b/g;
  let match;
  while ((match = tokenRegex.exec(streamText)) !== null) {
    if (match[1] !== undefined) {
      chunks.push(decodePdfLiteralString(match[1]));
    } else if (match[2] !== undefined) {
      chunks.push(decodePdfHexString(match[2]));
    } else if (match[3] !== undefined) {
      const inner = match[3];
      const partRegex = /\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>/g;
      let pMatch;
      let line = '';
      while ((pMatch = partRegex.exec(inner)) !== null) {
        if (pMatch[1] !== undefined) line += decodePdfLiteralString(pMatch[1]);
        else if (pMatch[2] !== undefined) line += decodePdfHexString(pMatch[2]);
      }
      if (line) chunks.push(line);
    } else {
      chunks.push('\n');
    }
  }
  return chunks.join(' ').replace(/ *\n */g, '\n');
}

/**
 * Pure-JS PDF text extraction supporting FlateDecode streams and uncompressed PDF content.
 */
export function extractTextFromPdf(buffer) {
  const rawLatin = buffer.toString('latin1');
  const extractedParts = [];

  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  let match;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const streamBody = Buffer.from(match[1], 'latin1');
    let content = '';
    try {
      content = zlib.inflateSync(streamBody).toString('latin1');
    } catch {
      // Not zlib compressed (or raw text stream)
      content = streamBody.toString('latin1');
    }
    if (content.includes('Tj') || content.includes('TJ') || content.includes('BT')) {
      const text = extractOperatorsFromContentStream(content);
      if (text.trim()) extractedParts.push(text);
    }
  }

  let combined = extractedParts.join('\n').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  // Graceful fallback if PDF uses custom encoding with readable ASCII blocks
  if (!combined || combined.length < 20) {
    const asciiRuns = rawLatin.match(/[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ@.+:/,\- ]{6,}/g) || [];
    const filtered = asciiRuns.filter(
      (s) => !/^(?:obj|endobj|stream|endstream|FlateDecode|Type|Font|Filter)/.test(s.trim())
    );
    combined = filtered.join('\n').trim();
  }

  return combined;
}

export function standardizeVesselType(raw) {
  for (const rule of VESSEL_TYPE_RULES) {
    if (rule.patterns.some((p) => p.test(raw))) {
      return rule.standard;
    }
  }
  return 'Bulk Carrier';
}

export function detectRankAndDepartment(text) {
  for (const rule of RANK_RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      return { rank: rule.standard, department: rule.department };
    }
  }
  return { rank: 'Segundo Oficial de Cubierta', department: 'Cubierta' };
}

function defaultFutureDate(months = 24) {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/**
 * Deterministic maritime CV text analyzer + IMO/STCW/INEA standardizer.
 */
export function parseMaritimeText(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Email & Phone
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,4}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}/);

  // Name heuristic: explicit label or first non-header line
  let fullName = '';
  const nameLabel = text.match(/(?:nombre completo|full name|nombre|marino|seafarer)\s*[:\-]\s*([^\n]+)/i);
  if (nameLabel) {
    fullName = nameLabel[1].trim();
  } else if (lines.length > 0) {
    const candidate = lines.find(
      (l) =>
        !/^(curriculum|cv|resumen|avante|hoja de vida|maritime)/i.test(l) &&
        !l.includes('@') &&
        l.length >= 5 &&
        l.length <= 65
    );
    if (candidate) fullName = candidate;
  }

  // Nationality & Home Port
  const natMatch = text.match(/(?:nacionalidad|nationality)\s*[:\-]\s*([^\n,;]+)/i);
  const portMatch = text.match(/(?:puerto(?: base)?|home port|ciudad|city)\s*[:\-]\s*([^\n,;]+)/i);
  const almaMatch = text.match(/(?:universidad mar[ií]tima del caribe|UMC|escuela n[aá]utica|universidad[^.\n]*)/i);

  const { rank, department } = detectRankAndDepartment(text);

  // Technical Translations & Documents extraction
  const technicalTranslations = [];
  const documents = [];
  const seenCodes = new Set();

  for (const rule of IMO_COURSE_RULES) {
    for (const pat of rule.patterns) {
      const m = text.match(pat);
      if (m) {
        technicalTranslations.push({
          rawTerm: m[0].trim(),
          standardizedCode: rule.code,
          standardizedName: rule.name,
          category: rule.category,
          authority: rule.authority,
        });
        if (!seenCodes.has(rule.code)) {
          seenCodes.add(rule.code);
          // Look for an expiry date near the matched line
          const matchingLine = lines.find((l) => pat.test(l)) || '';
          const dateMatch = matchingLine.match(/\b(20\d{2}[-/]\d{2}[-/]\d{2})\b/);
          const expiryDate = dateMatch
            ? dateMatch[1].replace(/\//g, '-')
            : defaultFutureDate(36);
          documents.push({
            certCode: rule.code,
            docName: rule.name,
            authority: rule.authority,
            docNumber: `EXT-${rule.code.replace(/[^A-Z0-9]/gi, '')}`,
            expiryDate,
            verified: false,
          });
        }
        break;
      }
    }
  }

  // Vessel Types & Sea Service Contracts extraction
  const vesselTypesSet = new Set();
  for (const vt of VESSEL_TYPE_RULES) {
    if (vt.patterns.some((p) => p.test(text))) {
      vesselTypesSet.add(vt.standard);
    }
  }

  const seaService = [];
  const vesselLineRegex = /\b(?:M\/V|M\/T|AHTS|B\/T|B\/M|MV|MT)\s+[A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑ0-9\s\-]{2,35}/g;
  for (const line of lines) {
    const vMatch = line.match(vesselLineRegex);
    if (vMatch) {
      const vesselName = vMatch[0].trim();
      const imoMatch = line.match(/IMO\s*[:#]?\s*(\d{7})/i);
      const monthsMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:meses|months|m\b)/i);
      const datesMatch = line.match(/(20\d{2}-\d{2}(?:-\d{2})?)\s*(?:a|to|-|–)\s*(20\d{2}-\d{2}(?:-\d{2})?)/i);
      const vesselType = standardizeVesselType(line);
      vesselTypesSet.add(vesselType);

      const lineRank = detectRankAndDepartment(line);
      seaService.push({
        vesselName,
        imoNumber: imoMatch ? imoMatch[1] : '',
        company: 'Armador / Naviera registrada en CV',
        flag: /panam[aá]/i.test(line) ? 'Panamá' : 'Venezuela',
        vesselType,
        grossTonnage: '',
        enginePower: '',
        rankServed: lineRank.rank || rank,
        startDate: datesMatch ? datesMatch[1] : '2023-01-01',
        endDate: datesMatch ? datesMatch[2] : '2024-12-01',
        months: monthsMatch ? Number(monthsMatch[1]) : 12,
        tradingArea: 'Caribe / Orinoco',
      });
    }
  }

  // Languages
  const languages = [];
  if (/espa[nñ]ol|spanish/i.test(text)) {
    languages.push({ language: 'Español', level: 'Nativo' });
  }
  const marlinsMatch = text.match(/marlins\s*[:\-]?\s*(\d{2,3})\s*%?/i);
  let englishLevel = 'B1';
  let marlinsScore = marlinsMatch ? Number(marlinsMatch[1]) : 78;
  if (/\bC2\b/i.test(text)) englishLevel = 'C2';
  else if (/\bC1\b|avanzado|fluent|advanced/i.test(text)) englishLevel = 'C1';
  else if (/\bB2\b|upper intermediate|intermedio alto/i.test(text)) englishLevel = 'B2';
  else if (/\bA2\b|b[aá]sico|basic/i.test(text)) englishLevel = 'A2';

  if (/ingl[eé]s|english/i.test(text) || marlinsMatch) {
    languages.push({
      language: 'Inglés',
      level: `${englishLevel}${marlinsMatch ? ` (Marlins ${marlinsScore}%)` : ''}`,
    });
  }

  // References
  const references = [];
  for (const line of lines) {
    if (/referencia|ref\.|cap\.|jefe|supt\./i.test(line) && /\+?\d[\d\s\-]{7,}/.test(line)) {
      const refPhone = line.match(/\+?\d[\d\s\-]{7,}/)[0].trim();
      references.push({
        name: line.replace(refPhone, '').replace(/referencia\s*[:\-]?/i, '').trim() || 'Referencia Marítima',
        role: 'Contacto Verificable',
        company: 'Industria Marítima',
        phone: refPhone,
      });
    }
  }

  const education = almaMatch
    ? [{ institution: almaMatch[0].trim(), degree: `Formación ${rank}`, year: '' }]
    : [];

  return {
    extracted: {
      fullName: fullName || 'Marino Postulante',
      email: emailMatch ? emailMatch[0] : '',
      phone: phoneMatch ? phoneMatch[0].trim() : '',
      nationality: natMatch ? natMatch[1].trim() : 'Venezolana',
      homePort: portMatch ? portMatch[1].trim() : 'Puerto Ordaz (Orinoco)',
      rank,
      department,
      englishLevel,
      marlinsScore,
      vesselTypes: Array.from(vesselTypesSet),
      education,
      seaService,
      documents,
      languages,
      references,
      summary: lines.slice(0, 4).join(' ').slice(0, 320),
    },
    technicalTranslations,
    stats: {
      contracts: seaService.length,
      documents: documents.length,
      languages: languages.length,
      references: references.length,
    },
  };
}

/**
 * Optional Gemini API enrichment when GEMINI_API_KEY is configured.
 */
async function tryGeminiEnrichment(rawText, baseResult) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !rawText || rawText.length < 30) return baseResult;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Extract JSON fields { "fullName", "rank", "homePort", "summary" } from this maritime CV (keep concise):\n${rawText.slice(0, 4000)}`,
                },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    clearTimeout(timeout);
    if (!response.ok) return baseResult;
    const json = await response.json();
    const textPart = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (textPart) {
      const parsed = JSON.parse(textPart);
      if (parsed.fullName) baseResult.extracted.fullName = parsed.fullName;
      if (parsed.homePort) baseResult.extracted.homePort = parsed.homePort;
      if (parsed.summary) baseResult.extracted.summary = parsed.summary;
    }
  } catch {
    // Graceful fallback to offline deterministic parser
  }
  return baseResult;
}

/**
 * Main CV parsing entry point accepting uploaded file OR rawText.
 */
export async function parseCvInput({ file = null, rawText = '' }) {
  let text = rawText ? String(rawText) : '';

  if (file && file.buffer) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext === '.txt') {
      text = file.buffer.toString('utf8');
    } else if (ext === '.docx') {
      text = extractTextFromDocx(file.buffer);
    } else if (ext === '.pdf') {
      text = extractTextFromPdf(file.buffer);
    } else {
      throw new Error('Formato de CV no soportado. Use PDF, DOCX o TXT.');
    }
  }

  if (!text || !text.trim()) {
    const err = new Error('No se pudo extraer texto legible del CV enviado.');
    err.status = 400;
    throw err;
  }

  const baseResult = parseMaritimeText(text);
  return tryGeminiEnrichment(text, baseResult);
}
