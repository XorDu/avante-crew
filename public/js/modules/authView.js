import { api, setToken } from '../api.js';
import { esc, icon } from '../config.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { lang } from '../i18n.js';
import { state } from '../state.js';

function eyeIcon(visible) {
  return visible
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

export function openAuthModal({ onSuccess, onOpenRegister } = {}) {
  const es = lang() === 'es';
  const isLight = state.theme === 'daylight' || state.theme === 'light';
  const logoSrc = isLight ? './assets/brand/avante-logo.svg' : './assets/brand/avante-logo-dark.svg';

  openModal({
    title: es ? 'Acceso Marítimo · AVANTE Crew' : 'Maritime Sign In · AVANTE Crew',
    bodyHtml: `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:14px;margin-bottom:12px;border-bottom:1px solid var(--border-hairline);">
        <img src="${logoSrc}" alt="AVANTE Bureau Shipping" style="height:28px;width:auto;" />
        <span class="mono" style="font-size:11px;color:var(--text-muted);">INEA · STCW-78/10</span>
      </div>

      <div class="filter-strip" id="auth-tabs">
        <button type="button" class="pill-tab is-active" data-tab="login">${es ? 'Iniciar Sesión' : 'Sign In'}</button>
        <button type="button" class="pill-tab" data-tab="demo">${es ? 'Acceso Demo' : 'Demo Access'}</button>
      </div>

      <div id="auth-error-banner" class="inline-alert-error" role="alert" hidden></div>

      <form id="auth-login-form" class="auth-pane">
        <div class="form-grid">
          <div class="field">
            <label>${es ? 'Correo Electrónico' : 'Email'}</label>
            <input class="input" type="email" name="email" required placeholder="reclutador@avantebureau.com" autocomplete="email" />
          </div>
          <div class="field">
            <label>${es ? 'Contraseña' : 'Password'}</label>
            <div class="pw-wrap">
              <input class="input" type="password" name="password" id="auth-login-password" required placeholder="••••••••" autocomplete="current-password" />
              <button type="button" class="pw-toggle-btn" id="auth-pw-toggle" aria-label="${es ? 'Mostrar u ocultar contraseña' : 'Toggle password visibility'}">${eyeIcon(false)}</button>
            </div>
          </div>
        </div>
        <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <button type="button" class="btn btn-ghost btn-sm" id="auth-goto-register-btn" style="color:var(--cerulean);padding-left:0;">
            ${es ? '¿Nuevo en AVANTE? Crear cuenta →' : 'New to AVANTE? Create account →'}
          </button>
          <button type="submit" class="btn btn-primary" id="auth-login-submit">${icon('check')} ${es ? 'Entrar al Sistema' : 'Sign In'}</button>
        </div>
      </form>

      <div id="auth-demo-pane" class="auth-pane" hidden>
        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;">
          ${es
            ? 'Cambia instantáneamente entre la consola de reclutamiento AVANTE y el Portal del Marino para demostraciones en vivo.'
            : 'Switch instantly between the AVANTE recruiter console and the Seafarer Hub for live evaluation.'}
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn btn-primary" data-demo-role="recruiter">${icon('castNet')} ${es ? 'Entrar como Reclutador AVANTE' : 'Enter as AVANTE Recruiter'}</button>
          <button type="button" class="btn btn-outline" data-demo-role="seafarer">${icon('crew')} ${es ? 'Entrar como Marino (Tripulante)' : 'Enter as Seafarer'}</button>
        </div>
        <div style="margin-top:16px;padding-top:12px;border-top:1px solid var(--border-hairline);">
          <button type="button" class="btn btn-ghost btn-sm" id="auth-demo-register-btn" style="color:var(--cerulean);padding-left:0;">
            ${es ? '¿Nuevo en AVANTE? Crear cuenta →' : 'New to AVANTE? Create account →'}
          </button>
        </div>
      </div>
    `,
    onMount: (body) => {
      const tabs = body.querySelectorAll('#auth-tabs .pill-tab');
      const loginForm = body.querySelector('#auth-login-form');
      const demoPane = body.querySelector('#auth-demo-pane');
      const errorBanner = body.querySelector('#auth-error-banner');
      const pwInput = body.querySelector('#auth-login-password');
      const pwToggle = body.querySelector('#auth-pw-toggle');

      function showError(msg) {
        if (!errorBanner) return;
        errorBanner.textContent = msg;
        errorBanner.hidden = false;
      }

      function clearError() {
        if (!errorBanner) return;
        errorBanner.textContent = '';
        errorBanner.hidden = true;
      }

      tabs.forEach((btn) => {
        btn.addEventListener('click', () => {
          clearError();
          tabs.forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          const tab = btn.dataset.tab;
          loginForm.hidden = tab !== 'login';
          demoPane.hidden = tab !== 'demo';
        });
      });

      pwToggle?.addEventListener('click', () => {
        if (!pwInput) return;
        const showing = pwInput.type === 'text';
        pwInput.type = showing ? 'password' : 'text';
        pwToggle.innerHTML = eyeIcon(!showing);
      });

      const openRegister = () => {
        closeModal();
        if (typeof onOpenRegister === 'function') {
          onOpenRegister();
        } else {
          window.dispatchEvent(new CustomEvent('avante:navigate', { detail: 'register' }));
        }
      };

      body.querySelector('#auth-goto-register-btn')?.addEventListener('click', openRegister);
      body.querySelector('#auth-demo-register-btn')?.addEventListener('click', openRegister);

      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearError();
        const fd = new FormData(loginForm);
        try {
          const res = await api.login(Object.fromEntries(fd.entries()));
          setToken(res.token);
          sessionStorage.removeItem('avante_logged_out');
          closeModal();
          showToast(es ? `Bienvenido, ${res.user?.fullName || 'Oficial'}` : `Welcome, ${res.user?.fullName || 'Officer'}`, 'success');
          onSuccess?.(res);
        } catch (err) {
          showError(err.message || (es ? 'Credenciales inválidas.' : 'Invalid credentials.'));
        }
      });

      demoPane.querySelectorAll('[data-demo-role]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          clearError();
          try {
            const role = btn.dataset.demoRole;
            const res = await api.demoSession(role);
            setToken(res.token);
            sessionStorage.removeItem('avante_logged_out');
            closeModal();
            showToast(es ? `Sesión demo activa (${role})` : `Demo session active (${role})`, 'success');
            onSuccess?.(res);
          } catch (err) {
            showError(err.message || (es ? 'Error al iniciar sesión demo.' : 'Demo sign-in failed.'));
          }
        });
      });
    }
  });
}
