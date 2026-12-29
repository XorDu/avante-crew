import { t, lang } from './i18n.js';
import { createOceanRenderer } from './intro/oceanRenderer.js';
import { createNauticalAudio } from './intro/nauticalAudio.js';

const INTRO_SEEN_KEY = 'avante_intro_seen';
const INTRO_LOGO_SRC = './assets/media/avante-logo-intro.svg';
const SAIL_TOTAL_MS = 3260;
const SHELL_REVEAL_MS = 2520;

const SOUND_ON_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3.5L11 16V4L6.5 8H3z"/><path d="M14.2 7.2a4 4 0 0 1 0 5.6"/><path d="M16.5 5a7 7 0 0 1 0 10"/></svg>`;
const SOUND_OFF_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3.5L11 16V4L6.5 8H3z"/><line x1="14" y1="7.5" x2="18" y2="12.5"/><line x1="18" y1="7.5" x2="14" y2="12.5"/></svg>`;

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
  const vesselRig = document.getElementById('intro-vessel-rig');
  const brandLogo = stage?.querySelector('.intro-brand-logo');
  const hudBottom = stage?.querySelector('.intro-hud-bottom');
  const portFooter = document.getElementById('intro-port-footer');
  const sailStatusEl = document.getElementById('intro-sail-status');
  const sailCueEl = document.getElementById('intro-sail-cue');
  const sailCueLabel = document.getElementById('intro-sail-cue-label');
  const compassStrip = document.getElementById('intro-compass-strip');

  const recruiterBtn = document.getElementById('intro-recruiter-btn');
  const seafarerBtn = document.getElementById('intro-seafarer-btn');
  const skipBtn = document.getElementById('intro-skip-btn');
  const soundBtn = document.getElementById('intro-sound-btn');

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

  const audio = createNauticalAudio();
  let lastKnotsDrawMs = 0;
  let latMin = 21.4;
  let lonMin = 43.2;
  let ocean = null;

  function renderSoundButton() {
    if (!soundBtn) return;
    const isMuted = audio.isMuted();
    const es = lang() === 'es';
    soundBtn.innerHTML = `${isMuted ? SOUND_OFF_SVG : SOUND_ON_SVG}<span class="sound-lbl">${isMuted ? 'OFF' : (es ? 'SONIDO' : 'SOUND')}</span>`;
    soundBtn.setAttribute('aria-pressed', String(!isMuted));
    soundBtn.title = isMuted
      ? (es ? 'Activar bocina naval' : 'Enable ship horn audio')
      : (es ? 'Silenciar bocina naval' : 'Mute ship horn audio');
  }

  function renderLogTicker(knotsVal = 12.4) {
    if (!logTicker) return;
    const isEn = lang() === 'en';
    const latStr = `08°${latMin.toFixed(1)}'N`;
    const lonStr = `62°${lonMin.toFixed(1)}'W`;
    const hdgLabel = isEn ? 'HDG' : 'RUMBO';
    const sector = isEn ? 'ORINOCO RIVER' : 'RÍO ORINOCO';
    logTicker.textContent = `${latStr} ${lonStr} · ${hdgLabel} 000° · ${knotsVal.toFixed(1)} KN · ${sector}`;
  }

  function onOceanTelemetry(phys) {
    const now = performance.now();
    if (now - lastKnotsDrawMs > 160) {
      lastKnotsDrawMs = now;
      latMin = 21.4 + ((phys.oceanOffsetY * 2.5) % 4.0);
      lonMin = 43.2 + Math.sin(phys.simTime * 0.4) * 0.08;
      renderLogTicker(phys.knots);
    }
    if (compassStrip && !sailed) {
      const drift = Math.sin(phys.simTime * 0.55) * 6 + phys.pullRatio * -8;
      compassStrip.style.transform = `translateX(${drift.toFixed(1)}px)`;
    }
  }

  function getOcean() {
    if (!ocean) {
      ocean = createOceanRenderer({
        stage,
        oceanLayer,
        vesselRig,
        onTelemetry: onOceanTelemetry
      });
    }
    return ocean;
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
    if (sailCueLabel) {
      sailCueLabel.textContent = t('introDragCue');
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
    renderSoundButton();
    renderLogTicker(12.4);
  }

  let hideTimer = null;
  let arrivalTimer = null;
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

  function setPullVisual(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    stage.style.setProperty('--pull-pct', clamped.toFixed(3));
    if (sailCueEl) {
      sailCueEl.classList.toggle('is-pulling', clamped > 0.04);
      sailCueEl.classList.toggle('is-armed', ratio >= 1.0);
    }
    if (sailCueLabel && !sailed) {
      sailCueLabel.textContent = ratio >= 1.0 ? t('introReleaseToSail') : t('introDragCue');
    }
    if (sailStatusEl && !sailed) {
      sailStatusEl.textContent = ratio >= 0.45 ? t('introSailingNow') : t('introSailReady');
    }
    // Subtle elastic lift of stage under finger
    if (!sailed) {
      const liftPx = Math.max(0, ratio) * 26;
      stage.style.transform = liftPx > 0.5 ? `translate3d(0, -${liftPx.toFixed(1)}px, 0)` : '';
    }
  }

  function triggerSailForward(targetRole = null, targetView = null, { playHorn = true } = {}) {
    if (sailed) return;
    sailed = true;
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');

    stage.style.transform = '';
    stage.style.setProperty('--pull-pct', '1');
    if (sailStatusEl) sailStatusEl.textContent = t('introSailingNow');

    // Authentic two-blast deep merchant ship departure horn ("PUUU... PUUU...")
    if (playHorn) {
      audio.playDepartureHorn();
    } else {
      audio.stopSmooth(0.35);
    }

    shell.hidden = false;
    shell.classList.remove('is-arrived');
    shell.classList.add('is-arriving');

    // Full merchant vessel powers stern cavitation & sails straight forward northward!
    getOcean().startSailAway();
    stage.classList.add('is-sailing-ahead');

    if (typeof onEnter === 'function') {
      onEnter({ role: targetRole, view: targetView });
    }

    clearTimeout(arrivalTimer);
    arrivalTimer = setTimeout(() => {
      shell.classList.add('is-arrived');
    }, SHELL_REVEAL_MS);

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      document.documentElement.classList.add('avante-skip-intro');
      stage.classList.add('is-hidden');
      shell.classList.remove('is-arriving', 'is-arrived');
      ocean?.pause();
    }, SAIL_TOTAL_MS + 80);
  }

  // ---------------------------------------------------------
  // UNIFIED TACTILE GESTURE ENGINE: CLICK / TAP / SWIPE-UP / WHEEL / KEYBOARD
  // Zero auto-countdown — 100% user-driven!
  // ---------------------------------------------------------
  let isDragging = false;
  let dragPointerId = null;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let armedVibrated = false;

  const isInteractiveTarget = (el) => Boolean(el?.closest?.('button, a, [data-no-drag]'));

  stage.addEventListener('pointerdown', (e) => {
    if (sailed || stage.classList.contains('is-hidden')) return;
    // Unlock iOS Safari / Android Chrome AudioContext synchronously on first touch
    audio.unlock();
    getOcean().addRipple(e.clientX, e.clientY, 1.0);

    if (isInteractiveTarget(e.target)) return;
    // Respect iOS Safari edge-swipe back gesture zone
    if (e.clientX < 20 || e.clientX > window.innerWidth - 20) return;

    isDragging = true;
    dragPointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    startTime = performance.now();
    armedVibrated = false;
    stage.setPointerCapture?.(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!isDragging || e.pointerId !== dragPointerId || sailed) return;
    const dy = startY - e.clientY; // positive = swiping UP
    const threshold = Math.min(108, Math.max(68, window.innerHeight * 0.13));

    let ratio = 0;
    if (dy >= 0) {
      ratio = dy <= threshold
        ? dy / threshold
        : 1.0 + Math.log(1 + (dy - threshold) * 0.04) * 0.35;
    } else {
      ratio = -Math.pow(-dy, 0.45) * 0.025;
    }

    if (ratio >= 1.0 && !armedVibrated) {
      armedVibrated = true;
      navigator.vibrate?.(12);
    }

    getOcean().setPull(ratio);
    setPullVisual(ratio);
  });

  function finishDrag(e, cancelled = false) {
    if (!isDragging || (dragPointerId != null && e.pointerId !== dragPointerId) || sailed) return;
    isDragging = false;
    dragPointerId = null;

    const dx = e.clientX - startX;
    const dy = startY - e.clientY;
    const dist = Math.hypot(dx, dy);
    const elapsed = Math.max(16, performance.now() - startTime);
    const velocity = dy / elapsed; // px/ms
    const threshold = Math.min(108, Math.max(68, window.innerHeight * 0.13));

    const isCleanTap = !cancelled && dist < 12 && elapsed < 320;
    const isSwipePass = !cancelled && (dy >= threshold || (dy > 38 && velocity > 0.42));

    if (isCleanTap || isSwipePass) {
      getOcean().releasePull(true);
      triggerSailForward(null, null, { playHorn: true });
    } else {
      getOcean().releasePull(false);
      setPullVisual(0);
    }
  }

  stage.addEventListener('pointerup', (e) => finishDrag(e, false));
  stage.addEventListener('pointercancel', (e) => finishDrag(e, true));

  // Mouse wheel / trackpad upward/downward gesture with clean accumulator
  let wheelAcc = 0;
  let wheelDecayTimer = null;
  stage.addEventListener('wheel', (e) => {
    if (sailed || stage.classList.contains('is-hidden')) return;
    audio.unlock();
    wheelAcc += Math.abs(e.deltaY);
    const ratio = Math.min(1, wheelAcc / 75);
    getOcean().setPull(ratio * 0.5);
    setPullVisual(ratio * 0.5);
    clearTimeout(wheelDecayTimer);
    if (wheelAcc >= 68) {
      wheelAcc = 0;
      triggerSailForward(null, null, { playHorn: true });
    } else {
      wheelDecayTimer = setTimeout(() => {
        wheelAcc = 0;
        if (!sailed) {
          getOcean().releasePull(false);
          setPullVisual(0);
        }
      }, 260);
    }
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (sailed || stage.classList.contains('is-hidden')) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') {
      const active = document.activeElement;
      if (active && stage.contains(active) && active.tagName === 'BUTTON') return;
      e.preventDefault();
      triggerSailForward(null, null, { playHorn: true });
    }
  });

  soundBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.toggleMute();
    renderSoundButton();
  });

  recruiterBtn?.addEventListener('click', () => triggerSailForward('recruiter', 'dashboard', { playHorn: true }));
  seafarerBtn?.addEventListener('click', () => triggerSailForward('seafarer', 'crewPortal', { playHorn: true }));
  sailCueEl?.addEventListener('click', () => triggerSailForward(null, null, { playHorn: true }));
  skipBtn?.addEventListener('click', () => triggerSailForward(null, null, { playHorn: false }));

  const showIntroNow = () => {
    clearTimeout(hideTimer);
    clearTimeout(arrivalTimer);
    sailed = false;
    isDragging = false;
    wheelAcc = 0;
    document.documentElement.classList.remove('avante-skip-intro');
    shell.classList.remove('is-arriving', 'is-arrived');
    stage.style.transform = '';
    setPullVisual(0);
    syncIntroTexts();
    stage.classList.remove('is-sailing-ahead', 'is-hidden');
    void stage.offsetWidth;
    getOcean().restartEntrance();
    playEntranceChoreography();
  };

  const skipImmediately = () => {
    clearTimeout(hideTimer);
    clearTimeout(arrivalTimer);
    cancelAnimationFrame(revealRaf);
    sailed = true;
    audio.stopSmooth(0.15);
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
