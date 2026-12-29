import { api, setToken } from './api.js';
import { esc, icon, VENEZUELA_PORTS } from './config.js';
import { t, lang } from './i18n.js';
import { state, setState } from './state.js';
import { hasSeenIntro, initIntroScene } from './nautical-scene.js';
import { showToast } from './components/toast.js';
import { openAuthModal } from './modules/authView.js';
import { renderDashboardView } from './modules/dashboardView.js';
import { renderCastNetView } from './modules/castNetView.js';
import { renderPipelineView } from './modules/pipelineView.js';
import { renderFleetView } from './modules/fleetView.js';
import { renderMatrixView } from './modules/matrixView.js';
import { renderCrewPortalView } from './modules/crewPortalView.js';
import { renderRegisterView } from './modules/registerView.js';

const NAV_ITEMS = [
  { id: 'dashboard', key: 'navBridge', dockKey: 'dockBridge', iconName: 'bridge', dock: true },
  { id: 'castNet', key: 'navCastNet', dockKey: 'dockCastNet', iconName: 'castNet', dock: true },
  { id: 'pipeline', key: 'navPipeline', dockKey: 'dockPipeline', iconName: 'pipeline', dock: true },
  { id: 'fleet', key: 'navFleet', dockKey: 'dockFleet', iconName: 'fleet', dock: true },
  { id: 'matrix', key: 'navMatrix', dockKey: 'dockMatrix', iconName: 'matrix', dock: true },
  { id: 'crewPortal', key: 'navCrewPortal', dockKey: 'dockCrewPortal', iconName: 'crew', dock: true }
];

const CHEVRON_SVG = `<svg class="mobile-account-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><polyline points="6 9 12 15 18 9"/></svg>`;
const LOGOUT_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;

let introCtrl = null;
let previousView = state.activeView && state.activeView !== 'register' ? state.activeView : 'dashboard';

function isLightTheme(theme) {
  return theme === 'daylight' || theme === 'light';
}

function getUserInitials(name) {
  if (!name) return 'AV';
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'AV';
}

function getRoleBadgeText(role) {
  const es = lang() === 'es';
  if (!state.user) return es ? 'INVITADO' : 'GUEST';
  if (role === 'seafarer') return es ? 'MARINO' : 'SEAFARER';
  return es ? 'RECLUTADOR AVANTE' : 'AVANTE RECRUITER';
}

function applyTheme(theme) {
  const light = isLightTheme(theme);
  document.documentElement.dataset.theme = theme;
  const logoSrc = light ? './assets/brand/avante-logo.svg' : './assets/brand/avante-logo-dark.svg';
  const railLogo = document.getElementById('rail-logo-img');
  const mobLogo = document.getElementById('mobile-logo-img');
  if (railLogo) railLogo.src = logoSrc;
  if (mobLogo) mobLogo.src = logoSrc;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', light ? '#FFFFFF' : '#0B0F17');

  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.innerHTML = light ? icon('moon') : icon('sun');
    themeBtn.title = light
      ? (lang() === 'es' ? 'Modo Oscuro' : 'Dark Mode')
      : (lang() === 'es' ? 'Modo Claro' : 'Light Mode');
  }
}

function renderNavigation() {
  const railNav = document.getElementById('rail-nav');
  const mobileDock = document.getElementById('mobile-dock');

  if (railNav) {
    railNav.innerHTML = NAV_ITEMS.map((item) => `
      <button type="button" class="rail-link ${state.activeView === item.id ? 'is-active' : ''}" data-nav="${esc(item.id)}">
        ${icon(item.iconName)}
        <span>${esc(t(item.key))}</span>
      </button>
    `).join('');
  }

  if (mobileDock) {
    mobileDock.innerHTML = NAV_ITEMS.filter((i) => i.dock).map((item) => `
      <button type="button" class="dock-btn ${state.activeView === item.id ? 'is-active' : ''}" data-nav="${esc(item.id)}">
        ${icon(item.iconName)}
        <span>${esc(t(item.dockKey || item.key))}</span>
      </button>
    `).join('');
  }

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });
}

