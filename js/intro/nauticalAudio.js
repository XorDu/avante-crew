// Zero-Latency Maritime Departure Horn Audio Engine (iOS Safari + Android Chrome + Desktop)
// Plays authentic two-blast Kockum Sonics / Tyfon deep merchant horn ("PUUU... PUUU...")
// with pre-decoded Web Audio API buffer, silent touchstart unlock, graceful GainNode tail,
// HTMLAudio fallback, and persisted mute toggle.

const HORN_SRC = './assets/media/ship-horn.mp3';
const SOUND_PREF_KEY = 'avante_intro_sound';

export function createNauticalAudio() {
  let muted = false;
  try {
    muted = localStorage.getItem(SOUND_PREF_KEY) === 'off';
  } catch {
    muted = false;
  }

  let audioCtx = null;
  let rawBytes = null;
  let decodedBuffer = null;
  let decodingPromise = null;
  let activeSource = null;
  let activeGain = null;
  let fallbackEl = null;
  let unlocked = false;

  // Pre-fetch compact MP3 (~69 KB) eagerly so departure playback has zero network delay
  const fetchPromise = fetch(HORN_SRC)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((buf) => {
      rawBytes = buf;
      return buf;
    })
    .catch(() => null);

  function ensureContext() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx({ latencyHint: 'interactive' });
      audioCtx.onstatechange = () => {
        if (audioCtx && audioCtx.state === 'interrupted') {
          audioCtx.resume().catch(() => {});
        }
      };
    } catch {
      audioCtx = null;
    }
    return audioCtx;
  }

  function ensureDecoded() {
    if (decodedBuffer) return Promise.resolve(decodedBuffer);
    if (decodingPromise) return decodingPromise;
    const ctx = ensureContext();
    if (!ctx) return Promise.resolve(null);

    decodingPromise = fetchPromise
      .then((buf) => {
        if (!buf || !ctx) return null;
        // Slice copy because decodeAudioData detaches the ArrayBuffer in some WebKit builds
        const copy = buf.slice(0);
        return new Promise((resolve) => {
          try {
            const p = ctx.decodeAudioData(copy, (decoded) => resolve(decoded), () => resolve(null));
            if (p && typeof p.then === 'function') {
              p.then((decoded) => resolve(decoded)).catch(() => resolve(null));
            }
          } catch {
            resolve(null);
          }
        });
      })
      .then((decoded) => {
        decodedBuffer = decoded;
        return decoded;
      });
    return decodingPromise;
  }

  // Call synchronously inside pointerdown/touchstart/click to satisfy iOS Safari user activation
  function unlock() {
    const ctx = ensureContext();
    if (ctx) {
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        ctx.resume().catch(() => {});
      }
      if (!unlocked) {
        unlocked = true;
        try {
          const silent = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = silent;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // ignore
        }
      }
      ensureDecoded();
    }
  }

  function playHtmlFallback() {
    try {
      if (!fallbackEl) {
        fallbackEl = new Audio(HORN_SRC);
        fallbackEl.preload = 'auto';
      }
      fallbackEl.currentTime = 0;
      fallbackEl.volume = 0.78;
      fallbackEl.play().catch(() => {});
    } catch {
      // ignore autoplay block
    }
  }

  function stopSmooth(fadeSec = 0.42) {
    if (activeGain && audioCtx) {
      try {
        const now = audioCtx.currentTime;
        activeGain.gain.cancelScheduledValues(now);
        activeGain.gain.setValueAtTime(Math.max(0.0001, activeGain.gain.value), now);
        activeGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
        const srcToStop = activeSource;
        setTimeout(() => {
          try { srcToStop?.stop(); } catch {}
        }, Math.round(fadeSec * 1000) + 40);
      } catch {
        // ignore
      }
      activeSource = null;
      activeGain = null;
    }
    if (fallbackEl && !fallbackEl.paused) {
      try {
        fallbackEl.pause();
        fallbackEl.currentTime = 0;
      } catch {
        // ignore
      }
    }
  }

  function playDepartureHorn() {
    if (muted) return;
    unlock();
    stopSmooth(0.12);

    const ctx = ensureContext();
    if (!ctx) {
      playHtmlFallback();
      return;
    }

    const startWithBuffer = (buf) => {
      if (!buf || muted) {
        if (!muted) playHtmlFallback();
        return;
      }
      try {
        if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
          ctx.resume().catch(() => {});
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        const now = ctx.currentTime;
        // Full warm presence through both "PUUU... PUUU..." blasts, silky decay after panel opens
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.82, now + 0.04);
        gain.gain.setValueAtTime(0.82, now + 4.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(buf.duration, 5.75));

        src.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);

        activeSource = src;
        activeGain = gain;
        src.onended = () => {
          if (activeSource === src) {
            activeSource = null;
            activeGain = null;
          }
        };
      } catch {
        playHtmlFallback();
      }
    };

    if (decodedBuffer) {
      startWithBuffer(decodedBuffer);
    } else {
      ensureDecoded().then((buf) => {
        if (buf) startWithBuffer(buf);
        else playHtmlFallback();
      });
    }
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    try {
      localStorage.setItem(SOUND_PREF_KEY, muted ? 'off' : 'on');
    } catch {
      // ignore
    }
    if (muted) stopSmooth(0.25);
    else unlock();
    return muted;
  }

  return {
    unlock,
    playDepartureHorn,
    stopSmooth,
    isMuted,
    toggleMute
  };
}
