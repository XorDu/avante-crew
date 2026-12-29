import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';

process.env.NODE_ENV = 'test';
process.env.AVANTE_DB_PATH = ':memory:';

import { initDb, closeDb } from '../server/db/database.js';
import { createApp } from '../server/app.js';

describe('AVANTE Crew — REST API Integration Tests', () => {
  let server;
  let baseUrl;
  let recruiterToken;
  let seafarerToken;
  let seafarerUserId;

  before(async () => {
    initDb(':memory:');
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
  });

  async function api(path, { method = 'GET', body = null, token = null } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== null && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body instanceof FormData ? body : body !== null ? JSON.stringify(body) : undefined,
    });
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
    return { status: res.status, headers: res.headers, body: data };
  }

  it('returns security headers and healthy status on /api/health', async () => {
    const res = await api('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(res.headers.get('content-security-policy').includes("font-src 'self' data:"));
    assert.ok(res.headers.get('content-security-policy').includes("script-src 'self';"));
  });

  it('authenticates via demo-session, login, register and enforces RBAC', async () => {
    const recDemo = await api('/api/auth/demo-session', {
      method: 'POST',
      body: { role: 'recruiter' },
    });
    assert.equal(recDemo.status, 200);
    assert.equal(recDemo.body.ok, true);
    assert.ok(recDemo.body.data.token);
    assert.equal(recDemo.body.data.user.role, 'recruiter');
    recruiterToken = recDemo.body.data.token;

    const seaDemo = await api('/api/auth/demo-session', {
      method: 'POST',
      body: { role: 'seafarer' },
    });
    assert.equal(seaDemo.status, 200);
    seafarerToken = seaDemo.body.data.token;
    seafarerUserId = seaDemo.body.data.seafarerId;
    assert.ok(seafarerUserId > 0);

    const loginRes = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'reclutador@avantebureau.com', password: 'Avante2026!' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.data.token);

    const meRes = await api('/api/auth/me', { token: seafarerToken });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.seafarer.id, seafarerUserId);

    // Register a new seafarer
    const regRes = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: '3er Of. Pedro Pérez',
        email: 'pedro.perez@umc.ve',
        password: 'Password123!',
        role: 'seafarer',
        nationality: 'Venezolana',
        rank: 'Segundo Oficial de Cubierta',
        department: 'Cubierta',
        sector: 'merchant',
      },
    });
    assert.equal(regRes.status, 201);
    assert.ok(regRes.body.data.seafarerId > 0);

    // Seafarer cannot delete crew (403)
    const forbiddenDel = await api(`/api/crew/${regRes.body.data.seafarerId}`, {
      method: 'DELETE',
      token: seafarerToken,
    });
    assert.equal(forbiddenDel.status, 403);

    // Unauthenticated mutation rejected (401)
    const unauthVac = await api('/api/vacancies', {
      method: 'POST',
      body: { title: 'Test', vesselName: 'M/V Test', vesselType: 'Bulk Carrier', rankRequired: 'Capitán de Altura' },
    });
    assert.equal(unauthVac.status, 401);
  });

  it('enforces recruiter invite code, min 8-char password, duplicate email 409, logout, and full seafarer onboarding compliance', async () => {
    // Weak password (< 8 chars) -> 400
    const weakPw = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Cadete Prueba',
        email: 'weak.pw@umc.ve',
        password: 'short',
        role: 'seafarer',
      },
    });
    assert.equal(weakPw.status, 400);

    // Recruiter registration without invite code -> 403
    const recNoCode = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Reclutador Sin Codigo',
        email: 'nocode@avantebureau.com',
        password: 'Password123!',
        role: 'recruiter',
      },
    });
    assert.equal(recNoCode.status, 403);

    // Recruiter registration with wrong code -> 403
    const recWrongCode = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Reclutador Mal Codigo',
        email: 'wrongcode@avantebureau.com',
        password: 'Password123!',
        role: 'recruiter',
        recruiterCode: 'WRONG-CODE',
      },
    });
    assert.equal(recWrongCode.status, 403);

    // Recruiter registration with right code -> 201
    const recValid = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Ana Reclutadora AVANTE',
        email: '  Ana.Recruiter@AvanteBureau.com ',
        password: 'Password123!',
        role: 'recruiter',
        recruiterCode: 'AVANTE-2026',
        jobTitle: 'Coordinadora de Tripulaciones',
      },
    });
    assert.equal(recValid.status, 201);
    assert.equal(recValid.body.data.user.role, 'recruiter');
    assert.equal(recValid.body.data.user.email, 'ana.recruiter@avantebureau.com');

    // Duplicate normalized email -> 409
    const dupUser = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Duplicada',
        email: 'ANA.RECRUITER@avantebureau.com',
        password: 'Password123!',
        role: 'seafarer',
      },
    });
    assert.equal(dupUser.status, 409);

    // Logout -> 200
    const logoutRes = await api('/api/auth/logout', {
      method: 'POST',
      token: recValid.body.data.token,
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(logoutRes.body.data.loggedOut, true);

    // Full seafarer registration + PUT /api/crew/:id documents -> complianceSummary reflects docs
    const fullReg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Cap. Andrés Felipe Morales',
        email: 'andres.morales@orinoco.ve',
        password: 'Marino2026!',
        role: 'seafarer',
        phone: '+58 412 778 9012',
        rank: 'Segundo Oficial de Cubierta',
        department: 'Cubierta',
        sector: 'merchant',
        homePort: 'Puerto Ordaz / Orinoco',
      },
    });
    assert.equal(fullReg.status, 201);
    const newSeafarerId = fullReg.body.data.seafarerId;
    const newToken = fullReg.body.data.token;
    assert.ok(newSeafarerId > 0);

    const putRes = await api(`/api/crew/${newSeafarerId}`, {
      method: 'PUT',
      token: newToken,
      body: {
        phone: '+58 412 778 9012',
        homePort: 'Puerto Ordaz / Orinoco',
        vesselTypes: ['Bulk Carrier', 'General Cargo'],
        englishLevel: 'B2',
        seamansBookNumber: 'CM-VE-90122',
        passportNumber: 'VE-99881122',
        documents: [
          { certCode: 'INEA-CM', docName: 'Cédula de Marino (Seaman’s Book)', authority: 'INEA', docNumber: 'CM-VE-90122', expiryDate: '2029-06-30' },
          { certCode: 'INEA-MED', docName: 'Certificado Médico Marítimo INEA', authority: 'INEA', expiryDate: '2028-05-15' },
          { certCode: 'PASAPORTE', docName: 'Pasaporte Vigente', authority: 'SAIME', docNumber: 'VE-99881122', expiryDate: '2030-01-10' },
          { certCode: 'OMI 1.13', docName: 'Primeros Auxilios Básicos (OMI 1.13)', authority: 'OMI/STCW', expiryDate: '2029-08-01' },
          { certCode: 'OMI 1.19', docName: 'Supervivencia Personal (OMI 1.19)', authority: 'OMI/STCW', expiryDate: '2029-08-01' },
          { certCode: 'OMI 1.20', docName: 'Prevención y Lucha Contra Incendios (OMI 1.20)', authority: 'OMI/STCW', expiryDate: '2029-08-01' },
          { certCode: 'OMI 1.21', docName: 'Seguridad Personal y Resp. Social (OMI 1.21)', authority: 'OMI/STCW', expiryDate: '2029-08-01' },
          { certCode: 'OMI 1.38', docName: 'Sensibilización Protección Marítima (OMI 1.38)', authority: 'OMI/STCW', expiryDate: '2029-08-01' },
        ],
      },
    });
    assert.equal(putRes.status, 200);

    const getRes = await api(`/api/crew/${newSeafarerId}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.documents.length, 8);
    assert.equal(getRes.body.data.complianceSummary.valid, 8);
    assert.ok(getRes.body.data.complianceSummary.percent >= 50);
  });

  it('serves dashboard KPIs and crew directory filters', async () => {
    const dash = await api('/api/dashboard/summary');
    assert.equal(dash.status, 200);
    assert.ok(dash.body.data.totalSeafarers >= 10);
    assert.equal(dash.body.data.vesselsCount, 5);
    assert.ok(dash.body.data.activeVacancies >= 6);
    assert.ok(Array.isArray(dash.body.data.upcomingReliefs));

    const crewAll = await api('/api/crew');
    assert.equal(crewAll.status, 200);
    assert.ok(crewAll.body.data.length >= 10);

    const crewTanker = await api('/api/crew?vesselType=Oil%20Tanker&compliance=ready');
    assert.equal(crewTanker.status, 200);
    assert.ok(crewTanker.body.data.every((c) => c.vesselTypes.includes('Oil Tanker')));
  });

  it('supports crew CRUD, availability toggle, CV parsing (raw & DOCX), and PDF CV stream', async () => {
    // Create crew member as recruiter
    const created = await api('/api/crew', {
      method: 'POST',
      token: recruiterToken,
      body: {
        fullName: '2do Ing. Mateo Briceño',
        email: 'mateo.briceno@avantecrew.ve',
        rank: 'Segundo Ingeniero',
        department: 'Máquinas',
        sector: 'merchant',
        homePort: 'Puerto Cabello',
        vesselTypes: ['Bulk Carrier'],
        englishLevel: 'B2',
      },
    });
    assert.equal(created.status, 201);
    const newId = created.body.data.id;

    // Update profile
    const updated = await api(`/api/crew/${newId}`, {
      method: 'PUT',
      token: recruiterToken,
      body: {
        summary: 'Actualizado por reclutador',
        skills: ['Motores Wärtsilä', 'Bombas Hidráulicas'],
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.summary, 'Actualizado por reclutador');

    // Toggle availability
    const avail = await api(`/api/crew/${newId}/availability`, {
      method: 'PATCH',
      token: recruiterToken,
      body: { availableForHire: false, status: 'unavailable' },
    });
    assert.equal(avail.status, 200);
    assert.equal(avail.body.data.availabilityStatus, 'unavailable');

    // Parse CV with rawText
    const parseRaw = await api(`/api/crew/${newId}/parse-cv`, {
      method: 'POST',
      token: recruiterToken,
      body: {
        rawText: 'Cédula de Marino INEA\nOMI 2.07 ERM\nM/V ORINOCO AVANTE Granelero 14 meses',
      },
    });
    assert.equal(parseRaw.status, 200);
    assert.ok(parseRaw.body.data.technicalTranslations.some((t) => t.standardizedCode === 'OMI 2.07'));

    // Parse CV with multipart DOCX upload
    const zip = new AdmZip();
    zip.addFile(
      'word/document.xml',
      Buffer.from(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Primeros Auxilios Básicos OMI 1.13</w:t></w:r></w:p></w:body></w:document>',
        'utf8'
      )
    );
    const form = new FormData();
    form.append(
      'file',
      new Blob([zip.toBuffer()], {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'hoja-vida.docx'
    );
    const parseFile = await api(`/api/crew/${newId}/parse-cv`, {
      method: 'POST',
      token: recruiterToken,
      body: form,
    });
    assert.equal(parseFile.status, 200);
    assert.ok(parseFile.body.data.extracted.documents.some((d) => d.certCode === 'OMI 1.13'));

    // Download PDF CV in ES & EN
    const pdfEs = await api(`/api/crew/${seafarerUserId}/cv.pdf?lang=es`);
    assert.equal(pdfEs.status, 200);
    assert.equal(pdfEs.headers.get('content-type'), 'application/pdf');
    const esBuf = Buffer.from(pdfEs.body);
    assert.equal(esBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    const pdfEn = await api(`/api/crew/${seafarerUserId}/cv.pdf?lang=en`);
    assert.equal(pdfEn.status, 200);
    assert.equal(Buffer.from(pdfEn.body).subarray(0, 5).toString('ascii'), '%PDF-');

    // Parse CV with multipart PDF upload (round-trip generated PDF)
    const pdfForm = new FormData();
    pdfForm.append(
      'file',
      new Blob([esBuf], { type: 'application/pdf' }),
      'avante-cv.pdf'
    );
    const parsePdf = await api(`/api/crew/${newId}/parse-cv`, {
      method: 'POST',
      token: recruiterToken,
      body: pdfForm,
    });
    assert.equal(parsePdf.status, 200);
    assert.ok(parsePdf.body.data.extracted.fullName.length > 2);

    // Delete created crew member
    const del = await api(`/api/crew/${newId}`, {
      method: 'DELETE',
      token: recruiterToken,
    });
    assert.equal(del.status, 200);
  });

  it('runs vacancies, Cast-a-Net matching, apply, pipeline stages, and side-by-side compare', async () => {
    const vacCreate = await api('/api/vacancies', {
      method: 'POST',
      token: recruiterToken,
      body: {
        title: 'Primer Oficial de Navegación — Relevo Prueba',
        vesselName: 'M/T CARIBE VANGUARD',
        vesselType: 'Oil Tanker',
        rankRequired: 'Primer Oficial de Navegación',
        department: 'Cubierta',
        urgency: 'critical',
        embarkPort: 'Puerto La Cruz / Jose',
        minSeaMonths: 12,
        minEnglishLevel: 'B2',
        requiredCertCodes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 1.01', 'OMI 1.02'],
      },
    });
    assert.equal(vacCreate.status, 201);
    const vacId = vacCreate.body.data.id;

    // Vacancies with seafarerId matchScore
    const vacList = await api(`/api/vacancies?seafarerId=${seafarerUserId}`);
    assert.equal(vacList.status, 200);
    assert.ok(vacList.body.data.every((v) => typeof v.matchScore === 'number'));

    // Cast-a-Net
    const castNet = await api(`/api/vacancies/${vacId}/cast-net`);
    assert.equal(castNet.status, 200);
    assert.ok(Array.isArray(castNet.body.data));
    assert.equal(castNet.body.data[0].seafarer.rank, 'Primer Oficial de Navegación');

    // Apply as seafarer
    const applyRes = await api(`/api/vacancies/${vacId}/apply`, {
      method: 'POST',
      token: seafarerToken,
      body: { seafarerId: seafarerUserId, coverNote: 'Disponible para embarque inmediato' },
    });
    assert.equal(applyRes.status, 201);
    const appId = applyRes.body.data.id;

    // Pipeline stage transition
    const patchStage = await api(`/api/pipeline/${appId}`, {
      method: 'PATCH',
      token: recruiterToken,
      body: { stage: 'terna_final', rating: 5, notes: 'Aprobado en entrevista técnica' },
    });
    assert.equal(patchStage.status, 200);
    assert.equal(patchStage.body.data.stage, 'terna_final');
    assert.equal(patchStage.body.data.rating, 5);

    // Recruiter direct shortlist + pipeline GET
    const shortlistRes = await api('/api/pipeline', {
      method: 'POST',
      token: recruiterToken,
      body: { vacancyId: vacId, seafarerId: 2, stage: 'entrevista', notes: 'Shortlisted directo' },
    });
    assert.equal(shortlistRes.status, 201);
    const pipeList = await api(`/api/pipeline?vacancyId=${vacId}`);
    assert.equal(pipeList.status, 200);
    assert.equal(pipeList.body.data.length, 2);
    await api(`/api/pipeline/${shortlistRes.body.data.id}`, { method: 'DELETE', token: recruiterToken });

    // Side-by-side comparison
    const compareRes = await api('/api/pipeline/compare', {
      method: 'POST',
      body: { seafarerIds: [1, 2, seafarerUserId], vacancyId: vacId },
    });
    assert.equal(compareRes.status, 200);
    assert.equal(compareRes.body.data.candidates.length, 3);
    assert.ok(compareRes.body.data.candidates[0].matchScore !== null);

    // Clean up pipeline & vacancy
    await api(`/api/pipeline/${appId}`, { method: 'DELETE', token: recruiterToken });
    await api(`/api/vacancies/${vacId}`, { method: 'DELETE', token: recruiterToken });
  });

  it('manages vessels, onboard assignment, 1-click relief vacancy, and requirements matrix CRUD', async () => {
    const vesselsRes = await api('/api/vessels');
    assert.equal(vesselsRes.status, 200);
    assert.equal(vesselsRes.body.data.length, 5);

    const newVessel = await api('/api/vessels', {
      method: 'POST',
      token: recruiterToken,
      body: {
        name: 'M/V DELTA AMACURO',
        imoNumber: '9876543',
        flag: 'Venezuela',
        vesselType: 'General Cargo',
        portOfOperation: 'Puerto Ordaz (Orinoco)',
      },
    });
    assert.equal(newVessel.status, 201);
    const vId = newVessel.body.data.id;

    // Update vessel & assign seafarer onboard
    const updVessel = await api(`/api/vessels/${vId}`, {
      method: 'PUT',
      token: recruiterToken,
      body: { dwt: '12,000 DWT' },
    });
    assert.equal(updVessel.status, 200);
    assert.equal(updVessel.body.data.dwt, '12,000 DWT');

    const assignRes = await api(`/api/vessels/${vId}/assign`, {
      method: 'POST',
      token: recruiterToken,
      body: {
        seafarerId: 3,
        rankOnboard: 'Segundo Oficial de Cubierta',
        embarkDate: '2026-01-10',
        disembarkDate: '2026-05-10',
      },
    });
    assert.equal(assignRes.status, 201);
    assert.equal(assignRes.body.data.onboardCrew.length, 1);

    // 1-click relief vacancy
    const reliefRes = await api(`/api/vessels/${vId}/relief-vacancy`, {
      method: 'POST',
      token: recruiterToken,
      body: { rankRequired: 'Capitán de Altura' },
    });
    assert.equal(reliefRes.status, 201);
    assert.equal(reliefRes.body.data.urgency, 'urgent');
    await api(`/api/vacancies/${reliefRes.body.data.id}`, { method: 'DELETE', token: recruiterToken });

    // Matrix CRUD
    const matrixGet = await api('/api/matrix');
    assert.equal(matrixGet.status, 200);
    assert.ok(matrixGet.body.data.catalog.length >= 20);
    assert.ok(matrixGet.body.data.ineaReference.authority.includes('INEA'));

    const addCat = await api('/api/matrix/catalog', {
      method: 'POST',
      token: recruiterToken,
      body: {
        code: 'OMI-TEST-99',
        nameEs: 'Curso Especializado Orinoco',
        nameEn: 'Orinoco Pilotage Course',
        category: 'Navegación',
        defaultValidityMonths: 36,
        authority: 'INEA',
      },
    });
    assert.equal(addCat.status, 201);

    const addRule = await api('/api/matrix/rules', {
      method: 'POST',
      token: recruiterToken,
      body: {
        rank: 'Segundo Ingeniero',
        vesselType: 'General Cargo',
        certCode: 'OMI 1.25',
        mandatory: true,
        validityMonths: 60,
        authority: 'OMI/STCW',
      },
    });
    assert.equal(addRule.status, 201);
    const ruleId = addRule.body.data.id;

    const delRule = await api(`/api/matrix/rules/${ruleId}`, {
      method: 'DELETE',
      token: recruiterToken,
    });
    assert.equal(delRule.status, 200);

    // Unknown API route returns JSON 404
    const notFound = await api('/api/nonexistent-endpoint');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.ok, false);
  });

  it('passes audit regression checks (builder PUT, <=2p CV PDF, enriched reliefs, IDOR 403, 409 conflicts, numeric coercion)', async () => {
    // (a) PUT /api/crew/:id with builder payload preserves totalSeaMonths, documents, and education array
    const builderUpdate = await api(`/api/crew/${seafarerUserId}`, {
      method: 'PUT',
      token: seafarerToken,
      body: {
        education: { institution: 'Universidad Marítima del Caribe', degree: 'Ingeniero Marítimo', year: '2018' },
        seaService: [
          {
            vesselName: 'M/V ORINOCO AVANTE',
            vesselType: 'Bulk Carrier',
            rank: 'Segundo Ingeniero',
            startDate: '2024-01-01',
            endDate: '2024-07-01',
          },
        ],
        documents: [
          { code: 'INEA-CM', name: 'Cédula de Marino', number: 'CM-9988', expiryDate: '2028-12-31' },
          { code: 'INEA-TIT', name: 'Título INEA', number: 'TIT-7744', expiryDate: '2028-12-31' },
          { certCode: '', docName: '', docNumber: '' },
        ],
      },
    });
    assert.equal(builderUpdate.status, 200);
    assert.ok(Array.isArray(builderUpdate.body.data.education));
    assert.equal(builderUpdate.body.data.education.length, 1);
    assert.equal(builderUpdate.body.data.education[0].institution, 'Universidad Marítima del Caribe');
    assert.ok(builderUpdate.body.data.totalSeaMonths >= 5.9);
    assert.equal(builderUpdate.body.data.seaService[0].rankServed, 'Segundo Ingeniero');
    assert.equal(builderUpdate.body.data.documents.length, 2);
    assert.equal(builderUpdate.body.data.documents[0].docNumber, 'CM-9988');

    // Invalid document payload returns 400 and does NOT wipe existing documents
    const badDocs = await api(`/api/crew/${seafarerUserId}`, {
      method: 'PUT',
      token: seafarerToken,
      body: {
        documents: [{ docName: 'Sin código de certificado', docNumber: '000' }],
      },
    });
    assert.equal(badDocs.status, 400);
    const afterBadDocs = await api(`/api/crew/${seafarerUserId}`);
    assert.equal(afterBadDocs.status, 200);
    assert.equal(afterBadDocs.body.data.documents.length, 2);

    // (b) GET /api/crew/1/cv.pdf?lang=es produces <= 2 pages with zero blank orphan page & normalized filename
    const cvRes = await api('/api/crew/1/cv.pdf?lang=es');
    assert.equal(cvRes.status, 200);
    assert.equal(cvRes.headers.get('content-type'), 'application/pdf');
    const disp = cvRes.headers.get('content-disposition') || '';
    assert.match(disp, /filename="avante-cv-[a-z0-9-]+-es\.pdf"/);
    const pdfRaw = Buffer.from(cvRes.body).toString('latin1');
    const pageCount = (pdfRaw.match(/\/Type\s*\/Page(?!s)\b/g) || []).length;
    assert.ok(pageCount >= 1 && pageCount <= 2, `Expected <= 2 pages, got ${pageCount}`);

    // (c) GET /api/dashboard/summary upcomingReliefs includes seafarerName & disembarkDate
    const dash = await api('/api/dashboard/summary');
    assert.equal(dash.status, 200);
    assert.ok(dash.body.data.upcomingReliefs.length > 0);
    const enrichedRelief = dash.body.data.upcomingReliefs.find((r) => r.seafarerName);
    assert.ok(enrichedRelief, 'Expected at least one upcomingRelief with seafarerName');
    assert.ok(enrichedRelief.disembarkDate, 'Expected disembarkDate on assigned vessel relief');
    assert.ok('rankOnboard' in enrichedRelief);

    // (d) IDOR protection returns 403 when a seafarer tries to apply for another seafarer
    const otherSeafarerId = seafarerUserId === 1 ? 2 : 1;
    const idorRes = await api('/api/vacancies/1/apply', {
      method: 'POST',
      token: seafarerToken,
      body: { seafarerId: otherSeafarerId, coverNote: 'Intentando suplantar' },
    });
    assert.equal(idorRes.status, 403);

    // (e) Duplicate email on PUT /api/crew/:id & duplicate IMO on PUT /api/vessels/:id return 409
    const crew1 = await api('/api/crew/1');
    const crew2 = await api('/api/crew/2');
    assert.equal(crew1.status, 200);
    assert.equal(crew2.status, 200);
    const dupEmailRes = await api('/api/crew/2', {
      method: 'PUT',
      token: recruiterToken,
      body: { email: crew1.body.data.email.toUpperCase() },
    });
    assert.equal(dupEmailRes.status, 409);

    const vessels = await api('/api/vessels');
    assert.ok(vessels.body.data.length >= 2);
    const dupImoRes = await api(`/api/vessels/${vessels.body.data[1].id}`, {
      method: 'PUT',
      token: recruiterToken,
      body: { imoNumber: vessels.body.data[0].imoNumber },
    });
    assert.equal(dupImoRes.status, 409);

    // Numeric string IDs work cleanly in POST /api/pipeline & POST /api/vessels/:id/assign, invalid rejected with 400
    const badPipe = await api('/api/pipeline', {
      method: 'POST',
      token: recruiterToken,
      body: { vacancyId: 'not-a-number', seafarerId: '1' },
    });
    assert.equal(badPipe.status, 400);

    const strPipe = await api('/api/pipeline', {
      method: 'POST',
      token: recruiterToken,
      body: { vacancyId: '1', seafarerId: '5', stage: 'entrevista' },
    });
    assert.equal(strPipe.status, 201);
    await api(`/api/pipeline/${strPipe.body.data.id}`, { method: 'DELETE', token: recruiterToken });

    // Numeric string coercion on POST /api/vessels/:id/assign
    const badAssign = await api(`/api/vessels/${vessels.body.data[0].id}/assign`, {
      method: 'POST',
      token: recruiterToken,
      body: { seafarerId: 'bad', rankOnboard: 'Segundo Oficial', embarkDate: '2026-02-01', disembarkDate: '2026-06-01' },
    });
    assert.equal(badAssign.status, 400);

    const strAssign = await api(`/api/vessels/${vessels.body.data[0].id}/assign`, {
      method: 'POST',
      token: recruiterToken,
      body: { seafarerId: '4', rankOnboard: 'Segundo Oficial de Cubierta', embarkDate: '2026-02-01', disembarkDate: '2026-06-01' },
    });
    assert.equal(strAssign.status, 201);
  });
});
