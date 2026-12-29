import { t, lang } from './i18n.js';
import { createOceanRenderer } from './intro/oceanRenderer.js';

const INTRO_SEEN_KEY = 'avante_intro_seen';
const INTRO_LOGO_SRC = './assets/media/avante-logo-intro.svg';
const AUTO_SAIL_DELAY_MS = 3400; // Smooth admiration window before automatic Full Ahead departure
const SAIL_TRANSITION_MS = 1480; // Forward surge + silky curtain glide into the workspace

let sailed = false;

export function hasSeenIntro() {
  return sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
}

function wrapHeadlineWords(titleEl, html) {
  if (!titleEl) return;
  const parser = document.createElement('div');
  parser.innerHTML = html || '';
  const frag = document.createDocumentFragment();
  let wordIndex = 0;

  const appendWords = (text, wrapTag) => {
    const tokens = text.split(/(\s+)/);
    for (const token of tokens) {
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        frag.appendChild(document.createTextNode(' '));
        continue;
      }
      const mask = document.createElement('span');
      mask.className = 'intro-word-mask';

      const inner = document.createElement('span');
      inner.className = 'intro-word';
      inner.style.setProperty('--word-i', String(wordIndex++));

      if (wrapTag) {
        const tagEl = document.createElement(wrapTag);
        tagEl.textContent = token;
        inner.appendChild(tagEl);
      } else {
        inner.textContent = token;
      }

      mask.appendChild(inner);
      frag.appendChild(mask);
    }
  };

  for (const node of Array.from(parser.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      appendWords(node.textContent || '', null);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = node.tagName.toLowerCase();
      appendWords(node.textContent || '', tag === 'em' ? 'em' : null);
    }
  }

  titleEl.textContent = '';
  titleEl.appendChild(frag);
}

