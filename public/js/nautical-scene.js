import { t, lang } from './i18n.js';
import { createOceanRenderer } from './intro/oceanRenderer.js';

const INTRO_SEEN_KEY = 'avante_intro_seen';
const DRAG_THRESHOLD_PX = 36;
const INTRO_LOGO_SRC = './assets/media/avante-logo-intro.svg';

let parted = false;
let isDragging = false;
let startX = 0;
let startY = 0;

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
  const leftCurtain = stage?.querySelector('.wave-curtain-left');
  const rightCurtain = stage?.querySelector('.wave-curtain-right');
  const helmZone = document.getElementById('helm-interactive-zone');
  const brandLogo = stage?.querySelector('.intro-brand-logo');
  const hudBottom = stage?.querySelector('.intro-hud-bottom');
  const portFooter = document.getElementById('intro-port-footer');

  const sailBtn = document.getElementById('intro-sail-btn');
  const recruiterBtn = document.getElementById('intro-recruiter-btn');
  const seafarerBtn = document.getElementById('intro-seafarer-btn');
  const skipBtn = document.getElementById('intro-skip-btn');

  if (!stage || !shell) return null;

  // Upgrade to tight-viewBox high-contrast wordmark logo
  if (brandLogo) {
    brandLogo.src = INTRO_LOGO_SRC;
  }

  // Mount quiet editorial ship's-log ticker inside .intro-hud-bottom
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
      ocean = createOceanRenderer({ stage, leftCurtain, rightCurtain });
    }
    return ocean;
  }

  // Ship's-log navigation state (Río Orinoco channel)
  let logStep = 0;
  let logTimer = null;
  let latMin = 21.4;
  let lonMin = 43.2;

  function renderLogTicker() {
    if (!logTicker) return;
    const isEn = lang() === 'en';
    const headings = ['000', '001', '000', '359', '000', '001'];
    const speeds = ['12.4', '12.5', '12.4', '12.3', '12.5', '12.6', '12.4'];
    const hdg = headings[logStep % headings.length];
    const spd = speeds[logStep % speeds.length];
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
      if (document.hidden || stage.classList.contains('is-hidden') || parted) return;
      logStep += 1;
      // Subtle realistic underway advance northbound along Orinoco channel
      latMin = 21.4 + ((logStep % 14) * 0.1);
      lonMin = 43.2 + (Math.sin(logStep * 0.7) * 0.1);
      renderLogTicker();
    }, 1800);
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
    const cue = document.getElementById('helm-drag-cue');
    const regFooter = document.getElementById('intro-reg-footer');

    if (kicker) kicker.textContent = t('introKicker');
    if (title) wrapHeadlineWords(title, t('introTitleHtml'));
    if (sub) sub.textContent = t('introSubtitle');
    if (cue) cue.textContent = t('introDragCue');
    if (regFooter) regFooter.textContent = t('introRegFooter');

    if (sailBtn) {
      const span = sailBtn.querySelector('span');
      if (span) span.textContent = t('introRecruiterBtn');
      else sailBtn.textContent = t('introRecruiterBtn');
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

  function resetCurtainInlineTransforms() {
    if (leftCurtain) {
      leftCurtain.style.transition = '';
      leftCurtain.style.transform = '';
    }
    if (rightCurtain) {
      rightCurtain.style.transition = '';
      rightCurtain.style.transform = '';
    }
  }

  function setDragProgress(distPx) {
    const clamped = Math.max(0, Math.min(28, distPx * 0.45));
    const pct = Math.min(100, Math.round((distPx / DRAG_THRESHOLD_PX) * 100));
    if (leftCurtain) {
      leftCurtain.style.transition = 'none';
      leftCurtain.style.transform = `translateX(-${clamped}px)`;
    }
    if (rightCurtain) {
      rightCurtain.style.transition = 'none';
      rightCurtain.style.transform = `translateX(${clamped}px)`;
    }
    if (helmZone) helmZone.setAttribute('aria-valuenow', String(pct));
  }

  let hideTimer = null;
  let revealRaf = 0;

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

  function triggerPartOcean(targetRole = null, targetView = null) {
    if (parted) return;
    parted = true;
    isDragging = false;
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    stopLogTicker();

    resetCurtainInlineTransforms();
    if (helmZone) helmZone.setAttribute('aria-valuenow', '100');

    shell.hidden = false;
    stage.classList.add('is-parting');

    if (typeof onEnter === 'function') {
      onEnter({ role: targetRole, view: targetView });
    }

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      document.documentElement.classList.add('avante-skip-intro');
      stage.classList.add('is-hidden');
      ocean?.pause();
    }, 1280);
  }

  function onPointerDown(e) {
    if (parted) return;
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    helmZone?.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!isDragging || parted) return;
    const dx = Math.abs(e.clientX - startX);
    const dy = Math.abs(e.clientY - startY);
    const dist = Math.max(dx, dy);
    setDragProgress(dist);
    if (dist >= DRAG_THRESHOLD_PX) {
      triggerPartOcean(null, null);
    }
  }

  function onPointerUp(e) {
    if (!isDragging || parted) return;
    const dx = Math.abs(e.clientX - startX);
    const dy = Math.abs(e.clientY - startY);
    const dist = Math.max(dx, dy);
    isDragging = false;
    if (dist < 8) {
      triggerPartOcean(null, null);
    } else if (dist < DRAG_THRESHOLD_PX) {
      resetCurtainInlineTransforms();
      if (helmZone) helmZone.setAttribute('aria-valuenow', '0');
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      triggerPartOcean(null, null);
    }
  }

  function onWheel(e) {
    if (parted) return;
    if (Math.abs(e.deltaY) > 22 || Math.abs(e.deltaX) > 22) {
      triggerPartOcean(null, null);
    }
  }

  helmZone?.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  helmZone?.addEventListener('keydown', onKeyDown);
  stage.addEventListener('wheel', onWheel, { passive: true });

  sailBtn?.addEventListener('click', () => triggerPartOcean('recruiter', 'dashboard'));
  recruiterBtn?.addEventListener('click', () => triggerPartOcean('recruiter', 'dashboard'));
  seafarerBtn?.addEventListener('click', () => triggerPartOcean('seafarer', 'crewPortal'));
  skipBtn?.addEventListener('click', () => triggerPartOcean(null, null));

  const showIntroNow = () => {
    clearTimeout(hideTimer);
    parted = false;
    isDragging = false;
    document.documentElement.classList.remove('avante-skip-intro');
    if (leftCurtain) {
      leftCurtain.style.transition = 'none';
      leftCurtain.style.transform = '';
    }
    if (rightCurtain) {
      rightCurtain.style.transition = 'none';
      rightCurtain.style.transform = '';
    }
    if (helmZone) helmZone.setAttribute('aria-valuenow', '0');
    syncIntroTexts();
    stage.classList.remove('is-parting', 'is-hidden');
    void stage.offsetWidth;
    resetCurtainInlineTransforms();
    getOcean().restartEntrance();
    startLogTicker();
    playEntranceChoreography();
  };

  const skipImmediately = () => {
    clearTimeout(hideTimer);
    cancelAnimationFrame(revealRaf);
    parted = true;
    stopLogTicker();
    ocean?.pause();
    resetCurtainInlineTransforms();
    document.documentElement.classList.add('avante-skip-intro');
    stage.classList.add('is-hidden');
    shell.hidden = false;
  };

  return {
    show: showIntroNow,
    skipImmediately,
    syncIntroTexts
  };
}
