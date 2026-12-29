export const state = {
  theme: localStorage.getItem('avante_theme') || 'daylight',
  lang: localStorage.getItem('avante_lang') || 'es',
  role: localStorage.getItem('avante_role') || 'recruiter',
  activeView: localStorage.getItem('avante_view') || 'dashboard',
  selectedPort: localStorage.getItem('avante_port') || 'orinoco',
  user: null,
  activeSeafarerId: Number(localStorage.getItem('avante_seafarer_id')) || null,
  selectedVacancyId: null,
  compareIds: [],
  crewPortalTab: 'upload', // upload | builder | dossier | jobs
  readinessPercent: null
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setState(patch) {
  const next = { ...patch };
  if ('activeSeafarerId' in next) {
    next.activeSeafarerId = next.activeSeafarerId ? Number(next.activeSeafarerId) || null : null;
  }
  if ('selectedVacancyId' in next) {
    next.selectedVacancyId = next.selectedVacancyId ? Number(next.selectedVacancyId) || null : null;
  }
  if ('compareIds' in next) {
    next.compareIds = Array.isArray(next.compareIds)
      ? next.compareIds.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0)
      : [];
  }

  Object.assign(state, next);
  if (next.theme) localStorage.setItem('avante_theme', next.theme);
  if (next.lang) localStorage.setItem('avante_lang', next.lang);
  if (next.role) localStorage.setItem('avante_role', next.role);
  if (next.activeView) localStorage.setItem('avante_view', next.activeView);
  if (next.selectedPort) localStorage.setItem('avante_port', next.selectedPort);
  if ('activeSeafarerId' in next) {
    if (next.activeSeafarerId) localStorage.setItem('avante_seafarer_id', String(next.activeSeafarerId));
    else localStorage.removeItem('avante_seafarer_id');
  }
  listeners.forEach((fn) => fn(state));
}