export function initIntroScene({ onEnter }) {
  const stage = document.getElementById('intro-stage');
  const shell = document.getElementById('app-shell');
  const oceanLayer = document.getElementById('ocean-voyage-layer');
  const brandLogo = stage?.querySelector('.intro-brand-logo');
  const hudBottom = stage?.querySelector('.intro-hud-bottom');
  const portFooter = document.getElementById('intro-port-footer');
  const sailStatusEl = document.getElementById('intro-sail-status');
  const voyageFill = document.getElementById('intro-voyage-fill');
  const compassStrip = document.getElementById('intro-compass-strip');

  const recruiterBtn = document.getElementById('intro-recruiter-btn');
  const seafarerBtn = document.getElementById('intro-seafarer-btn');
  const skipBtn = document.getElementById('intro-skip-btn');
  const ctaRow = stage?.querySelector('.intro-cta-row');
  const topActions = stage?.querySelector('.intro-top-actions');

  if (!stage || !shell) return null;

  if (brandLogo) brandLogo.src = INTRO_LOGO_SRC;

  // Quiet editorial ship's-log ticker inside .intro-hud-bottom
  let logTicker = document.getElementById('intro-log-ticker');
  if (!logTicker && hudBottom) {
    logTicker = document.createElement('span');
    logTicker.id = 'intro-log-ticker';
    logTicker.className = 'intro-log-ticker';
    logTicker.setAttribute('aria-live', 'off');
    hudBottom.insertBefore(logTicker, hudBottom.firstChild);
    if (portFooter) portFooter.classList.add('intro-port-footer-sr');
  }

  let ocean = null;
  function getOcean() {
    if (!ocean) {
      ocean = createOceanRenderer({ stage, oceanLayer });
    }
    return ocean;
  }

  let logStep = 0;
  let logTimer = null;
  let latMin = 21.4;
  let lonMin = 43.2;

  function renderLogTicker(speedOverride = null) {
    if (!logTicker) return;
    const isEn = lang() === 'en';
    const headings = ['000', '001', '000', '359', '000'];
    const speeds = ['12.4', '12.6', '12.8', '13.1', '13.4'];
    const hdg = headings[logStep % headings.length];
    const spd = speedOverride || speeds[logStep % speeds.length];
    const latStr = `08°${latMin.toFixed(1)}'N`;
    const lonStr = `62°${lonMin.toFixed(1)}'W`;
    const hdgLabel = isEn ? 'HDG' : 'RUMBO';
    const sector = isEn ? 'ORINOCO RIVER' : 'RÍO ORINOCO';
    logTicker.textContent = `${latStr} ${lonStr} · ${hdgLabel} ${hdg}° · ${spd} KN · ${sector}`;
  }

  function startLogTicker() {
    renderLogTicker();
    if (logTimer) return;
    logTimer = window.setInterval(() => {
      if (document.hidden || stage.classList.contains('is-hidden') || sailed) return;
      logStep += 1;
      latMin = 21.4 + ((logStep % 14) * 0.1);
      lonMin = 43.2 + (Math.sin(logStep * 0.7) * 0.1);
      renderLogTicker();
    }, 900);
  }

  function stopLogTicker() {
    if (logTimer) {
      clearInterval(logTimer);
      logTimer = null;
    }
  }

  function syncIntroTexts() {
    const kicker = document.getElementById('intro-kicker');
    const title = document.getElementById('intro-title');
    const sub = document.getElementById('intro-subtitle');
    const regFooter = document.getElementById('intro-reg-footer');

    if (kicker) kicker.textContent = t('introKicker');
    if (title) wrapHeadlineWords(title, t('introTitleHtml'));
    if (sub) sub.textContent = t('introSubtitle');
    if (regFooter) regFooter.textContent = t('introRegFooter');

    if (sailStatusEl) {
      sailStatusEl.textContent = sailed ? t('introSailingNow') : t('introSailReady');
    }
    if (recruiterBtn) {
      const span = recruiterBtn.querySelector('span');
      if (span) span.textContent = t('introRecruiterBtn');
      else recruiterBtn.textContent = t('introRecruiterBtn');
    }
    if (seafarerBtn) {
      const span = seafarerBtn.querySelector('span');
      if (span) span.textContent = t('introSeafarerBtn');
      else seafarerBtn.textContent = t('introSeafarerBtn');
    }
    if (skipBtn) skipBtn.textContent = t('introSkip');
    renderLogTicker();
  }

  // Smooth rAF auto-voyage countdown + subtle compass drift
  let autoRaf = 0;
  let autoElapsedMs = 0;
  let autoLastMs = 0;
  let autoPaused = false;
  let hideTimer = null;
  let arrivalTimer = null;
  let revealRaf = 0;

  function stopAutoVoyage() {
    if (autoRaf) {
      cancelAnimationFrame(autoRaf);
      autoRaf = 0;
    }
  }

  function startAutoVoyage() {
    stopAutoVoyage();
    autoElapsedMs = 0;
    autoLastMs = performance.now();
    if (voyageFill) voyageFill.style.transform = 'scaleX(0)';

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const totalHold = reducedMotion ? 1600 : AUTO_SAIL_DELAY_MS;

    const tick = (nowMs) => {
      if (sailed || stage.classList.contains('is-hidden')) {
        autoRaf = 0;
        return;
      }
      // Track real wall-clock elapsed time (only cap extreme tab-sleep jumps > 1s)
      const dt = Math.min(1000, Math.max(0, nowMs - autoLastMs));
      autoLastMs = nowMs;

      if (!document.hidden && !autoPaused) {
        autoElapsedMs += dt;
      }

      const pct = Math.min(1, autoElapsedMs / totalHold);
      if (voyageFill) {
        voyageFill.style.transform = `scaleX(${pct.toFixed(4)})`;
      }
      if (compassStrip) {
        const settle = 1 - Math.pow(1 - Math.min(1, pct * 1.4), 3);
        const drift = (1 - settle) * -28 + Math.sin(nowMs * 0.0008) * 6;
        compassStrip.style.transform = `translateX(${drift.toFixed(1)}px)`;
      }

      if (pct >= 1) {
        triggerSailForward(null, null);
        return;
      }
      autoRaf = requestAnimationFrame(tick);
    };
    autoRaf = requestAnimationFrame(tick);
  }

  function playEntranceChoreography() {
    cancelAnimationFrame(revealRaf);
    stage.classList.remove('is-revealed');
    stage.classList.add('is-animating-in');
    void stage.offsetWidth;
    revealRaf = requestAnimationFrame(() => {
      revealRaf = requestAnimationFrame(() => {
        stage.classList.add('is-revealed');
      });
    });
  }

  function triggerSailForward(targetRole = null, targetView = null) {
    if (sailed) return;
    sailed = true;
    stopAutoVoyage();
    stopLogTicker();
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');

    if (voyageFill) voyageFill.style.transform = 'scaleX(1)';
    if (sailStatusEl) sailStatusEl.textContent = t('introSailingNow');
    renderLogTicker('19.8');

    shell.hidden = false;
    shell.classList.remove('is-arrived');
    shell.classList.add('is-arriving');

    // Accelerate living ocean + propel steel bow forward ("Zarpando / Full Ahead")
    ocean?.startSailAway(SAIL_TRANSITION_MS);
    stage.classList.add('is-sailing-ahead');

    if (typeof onEnter === 'function') {
      onEnter({ role: targetRole, view: targetView });
    }

    // Begin smooth workspace glide-in right as the ship surges forward out of the top frame
    clearTimeout(arrivalTimer);
    arrivalTimer = setTimeout(() => {
      shell.classList.add('is-arrived');
    }, 340);

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      document.documentElement.classList.add('avante-skip-intro');
      stage.classList.add('is-hidden');
      shell.classList.remove('is-arriving', 'is-arrived');
      ocean?.pause();
    }, SAIL_TRANSITION_MS + 60);
  }

  // Pause auto-departure softly only while hovering buttons so user never misses clicking Portal del Marino / ES-EN
  const pauseAuto = () => { autoPaused = true; };
  const resumeAuto = () => { autoPaused = false; autoLastMs = performance.now(); };
  ctaRow?.addEventListener('pointerenter', pauseAuto);
  ctaRow?.addEventListener('pointerleave', resumeAuto);
  topActions?.addEventListener('pointerenter', pauseAuto);
  topActions?.addEventListener('pointerleave', resumeAuto);

  // Instant forward sail on wheel scroll, swipe-up, or keyboard Enter/Space
  let touchStartY = 0;
  stage.addEventListener('touchstart', (e) => {
    touchStartY = e.touches?.[0]?.clientY || 0;
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (sailed) return;
    const dy = touchStartY - (e.touches?.[0]?.clientY || 0);
    if (dy > 34) triggerSailForward(null, null);
  }, { passive: true });

  stage.addEventListener('wheel', (e) => {
    if (!sailed && Math.abs(e.deltaY) > 20) {
      triggerSailForward(null, null);
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (sailed || stage.classList.contains('is-hidden')) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const active = document.activeElement;
      if (active && stage.contains(active) && active.tagName === 'BUTTON') return;
      e.preventDefault();
      triggerSailForward(null, null);
    }
  });

  recruiterBtn?.addEventListener('click', () => triggerSailForward('recruiter', 'dashboard'));
  seafarerBtn?.addEventListener('click', () => triggerSailForward('seafarer', 'crewPortal'));
  skipBtn?.addEventListener('click', () => triggerSailForward(null, null));

  const showIntroNow = () => {
    clearTimeout(hideTimer);
    clearTimeout(arrivalTimer);
    stopAutoVoyage();
    sailed = false;
    autoPaused = false;
    document.documentElement.classList.remove('avante-skip-intro');
    shell.classList.remove('is-arriving', 'is-arrived');
    syncIntroTexts();
    stage.classList.remove('is-sailing-ahead', 'is-hidden');
    void stage.offsetWidth;
    getOcean().restartEntrance();
    startLogTicker();
    playEntranceChoreography();
    startAutoVoyage();
  };

  const skipImmediately = () => {
    clearTimeout(hideTimer);
    clearTimeout(arrivalTimer);
    stopAutoVoyage();
    cancelAnimationFrame(revealRaf);
    sailed = true;
    stopLogTicker();
    ocean?.pause();
    document.documentElement.classList.add('avante-skip-intro');
    stage.classList.add('is-hidden');
    stage.classList.remove('is-sailing-ahead');
    shell.classList.remove('is-arriving', 'is-arrived');
    shell.hidden = false;
  };

  return {
    show: showIntroNow,
    skipImmediately,
    syncIntroTexts
  };
}