function closeAccountMenus() {
  const dd = document.getElementById('account-dropdown');
  const authBtn = document.getElementById('auth-btn');
  if (dd) dd.hidden = true;
  if (authBtn) authBtn.setAttribute('aria-expanded', 'false');

  const sheetRoot = document.getElementById('account-sheet-root');
  const mobBtn = document.getElementById('mobile-account-btn');
  if (sheetRoot) {
    sheetRoot.hidden = true;
    sheetRoot.innerHTML = '';
  }
  if (mobBtn) mobBtn.setAttribute('aria-expanded', 'false');
}

function openLoginModal() {
  closeAccountMenus();
  openAuthModal({
    onSuccess: (res) => {
      setState({
        user: res.user,
        role: res.user?.role || 'seafarer',
        activeSeafarerId: Number(res.seafarerId) || state.activeSeafarerId
      });
      renderShellChrome();
      renderActiveView();
    },
    onOpenRegister: () => navigate('register')
  });
}

async function handleLogout() {
  await api.logout().catch(() => {});
  setToken('');
  sessionStorage.setItem('avante_logged_out', '1');
  setState({ user: null, activeSeafarerId: null });
  closeAccountMenus();
  renderShellChrome();
  renderActiveView();
  showToast(t('loggedOutToast'), 'info');
}

async function handleSwitchRole() {
  const nextRole = state.role === 'recruiter' ? 'seafarer' : 'recruiter';
  sessionStorage.removeItem('avante_logged_out');
  await ensureSession(nextRole);
  const nextView = nextRole === 'seafarer' ? 'crewPortal' : 'dashboard';
  setState({ role: nextRole, activeView: nextView });
  closeAccountMenus();
  renderShellChrome();
  renderActiveView();
  showToast(
    lang() === 'es'
      ? `Cambiado a ${nextRole === 'seafarer' ? 'Portal Marino' : 'Modo Reclutador AVANTE'}`
      : `Switched to ${nextRole === 'seafarer' ? 'Seafarer Hub' : 'AVANTE Recruiter Mode'}`,
    'info'
  );
}

function toggleLanguage() {
  const next = state.lang === 'es' ? 'en' : 'es';
  setState({ lang: next });
  introCtrl?.syncIntroTexts();
  renderShellChrome();
  renderActiveView();
}

function toggleTheme() {
  const next = isLightTheme(state.theme) ? 'night' : 'daylight';
  setState({ theme: next });
  applyTheme(next);
}

function openDesktopAccountDropdown() {
  const dd = document.getElementById('account-dropdown');
  const authBtn = document.getElementById('auth-btn');
  if (!dd || !authBtn) return;

  const isOpen = !dd.hidden;
  if (isOpen) {
    closeAccountMenus();
    return;
  }

  const user = state.user;
  const es = lang() === 'es';
  dd.innerHTML = `
    <div class="account-menu-head">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div class="account-menu-name">${esc(user?.fullName || t('accountGuest'))}</div>
        <span class="badge ${user ? 'badge-info' : 'badge-muted'} mono">${esc(getRoleBadgeText(state.role))}</span>
      </div>
      <div class="account-menu-email mono">${esc(user?.email || t('accountGuestSub'))}</div>
    </div>
    <button type="button" class="account-menu-item" data-dd-action="register">
      ${icon('plus')}
      <span>${esc(t('accountCreate'))}</span>
    </button>
    <button type="button" class="account-menu-item" data-dd-action="login">
      ${icon('user')}
      <span>${esc(t('accountSwitch'))}</span>
    </button>
    <div class="account-menu-divider"></div>
    <button type="button" class="account-menu-item is-danger" data-dd-action="logout">
      ${LOGOUT_SVG}
      <span>${esc(t('accountLogout'))}</span>
    </button>
  `;

  dd.hidden = false;
  authBtn.setAttribute('aria-expanded', 'true');

  dd.querySelector('[data-dd-action="register"]')?.addEventListener('click', () => {
    closeAccountMenus();
    navigate('register');
  });
  dd.querySelector('[data-dd-action="login"]')?.addEventListener('click', openLoginModal);
  dd.querySelector('[data-dd-action="logout"]')?.addEventListener('click', handleLogout);
}

