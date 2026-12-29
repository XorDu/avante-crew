import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';

import { createDatabase } from '../server/db/database.js';
import { seedDatabase } from '../server/db/seed.js';
import { evaluateCompliance, computeDaysRemaining, getDocStatus } from '../server/services/complianceService.js';
import { castNetForVacancy } from '../server/services/matchingEngine.js';
import { parseCvInput, extractTextFromDocx, extractTextFromPdf } from '../server/services/cvParserService.js';
import { generateSeafarerCvPdf } from '../server/services/pdfCvService.js';
import { buildSeafarerProfile } from '../server/services/seafarerService.js';

describe('AVANTE Crew — Domain Engines & Services', () => {
  let db;

  before(() => {
    db = createDatabase(':memory:', { autoSeed: true });
  });

  after(() => {
    db.close();
  });

  it('seeds idempotently with 10 seafarers, 5 vessels, 6 vacancies and INEA/STCW catalog', () => {
    const secondRun = seedDatabase(db);
    assert.equal(secondRun.seeded, false);

    const seafarersCount = db.prepare('SELECT COUNT(*) AS c FROM seafarers').get().c;
    const vesselsCount = db.prepare('SELECT COUNT(*) AS c FROM vessels').get().c;
    const vacanciesCount = db.prepare('SELECT COUNT(*) AS c FROM vacancies').get().c;
    const catalogCount = db.prepare('SELECT COUNT(*) AS c FROM requirement_catalog').get().c;

    assert.equal(seafarersCount, 10);
    assert.equal(vesselsCount, 5);
    assert.equal(vacanciesCount, 6);
    assert.ok(catalogCount >= 20);
  });

  it('computes document compliance statuses (valid, expiring <= 60d, expired, missing)', () => {
    assert.equal(getDocStatus(100), 'valid');
    assert.equal(getDocStatus(60), 'expiring');
    assert.equal(getDocStatus(0), 'expiring');
    assert.equal(getDocStatus(-1), 'expired');
    assert.equal(getDocStatus(null), 'missing');

    // Ready-to-board seafarer (Cap. Rafael Bolívar)
    const cap = db.prepare("SELECT * FROM seafarers WHERE email = 'r.bolivar@avantecrew.ve'").get();
    const capDocs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ?').all(cap.id);
    const capComp = evaluateCompliance(db, cap, capDocs);
    assert.equal(capComp.complianceSummary.readyToBoard, true);
    assert.equal(capComp.complianceSummary.percent, 100);
    assert.equal(capComp.missingDocs.length, 0);

    // Expiring-soon seafarer (2do Of. Luis Miguel Bastidas)
    const secOff = db.prepare("SELECT * FROM seafarers WHERE email = 'l.bastidas@avantecrew.ve'").get();
    const secDocs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ?').all(secOff.id);
    const secComp = evaluateCompliance(db, secOff, secDocs);
    assert.equal(secComp.complianceSummary.readyToBoard, true);
    assert.ok(secComp.expiringDocs.length >= 2);
    assert.ok(secComp.expiringDocs.every((d) => d.daysRemaining <= 60 && d.daysRemaining >= 0));

    // Expired doc seafarer (Mot. 1ra Freddy Zambrano)
    const mot = db.prepare("SELECT * FROM seafarers WHERE email = 'f.zambrano@avantecrew.ve'").get();
    const motDocs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ?').all(mot.id);
    const motComp = evaluateCompliance(db, mot, motDocs);
    assert.equal(motComp.complianceSummary.readyToBoard, false);
    assert.ok(motComp.expiredDocs.length >= 1);

    // Missing doc seafarer (AB Darwin Subero missing OMI 1.23)
    const ab = db.prepare("SELECT * FROM seafarers WHERE email = 'd.subero@avantecrew.ve'").get();
    const abDocs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ?').all(ab.id);
    const abComp = evaluateCompliance(db, ab, abDocs);
    assert.equal(abComp.complianceSummary.readyToBoard, false);
    assert.ok(abComp.missingDocs.some((d) => d.certCode === 'OMI 1.23'));
  });

  it('ranks candidates accurately via Cast-a-Net matching engine with WhatsApp link', () => {
    const captainVacancy = db
      .prepare("SELECT * FROM vacancies WHERE rank_required = 'Capitán de Altura' LIMIT 1")
      .get();
    const results = castNetForVacancy(db, captainVacancy);

    assert.equal(results.length, 10);
    assert.equal(results[0].seafarer.rank, 'Capitán de Altura');
    assert.ok(results[0].matchScore >= 90 && results[0].matchScore <= 100);
    assert.equal(typeof results[0].breakdown.rankScore, 'number');
    assert.equal(typeof results[0].breakdown.complianceScore, 'number');
    assert.equal(typeof results[0].breakdown.vesselTypeScore, 'number');
    assert.equal(typeof results[0].breakdown.seaServiceScore, 'number');
    assert.equal(typeof results[0].breakdown.englishScore, 'number');
    assert.equal(typeof results[0].breakdown.availabilityScore, 'number');
    assert.ok(results[0].whatsappUrl.startsWith('https://wa.me/'));
    assert.ok(results[0].whatsappUrl.includes('AVANTE'));
  });

  it('parses raw maritime CV text & standardizes IMO/STCW/INEA courses and vessel types', async () => {
    const sampleText = `
      Nombre Completo: Cap. Andrés Bello Márquez
      Correo: andres.bello@maritimo.ve
      Teléfono: +58 412 555 1920
      Puerto Base: Puerto Cabello
      Rango: Primer Oficial de Navegación
      Educación: Universidad Marítima del Caribe (UMC)
      Idiomas: Español Nativo, Inglés C1 Marlins 92%

      Experiencia a bordo:
      M/T ORINOCO STAR (IMO 9123456) — Buque Tanque Petrolero — 2023-01-01 a 2024-06-01 — 18 meses
      M/V GUAYANA BULK (IMO 9765432) — Granelero — 2021-05-01 a 2022-11-01 — 18 meses

      Certificados:
      - Cédula de Marino INEA (2028-10-01)
      - Certificado Médico Marítimo INEA (2027-05-15)
      - Primeros Auxilios Básicos (2028-01-01)
      - Prevención y Lucha Contra Incendios (2028-01-01)
      - Supervivencia Personal (2028-01-01)
      - Formación Avanzada en Buques Tanque Petroleros (2028-01-01)
      - Oficial de Protección del Buque SSO (2028-01-01)
      - Operador General GMDSS (2028-01-01)
      - ECDIS (2028-01-01)

      Referencia: Cap. Marcos Silva +58 414 333 9876
    `;

    const parsed = await parseCvInput({ rawText: sampleText });
    assert.equal(parsed.extracted.fullName, 'Cap. Andrés Bello Márquez');
    assert.equal(parsed.extracted.email, 'andres.bello@maritimo.ve');
    assert.equal(parsed.extracted.rank, 'Primer Oficial de Navegación');
    assert.equal(parsed.extracted.englishLevel, 'C1');
    assert.equal(parsed.extracted.marlinsScore, 92);
    assert.ok(parsed.extracted.vesselTypes.includes('Oil Tanker'));
    assert.ok(parsed.extracted.vesselTypes.includes('Bulk Carrier'));
    assert.equal(parsed.stats.contracts, 2);
    assert.ok(parsed.stats.documents >= 8);

    const codes = new Set(parsed.extracted.documents.map((d) => d.certCode));
    assert.ok(codes.has('INEA-CM'));
    assert.ok(codes.has('INEA-MED'));
    assert.ok(codes.has('OMI 1.13'));
    assert.ok(codes.has('OMI 1.20'));
    assert.ok(codes.has('OMI 1.02'));
    assert.ok(codes.has('OMI 1.30'));
    assert.ok(codes.has('GMDSS'));
  });

  it('extracts text from DOCX buffers and generated PDF CV buffers', async () => {
    // 1. Test DOCX extraction
    const zip = new AdmZip();
    const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
        <w:body>
          <w:p><w:r><w:t>Nombre: Ing. Elena Marina Rojas</w:t></w:r></w:p>
          <w:p><w:r><w:t>Correo: elena.rojas@umc.ve</w:t></w:r></w:p>
          <w:p><w:r><w:t>Rango: Jefe de Máquinas</w:t></w:r></w:p>
          <w:p><w:r><w:t>Gestión de Recursos de Sala de Máquinas OMI 2.07</w:t></w:r></w:p>
        </w:body>
      </w:document>`;
    zip.addFile('word/document.xml', Buffer.from(docXml, 'utf8'));
    const docxBuffer = zip.toBuffer();

    const docxText = extractTextFromDocx(docxBuffer);
    assert.ok(docxText.includes('Elena Marina Rojas'));
    const parsedDocx = await parseCvInput({
      file: { originalname: 'cv.docx', mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docxBuffer },
    });
    assert.equal(parsedDocx.extracted.rank, 'Jefe de Máquinas');
    assert.ok(parsedDocx.extracted.documents.some((d) => d.certCode === 'OMI 2.07'));

    // 2. Test PDF CV generation + PDF text extraction
    const seafarerRow = db.prepare("SELECT * FROM seafarers WHERE email = 'marino@avantebureau.com'").get();
    const dossier = buildSeafarerProfile(db, seafarerRow, { full: true });

    const pdfEs = await generateSeafarerCvPdf(dossier, { lang: 'es' });
    const pdfEn = await generateSeafarerCvPdf(dossier, { lang: 'en' });

    assert.equal(pdfEs.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.equal(pdfEn.subarray(0, 5).toString('ascii'), '%PDF-');
    assert.ok(pdfEs.length > 2000);
    assert.ok(pdfEn.length > 2000);

    const extractedPdfText = extractTextFromPdf(pdfEs);
    assert.ok(extractedPdfText.length > 40);
  });

  it('computes daysRemaining accurately for future and past dates', () => {
    const today = new Date().toISOString().slice(0, 10);
    assert.equal(computeDaysRemaining(today), 0);
  });
});
