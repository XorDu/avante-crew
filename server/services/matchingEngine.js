import { ENGLISH_LEVELS } from '../config/constants.js';
import { safeJsonParse } from '../db/database.js';
import { evaluateCompliance } from './complianceService.js';

const RANK_GROUPS = [
  ['Capitán de Altura', 'Primer Oficial de Navegación', 'Segundo Oficial de Cubierta'],
  ['Jefe de Máquinas', 'Primer Oficial de Máquinas', 'Segundo Ingeniero'],
  ['Oficial Electrotécnico (ETO)'],
  ['Contramaestre (Bosun)', 'Marinero de Guardia (AB)'],
  ['Motorista de Primera'],
];

function computeRankScore(candidateRank, candidateDept, requiredRank, requiredDept) {
  if (candidateRank === requiredRank) return 25;

  for (const group of RANK_GROUPS) {
    const candIdx = group.indexOf(candidateRank);
    const reqIdx = group.indexOf(requiredRank);
    if (candIdx !== -1 && reqIdx !== -1) {
      const distance = Math.abs(candIdx - reqIdx);
      if (distance === 1) return 16;
      return 10;
    }
  }

  if (candidateDept && requiredDept && candidateDept === requiredDept) {
    return 8;
  }
  return 0;
}

function computePortProximityScore(homePort, embarkPort, availabilityStatus) {
  let score = 0;
  if (availabilityStatus === 'available') score += 6;
  else if (availabilityStatus === 'onboard') score += 2;
  else score += 0;

  const hp = (homePort || '').toLowerCase();
  const ep = (embarkPort || '').toLowerCase();
  if (hp && ep && (hp === ep || hp.includes(ep.split(' ')[0]) || ep.includes(hp.split(' ')[0]))) {
    score += 4;
  } else if (hp && ep) {
    score += 2; // Venezuelan national port corridor
  }
  return Math.min(10, score);
}

