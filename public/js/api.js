import { API_BASE } from './config.js';
import { localApi } from './localApi.js';

const metaMode =
  typeof document !== 'undefined'
    ? document.querySelector('meta[name="avante-mode"]')?.getAttribute('content')
    : '';

export const IS_STATIC_MODE =
  (typeof location !== 'undefined' &&
    (location.hostname.endsWith('github.io') || location.protocol === 'file:')) ||
  metaMode === 'static' ||
  (typeof window !== 'undefined' && Boolean(window.__AVANTE_STATIC_MODE__));

function getToken() {
  return localStorage.getItem('avante_token') || '';
}

export function setToken(token) {
  if (token) localStorage.setItem('avante_token', token);
  else localStorage.removeItem('avante_token');
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let payload;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await res.json();
  } else {
    const text = await res.text();
    payload = { ok: res.ok, data: text };
  }

  if (!res.ok || payload?.ok === false) {
    const msg = payload?.error || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return payload?.data !== undefined ? payload.data : payload;
}

const remoteApi = {
  // Auth
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  demoSession: (role) => request('/auth/demo-session', { method: 'POST', body: { role } }),
  me: () => request('/auth/me'),

  // Dashboard
  dashboardSummary: () => request('/dashboard/summary'),

  // Crew
  listCrew: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/crew${qs ? `?${qs}` : ''}`);
  },
  getCrew: (id) => request(`/crew/${encodeURIComponent(id)}`),
  createCrew: (body) => request('/crew', { method: 'POST', body }),
  updateCrew: (id, body) => request(`/crew/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  updateAvailability: (id, body) => request(`/crew/${encodeURIComponent(id)}/availability`, { method: 'PATCH', body }),
  deleteCrew: (id) => request(`/crew/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  parseCvFile: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request(`/crew/${encodeURIComponent(id)}/parse-cv`, { method: 'POST', body: fd });
  },
  parseCvText: (id, rawText) => request(`/crew/${encodeURIComponent(id)}/parse-cv`, { method: 'POST', body: { rawText } }),
  cvPdfUrl: (id, lang = 'es') => `${API_BASE}/crew/${encodeURIComponent(id)}/cv.pdf?lang=${encodeURIComponent(lang)}`,

  // Vacancies & Cast a Net
  listVacancies: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/vacancies${qs ? `?${qs}` : ''}`);
  },
  createVacancy: (body) => request('/vacancies', { method: 'POST', body }),
  updateVacancy: (id, body) => request(`/vacancies/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  deleteVacancy: (id) => request(`/vacancies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  castNet: (id) => request(`/vacancies/${encodeURIComponent(id)}/cast-net`),
  applyVacancy: (id, body) => request(`/vacancies/${encodeURIComponent(id)}/apply`, { method: 'POST', body }),

  // Pipeline
  listPipeline: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/pipeline${qs ? `?${qs}` : ''}`);
  },
  addToPipeline: (body) => request('/pipeline', { method: 'POST', body }),
  updatePipeline: (id, body) => request(`/pipeline/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  deletePipeline: (id) => request(`/pipeline/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  compareCandidates: (body) => request('/pipeline/compare', { method: 'POST', body }),

  // Fleet & Reliefs
  listVessels: () => request('/vessels'),
  createVessel: (body) => request('/vessels', { method: 'POST', body }),
  updateVessel: (id, body) => request(`/vessels/${encodeURIComponent(id)}`, { method: 'PUT', body }),
  assignCrewToVessel: (id, body) => request(`/vessels/${encodeURIComponent(id)}/assign`, { method: 'POST', body }),
  createReliefVacancy: (id, body = {}) => request(`/vessels/${encodeURIComponent(id)}/relief-vacancy`, { method: 'POST', body }),

  // INEA & STCW Matrix
  getMatrix: () => request('/matrix'),
  saveMatrixRule: (body) => request('/matrix/rules', { method: 'POST', body }),
  deleteMatrixRule: (id) => request(`/matrix/rules/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createCatalogCert: (body) => request('/matrix/catalog', { method: 'POST', body })
};

export const api = IS_STATIC_MODE ? localApi : remoteApi;
