// Pure Maritime Vessel Kinematics & State Machine for AVANTE Crew Intro
// Zero auto-timer: 100% controlled by user click, swipe-up pull, wheel, or keyboard.
// Models heavy merchant-vessel inertia: stern propeller cavitation surges FIRST,
// then the complete bulk carrier accelerates smoothly northward (000° N) off screen.

const DEPART_DURATION_SEC = 1.85;

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp(x), 3);
}

function easeInQuart(x) {
  const c = clamp(x);
  return c * c * c * c;
}

function easeInOutCubic(x) {
  const c = clamp(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function createVesselPhysics() {
  let phase = 'IDLE'; // 'IDLE' | 'PULLING' | 'DEPARTING' | 'ARRIVED'
  let simTime = 0;
  let oceanOffsetY = 0;

  let pullRatio = 0;       // elastic user swipe-up ratio [-0.12 .. 1.35]
  let springActive = false;

  let departElapsed = 0;
  let startAdvanceNorm = 0;
  let startWash = 0.22;

  function reset() {
    phase = 'IDLE';
    pullRatio = 0;
    springActive = false;
    departElapsed = 0;
    startAdvanceNorm = 0;
    startWash = 0.22;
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

  function triggerSail() {
    if (phase === 'DEPARTING' || phase === 'ARRIVED') return;
    // C1 continuity: keep current forward pull nudge & stern cavitation intensity
    startAdvanceNorm = Math.max(0, pullRatio) * 0.065;
    startWash = clamp(0.22 + Math.max(0, pullRatio) * 0.58, 0.22, 0.85);
    phase = 'DEPARTING';
    springActive = false;
    departElapsed = 0;
  }

  function step(dtSec) {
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
    let advanceNorm = 0;      // Fraction of stage height moved UPWARD (0 -> ~1.22)
    let propellerWash = 0.22; // 0..1 stern cavitation foam intensity
    let wakeIntensity = 0.34; // 0..1 Kelvin V-wake brightness
    let oceanSpeedMul = 1.0;  // 1.0x cruising -> 4.3x Full Ahead
    let scale = 1.0;
    let knots = 12.4;

    if (phase === 'IDLE' || phase === 'PULLING') {
      const posPull = Math.max(0, pullRatio);
      const negPull = Math.min(0, pullRatio);
      advanceNorm = posPull * 0.065 + negPull * 0.025;
      propellerWash = clamp(0.22 + posPull * 0.62, 0.16, 0.92);
      wakeIntensity = clamp(0.34 + posPull * 0.42, 0.28, 0.88);
      oceanSpeedMul = 1.0 + posPull * 1.15;
      scale = 1.0 + posPull * 0.022;
      knots = 12.4 + posPull * 3.8 + Math.sin(simTime * 0.7) * 0.1;
    } else if (phase === 'DEPARTING' || phase === 'ARRIVED') {
      departElapsed = Math.min(DEPART_DURATION_SEC, departElapsed + dt);
      sailT = clamp(departElapsed / DEPART_DURATION_SEC);

      // Propeller wash boils dramatically FIRST (0 -> 0.32s) while heavy hull builds headway!
      const washRamp = easeOutCubic(sailT / 0.28);
      propellerWash = startWash + (1.0 - startWash) * washRamp;
      wakeIntensity = clamp(0.38 + 0.62 * easeOutCubic(sailT / 0.45), 0, 1);

      // Merchant vessel heavy inertia: slow mighty breakaway (0..0.28) -> unstoppable Full Ahead glide upward!
      const heavyCurve = 0.45 * easeInQuart(sailT) + 0.55 * easeInOutCubic(Math.max(0, (sailT - 0.08) / 0.92));
      advanceNorm = startAdvanceNorm + (1.28 - startAdvanceNorm) * heavyCurve;

      // Water rushes rapidly aft underneath as ship accelerates
      oceanSpeedMul = 1.0 + 3.4 * easeInOutCubic(sailT);
      // Slight graceful perspective shrink as vessel sails out toward top horizon
      scale = 1.0 + 0.03 * Math.sin(Math.min(1, sailT * 2.2) * Math.PI) - 0.09 * easeInOutCubic(Math.max(0, (sailT - 0.35) / 0.65));
      knots = 12.6 + 9.4 * easeOutCubic(sailT);

      if (sailT >= 1) {
        phase = 'ARRIVED';
      }
    }

    // Monotonic integrated ocean travel (never jumps backward or stutters!)
    oceanOffsetY += dt * 0.092 * oceanSpeedMul;

    // Gentle living sea roll & heave (dampens smoothly as speed builds)
    const speedNorm = clamp((oceanSpeedMul - 1.0) / 3.4);
    const rollRad = 0.017 * Math.sin(simTime * 0.58 + 0.6) * (1.0 - 0.68 * speedNorm);
    const heavePx = 2.4 * Math.sin(simTime * 0.88) * (1.0 - 0.65 * speedNorm);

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