function openMobileAccountSheet() {
  const sheetRoot = document.getElementById('account-sheet-root');
  const mobBtn = document.getElementById('mobile-account-btn');
  if (!sheetRoot) return;

  const user = state.user;
  const es = lang() === 'es';
  const light = isLightTheme(state.theme);
  const nextRoleLabel = state.role === 'recruiter'
    ? (es ? 'Cambiar a Portal Marino' : 'Switch to Seafarer Hub')
    : (es ? 'Cambiar a Reclutador AVANTE' : 'Switch to AVANTE Recruiter');

  sheetRoot.innerHTML = `
    <div class="account-sheet" role="dialog" aria-modal="true" aria-label="${es ? 'Menú de cuenta' : 'Account menu'}">
      <div class="account-sheet-handle" aria-hidden="true"></div>

      <div class="account-sheet-profile">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <div class="rail-avatar mono">${user ? esc(getUserInitials(user.fullName)) : icon('user')}</div>
          <div style="min-width:0;">
            <div class="rail-user-name">${esc(user?.fullName || t('accountGuest'))}</div>
            <div class="mono" style="font-size:11px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(user?.email || t('accountGuestSub'))}</div>
          </div>
        </div>
        <span class="badge ${user ? 'badge-info' : 'badge-muted'} mono">${esc(getRoleBadgeText(state.role))}</span>
      </div>

      <button type="button" class="account-sheet-row" data-sheet-action="switch-role">
        <span class="account-sheet-row-left">${icon('castNet')}<span>${esc(nextRoleLabel)}</span></span>
        <span class="mono" style="font-size:11px;color:var(--text-muted);">↔</span>
      </button>

      <button type="button" class="account-sheet-row" data-sheet-action="lang">
        <span class="account-sheet-row-left">${icon('matrix')}<span>${esc(t('accountLanguage'))}</span></span>
        <span class="badge badge-neutral mono">${lang().toUpperCase()}</span>
      </button>

      <button type="button" class="account-sheet-row" data-sheet-action="theme">
        <span class="account-sheet-row-left">${light ? icon('moon') : icon('sun')}<span>${esc(t('accountTheme'))}</span></span>
        <span class="mono" style="font-size:11.5px;color:var(--text-secondary);">${light ? (es ? 'Claro' : 'Light') : (es ? 'Oscuro' : 'Dark')}</span>
      </button>

      <button type="button" class="account-sheet-row" data-sheet-action="intro">
        <span class="account-sheet-row-left">${icon('helm')}<span>${esc(t('accountReplayIntro'))}</span></span>
      </button>

      <button type="button" class="account-sheet-row" data-sheet-action="register">
        <span class="account-sheet-row-left">${icon('plus')}<span>${esc(es ? 'Crear cuenta / Registro' : 'Create account / Register')}</span></span>
      </button>

      <button type="button" class="account-sheet-row" data-sheet-action="login">
        <span class="account-sheet-row-left">${icon('user')}<span>${esc(user ? t('accountSwitch') : t('accountSignIn'))}</span></span>
      </button>

      ${user ? `
        <button type="button" class="account-sheet-row is-danger" data-sheet-action="logout">
          <span class="account-sheet-row-left">${LOGOUT_SVG}<span>${esc(t('accountLogout'))}</span></span>
        </button>
      ` : ''}
    </div>
  `;

  sheetRoot.hidden = false;
  mobBtn?.setAttribute('aria-expanded', 'true');

  sheetRoot.onclick = (e) => {
    if (e.target === sheetRoot) closeAccountMenus();
  };

  sheetRoot.querySelector('[data-sheet-action="switch-role"]')?.addEventListener('click', handleSwitchRole);
  sheetRoot.querySelector('[data-sheet-action="lang"]')?.addEventListener('click', () => {
    toggleLanguage();
    openMobileAccountSheet();
  });
  sheetRoot.querySelector('[data-sheet-action="theme"]')?.addEventListener('click', () => {
    toggleTheme();
    openMobileAccountSheet();
  });
  sheetRoot.querySelector('[data-sheet-action="intro"]')?.addEventListener('click', () => {
    closeAccountMenus();
    introCtrl?.show();
  });
  sheetRoot.querySelector('[data-sheet-action="register"]')?.addEventListener('click', () => {
    closeAccountMenus();
    navigate('register');
  });
  sheetRoot.querySelector('[data-sheet-action="login"]')?.addEventListener('click', openLoginModal);
  sheetRoot.querySelector('[data-sheet-action="logout"]')?.addEventListener('click', handleLogout);
}

