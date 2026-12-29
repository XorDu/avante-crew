// Pure Maritime Vessel Kinematics & State Machine for AVANTE Crew Intro
// Zero auto-timer: 100% controlled by user click, swipe-up pull, wheel, or keyboard.
// Uses REAL WALL-CLOCK timing (performance.now()) during DEPARTING so the colossal ship pass
// stays 100% lock-stepped with the ship horn audio & CSS horizon curtain on EVERY device FPS!

const DEPART_DURATION_SEC = 2.95;

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp(x), 3);
}

function easeInOutSine(x) {
  return -(Math.cos(Math.PI * clamp(x)) - 1) * 0.5;
}

function easeInOutCubic(x) {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeInQuad(x) {
  const c = clamp(x);
  return c * c;
}

export function createVesselPhysics() {
  let phase = 'IDLE'; // 'IDLE' | 'PULLING' | 'DEPARTING' | 'ARRIVED'
  let simTime = 0;
  let oceanOffsetY = 0;

  let pullRatio = 0;
  let springActive = false;

  let departStartMs = 0;
  let departElapsed = 0;
  let startAdvanceNorm = 0;
  let startWash = 0.36;

  function reset() {
    phase = 'IDLE';
    pullRatio = 0;
    springActive = false;
    departStartMs = 0;
    departElapsed = 0;
    startAdvanceNorm = 0;
    startWash = 0.36;
  }

  function setPull(ratio) {
    if (phase === 'DEPARTING' || phase === 'ARRIVED') return;
    phase = 'PULLING';
    springActive = false;
    pullRatio = Math.max(-0.14, Math.min(1.38, ratio));
  }

  function releasePull(shouldSail) {
    if (phase === 'DEPARTING' || phase === 'ARRIVED') return;
    if (shouldSail) {
      triggerSail();
    } else {
      phase = 'IDLE';
      springActive = true;
    }
  }

  function triggerSail(nowMs = performance.now()) {
    if (phase === 'DEPARTING' || phase === 'ARRIVED') return;
    startAdvanceNorm = Math.max(0, pullRatio) * 0.048;
    startWash = clamp(0.36 + Math.max(0, pullRatio) * 0.52, 0.36, 0.90);
    phase = 'DEPARTING';
    springActive = false;
    departStartMs = nowMs;
    departElapsed = 0;
  }

  function step(dtSec, nowMs = performance.now()) {
    const dt = Math.min(0.05, Math.max(0.001, dtSec));
    simTime += dt;

    if (springActive && phase === 'IDLE') {
      pullRatio *= Math.exp(-dt * 10.5);
      if (Math.abs(pullRatio) < 0.002) {
        pullRatio = 0;
        springActive = false;
      }
    }

    let sailT = 0;
    let advanceNorm = 0;      // 0 (monumental bow dead-center) -> 1.0 (full ship + stern cleared top!)
    let propellerWash = 0.36; // 0..1 stern cavitation foam intensity
    let wakeIntensity = 0.58; // 0..1 bow-breaking surf & Kelvin wake intensity
    let oceanSpeedMul = 1.0;  // 1.0x cruising -> 4.4x Full Ahead
    let scale = 1.0;
    let knots = 12.6;

    if (phase === 'IDLE' || phase === 'PULLING') {
      const posPull = Math.max(0, pullRatio);
      const negPull = Math.min(0, pullRatio);
      advanceNorm = posPull * 0.048 + negPull * 0.014;
      propellerWash = clamp(0.36 + posPull * 0.54, 0.24, 0.94);
      wakeIntensity = clamp(0.58 + posPull * 0.36, 0.44, 0.96);
      oceanSpeedMul = 1.0 + posPull * 1.15;
      scale = 1.0 + posPull * 0.016;
      knots = 12.6 + posPull * 3.8 + Math.sin(simTime * 0.65) * 0.1;
    } else if (phase === 'DEPARTING' || phase === 'ARRIVED') {
      // Wall-clock synchronized elapsed time: ZERO drift vs audio or CSS curtain on any framerate!
      departElapsed = departStartMs > 0
        ? clamp((nowMs - departStartMs) * 0.001, 0, DEPART_DURATION_SEC)
        : Math.min(DEPART_DURATION_SEC, departElapsed + dt);
      sailT = clamp(departElapsed / DEPART_DURATION_SEC);

      const washRamp = easeOutCubic(sailT / 0.24);
      propellerWash = startWash + (1.0 - startWash) * washRamp;
      wakeIntensity = clamp(0.60 + 0.40 * easeOutCubic(sailT / 0.30), 0, 1);

      // Weighty yet authoritative full-ship pass:
      // 0.00s: Massive bow dead-center
      // 0.95s: Forecastle & Cargo Hold #1/#2 surging upward
      // 1.55s: Cargo Holds #2/#3 & 2 giant deck cranes sweeping dead-center
      // 2.15s: Tiered white bridge, twin orange lifeboats & AVANTE crimson funnel dead-center!
      // 2.55s: Rounded stern & boiling white propeller cavitation wash sweeping upper-center!
      // 2.95s: Stern cleanly exits top edge as sea-mist lifts into dashboard!
      const heavyPass = 0.22 * easeInQuad(sailT) + 0.78 * easeInOutSine(sailT);
      advanceNorm = startAdvanceNorm + (1.0 - startAdvanceNorm) * heavyPass;

      oceanSpeedMul = 1.0 + 3.4 * easeInOutCubic(sailT);
      scale = 1.0 + 0.015 * Math.sin(sailT * Math.PI);
      knots = 12.8 + 9.8 * easeOutCubic(sailT);

      if (sailT >= 1) {
        phase = 'ARRIVED';
      }
    }

    oceanOffsetY += dt * 0.095 * oceanSpeedMul;

    const speedNorm = clamp((oceanSpeedMul - 1.0) / 3.4);
    const rollRad = 0.0092 * Math.sin(simTime * 0.48 + 0.6) * (1.0 - 0.72 * speedNorm);
    const heavePx = 2.1 * Math.sin(simTime * 0.78) * (1.0 - 0.66 * speedNorm);

    return {
      phase,
      simTime,
      oceanOffsetY,
      sailT,
      pullRatio,
      advanceNorm,
      propellerWash,
      wakeIntensity,
      oceanSpeedMul,
      scale,
      rollRad,
      heavePx,
      knots
    };
  }

  return {
    reset,
    setPull,
    releasePull,
    triggerSail,
    step,
    getPhase: () => phase
  };
}
