import { api, setToken } from '../api.js';
import {
  DEPARTMENTS,
  ENGLISH_LEVELS,
  MARITIME_RANKS,
  VESSEL_TYPES,
  VENEZUELA_PORTS,
  esc,
  icon
} from '../config.js';
import { showToast } from '../components/toast.js';
import { lang } from '../i18n.js';
import { setState } from '../state.js';
import { openAuthModal } from './authView.js';

const STCW_COURSES = [
  { code: 'OMI 1.13', labelEs: 'OMI 1.13 · Primeros Auxilios Básicos', labelEn: 'IMO 1.13 · Elementary First Aid' },
  { code: 'OMI 1.19', labelEs: 'OMI 1.19 · Supervivencia Personal', labelEn: 'IMO 1.19 · Personal Survival Techniques' },
  { code: 'OMI 1.20', labelEs: 'OMI 1.20 · Prevención y Lucha Contra Incendios', labelEn: 'IMO 1.20 · Fire Prevention & Fire Fighting' },
  { code: 'OMI 1.21', labelEs: 'OMI 1.21 · Seguridad Personal y Resp. Social', labelEn: 'IMO 1.21 · Personal Safety & Social Resp.' },
  { code: 'OMI 1.38', labelEs: 'OMI 1.38 · Sensibilización Protección Marítima', labelEn: 'IMO 1.38 · Security Awareness (ISPS)' }
];

function createInitialDraft() {
  return {
    role: null, // 'seafarer' | 'recruiter'
    step: 0,    // 0: role select, 1..4: seafarer wizard, 1: recruiter form
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    jobTitle: '',
    recruiterCode: '',
    rank: MARITIME_RANKS[2] || MARITIME_RANKS[0],
    department: DEPARTMENTS[0],
    sector: 'merchant',
    homePort: VENEZUELA_PORTS[0].name,
    yearsExperience: '',
    vesselTypes: ['Bulk Carrier'],
    englishLevel: 'B1',
    ineaCmNumber: '',
    ineaCmExpiry: '',
    ineaMedExpiry: '',
    passportNumber: '',
    passportExpiry: '',
    stcw: Object.fromEntries(STCW_COURSES.map((c) => [c.code, { checked: false, expiry: '' }])),
    cvFile: null,
    consent: false,
    showPw: false,
    showConfirmPw: false,
    submitting: false,
    errorBanner: '',
    fieldErrors: {}
  };
}

let draft = createInitialDraft();