function renderShellChrome() {
  const appShell = document.getElementById('app-shell');
  if (appShell) {
    appShell.classList.toggle('is-register-mode', state.activeView === 'register');
  }

  applyTheme(state.theme);
  renderNavigation();

  const langBtn = document.getElementById('lang-toggle-btn');
  if (langBtn) langBtn.textContent = lang().toUpperCase();

  const roleLabel = document.getElementById('role-switch-label');
  if (roleLabel) {
    roleLabel.textContent = state.role === 'seafarer' ? t('roleSeafarer') : t('roleRecruiter');
  }

  const replayBtn = document.getElementById('replay-intro-btn');
  if (replayBtn) {
    replayBtn.innerHTML = `${icon('helm')}<span class="hide-sm">Intro</span>`;
  }

  const authBtn = document.getElementById('auth-btn');
  if (authBtn) {
    const firstName = state.user?.fullName?.split(' ')[0];
    authBtn.innerHTML = `${icon('user')}<span>${esc(firstName || t('accountSignIn'))}</span>${state.user ? CHEVRON_SVG : ''}`;
  }

  const mobBtn = document.getElementById('mobile-account-btn');
  if (mobBtn) {
    const firstName = state.user?.fullName?.split(' ')[0] || (lang() === 'es' ? 'Cuenta' : 'Account');
    const avatarHtml = state.user
      ? `<span class="mobile-account-avatar mono">${esc(getUserInitials(state.user.fullName))}</span>`
      : `<span class="mobile-account-avatar">${icon('user')}</span>`;
    mobBtn.innerHTML = `${avatarHtml}<span class="mobile-account-label">${esc(firstName)}</span>${CHEVRON_SVG}`;
  }

  const userCard = document.getElementById('rail-user-card');
  if (userCard) {
    const name = state.user?.fullName || (lang() === 'es' ? 'Invitado AVANTE' : 'Guest Mode');
    const initials = state.user ? getUserInitials(name) : 'IN';
    userCard.innerHTML = `
      <div class="rail-avatar mono">${esc(initials)}</div>
      <div class="rail-user-meta">
        <div class="rail-user-name">${esc(name)}</div>
        <div class="rail-user-role mono">${esc(getRoleBadgeText(state.role))}</div>
      </div>
    `;
  }

  const portSel = document.getElementById('port-select');
  if (portSel) portSel.value = state.selectedPort;
  updatePortMeta(state.selectedPort);
}

function updatePortMeta(portId = state.selectedPort) {
  const port = VENEZUELA_PORTS.find((p) => p.id === portId) || VENEZUELA_PORTS[0];
  if (!port) return;
  const railMeta = document.getElementById('rail-footer-meta') || document.querySelector('.rail-footer-meta');
  if (railMeta) railMeta.textContent = `${port.label} · VEN`;
  const introPortFooter = document.getElementById('intro-port-footer');
  if (introPortFooter) introPortFooter.textContent = port.name.toUpperCase();
}

async function renderActiveView() {
  const root = document.getElementById('view-root');
  if (!root) return;

  root.classList.remove('is-view-entering');
  void root.offsetWidth;
  root.classList.add('is-view-entering');

  const ctx = {
    navigate,
    refreshShell: () => {
      renderShellChrome();
      renderActiveView();
    }
  };

  switch (state.activeView) {
    case 'register':
      await renderRegisterView(root, {
        ...ctx,
        onBack: () => navigate(previousView || 'dashboard')
      });
      break;
    case 'castNet':
      await renderCastNetView(root, ctx);
      break;
    case 'pipeline':
      await renderPipelineView(root, ctx);
      break;
    case 'fleet':
      await renderFleetView(root, ctx);
      break;
    case 'matrix':
      await renderMatrixView(root, ctx);
      break;
    case 'crewPortal':
      await renderCrewPortalView(root, ctx);
      break;
    case 'dashboard':
    default:
      await renderDashboardView(root, ctx);
      break;
  }
}