export function buildWhatsappUrl(seafarer, vacancy) {
  const digits = String(seafarer.phone || '').replace(/\D/g, '');
  const phone = digits.length >= 10 ? digits : '584120000000';
  const text = [
    `Estimado(a) ${seafarer.full_name || seafarer.fullName},`,
    `Le saludamos desde *AVANTE Bureau Shipping Corporación, C.A.* (Go Avante Full Ahead).`,
    `Su perfil de *${seafarer.rank}* ha sido preseleccionado para la vacante *${vacancy.title}* a bordo del buque *${vacancy.vessel_name || vacancy.vesselName}* (${vacancy.vessel_type || vacancy.vesselType}), con embarque previsto en *${vacancy.embark_port || vacancy.embarkPort}*.`,
    `¿Podría confirmarnos su disponibilidad y vigencia de documentos INEA/STCW para coordinar entrevista?`,
  ].join(' ');
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/**
 * Score a single seafarer against a vacancy (0-100).
 */
export function scoreCandidateForVacancy(db, seafarerRow, vacancy) {
  const docs = db
    .prepare('SELECT * FROM documents WHERE seafarer_id = ?')
    .all(seafarerRow.id);
  const seaService = db
    .prepare('SELECT * FROM sea_service WHERE seafarer_id = ?')
    .all(seafarerRow.id);

  const vesselTypes = safeJsonParse(seafarerRow.vessel_types_json, []);
  const requiredCertCodes = safeJsonParse(vacancy.required_cert_codes_json, []);

  // Evaluate compliance specifically for this vacancy's rank/vesselType/certs
  const compliance = evaluateCompliance(
    db,
    { ...seafarerRow, rank: vacancy.rank_required },
    docs,
    {
      vesselType: vacancy.vessel_type,
      requiredCertCodes,
    }
  );

  // 1. Rank fit (25%)
  const rankScore = computeRankScore(
    seafarerRow.rank,
    seafarerRow.department,
    vacancy.rank_required,
    vacancy.department
  );

  // 2. STCW / INEA compliance (30%)
  const { valid, expiring, totalRequired } = compliance.complianceSummary;
  const weightedValid = valid + expiring * 0.85;
  const complianceScore =
    totalRequired > 0
      ? Math.round((weightedValid / totalRequired) * 30 * 10) / 10
      : 30;

  // 3. Vessel type experience (15%)
  const hasSeaServiceOnType = seaService.some(
    (s) => s.vessel_type === vacancy.vessel_type
  );
  const hasListedType = vesselTypes.includes(vacancy.vessel_type);
  let vesselTypeScore = 3;
  if (hasSeaServiceOnType) vesselTypeScore = 15;
  else if (hasListedType) vesselTypeScore = 11;
  else if (
    ['Bulk Carrier', 'General Cargo'].includes(vacancy.vessel_type) &&
    (vesselTypes.includes('Bulk Carrier') || vesselTypes.includes('General Cargo'))
  ) {
    vesselTypeScore = 8;
  }

  // 4. Sea service months vs minSeaMonths (12%)
  const totalSeaMonths = seaService.reduce((sum, s) => sum + Number(s.months || 0), 0);
  const minMonths = Math.max(1, Number(vacancy.min_sea_months || 12));
  const seaServiceScore =
    Math.round(Math.min(1, totalSeaMonths / minMonths) * 12 * 10) / 10;

  // 5. English / Marlins level (8%)
  const candEng = ENGLISH_LEVELS[seafarerRow.english_level] || 2;
  const reqEng = ENGLISH_LEVELS[vacancy.min_english_level] || 3;
  const marlinsBonus = Number(seafarerRow.marlins_score || 0) >= 80 ? 1 : 0;
  let englishScore = 8;
  if (candEng < reqEng) {
    englishScore = Math.max(2, Math.round((candEng / reqEng) * 7));
  } else {
    englishScore = Math.min(8, 7 + marlinsBonus);
  }

  // 6. Availability & Venezuelan port proximity (10%)
  const availabilityScore = computePortProximityScore(
    seafarerRow.home_port,
    vacancy.embark_port,
    seafarerRow.availability_status
  );

  const matchScore = Math.min(
    100,
    Math.round(
      rankScore +
        complianceScore +
        vesselTypeScore +
        seaServiceScore +
        englishScore +
        availabilityScore
    )
  );

  return {
    seafarer: {
      id: seafarerRow.id,
      fullName: seafarerRow.full_name,
      email: seafarerRow.email,
      phone: seafarerRow.phone,
      nationality: seafarerRow.nationality,
      homePort: seafarerRow.home_port,
      rank: seafarerRow.rank,
      department: seafarerRow.department,
      sector: seafarerRow.sector,
      vesselTypes,
      englishLevel: seafarerRow.english_level,
      marlinsScore: seafarerRow.marlins_score,
      availableForHire: Boolean(seafarerRow.available_for_hire),
      availabilityStatus: seafarerRow.availability_status,
      avatarInitials: seafarerRow.avatar_initials,
      totalSeaMonths: Math.round(totalSeaMonths * 10) / 10,
      contractsCount: seaService.length,
    },
    matchScore,
    breakdown: {
      rankScore: Math.round(rankScore),
      complianceScore: Math.round(complianceScore),
      vesselTypeScore: Math.round(vesselTypeScore),
      seaServiceScore: Math.round(seaServiceScore),
      englishScore: Math.round(englishScore),
      availabilityScore: Math.round(availabilityScore),
    },
    complianceSummary: compliance.complianceSummary,
    missingDocs: compliance.missingDocs,
    expiringDocs: compliance.expiringDocs,
    expiredDocs: compliance.expiredDocs,
    whatsappUrl: buildWhatsappUrl(seafarerRow, vacancy),
  };
}

/**
 * "Cast a Net & Choose": Rank all candidates for a given vacancy.
 */
export function castNetForVacancy(db, vacancy) {
  const seafarers = db.prepare('SELECT * FROM seafarers ORDER BY id ASC').all();
  const scored = seafarers.map((s) => scoreCandidateForVacancy(db, s, vacancy));
  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return (b.complianceSummary?.percent || 0) - (a.complianceSummary?.percent || 0);
  });
  return scored;
}