function defaultFutureDate(years = 5) {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function evaluatePasswordStrength(pw, es) {
  if (!pw) {
    return { percent: 0, label: '', color: 'var(--border-strong)' };
  }
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score += 1;

  if (score <= 1) {
    return { percent: 28, label: es ? 'Débil' : 'Weak', color: 'var(--danger)' };
  }
  if (score <= 2) {
    return { percent: 60, label: es ? 'Media' : 'Fair', color: 'var(--amber)' };
  }
  return { percent: 100, label: es ? 'Fuerte' : 'Strong', color: 'var(--emerald)' };
}

function eyeSvg(visible) {
  return visible
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

function buildStepDocuments() {
  const docs = [];
  if (draft.ineaCmNumber.trim() || draft.ineaCmExpiry) {
    docs.push({
      certCode: 'INEA-CM',
      docName: 'Cédula de Marino (Seaman’s Book)',
      authority: 'INEA',
      docNumber: draft.ineaCmNumber.trim(),
      expiryDate: draft.ineaCmExpiry || defaultFutureDate(5)
    });
  }
  if (draft.ineaMedExpiry) {
    docs.push({
      certCode: 'INEA-MED',
      docName: 'Certificado Médico Marítimo INEA',
      authority: 'INEA',
      docNumber: '',
      expiryDate: draft.ineaMedExpiry
    });
  }
  if (draft.passportNumber.trim() || draft.passportExpiry) {
    docs.push({
      certCode: 'PASAPORTE',
      docName: 'Pasaporte Vigente',
      authority: 'SAIME',
      docNumber: draft.passportNumber.trim(),
      expiryDate: draft.passportExpiry || defaultFutureDate(5)
    });
  }
  for (const course of STCW_COURSES) {
    const entry = draft.stcw[course.code];
    if (entry?.checked) {
      docs.push({
        certCode: course.code,
        docName: course.labelEs,
        authority: 'OMI/STCW',
        docNumber: '',
        expiryDate: entry.expiry || defaultFutureDate(5)
      });
    }
  }
  return docs;
}

export async function renderRegisterView(root, { navigate, refreshShell, onBack }) {
  const es = lang() === 'es';

  function syncInputsFromDom() {
    const pick = (name) => root.querySelector(`[name="${name}"]`);
    if (pick('fullName')) draft.fullName = pick('fullName').value;
    if (pick('email')) draft.email = pick('email').value;
    if (pick('phone')) draft.phone = pick('phone').value;
    if (pick('password')) draft.password = pick('password').value;
    if (pick('confirmPassword')) draft.confirmPassword = pick('confirmPassword').value;
    if (pick('jobTitle')) draft.jobTitle = pick('jobTitle').value;
    if (pick('recruiterCode')) draft.recruiterCode = pick('recruiterCode').value;

    if (pick('rank')) draft.rank = pick('rank').value;
    if (pick('department')) draft.department = pick('department').value;
    if (pick('sector')) draft.sector = pick('sector').value;
    if (pick('homePort')) draft.homePort = pick('homePort').value;
    if (pick('yearsExperience')) draft.yearsExperience = pick('yearsExperience').value;
    if (pick('englishLevel')) draft.englishLevel = pick('englishLevel').value;

    if (pick('ineaCmNumber')) draft.ineaCmNumber = pick('ineaCmNumber').value;
    if (pick('ineaCmExpiry')) draft.ineaCmExpiry = pick('ineaCmExpiry').value;
    if (pick('ineaMedExpiry')) draft.ineaMedExpiry = pick('ineaMedExpiry').value;
    if (pick('passportNumber')) draft.passportNumber = pick('passportNumber').value;
    if (pick('passportExpiry')) draft.passportExpiry = pick('passportExpiry').value;

    for (const course of STCW_COURSES) {
      const cb = root.querySelector(`[data-stcw-check="${course.code}"]`);
      const dt = root.querySelector(`[data-stcw-date="${course.code}"]`);
      if (cb) draft.stcw[course.code].checked = cb.checked;
      if (dt) draft.stcw[course.code].expiry = dt.value;
    }

    const consentEl = root.querySelector('#reg-consent-check');
    if (consentEl) draft.consent = consentEl.checked;
  }

  function validateCurrentStep() {
    const errors = {};
    draft.errorBanner = '';

    if (draft.step === 1) {
      if (!draft.fullName.trim() || draft.fullName.trim().length < 2) {
        errors.fullName = es ? 'Ingresa tu nombre legal completo.' : 'Enter your full legal name.';
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
        errors.email = es ? 'Ingresa un correo electrónico válido.' : 'Enter a valid email address.';
      }
      if (!draft.password || draft.password.length < 8) {
        errors.password = es ? 'La contraseña debe tener al menos 8 caracteres.' : 'Password must be at least 8 characters.';
      }
      if (draft.password !== draft.confirmPassword) {
        errors.confirmPassword = es ? 'Las contraseñas no coinciden.' : 'Passwords do not match.';
      }
      if (draft.role === 'recruiter' && !draft.recruiterCode.trim()) {
        errors.recruiterCode = es ? 'El código de invitación AVANTE es obligatorio.' : 'AVANTE invite code is required.';
      }
    }

    if (draft.role === 'seafarer' && draft.step === 2) {
      if (!draft.rank) errors.rank = es ? 'Selecciona un rango.' : 'Select a rank.';
      if (!draft.department) errors.department = es ? 'Selecciona un departamento.' : 'Select a department.';
    }

    if (draft.role === 'seafarer' && draft.step === 4) {
      if (!draft.consent) {
        errors.consent = es
          ? 'Debes autorizar el tratamiento de tus datos marítimos para continuar.'
          : 'You must authorize maritime data processing to continue.';
      }
    }

    draft.fieldErrors = errors;
    return Object.keys(errors).length === 0;
  }

  function renderLeftSteps() {
    const steps =
      draft.role === 'recruiter'
        ? [
            { num: 0, label: es ? 'Selección de perfil' : 'Profile selection' },
            { num: 1, label: es ? 'Cuenta corporativa AVANTE' : 'AVANTE corporate account' }
          ]
        : [
            { num: 0, label: es ? 'Selección de perfil' : 'Profile selection' },
            { num: 1, label: es ? 'Cuenta y acceso' : 'Account & access' },
            { num: 2, label: es ? 'Perfil marítimo' : 'Maritime profile' },
            { num: 3, label: es ? 'Documentos INEA / STCW' : 'INEA / STCW documents' },
            { num: 4, label: es ? 'Revisión y confirmación' : 'Review & confirm' }
          ];

    return steps
      .map((s) => {
        const active = draft.step === s.num;
        const done = draft.step > s.num;
        return `
          <div class="reg-rail-step ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}">
            <span class="reg-rail-step-num">${done ? '✓' : s.num === 0 ? '•' : s.num}</span>
            <span>${esc(s.label)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderPasswordFields() {
    const strength = evaluatePasswordStrength(draft.password, es);
    const errs = draft.fieldErrors;
    return `
      <div class="field">
        <label>${es ? 'Contraseña (mín. 8 caracteres) *' : 'Password (min. 8 chars) *'}</label>
        <div class="pw-wrap">
          <input class="input" type="${draft.showPw ? 'text' : 'password'}" name="password" value="${esc(draft.password)}" placeholder="••••••••" autocomplete="new-password" required />
          <button type="button" class="pw-toggle-btn" data-toggle-pw="main" aria-label="${es ? 'Mostrar u ocultar contraseña' : 'Toggle password visibility'}">${eyeSvg(draft.showPw)}</button>
        </div>
        <div class="pw-strength" id="reg-pw-strength">
          <div class="pw-strength-track">
            <div class="pw-strength-fill" style="width:${strength.percent}%;background:${strength.color};"></div>
          </div>
          <div class="pw-strength-meta mono">
            <span>${es ? 'Seguridad' : 'Strength'}</span>
            <span style="color:${strength.color};">${esc(strength.label || (es ? 'Mín. 8 caracteres' : 'Min. 8 chars'))}</span>
          </div>
        </div>
        ${errs.password ? `<div class="field-error">${esc(errs.password)}</div>` : ''}
      </div>

      <div class="field">
        <label>${es ? 'Confirmar contraseña *' : 'Confirm password *'}</label>
        <div class="pw-wrap">
          <input class="input" type="${draft.showConfirmPw ? 'text' : 'password'}" name="confirmPassword" value="${esc(draft.confirmPassword)}" placeholder="••••••••" autocomplete="new-password" required />
          <button type="button" class="pw-toggle-btn" data-toggle-pw="confirm" aria-label="${es ? 'Mostrar u ocultar confirmación' : 'Toggle confirm password visibility'}">${eyeSvg(draft.showConfirmPw)}</button>
        </div>
        ${errs.confirmPassword ? `<div class="field-error">${esc(errs.confirmPassword)}</div>` : ''}
      </div>
    `;
  }

  function renderStep0() {
    return `
      <div class="view-kicker mono">AVANTE CREW · ${es ? 'NUEVO REGISTRO' : 'NEW REGISTRATION'}</div>
      <h1 class="view-title" style="font-size:1.55rem;">${es ? '¿Cómo deseas incorporarte a AVANTE?' : 'How would you like to join AVANTE?'}</h1>
      <p class="view-subtitle">${es ? 'Selecciona tu perfil operativo para iniciar la configuración.' : 'Select your operational role to begin onboarding.'}</p>

      <div class="reg-role-grid">
        <button type="button" class="reg-role-card" data-select-role="seafarer">
          <div class="reg-role-icon">${icon('crew')}</div>
          <div>
            <div style="font-size:15px;font-weight:600;color:var(--text-primary);">${es ? 'Soy Marino / Tripulante' : 'I am a Seafarer / Crew'}</div>
            <p style="margin-top:4px;font-size:12.5px;color:var(--text-secondary);line-height:1.45;">
              ${es
                ? 'Crea tu planilla técnica INEA/STCW, carga tus certificados o CV y postula a embarques.'
                : 'Build your INEA/STCW technical dossier, upload certificates or CV, and apply to vessels.'}
            </p>
          </div>
          <div class="mono" style="font-size:11px;color:var(--cerulean);margin-top:auto;">${es ? '4 pasos · Portal Marino →' : '4 steps · Seafarer Hub →'}</div>
        </button>

        <button type="button" class="reg-role-card" data-select-role="recruiter">
          <div class="reg-role-icon">${icon('bridge')}</div>
          <div>
            <div style="font-size:15px;font-weight:600;color:var(--text-primary);">${es ? 'Soy Reclutador AVANTE' : 'I am an AVANTE Recruiter'}</div>
            <p style="margin-top:4px;font-size:12.5px;color:var(--text-secondary);line-height:1.45;">
              ${es
                ? 'Acceso corporativo al Puente de Mando, motor Lanzar Red, Flota y Matriz INEA/STCW.'
                : 'Corporate access to the Command Bridge, Cast-a-Net, Fleet Ops, and INEA/STCW Matrix.'}
            </p>
          </div>
          <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:auto;">${es ? 'Requiere código de invitación →' : 'Requires invite code →'}</div>
        </button>
      </div>
    `;
  }

  function renderSeafarerStep1() {
    const errs = draft.fieldErrors;
    return `
      <div class="reg-progress-bar">
        <div class="reg-progress-meta mono">
          <span>${es ? 'PASO 1 DE 4 · CUENTA Y ACCESO' : 'STEP 1 OF 4 · ACCOUNT & ACCESS'}</span>
          <span>25%</span>
        </div>
        <div class="reg-progress-track"><div class="reg-progress-fill" style="width:25%;"></div></div>
      </div>

      <h2 class="view-title">${es ? 'Crea tu cuenta de tripulante' : 'Create your seafarer account'}</h2>
      <p class="view-subtitle" style="margin-bottom:18px;">${es ? 'Ingresa tus datos legales y credenciales de acceso seguro.' : 'Enter your legal details and secure login credentials.'}</p>

      <div class="form-grid">
        <div class="field" style="grid-column:1/-1;">
          <label>${es ? 'Nombre legal completo *' : 'Full legal name *'}</label>
          <input class="input" type="text" name="fullName" value="${esc(draft.fullName)}" placeholder="${es ? 'Ej. Carlos Eduardo Mendoza' : 'e.g. Carlos Eduardo Mendoza'}" required />
          ${errs.fullName ? `<div class="field-error">${esc(errs.fullName)}</div>` : ''}
        </div>

        <div class="field">
          <label>${es ? 'Correo electrónico *' : 'Email address *'}</label>
          <input class="input" type="email" name="email" value="${esc(draft.email)}" placeholder="marino@correo.com" required />
          ${errs.email ? `<div class="field-error">${esc(errs.email)}</div>` : ''}
        </div>

        <div class="field">
          <label>${es ? 'Teléfono / WhatsApp' : 'Phone / WhatsApp'}</label>
          <input class="input" type="tel" name="phone" value="${esc(draft.phone)}" placeholder="+58 412 555 0199" />
          <span class="mono" style="font-size:10.5px;color:var(--text-muted);">${es ? 'Formato internacional: +58 412...' : 'International format: +58 412...'}</span>
        </div>

        ${renderPasswordFields()}
      </div>

      <div class="reg-actions-footer">
        <button type="button" class="btn btn-outline" id="reg-prev-btn">${es ? '← Cambiar perfil' : '← Change role'}</button>
        <button type="button" class="btn btn-primary" id="reg-next-btn">${es ? 'Siguiente: Perfil Marítimo →' : 'Next: Maritime Profile →'}</button>
      </div>
    `;
  }

  function renderSeafarerStep2() {
    return `
      <div class="reg-progress-bar">
        <div class="reg-progress-meta mono">
          <span>${es ? 'PASO 2 DE 4 · PERFIL MARÍTIMO' : 'STEP 2 OF 4 · MARITIME PROFILE'}</span>
          <span>50%</span>
        </div>
        <div class="reg-progress-track"><div class="reg-progress-fill" style="width:50%;"></div></div>
      </div>

      <h2 class="view-title">${es ? 'Especialidad y experiencia de embarque' : 'Maritime rank & sea experience'}</h2>
      <p class="view-subtitle" style="margin-bottom:18px;">${es ? 'Estos datos determinan los requisitos INEA/STCW aplicables a tu rango.' : 'These fields determine the INEA/STCW matrix rules for your rank.'}</p>

      <div class="form-grid">
        <div class="field">
          <label>${es ? 'Rango marítimo *' : 'Maritime rank *'}</label>
          <select class="select" name="rank">
            ${MARITIME_RANKS.map((r) => `<option value="${esc(r)}" ${draft.rank === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label>${es ? 'Departamento *' : 'Department *'}</label>
          <select class="select" name="department">
            ${DEPARTMENTS.map((d) => `<option value="${esc(d)}" ${draft.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label>${es ? 'Sector' : 'Sector'}</label>
          <select class="select" name="sector">
            <option value="merchant" ${draft.sector === 'merchant' ? 'selected' : ''}>${es ? 'Marina Mercante' : 'Merchant Marine'}</option>
            <option value="yacht" ${draft.sector === 'yacht' ? 'selected' : ''}>Yachting</option>
          </select>
        </div>

        <div class="field">
          <label>${es ? 'Puerto base' : 'Home port'}</label>
          <select class="select" name="homePort">
            ${VENEZUELA_PORTS.map((p) => `<option value="${esc(p.name)}" ${draft.homePort === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label>${es ? 'Años de experiencia' : 'Years of experience'}</label>
          <input class="input" type="number" name="yearsExperience" min="0" max="50" step="1" value="${esc(draft.yearsExperience)}" placeholder="Ej. 6" />
        </div>

        <div class="field">
          <label>${es ? 'Nivel de inglés' : 'English level'}</label>
          <select class="select" name="englishLevel">
            ${ENGLISH_LEVELS.map((l) => `<option value="${esc(l.value)}" ${draft.englishLevel === l.value ? 'selected' : ''}>${esc(l.label)}</option>`).join('')}
          </select>
        </div>

        <div class="field" style="grid-column:1/-1;margin-top:4px;">
          <label>${es ? 'Tipos de buque con experiencia' : 'Vessel types experience'}</label>
          <div class="reg-chip-grid">
            ${VESSEL_TYPES.map((vt) => {
              const selected = draft.vesselTypes.includes(vt);
              return `<button type="button" class="reg-chip ${selected ? 'is-selected' : ''}" data-vessel-chip="${esc(vt)}">${selected ? '✓ ' : ''}${esc(vt)}</button>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="reg-actions-footer">
        <button type="button" class="btn btn-outline" id="reg-prev-btn">${es ? '← Anterior' : '← Back'}</button>
        <button type="button" class="btn btn-primary" id="reg-next-btn">${es ? 'Siguiente: Documentos INEA →' : 'Next: INEA Documents →'}</button>
      </div>
    `;
  }

  function renderSeafarerStep3() {
    return `
      <div class="reg-progress-bar">
        <div class="reg-progress-meta mono">
          <span>${es ? 'PASO 3 DE 4 · DOCUMENTOS INEA / OMI-STCW' : 'STEP 3 OF 4 · INEA / IMO-STCW DOCS'}</span>
          <span>75%</span>
        </div>
        <div class="reg-progress-track"><div class="reg-progress-fill" style="width:75%;"></div></div>
      </div>

      <h2 class="view-title">${es ? 'Documentación obligatoria y cursos STCW' : 'Mandatory certificates & STCW courses'}</h2>
      <p class="view-subtitle" style="margin-bottom:16px;">${es ? 'Registra tus documentos vigentes y/o adjunta tu CV para extracción automática.' : 'Enter your valid documents and/or attach your CV for automatic extraction.'}</p>

      <div class="reg-doc-block">
        <div style="font-size:13px;font-weight:600;margin-bottom:10px;">${es ? 'Documentos Nacionales e Identidad (INEA / SAIME)' : 'National Seafarer Documents (INEA / Passport)'}</div>
        <div class="form-grid">
          <div class="field">
            <label>${es ? 'Cédula de Marino INEA (N°)' : 'INEA Seaman’s Book (No.)'}</label>
            <input class="input mono" type="text" name="ineaCmNumber" value="${esc(draft.ineaCmNumber)}" placeholder="INEA-CM-00000" />
          </div>
          <div class="field">
            <label>${es ? 'Vencimiento Cédula INEA' : 'INEA Book Expiry'}</label>
            <input class="input mono" type="date" name="ineaCmExpiry" value="${esc(draft.ineaCmExpiry)}" />
          </div>

          <div class="field">
            <label>${es ? 'Certificado Médico Marítimo INEA (Venc.)' : 'INEA Medical Fitness (Expiry)'}</label>
            <input class="input mono" type="date" name="ineaMedExpiry" value="${esc(draft.ineaMedExpiry)}" />
          </div>
          <div class="field">
            <label>${es ? 'Pasaporte (N°)' : 'Passport (No.)'}</label>
            <input class="input mono" type="text" name="passportNumber" value="${esc(draft.passportNumber)}" placeholder="VE-00000000" />
          </div>
          <div class="field">
            <label>${es ? 'Vencimiento Pasaporte' : 'Passport Expiry'}</label>
            <input class="input mono" type="date" name="passportExpiry" value="${esc(draft.passportExpiry)}" />
          </div>
        </div>
      </div>

      <div class="reg-doc-block">
        <div style="font-size:13px;font-weight:600;margin-bottom:6px;">${es ? 'Cursos Básicos OMI / STCW (Regla VI/1 & VI/6)' : 'IMO / STCW Basic Safety Courses'}</div>
        <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">${es ? 'Marca los cursos vigentes y añade su fecha de vencimiento (opcional).' : 'Check valid courses and optionally enter expiry dates.'}</p>
        <div>
          ${STCW_COURSES.map((c) => {
            const st = draft.stcw[c.code] || { checked: false, expiry: '' };
            return `
              <div class="reg-stcw-row">
                <label class="reg-stcw-check">
                  <input type="checkbox" data-stcw-check="${esc(c.code)}" ${st.checked ? 'checked' : ''} />
                  <span>${esc(es ? c.labelEs : c.labelEn)}</span>
                </label>
                <input class="input mono" type="date" style="width:160px;min-height:34px;" data-stcw-date="${esc(c.code)}" value="${esc(st.expiry)}" ${st.checked ? '' : 'disabled'} title="${es ? 'Fecha de vencimiento' : 'Expiry date'}" />
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="reg-doc-block" style="background:var(--bg-slate);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="font-size:13px;font-weight:600;">${es ? 'Adjuntar CV (Opcional — PDF, DOCX o TXT)' : 'Attach CV (Optional — PDF, DOCX, or TXT)'}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">
              ${draft.cvFile
                ? `<span class="mono" style="color:var(--cerulean);font-weight:600;">✓ ${esc(draft.cvFile.name)}</span> (${Math.max(1, Math.round(draft.cvFile.size / 1024))} KB)`
                : (es ? 'Al crear la cuenta, AVANTE extraerá automáticamente tus embarques y cursos.' : 'Upon submit, AVANTE will automatically extract sea service and courses.')}
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              ${icon('upload')} ${es ? (draft.cvFile ? 'Cambiar archivo' : 'Subir CV') : (draft.cvFile ? 'Change file' : 'Upload CV')}
              <input type="file" id="reg-cv-file-input" accept=".pdf,.docx,.txt,application/pdf,text/plain" hidden />
            </label>
            ${draft.cvFile ? `<button type="button" class="btn btn-ghost btn-sm" id="reg-cv-clear-btn">${icon('close')}</button>` : ''}
          </div>
        </div>
      </div>

      <div class="reg-actions-footer">
        <button type="button" class="btn btn-outline" id="reg-prev-btn">${es ? '← Anterior' : '← Back'}</button>
        <button type="button" class="btn btn-primary" id="reg-next-btn">${es ? 'Siguiente: Revisión Final →' : 'Next: Final Review →'}</button>
      </div>
    `;
  }

  function renderSeafarerStep4() {
    const docs = buildStepDocuments();
    const docCodes = new Set(docs.map((d) => d.certCode));
    const coreChecklist = [
      { code: 'INEA-CM', label: 'Cédula de Marino INEA' },
      { code: 'INEA-MED', label: 'Certificado Médico INEA' },
      { code: 'PASAPORTE', label: 'Pasaporte Vigente' },
      { code: 'OMI 1.13', label: 'OMI 1.13 Primeros Auxilios' },
      { code: 'OMI 1.19', label: 'OMI 1.19 Supervivencia' },
      { code: 'OMI 1.20', label: 'OMI 1.20 Contra Incendios' },
      { code: 'OMI 1.21', label: 'OMI 1.21 Seguridad Personal' },
      { code: 'OMI 1.38', label: 'OMI 1.38 Protección PBIP' }
    ];
    const coveredCount = coreChecklist.filter((c) => docCodes.has(c.code)).length;
    const errs = draft.fieldErrors;

    return `
      <div class="reg-progress-bar">
        <div class="reg-progress-meta mono">
          <span>${es ? 'PASO 4 DE 4 · REVISIÓN Y CONFIRMACIÓN' : 'STEP 4 OF 4 · REVIEW & CONFIRM'}</span>
          <span>100%</span>
        </div>
        <div class="reg-progress-track"><div class="reg-progress-fill" style="width:100%;"></div></div>
      </div>

      <h2 class="view-title">${es ? 'Revisa y confirma tu perfil AVANTE' : 'Review & confirm your AVANTE profile'}</h2>
      <p class="view-subtitle" style="margin-bottom:18px;">${es ? 'Verifica tu información antes de activar tu Portal Marino.' : 'Verify your information before activating your Seafarer Hub.'}</p>

      <div class="reg-summary-grid">
        <div class="reg-summary-card">
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:6px;">${es ? 'CUENTA' : 'ACCOUNT'}</div>
          <div style="font-weight:600;font-size:14px;">${esc(draft.fullName)}</div>
          <div class="mono" style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${esc(draft.email)}</div>
          ${draft.phone ? `<div class="mono" style="font-size:12px;color:var(--text-secondary);">${esc(draft.phone)}</div>` : ''}
        </div>
        <div class="reg-summary-card">
          <div class="mono" style="font-size:10.5px;color:var(--text-muted);margin-bottom:6px;">${es ? 'PERFIL MARÍTIMO' : 'MARITIME PROFILE'}</div>
          <div style="font-weight:600;font-size:14px;">${esc(draft.rank)}</div>
          <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px;">${esc(draft.department)} · ${esc(draft.homePort)}</div>
          <div class="mono" style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${esc(draft.englishLevel)} · ${draft.vesselTypes.length ? esc(draft.vesselTypes.join(', ')) : (es ? 'Sin buques seleccionados' : 'No vessels selected')}</div>
        </div>
      </div>

      <div class="reg-doc-block">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <span style="font-size:13px;font-weight:600;">${es ? 'Vista previa de cumplimiento documental' : 'Live compliance preview'}</span>
          <span class="badge ${coveredCount === coreChecklist.length ? 'badge-valid' : 'badge-info'} mono">${coveredCount}/${coreChecklist.length} ${es ? 'BÁSICOS INEA/STCW' : 'CORE INEA/STCW'}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:6px 12px;">
          ${coreChecklist.map((item) => {
            const has = docCodes.has(item.code);
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;">
                <span style="color:var(--text-secondary);">${esc(item.label)}</span>
                <span class="badge ${has ? 'badge-valid' : 'badge-muted'} mono">${has ? (es ? 'Cargado' : 'Ready') : (es ? 'Falta' : 'Pending')}</span>
              </div>
            `;
          }).join('')}
        </div>
        ${draft.cvFile ? `<div class="mono" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border-hairline);font-size:11.5px;color:var(--cerulean);">+ CV adjunto: ${esc(draft.cvFile.name)}</div>` : ''}
      </div>

      <div style="margin-top:14px;">
        <label style="display:flex;align-items:flex-start;gap:10px;cursor:pointer;font-size:12.5px;color:var(--text-secondary);line-height:1.45;">
          <input type="checkbox" id="reg-consent-check" style="width:17px;height:17px;margin-top:2px;accent-color:var(--cerulean);flex-shrink:0;" ${draft.consent ? 'checked' : ''} />
          <span>${es
            ? 'Autorizo a AVANTE Bureau Shipping Corporación, C.A. a verificar y procesar mis datos personales y certificados marítimos conforme a normativa INEA y MLC 2006.'
            : 'I authorize AVANTE Bureau Shipping Corporación, C.A. to process and verify my personal details and maritime certificates under INEA and MLC 2006 regulations.'}</span>
        </label>
        ${errs.consent ? `<div class="field-error" style="margin-top:6px;">${esc(errs.consent)}</div>` : ''}
      </div>

      <div class="reg-actions-footer">
        <button type="button" class="btn btn-outline" id="reg-prev-btn" ${draft.submitting ? 'disabled' : ''}>${es ? '← Anterior' : '← Back'}</button>
        <button type="button" class="btn btn-primary" id="reg-submit-btn" ${draft.submitting ? 'disabled' : ''}>
          ${icon('check')} ${draft.submitting ? (es ? 'Creando perfil...' : 'Creating profile...') : (es ? 'Crear mi perfil AVANTE' : 'Create my AVANTE profile')}
        </button>
      </div>
    `;
  }

  function renderRecruiterStep1() {
    const errs = draft.fieldErrors;
    return `
      <div class="reg-progress-bar">
        <div class="reg-progress-meta mono">
          <span>${es ? 'REGISTRO CORPORATIVO · RECLUTADOR AVANTE' : 'CORPORATE REGISTRATION · AVANTE RECRUITER'}</span>
          <span>100%</span>
        </div>
        <div class="reg-progress-track"><div class="reg-progress-fill" style="width:100%;"></div></div>
      </div>

      <h2 class="view-title">${es ? 'Alta de Reclutador Corporativo' : 'Corporate Recruiter Registration'}</h2>
      <p class="view-subtitle" style="margin-bottom:18px;">${es ? 'Requiere código de invitación interno emitido por AVANTE Bureau Shipping.' : 'Requires an internal invitation code issued by AVANTE Bureau Shipping.'}</p>

      <div class="form-grid">
        <div class="field" style="grid-column:1/-1;">
          <label>${es ? 'Nombre completo *' : 'Full name *'}</label>
          <input class="input" type="text" name="fullName" value="${esc(draft.fullName)}" placeholder="Ej. Anajulia Salcedo" required />
          ${errs.fullName ? `<div class="field-error">${esc(errs.fullName)}</div>` : ''}
        </div>

        <div class="field">
          <label>${es ? 'Correo corporativo *' : 'Corporate email *'}</label>
          <input class="input" type="email" name="email" value="${esc(draft.email)}" placeholder="nombre@avantebureau.com" required />
          ${errs.email ? `<div class="field-error">${esc(errs.email)}</div>` : ''}
        </div>

        <div class="field">
          <label>${es ? 'Cargo en AVANTE' : 'Role / Title at AVANTE'}</label>
          <input class="input" type="text" name="jobTitle" value="${esc(draft.jobTitle)}" placeholder="${es ? 'Coordinador de Reclutamiento' : 'Crewing Coordinator'}" />
        </div>

        <div class="field">
          <label>${es ? 'Teléfono corporativo' : 'Phone number'}</label>
          <input class="input" type="tel" name="phone" value="${esc(draft.phone)}" placeholder="+58 286 000 0000" />
        </div>

        <div class="field">
          <label>${es ? 'Código de Invitación AVANTE *' : 'AVANTE Invite Code *'}</label>
          <input class="input mono" type="text" name="recruiterCode" value="${esc(draft.recruiterCode)}" placeholder="AVANTE-XXXX" required />
          <span class="mono" style="font-size:10.5px;color:var(--text-muted);">${es ? 'Evaluación demo: AVANTE-2026' : 'Demo evaluation: AVANTE-2026'}</span>
          ${errs.recruiterCode ? `<div class="field-error">${esc(errs.recruiterCode)}</div>` : ''}
        </div>

        ${renderPasswordFields()}
      </div>

      <div class="reg-actions-footer">
        <button type="button" class="btn btn-outline" id="reg-prev-btn" ${draft.submitting ? 'disabled' : ''}>${es ? '← Cambiar perfil' : '← Change role'}</button>
        <button type="button" class="btn btn-primary" id="reg-submit-btn" ${draft.submitting ? 'disabled' : ''}>
          ${icon('check')} ${draft.submitting ? (es ? 'Validando acceso...' : 'Validating access...') : (es ? 'Activar cuenta Reclutador' : 'Activate Recruiter account')}
        </button>
      </div>
    `;
  }

  function renderMainContent() {
    if (draft.step === 0) return renderStep0();
    if (draft.role === 'recruiter') return renderRecruiterStep1();
    if (draft.step === 1) return renderSeafarerStep1();
    if (draft.step === 2) return renderSeafarerStep2();
    if (draft.step === 3) return renderSeafarerStep3();
    return renderSeafarerStep4();
  }

  async function handleSubmit() {
    syncInputsFromDom();
    if (!validateCurrentStep()) {
      render();
      return;
    }

    draft.submitting = true;
    draft.errorBanner = '';
    render();

    try {
      if (draft.role === 'recruiter') {
        const res = await api.register({
          fullName: draft.fullName.trim(),
          email: draft.email.trim().toLowerCase(),
          password: draft.password,
          role: 'recruiter',
          phone: draft.phone.trim(),
          jobTitle: draft.jobTitle.trim(),
          recruiterCode: draft.recruiterCode.trim()
        });
        setToken(res.token);
        sessionStorage.removeItem('avante_logged_out');
        draft = createInitialDraft();
        setState({
          user: res.user,
          role: 'recruiter',
          activeView: 'dashboard'
        });
        showToast(es ? `Bienvenido al Puente, ${res.user?.fullName}` : `Welcome to the Bridge, ${res.user?.fullName}`, 'success');
        refreshShell();
        return;
      }

      // Seafarer complete onboarding
      const regRes = await api.register({
        fullName: draft.fullName.trim(),
        email: draft.email.trim().toLowerCase(),
        password: draft.password,
        role: 'seafarer',
        phone: draft.phone.trim(),
        nationality: 'Venezolana',
        rank: draft.rank,
        department: draft.department,
        sector: draft.sector,
        homePort: draft.homePort
      });

      setToken(regRes.token);
      sessionStorage.removeItem('avante_logged_out');
      const seafarerId = Number(regRes.seafarerId);
      const stepDocs = buildStepDocuments();
      const expStr = draft.yearsExperience ? ` con ${draft.yearsExperience} años de experiencia` : '';
      const summaryText = `${draft.rank}${expStr} en ${draft.department}. Puerto base: ${draft.homePort}.`;

      let profilePayload = {
        phone: draft.phone.trim(),
        homePort: draft.homePort,
        rank: draft.rank,
        department: draft.department,
        sector: draft.sector,
        vesselTypes: draft.vesselTypes,
        englishLevel: draft.englishLevel,
        seamansBookNumber: draft.ineaCmNumber.trim(),
        passportNumber: draft.passportNumber.trim(),
        summary: summaryText,
        languages: [
          { language: 'Español', level: 'Nativo' },
          { language: 'Inglés', level: draft.englishLevel }
        ],
        documents: stepDocs
      };

      await api.updateCrew(seafarerId, profilePayload);

      if (draft.cvFile) {
        try {
          const parsed = await api.parseCvFile(seafarerId, draft.cvFile);
          const ext = parsed?.extracted;
          if (ext) {
            const seenCodes = new Set(stepDocs.map((d) => d.certCode));
            const mergedDocs = [...stepDocs];
            for (const d of ext.documents || []) {
              const code = d.certCode || d.code;
              if (code && !seenCodes.has(code)) {
                seenCodes.add(code);
                mergedDocs.push(d);
              }
            }
            await api.updateCrew(seafarerId, {
              ...profilePayload,
              summary: ext.summary || summaryText,
              marlinsScore: ext.marlinsScore ?? undefined,
              seaService: ext.seaService?.length ? ext.seaService : undefined,
              languages: ext.languages?.length ? ext.languages : profilePayload.languages,
              references: ext.references?.length ? ext.references : undefined,
              documents: mergedDocs
            });
          }
        } catch {
          // Account & documents already saved; non-fatal CV parse warning
          showToast(es ? 'Perfil creado. Puedes reintentar el análisis de CV en el Portal.' : 'Profile created. You can retry CV parsing in the Portal.', 'info');
        }
      }

      const userName = regRes.user?.fullName || draft.fullName.trim();
      draft = createInitialDraft();
      setState({
        user: regRes.user,
        role: 'seafarer',
        activeSeafarerId: seafarerId,
        crewPortalTab: 'dossier',
        activeView: 'crewPortal'
      });
      showToast(es ? `Perfil marítimo creado. ¡Bienvenido, ${userName}!` : `Maritime profile created. Welcome, ${userName}!`, 'success');
      refreshShell();
    } catch (err) {
      draft.submitting = false;
      draft.errorBanner = err.message || (es ? 'No se pudo completar el registro.' : 'Registration failed.');
      render();
    }
  }

  function render() {
    root.innerHTML = `
      <div class="reg-split">
        <aside class="reg-rail">
          <img src="./assets/media/avante-real-1.jpg" alt="AVANTE Bureau Shipping" class="reg-rail-img" />
          <div class="reg-rail-scrim" aria-hidden="true"></div>
          <div class="reg-rail-inner">
            <div class="reg-rail-top">
              <img src="./assets/brand/avante-logo-dark.svg" alt="AVANTE Bureau Shipping" class="reg-rail-logo" />
              <span class="mono" style="font-size:10.5px;color:rgba(255,255,255,0.75);">INEA · STCW</span>
            </div>

            <div>
              <div class="mono" style="font-size:11px;letter-spacing:0.06em;color:rgba(255,255,255,0.74);">AVANTE BUREAU SHIPPING · VENEZUELA</div>
              <h2 class="reg-rail-title">${es ? 'Incorpora tu talento a la flota.' : 'Join the AVANTE Fleet Roster.'}</h2>
              <p class="reg-rail-subtitle">
                ${es
                  ? 'Plataforma oficial de reclutamiento, validación documental INEA / OMI STCW-78/10 y operaciones de relevo.'
                  : 'Official crew recruitment, INEA / IMO STCW-78/10 compliance validation and relief operations.'}
              </p>

              <div class="reg-rail-steps">
                ${renderLeftSteps()}
              </div>
            </div>

            <div class="mono reg-rail-footer" style="font-size:10.5px;color:rgba(255,255,255,0.62);">
              PUERTO ORDAZ · PUERTO CABELLO · LA GUAIRA
            </div>
          </div>
        </aside>

        <section class="reg-main">
          <div class="reg-topbar">
            <button type="button" class="btn btn-ghost btn-sm" id="reg-back-shell-btn">← ${es ? 'Volver' : 'Back'}</button>
            <div style="display:flex;align-items:center;gap:8px;">
              <button type="button" class="btn btn-outline btn-sm mono" id="reg-lang-btn">${lang().toUpperCase()}</button>
              <button type="button" class="btn btn-ghost btn-sm" id="reg-open-login-btn">${es ? '¿Ya tienes cuenta? Iniciar sesión' : 'Already registered? Sign in'}</button>
            </div>
          </div>

          <div class="reg-container">
            ${draft.errorBanner ? `<div class="inline-alert-error" role="alert">${esc(draft.errorBanner)}</div>` : ''}
            ${renderMainContent()}
          </div>
        </section>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    root.querySelector('#reg-back-shell-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      if (typeof onBack === 'function') onBack();
      else navigate('dashboard');
    });

    root.querySelector('#reg-lang-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      const next = lang() === 'es' ? 'en' : 'es';
      setState({ lang: next });
      refreshShell();
    });

    root.querySelector('#reg-open-login-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      openAuthModal({
        onSuccess: (res) => {
          setState({
            user: res.user,
            role: res.user?.role || 'seafarer',
            activeSeafarerId: Number(res.seafarerId) || null,
            activeView: res.user?.role === 'seafarer' ? 'crewPortal' : 'dashboard'
          });
          refreshShell();
        },
        onOpenRegister: () => {}
      });
    });

    root.querySelectorAll('[data-select-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.role = btn.dataset.selectRole;
        draft.step = 1;
        draft.fieldErrors = {};
        draft.errorBanner = '';
        render();
      });
    });

    root.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncInputsFromDom();
        if (btn.dataset.togglePw === 'main') draft.showPw = !draft.showPw;
        else draft.showConfirmPw = !draft.showConfirmPw;
        render();
      });
    });

    const pwInput = root.querySelector('input[name="password"]');
    pwInput?.addEventListener('input', () => {
      draft.password = pwInput.value;
      const strength = evaluatePasswordStrength(draft.password, es);
      const bar = root.querySelector('#reg-pw-strength .pw-strength-fill');
      const lbl = root.querySelector('#reg-pw-strength .pw-strength-meta span:last-child');
      if (bar) {
        bar.style.width = `${strength.percent}%`;
        bar.style.background = strength.color;
      }
      if (lbl) {
        lbl.style.color = strength.color;
        lbl.textContent = strength.label || (es ? 'Mín. 8 caracteres' : 'Min. 8 chars');
      }
    });

    root.querySelectorAll('[data-vessel-chip]').forEach((chip) => {
      chip.addEventListener('click', () => {
        syncInputsFromDom();
        const vt = chip.dataset.vesselChip;
        if (draft.vesselTypes.includes(vt)) {
          draft.vesselTypes = draft.vesselTypes.filter((v) => v !== vt);
        } else {
          draft.vesselTypes = [...draft.vesselTypes, vt];
        }
        render();
      });
    });

    root.querySelectorAll('[data-stcw-check]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const code = cb.dataset.stcwCheck;
        draft.stcw[code].checked = cb.checked;
        const dt = root.querySelector(`[data-stcw-date="${code}"]`);
        if (dt) dt.disabled = !cb.checked;
      });
    });

    const cvInput = root.querySelector('#reg-cv-file-input');
    cvInput?.addEventListener('change', () => {
      syncInputsFromDom();
      const file = cvInput.files?.[0];
      if (file) {
        draft.cvFile = file;
        render();
      }
    });

    root.querySelector('#reg-cv-clear-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      draft.cvFile = null;
      render();
    });

    root.querySelector('#reg-prev-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      draft.fieldErrors = {};
      draft.errorBanner = '';
      if (draft.step <= 1) {
        draft.step = 0;
      } else {
        draft.step -= 1;
      }
      render();
    });

    root.querySelector('#reg-next-btn')?.addEventListener('click', () => {
      syncInputsFromDom();
      if (!validateCurrentStep()) {
        render();
        return;
      }
      draft.step += 1;
      render();
    });

    root.querySelector('#reg-submit-btn')?.addEventListener('click', handleSubmit);
  }

  render();
}