export function navigate(viewId) {
  if (viewId === 'register' && state.activeView && state.activeView !== 'register') {
    previousView = state.activeView;
  } else if (viewId !== 'register') {
    previousView = viewId;
  }
  closeAccountMenus();
  setState({ activeView: viewId });
  renderShellChrome();
  renderActiveView();
  document.getElementById('view-root')?.scrollTo?.(0, 0);
}

async function ensureSession(preferredRole = null) {
  try {
    const token = localStorage.getItem('avante_token');
    if (token && !preferredRole) {
      const me = await api.me();
      setState({
        user: me.user || me,
        role: (me.user || me)?.role || state.role,
        activeSeafarerId: Number(me.seafarerId) || state.activeSeafarerId
      });
      return;
    }
  } catch {
    setToken('');
  }

  if (!preferredRole && sessionStorage.getItem('avante_logged_out') === '1') {
    setState({ user: null });
    return;
  }

  try {
    const role = preferredRole || state.role || 'recruiter';
    const demo = await api.demoSession(role);
    setToken(demo.token);
    sessionStorage.removeItem('avante_logged_out');
    setState({
      user: demo.user,
      role: demo.user?.role || role,
      activeSeafarerId: Number(demo.seafarerId) || state.activeSeafarerId
    });
  } catch {
    // Allow public read fallback if backend not running yet
  }
}

function bindTopbarEvents() {
  document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
  document.getElementById('lang-toggle-btn')?.addEventListener('click', toggleLanguage);
  document.getElementById('intro-lang-btn')?.addEventListener('click', toggleLanguage);

  document.getElementById('port-select')?.addEventListener('change', (e) => {
    setState({ selectedPort: e.target.value });
    updatePortMeta(e.target.value);
  });

  document.getElementById('role-switch-btn')?.addEventListener('click', handleSwitchRole);

  document.getElementById('replay-intro-btn')?.addEventListener('click', () => {
    introCtrl?.show();
  });

  document.getElementById('auth-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!state.user) {
      openLoginModal();
      return;
    }
    openDesktopAccountDropdown();
  });

  document.getElementById('mobile-account-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openMobileAccountSheet();
  });

  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('account-menu-wrap');
    const dd = document.getElementById('account-dropdown');
    if (dd && !dd.hidden && wrap && !wrap.contains(e.target)) {
      closeAccountMenus();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAccountMenus();
  });

  window.addEventListener('avante:navigate', (e) => {
    if (e.detail) navigate(e.detail);
  });

  let lastWasMobile = window.innerWidth < 960;
  window.addEventListener('resize', () => {
    const isMobile = window.innerWidth < 960;
    if (isMobile !== lastWasMobile) {
      lastWasMobile = isMobile;
      closeAccountMenus();
      if (state.activeView === 'pipeline') {
        renderActiveView();
      }
    }
  });
}

async function boot() {
  applyTheme(state.theme);
  bindTopbarEvents();

  introCtrl = initIntroScene({
    onEnter: async ({ role, view }) => {
      const targetRole = role || state.role;
      const targetView = view || state.activeView;
      const alreadyRendered =
        targetRole === state.role &&
        targetView === state.activeView &&
        Boolean(state.user) &&
        Boolean(document.getElementById('view-root')?.children.length) &&
        !document.getElementById('view-root')?.querySelector('.skeleton-box');

      if (role && (!state.user || state.role !== role)) {
        sessionStorage.removeItem('avante_logged_out');
        await ensureSession(role);
      }
      const patch = {};
      if (role && role !== state.role) patch.role = role;
      if (view && view !== state.activeView) patch.activeView = view;
      if (Object.keys(patch).length) setState(patch);
      renderShellChrome();
      if (!alreadyRendered) {
        await renderActiveView();
      }
    }
  });

  await ensureSession();
  renderShellChrome();

  if (hasSeenIntro()) {
    introCtrl?.skipImmediately();
    await renderActiveView();
  } else {
    document.getElementById('app-shell').hidden = false;
    introCtrl?.show();
    await renderActiveView();
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
