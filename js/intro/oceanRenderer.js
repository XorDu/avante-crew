// 3D Physical Water-Space Hydrodynamic Ocean & Monumental Full-Ship Wake Engine
// ZERO PNG wave stickers (eliminates bow-surf-collar.png & foam-spray-atlas.png):
//   - WebGL1: Single-texture (ocean-deep-tile.jpg) 100% water-space (waterPos) hydrodynamic shader
//     with physical bow water displacement, 3D Kelvin wave slope relief & trough shading,
//     exact vessel-full-top.png hull silhouette profile, emerald-turquoise subsurface aeration,
//     5-scale photorealistic lacy cellular whitewater foam (zero symmetry, zero upward drag),
//     hull-side boundary shear, violent twin-propeller stern cavitation & interactive ripples!
//   - Canvas2D Fallback: Living dual-phase swirling deep ocean tile + 8 procedurally baked
//     asymmetric lacy cellular sea-foam & emerald-turquoise aeration stamps (128x128)
//     anchored 100% in water-space so wake trails naturally behind the sailing hull!

import { createVesselPhysics } from './vesselPhysics.js';

const OCEAN_TILE_SRC = './assets/media/ocean-deep-tile.jpg';
const VESSEL_IMG_SRC = './assets/media/vessel-full-top.png';

const MAX_DPR = 1.5;
const RIPPLE_COUNT = 4;

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D uOcean;
uniform vec2 uStageRes;
uniform float uTime;
uniform float uOceanOffset;
uniform float uFlowTime;
uniform vec2 uBoatPos;
uniform vec2 uBoatSize;
uniform float uPropWash;
uniform float uWakePower;
uniform vec4 uRipples[4];

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.62 * vNoise(p);
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  v += 0.38 * vNoise(rot * p * 2.03 + vec2(17.1, 31.7));
  return v;
}

// Photorealistic 5-scale turbulent sea-foam & lacy cellular froth in water-space:
// Returns vec4(frothDensity, lacyWeb, microSpray, clumpRelief)
vec4 frothSample(vec2 p, vec2 warp) {
  vec2 q = p + warp * 0.16;
  float o1 = vNoise(q * 6.5);

  vec2 r2 = vec2(0.80 * q.x - 0.60 * q.y, 0.60 * q.x + 0.80 * q.y) * 14.5 + vec2(11.7, 23.3) + vec2((o1 - 0.5) * 1.4);
  float o2 = vNoise(r2);

  vec2 r3 = vec2(0.60 * q.x + 0.80 * q.y, -0.80 * q.x + 0.60 * q.y) * 31.0 + vec2(37.1, 5.9) + vec2(-(o2 - 0.5) * 1.6, (o2 - 0.5) * 1.6);
  float o3 = vNoise(r3);

  vec2 r4 = vec2(0.80 * p.x - 0.60 * p.y, 0.60 * p.x + 0.80 * p.y) * 66.0 + vec2(19.4, 41.2) + vec2((o2 - 0.5) * 1.8, -(o3 - 0.5) * 1.8);
  float o4 = vNoise(r4);

  float o5 = vNoise(p * 132.0 + vec2(7.3 + o3 * 2.1, 15.8 - o3 * 2.1));
  float o6 = vNoise(p * 224.0 + vec2(3.1 - o4 * 1.9, 19.7 + o4 * 1.9));

  // High-frequency lacy cellular bubble-webbing (dark Atlantic holes poking through frothy strands)
  float lace1 = 1.0 - abs(2.0 * o2 - 1.0);
  float lace2 = 1.0 - abs(2.0 * o3 - 1.0);
  float lace3 = 1.0 - abs(2.0 * o4 - 1.0);
  float pockets = smoothstep(0.34, 0.78, o2 * 0.48 + o3 * 0.52);
  float laceWeb = (lace1 * lace1 * 0.38 + lace2 * lace2 * 0.40 + lace3 * lace3 * 0.22) * (0.42 + 0.82 * o1) + o4 * 0.24 + o5 * 0.14;
  laceWeb = mix(laceWeb, laceWeb * (0.55 + 0.68 * pockets), 0.58);

  float froth = o1 * 0.23 + o2 * 0.23 + o3 * 0.22 + o4 * 0.18 + o5 * 0.09 + o6 * 0.05;
  float relief = o2 * 0.30 + o3 * 0.34 + o4 * 0.24 + o5 * 0.12;
  float spray = o4 * 0.34 + o5 * 0.40 + o6 * 0.26;
  return vec4(froth, laceWeb, spray, relief);
}

void main() {
  float aspect = uStageRes.x / max(uStageRes.y, 1.0);
  float tileScale = aspect < 0.85 ? 1.48 : 1.15;

  // 1. Isotropic world & 100% WATER-SPACE coordinates (anchored stationary to moving sea!)
  vec2 worldPos = vec2((vUv.x - 0.5) * aspect, vUv.y);
  vec2 waterPos = vec2(worldPos.x, worldPos.y - uOceanOffset / tileScale);

  // 2. Vessel-relative isotropic coordinates & exact hull silhouette (vessel-full-top.png 302x1213)
  vec2 rel = vec2((vUv.x - uBoatPos.x) * aspect, vUv.y - uBoatPos.y);
  float boatW = max(0.02, uBoatSize.x * aspect);
  float boatH = max(0.10, uBoatSize.y);
  float halfW = boatW * 0.422;
  float halfL = boatH * 0.492;

  // Beam-width normalized coordinates (identical wake proportions on desktop & mobile!)
  float xB = rel.x / boatW;
  float absXB = abs(xB);
  float sideSign = rel.x >= 0.0 ? 1.0 : -1.0;
  float smoothSide = clamp(xB / 0.14, -1.0, 1.0);

  float distFromBow = rel.y + halfL;
  float distBehindStern = rel.y - halfL;
  float sBow = distFromBow / boatW;
  float sStern = distBehindStern / boatW;

  float bowFrac = clamp(distFromBow / max(0.04, boatH * 0.272), 0.0, 1.0);
  float bowSmooth = bowFrac * bowFrac * (3.0 - 2.0 * bowFrac);
  float bowShape = pow(max(0.0001, mix(bowFrac, bowSmooth, 0.35)), 0.74) * step(0.0001, bowFrac);
  float sternFrac = clamp((halfL - rel.y) / max(0.04, boatH * 0.135), 0.0, 1.0);
  float sternShape = mix(0.41, 1.0, pow(max(0.0001, sternFrac), 0.55) * step(0.0001, sternFrac));
  float hullEdgeB = 0.422 * bowShape * sternShape;
  float dOut = absXB - hullEdgeB;

  // 3. Interactive cursor/touch water ripples
  vec2 rippleDisp = vec2(0.0);
  float rippleGlint = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.001) {
      float age = max(0.0, uTime - rp.z);
      if (age < 2.2) {
        vec2 d = vUv - rp.xy;
        d.x *= aspect;
        float dist = length(d);
        float radius = age * 0.24;
        float ring = exp(-pow((dist - radius) * 14.0, 2.0));
        float wave = sin(dist * 64.0 - age * 11.0);
        float decay = exp(-age * 1.85) * exp(-dist * 3.8) * rp.w;
        vec2 dir = dist > 0.0005 ? (d / dist) : vec2(0.0);
        rippleDisp += dir * (wave * ring * decay * 0.014);
        rippleGlint += wave * ring * decay * 0.11;
      }
    }
  }

  // =========================================================================
  // A. LIVING DEEP OCEAN + HYDRODYNAMIC BOW DISPLACEMENT + 3D SWELL RELIEF
  // =========================================================================
  float sw1 = fbm2(vec2(waterPos.x * 4.8 + 0.14 * sin(uFlowTime * 0.22), waterPos.y * 5.4 - uFlowTime * 0.16));
  float sw2 = fbm2(vec2(waterPos.x * 9.2 + 4.3, waterPos.y * 10.0 - uFlowTime * 0.24 + 2.7));
  vec2 eddy = vec2(sw1 - 0.5, sw2 - 0.5);

  // Physical hydrodynamic bow displacement & stern suction
  float bowPushEnv = smoothstep(-0.20, 0.18, sBow) * (1.0 - smoothstep(0.95, 2.0, sBow)) * exp(-max(0.0, dOut) * 2.4);
  float sternPullEnv = smoothstep(-0.08, 0.22, sStern) * exp(-max(0.0, sStern) * 0.65) * exp(-absXB * 2.0);
  vec2 hydroDisp = vec2(
    -smoothSide * bowPushEnv * 0.072 + smoothSide * sternPullEnv * 0.024,
    -bowPushEnv * 0.032
  );

  vec2 seaBaseUv = vec2(worldPos.x, worldPos.y) * tileScale - vec2(0.0, uOceanOffset) + hydroDisp * tileScale + rippleDisp * 1.25;
  vec2 seaFlow = eddy * 0.050 + vec2(smoothSide * bowPushEnv * 0.042, 0.032);
  float seaJit = sw1 * 0.35;
  float sp0 = fract(uFlowTime * 0.34 + seaJit);
  float sp1 = fract(sp0 + 0.5);
  float sBlend = abs(sp0 * 2.0 - 1.0);

  vec3 o0 = texture2D(uOcean, seaBaseUv - seaFlow * (sp0 - 0.5)).rgb;
  vec3 o1 = texture2D(uOcean, seaBaseUv - seaFlow * (sp1 - 0.5)).rgb;
  vec3 oceanCol = mix(o0, o1, sBlend);
  float oceanLuma = dot(oceanCol, vec3(0.299, 0.587, 0.114));

  // Ambient 3D ocean swell slope lighting & fine wind chop (100% asymmetric!)
  float swellH0 = fbm2(vec2(waterPos.x * 7.5 + eddy.x * 0.45, waterPos.y * 8.8 + eddy.y * 0.45 - uFlowTime * 0.20));
  float swellH1 = fbm2(vec2(waterPos.x * 7.5 + 0.13 + eddy.x * 0.45, waterPos.y * 8.8 - 0.11 + eddy.y * 0.45 - uFlowTime * 0.20));
  float ambientSlope = (swellH1 - swellH0) * 2.4;
  float fineChop = vNoise(vec2(waterPos.x * 26.0 + eddy.x * 1.1, waterPos.y * 28.0 - uFlowTime * 0.85));
  oceanCol *= (0.92 + (swellH0 - 0.48) * 0.28);
  oceanCol += vec3(0.24, 0.34, 0.40) * (ambientSlope * 0.22 + (fineChop - 0.5) * 0.08 + rippleGlint);

  // Soft directional hull shadow cast toward port-aft
  vec2 shRel = rel + vec2(halfW * 0.22, -halfW * 0.10);
  float shDistBow = shRel.y + halfL;
  float shBowFrac = clamp(shDistBow / max(0.04, boatH * 0.272), 0.0, 1.0);
  float shEdge = halfW * pow(max(0.0001, shBowFrac), 0.72) * step(0.0001, shBowFrac);
  float shSternFrac = clamp((halfL - shRel.y) / max(0.04, boatH * 0.135), 0.0, 1.0);
  shEdge *= mix(0.41, 1.0, pow(max(0.0001, shSternFrac), 0.55) * step(0.0001, shSternFrac));
  float shadowMask = (1.0 - smoothstep(0.84, 1.24, abs(shRel.x) / max(0.01, shEdge)))
                   * smoothstep(-0.02, 0.05, shDistBow)
                   * (1.0 - smoothstep(halfL * 0.96, halfL * 1.05, shRel.y));
  oceanCol *= (1.0 - shadowMask * 0.46);

  // =========================================================================
  // B. 3D KELVIN WAVE RELIEF + 4 HYDRODYNAMIC ENERGY ZONES + LACY CELLULAR FOAM
  //    (Branch cleanly so open ocean outside wake bounds skips heavy foam math!)
  // =========================================================================
  float mobileTight = aspect < 0.85 ? 0.74 : 1.0;
  float sPos = max(0.0, sBow);
  float wakeReachB = (0.98 + 0.44 * pow(max(0.0001, sPos), 0.72)) * mobileTight;
  bool inWake = (sBow > -0.28) && (absXB < wakeReachB || (sStern > -0.15 && absXB < (0.85 + max(0.0, sStern) * 0.30) * mobileTight));

  if (inWake) {
    float invBeam = 1.0 / max(0.24, boatW);
    vec2 wp = waterPos * invBeam;

    // Asymmetric multi-scale water-space warp (NEVER abs(x)!)
    float warpX = fbm2(wp * 2.2 + vec2(1.3, -0.7)) - 0.5;
    float warpY = fbm2(wp * 2.2 + vec2(7.9, 4.2)) - 0.5;
    vec2 warp = vec2(warpX, warpY);
    float fineWarp = vNoise(wp * 5.8 + warp * 1.4) - 0.5;

    // Local bounded dual-phase boiling & outward curl ON TOP OF waterPos
    float bowZone = smoothstep(-0.14, 0.10, sBow) * (1.0 - smoothstep(1.15, 2.20, sBow));
    float sternZone = smoothstep(-0.06, 0.12, sStern);
    float localOut = smoothSide * (0.20 * bowZone + 0.08 * (1.0 - bowZone) + 0.10 * sternZone * sin(sStern * 5.0 + warpY * 6.0));
    vec2 localFlow = vec2(
      localOut * (0.78 + 0.40 * uWakePower) + warpX * 0.22,
      0.05 + warpY * 0.20 + sternZone * 0.14 * (0.5 + uPropWash)
    );

    float fJit = (warpX + 0.5) * 0.36 + (fineWarp + 0.5) * 0.24;
    float fp0 = fract(uFlowTime * 0.46 + fJit);
    float fp1 = fract(fp0 + 0.5);
    float fBlend = abs(fp0 * 2.0 - 1.0);

    // Uniform water-space coordinates (ZERO spatially-varying scale pinch!)
    vec2 foamCoord = vec2(wp.x * 1.08, wp.y * 0.94) + rippleDisp * 1.4;
    vec4 fs0 = frothSample(foamCoord - localFlow * (fp0 - 0.5), warp);
    vec4 fs1 = frothSample(foamCoord - localFlow * (fp1 - 0.5), warp);
    vec4 fs = mix(fs0, fs1, fBlend);
    float froth = fs.x;
    float laceWeb = fs.y;
    float microSpray = fs.z;
    float frothRelief = fs.w;

    float photoBreak = (oceanLuma - 0.17) * 0.60;
    float litSample = vNoise(vec2((foamCoord.x + 0.018) * 14.5 + 11.7, (foamCoord.y - 0.018) * 14.5 + 23.3));
    float foamBumpLit = clamp(0.50 + (frothRelief - litSample) * 2.1 + (microSpray - 0.5) * 0.48, 0.0, 1.0);

    // --- 3D KELVIN WAVE ELEVATION & BREAKING CREST GEOMETRY ---
    float edgeWarp = (warpX * 0.11 + fineWarp * 0.075) * (0.75 + 0.42 * min(sPos, 2.2)) * mobileTight;
    float kelvinCenterB = hullEdgeB + (0.12 + 0.25 * pow(max(0.0001, sPos), 0.73)) * mobileTight + edgeWarp;
    float dFromCrest = absXB - kelvinCenterB;

    float crestW = (0.082 + 0.062 * pow(max(0.0001, sPos), 0.56) + 0.022 * uWakePower) * mobileTight;
    float primaryRoller = exp(-pow(dFromCrest / max(0.01, crestW), 2.0))
                        * smoothstep(-0.04, 0.14, sBow)
                        * exp(-sPos * (0.56 - 0.14 * uWakePower));

    // Diverging echelon Kelvin wavelets (2-3 feathered angled crests behind bow!)
    float echelonPhase = (absXB - hullEdgeB) * (15.5 / mobileTight) - sPos * 5.6 + warpX * 4.2 + fineWarp * 2.4;
    float echelonMask = smoothstep(0.35, 1.10, sBow)
                      * smoothstep(0.05, 0.18, dOut)
                      * exp(-max(0.0, absXB - kelvinCenterB - 0.04 * mobileTight) * (4.8 / mobileTight))
                      * exp(-sPos * 0.48);
    float echelonWave = sin(echelonPhase) * echelonMask;
    float echelonSlope = cos(echelonPhase) * echelonMask;

    // 3D Wave Slope Lighting & Trough Shadowing BEFORE foam!
    float rollerSlope = (-2.0 * dFromCrest / max(0.0004, crestW * crestW)) * primaryRoller * sideSign;
    float outerTrough = exp(-pow((dFromCrest - crestW * 1.18) / max(0.01, crestW * 0.70), 2.0))
                      * smoothstep(-0.02, 0.20, sBow) * exp(-sPos * 0.48);
    float innerTrough = exp(-pow((dFromCrest + crestW * 0.90) / max(0.01, crestW * 0.62), 2.0))
                      * smoothstep(0.45, 1.15, sBow) * exp(-sPos * 0.40) * smoothstep(0.04, 0.14, dOut);

    oceanCol *= (1.0 - outerTrough * 0.38 - innerTrough * 0.28);
    float lightWave = clamp((rollerSlope * 0.11 * (0.45 + 0.55 * sideSign) + echelonSlope * 0.26) * (0.55 + 0.55 * froth), -0.24, 0.48);
    oceanCol += vec3(0.26, 0.44, 0.54) * max(0.0, lightWave);
    oceanCol *= (1.0 + min(0.0, lightWave) * 0.60);

    // =========================================================================
    // C. 4 HYDRODYNAMIC ENERGY ZONES
    // =========================================================================
    float bowFlareEnv = smoothstep(-0.04, 0.08, sBow) * (1.0 - smoothstep(0.82, 1.38, sBow));
    float bowProg11 = clamp(sPos / 1.1, 0.0, 1.0);
    float bowProg112 = clamp(sPos / 1.12, 0.0, 1.0);
    float bowProg118 = clamp(sPos / 1.18, 0.0, 1.0);

    // Zone 1A: Translucent Emerald-Turquoise sheer water wall hugging crimson bow
    float tealBandW = (0.125 + 0.072 * pow(max(0.0001, bowProg11), 0.72)) * mobileTight;
    float bowTealCollar = exp(-pow(max(0.0, dOut - 0.01) / max(0.01, tealBandW), 2.0))
                        * bowFlareEnv * smoothstep(-0.03, 0.01, dOut);

    // Zone 1B: Bow stem splash + curling whitewater breaker roller
    float stemDist = length(vec2((xB / mobileTight) * 1.449, (sBow - 0.02) * 1.35));
    float stemBurst = exp(-pow(stemDist / max(0.02, 0.135 + 0.035 * uWakePower + warpX * 0.04), 2.0));

    float rollerCenter = (0.088 + 0.148 * pow(max(0.0001, bowProg112), 0.80)) * mobileTight
                       + (warpX * 0.058 + fineWarp * 0.045) * mobileTight;
    float rollerWidth = (0.068 + 0.058 * pow(max(0.0001, bowProg112), 0.68) + 0.022 * uWakePower) * mobileTight;
    float innerTealWindow = smoothstep(0.020 * mobileTight, 0.095 * mobileTight, dOut);
    float bowBreakerRoller = exp(-pow((dOut - rollerCenter) / max(0.01, rollerWidth), 2.0))
                           * bowFlareEnv * mix(1.0, 0.50 + 0.50 * innerTealWindow, smoothstep(0.10, 0.36, sBow));

    // Zone 1C: Scalloped billowing lacy outer apron
    float lobeMod = vNoise(wp * 3.8 + warp * 1.25);
    float apronReach = (0.16 + 0.30 * pow(max(0.0001, bowProg118), 0.68)) * mobileTight
                     + (lobeMod - 0.42) * 0.26 * mobileTight + fineWarp * 0.08 * mobileTight;
    float bowOuterApron = smoothstep(apronReach + 0.17 * mobileTight, apronReach - 0.09 * mobileTight, dOut)
                        * smoothstep(0.04 * mobileTight, 0.14 * mobileTight, dOut)
                        * smoothstep(0.01, 0.15, sBow) * (1.0 - smoothstep(0.92, 1.55, sBow));

    // Zone 2: Diverging Kelvin wavelets & trailing parabolic foam crests
    float kelvinCrestFoam = primaryRoller * (0.44 + 0.54 * smoothstep(0.36, 0.74, froth)) * (0.64 + 0.42 * uWakePower);
    float echelonCrestFoam = smoothstep(0.30, 0.92, echelonWave) * echelonMask * (0.44 + 0.42 * uWakePower);

    // Zone 3: Tight hull-side boundary shear along parallel cargo holds
    float hullSpan = smoothstep(0.72, 1.18, sBow) * (1.0 - smoothstep(3.84, 4.02, sBow));
    float rubW = (0.068 + 0.032 * uWakePower + (warpX + fineWarp) * 0.040) * mobileTight;
    float hullRubCore = exp(-pow(max(0.0, dOut) / max(0.025, rubW), 2.0))
                      * hullSpan * smoothstep(-0.02, 0.01, dOut);
    float hullRubLace = exp(-pow(max(0.0, dOut) / max(0.05, rubW * 2.15), 2.0))
                      * hullSpan * smoothstep(-0.01, 0.03, dOut);
    float hullTeal = exp(-pow(max(0.0, dOut) / max(0.02, (0.14 + 0.04 * uWakePower) * mobileTight), 2.0)) * hullSpan;

    // Zone 4: Violent twin-propeller stern cavitation boil
    float sternStart = smoothstep(-0.08, 0.05, sStern);
    float sSternPos = max(0.0, sStern);
    float washHalfW = (0.24 + 0.13 * uPropWash + sSternPos * (0.11 + 0.06 * uPropWash)) * mobileTight;
    float swirlWarp = (warpX * (0.09 + sSternPos * 0.11) + fineWarp * 0.06) * mobileTight;
    float jetL = exp(-pow((xB + 0.12 * mobileTight + swirlWarp * 0.7) / max(0.07, washHalfW * 0.65), 2.0));
    float jetR = exp(-pow((xB - 0.12 * mobileTight + swirlWarp * 0.7) / max(0.07, washHalfW * 0.65), 2.0));
    float centerJet = exp(-pow((xB + swirlWarp) / max(0.08, washHalfW), 2.0));
    float sternDecay = exp(-sSternPos * (0.58 - 0.24 * uPropWash));
    float sternEnv = clamp(centerJet * 0.68 + (jetL + jetR) * 0.44, 0.0, 1.15) * sternStart * sternDecay;
    float propBoilCore = exp(-pow((xB + swirlWarp * 0.45) / max(0.03, (0.20 + 0.08 * uPropWash) * mobileTight), 2.0))
                       * exp(-sSternPos * (1.55 - 0.55 * uPropWash)) * sternStart;

    // =========================================================================
    // D. EMERALD-TURQUOISE SUBSURFACE AERATION (UNDER THE WHITEWATER!)
    // =========================================================================
    float tealEnergy = clamp(
      bowTealCollar * (1.05 + 0.18 * uWakePower) +
      bowBreakerRoller * 0.72 +
      bowOuterApron * 0.36 +
      primaryRoller * 0.52 +
      hullTeal * (0.68 + 0.28 * uWakePower) +
      sternEnv * (0.88 + 0.45 * uPropWash),
      0.0, 1.0
    );
    float tealTex = 0.64 + 0.62 * froth + photoBreak * 0.4;
    float tealMask = clamp(tealEnergy * tealTex * 0.82, 0.0, 0.82);
    float tGrad = clamp(tealEnergy * 0.85 + (froth - 0.35) * 0.65, 0.0, 1.0);
    vec3 tealCol = mix(vec3(0.06, 0.24, 0.33), vec3(0.13, 0.41, 0.50), smoothstep(0.0, 0.60, tGrad));
    tealCol = mix(tealCol, vec3(0.23, 0.55, 0.63), smoothstep(0.55, 1.0, tGrad));
    oceanCol = mix(oceanCol, tealCol, tealMask);

    // =========================================================================
    // E. CRISP PHOTOREALISTIC FROTHY WHITEWATER & CELLULAR LACY FOAM
    // =========================================================================
    float coreEnergy = clamp(
      stemBurst * (0.88 + 0.16 * uWakePower) +
      bowBreakerRoller * (0.86 + 0.20 * uWakePower) +
      hullRubCore * (0.58 + 0.28 * uWakePower) +
      propBoilCore * (0.72 + 0.30 * uPropWash),
      0.0, 1.05
    );
    float laceEnergy = clamp(
      bowOuterApron * (0.78 + 0.22 * uWakePower) +
      kelvinCrestFoam * 0.92 +
      echelonCrestFoam * 0.76 +
      hullRubLace * (0.54 + 0.28 * uWakePower) +
      sternEnv * (0.72 + 0.34 * uPropWash),
      0.0, 1.05
    );

    float porous = 0.66 + 0.34 * smoothstep(0.20, 0.82, microSpray);
    float foamField = froth * 0.48 + laceWeb * 0.32 + microSpray * 0.28 + photoBreak * 0.18;
    float coreThresh = 0.86 - clamp(coreEnergy, 0.0, 1.0) * 0.56;
    float denseFoam = smoothstep(coreThresh - 0.19, coreThresh + 0.20, foamField)
                    * smoothstep(0.06, 0.34, coreEnergy) * porous;

    float laceField = laceWeb * 0.56 + froth * 0.28 + microSpray * 0.28 + photoBreak * 0.20;
    float laceThresh = 0.90 - clamp(laceEnergy, 0.0, 1.0) * 0.56;
    float webFoam = smoothstep(laceThresh - 0.16, laceThresh + 0.18, laceField)
                  * smoothstep(0.06, 0.30, laceEnergy) * porous;

    float envMax = max(coreEnergy, laceEnergy);
    float sprayMask = smoothstep(0.56, 0.84, microSpray * (0.50 + 0.76 * froth))
                    * smoothstep(0.06, 0.38, envMax) * 0.74;

    float foamAlpha = clamp(max(denseFoam * 0.94, max(webFoam * 0.88, sprayMask)), 0.0, 0.95);

    // 3D Frothy Foam Volume Shading (cool slate-teal crevices & sunlit bright white peaks)
    float foamDepth = clamp(denseFoam * 0.72 + webFoam * 0.42, 0.0, 1.0);
    vec3 foamRgb = mix(vec3(0.34, 0.56, 0.66), vec3(0.74, 0.85, 0.90), smoothstep(0.08, 0.52, foamDepth * 0.65 + foamBumpLit * 0.45));
    float crestPeak = clamp(foamDepth * 0.55 + foamBumpLit * 0.52 + (microSpray - 0.45) * 0.25, 0.0, 1.0);
    foamRgb = mix(foamRgb, vec3(0.96, 0.98, 1.00), smoothstep(0.48, 0.86, crestPeak));

    oceanCol = mix(oceanCol, foamRgb, foamAlpha);
  }

  gl_FragColor = vec4(clamp(oceanCol, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createProgram(gl, vSrc, fSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function uploadTexture(gl, unit, image, repeat = true, useMipmap = true) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const isPow2 = (v) => (v & (v - 1)) === 0;
  const pot = isPow2(image.naturalWidth || image.width) && isPow2(image.naturalHeight || image.height);
  const wrap = (repeat && pot) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  const mip = pot && useMipmap;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function createSingleWebGL(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'default'
  }) || canvas.getContext('experimental-webgl');

  if (!gl || gl.isContextLost()) return null;
  const program = createProgram(gl, VERT_SRC, FRAG_SRC);
  if (!program) return null;

  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

  gl.useProgram(program);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  return {
    canvas, gl, program, vbo,
    texOcean: null,
    uOcean: gl.getUniformLocation(program, 'uOcean'),
    uStageRes: gl.getUniformLocation(program, 'uStageRes'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uOceanOffset: gl.getUniformLocation(program, 'uOceanOffset'),
    uFlowTime: gl.getUniformLocation(program, 'uFlowTime'),
    uBoatPos: gl.getUniformLocation(program, 'uBoatPos'),
    uBoatSize: gl.getUniformLocation(program, 'uBoatSize'),
    uPropWash: gl.getUniformLocation(program, 'uPropWash'),
    uWakePower: gl.getUniformLocation(program, 'uWakePower'),
    uRipples: gl.getUniformLocation(program, 'uRipples')
  };
}

// Fast trig-free hash & value noise for procedural lacy foam stamps in Canvas2D
function jsHash(ix, iy) {
  let px = (ix * 123.34) % 1;
  if (px < 0) px += 1;
  let py = (iy * 456.21) % 1;
  if (py < 0) py += 1;
  const d = px * (px + 45.32) + py * (py + 45.32);
  px += d;
  py += d;
  const r = (px * py) % 1;
  return r < 0 ? r + 1 : r;
}

function jsNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = jsHash(ix, iy);
  const b = jsHash(ix + 1, iy);
  const c = jsHash(ix, iy + 1);
  const d = jsHash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Bake 8 diverse asymmetric procedural lacy cellular sea-foam & turquoise-aeration stamps (128x128)
// ZERO circular fog balls, ZERO repeating square photographic tiles!
function bakeProceduralFoamStamps() {
  const SIZE = 128;
  const stamps = [];

  for (let s = 0; s < 8; s++) {
    const isTeal = s >= 4;
    const c = document.createElement('canvas');
    c.width = SIZE;
    c.height = SIZE;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(SIZE, SIZE);
    const data = img.data;

    const ox = s * 17.3 + 3.1;
    const oy = s * 29.7 + 9.4;
    const ang = s * 1.13;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    for (let y = 0; y < SIZE; y++) {
      const ny = (y / (SIZE - 1)) * 2 - 1;
      for (let x = 0; x < SIZE; x++) {
        const nx = (x / (SIZE - 1)) * 2 - 1;
        const rx = nx * ca - ny * sa;
        const ry = nx * sa + ny * ca;

        // Irregular organic domain-warped radial boundary (kills any circular cookie-cutter outline!)
        const w1 = jsNoise(rx * 2.4 + ox, ry * 2.4 + oy) - 0.5;
        const w2 = jsNoise(rx * 2.4 + ox + 8.3, ry * 2.4 + oy + 5.1) - 0.5;
        const wx = rx + w1 * 0.42;
        const wy = ry + w2 * 0.42;
        // Asymmetric stretched organic plume radius
        const rad = Math.hypot(wx * 1.05, wy * 0.88) + w1 * 0.16;
        const mask = 1 - smoothstep(0.32, 0.94, rad);
        const p4 = (y * SIZE + x) * 4;
        if (mask <= 0.004) {
          data[p4 + 3] = 0;
          continue;
        }

        // Multi-scale turbulent froth + crisp ridged cellular bubble-net holes!
        const o1 = jsNoise(wx * 3.8 + ox, wy * 3.8 + oy);
        const o2 = jsNoise((0.8 * wx - 0.6 * wy) * 8.6 + ox + 11.7 + (o1 - 0.5) * 1.1,
                           (0.6 * wx + 0.8 * wy) * 8.6 + oy + 23.3 + (o1 - 0.5) * 1.1);
        const o3 = jsNoise((0.6 * wx + 0.8 * wy) * 18.2 + ox + 37.1 - (o2 - 0.5) * 1.2,
                           (-0.8 * wx + 0.6 * wy) * 18.2 + oy + 5.9 + (o2 - 0.5) * 1.2);
        const o4 = jsNoise(wx * 34.0 + ox + 19.4, wy * 34.0 + oy + 41.2);

        const lace1 = 1 - Math.abs(2 * o2 - 1);
        const lace2 = 1 - Math.abs(2 * o3 - 1);
        const pockets = smoothstep(0.36, 0.78, o2 * 0.55 + o3 * 0.45);
        let web = (lace1 * lace1 * 0.56 + lace2 * lace2 * 0.44) * (0.45 + 0.82 * o1) + o4 * 0.28;
        web = web * (0.48 + 0.70 * pockets);
        const froth = o1 * 0.36 + o2 * 0.28 + o3 * 0.22 + o4 * 0.14;

        if (isTeal) {
          // Aerated cold-Atlantic emerald-turquoise subsurface swirl
          const density = smoothstep(0.24, 0.78, froth * 0.75 + web * 0.35) * mask;
          const alpha = Math.max(0, Math.min(1, density * 0.76));
          const bright = smoothstep(0.30, 0.85, froth + web * 0.3);
          data[p4] = Math.round(20 + bright * 46);
          data[p4 + 1] = Math.round(88 + bright * 74);
          data[p4 + 2] = Math.round(112 + bright * 68);
          data[p4 + 3] = Math.round(alpha * 255);
        } else {
          // Crisp lacy whitewater foam with dark ocean holes (alpha=0 in pockets!) & 3D directional shading
          const field = web * 0.58 + froth * 0.34 + o4 * 0.18;
          const thresh = 0.76 - mask * 0.46;
          const webA = smoothstep(thresh - 0.11, thresh + 0.13, field) * smoothstep(0.06, 0.36, mask);
          const sprayA = smoothstep(0.64, 0.86, o4 * (0.55 + 0.65 * froth)) * smoothstep(0.05, 0.32, mask) * 0.58;
          const alpha = Math.max(0, Math.min(1, Math.max(webA * 0.94, sprayA)));
          if (alpha <= 0.01) {
            data[p4 + 3] = 0;
            continue;
          }
          // 3D directional micro-lighting (sunlit upper-right crest vs cool slate-teal underside)
          const lit = Math.max(0, Math.min(1, 0.46 + (o2 - 0.5) * 0.65 + (o3 - 0.5) * 0.55 + (nx - ny) * 0.16));
          const peak = smoothstep(0.30, 0.82, alpha * 0.55 + lit * 0.58);
          data[p4] = Math.round(108 + peak * 139);
          data[p4 + 1] = Math.round(154 + peak * 98);
          data[p4 + 2] = Math.round(176 + peak * 79);
          data[p4 + 3] = Math.round(alpha * 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    stamps.push(c);
  }
  return stamps;
}

// Exact hull half-width profile matching vessel-full-top.png (302x1213)
function hullHalfWidthAt(tBow, boatW) {
  const halfW = boatW * 0.422;
  const bowFrac = Math.max(0, Math.min(1, tBow / 0.272));
  const bowSmooth = bowFrac * bowFrac * (3 - 2 * bowFrac);
  const bowShape = bowFrac > 0 ? Math.pow(bowFrac * 0.65 + bowSmooth * 0.35, 0.74) : 0;
  const sternFrac = Math.max(0, Math.min(1, (0.985 - tBow) / 0.135));
  const sternShape = 0.41 + 0.59 * (sternFrac > 0 ? Math.pow(sternFrac, 0.55) : 0);
  return halfW * bowShape * sternShape;
}

// =========================================================================
// 100% WATER-SPACE HYDRODYNAMIC CANVAS 2D ENGINE (ZERO PNG STICKERS!)
// =========================================================================
function createCanvas2DEngine(oceanImg) {
  // 1. Precompute 256x256 tileable living-ocean flowmap buffer
  const OW = 256;
  const OH = 256;
  const srcOceanC = document.createElement('canvas');
  srcOceanC.width = OW;
  srcOceanC.height = OH;
  const srcOceanCtx = srcOceanC.getContext('2d', { willReadFrequently: true });
  srcOceanCtx.drawImage(oceanImg, 0, 0, OW, OH);
  const srcOceanPx = srcOceanCtx.getImageData(0, 0, OW, OH).data;

  const oFlowX = new Float32Array(OW * OH);
  const oFlowY = new Float32Array(OW * OH);
  const oJitter = new Float32Array(OW * OH);
  for (let y = 0; y < OH; y++) {
    const ty = (y / OH) * Math.PI * 2;
    for (let x = 0; x < OW; x++) {
      const tx = (x / OW) * Math.PI * 2;
      const idx = y * OW + x;
      const sx = Math.sin(tx * 2 + Math.cos(ty * 2)) * 0.5 + Math.cos(tx * 3 - ty * 2) * 0.35;
      const sy = Math.cos(ty * 2 + Math.sin(tx * 2)) * 0.5 + Math.sin(ty * 3 + tx * 2) * 0.35;
      oFlowX[idx] = sx * 11.5;
      oFlowY[idx] = 16.0 + sy * 11.5;
      oJitter[idx] = (Math.sin(tx + ty * 2) * 0.25 + Math.cos(tx * 2 - ty) * 0.25 + 0.5) * 0.32;
    }
  }
  const oceanOutC = document.createElement('canvas');
  oceanOutC.width = OW;
  oceanOutC.height = OH;
  const oceanOutCtx = oceanOutC.getContext('2d');
  const oceanOutImg = oceanOutCtx.createImageData(OW, OH);
  const oceanOutData = oceanOutImg.data;
  let oceanPattern = null;

  // 2. Bake 8 procedural lacy cellular foam (0..3) & emerald-turquoise aeration (4..7) stamps
  const stamps = bakeProceduralFoamStamps();

  function updateLivingOceanTile(flowTime) {
    const cyc = flowTime * 0.42;
    const wShiftY = flowTime * 2.0;
    for (let y = 0; y < OH; y++) {
      const row = y * OW;
      const wy = (y / OH) * Math.PI * 4 - wShiftY;
      for (let x = 0; x < OW; x++) {
        const idx = row + x;
        const p4 = idx * 4;
        const p0 = (cyc + oJitter[idx]) % 1;
        const p1 = (p0 + 0.5) % 1;
        const bl = Math.abs(p0 * 2 - 1);
        const ib = 1 - bl;
        const o0 = p0 - 0.5;
        const o1 = p1 - 0.5;
        const fx = oFlowX[idx];
        const fy = oFlowY[idx];

        const x0 = (((x - fx * o0) % OW) + OW) & 255;
        const y0 = (((y - fy * o0) % OH) + OH) & 255;
        const x1 = (((x - fx * o1) % OW) + OW) & 255;
        const y1 = (((y - fy * o1) % OH) + OH) & 255;
        const q0 = (y0 * OW + x0) * 4;
        const q1 = (y1 * OW + x1) * 4;

        const sw = Math.sin(wy + (x / OW) * Math.PI * 4) * Math.cos(wy * 0.5 - (x / OW) * Math.PI * 2);
        const mod = sw * 11;

        let r = srcOceanPx[q0] * ib + srcOceanPx[q1] * bl + mod * 0.84;
        let g = srcOceanPx[q0 + 1] * ib + srcOceanPx[q1 + 1] * bl + mod * 0.98;
        let b = srcOceanPx[q0 + 2] * ib + srcOceanPx[q1 + 2] * bl + mod * 1.08;
        oceanOutData[p4] = r < 0 ? 0 : r > 255 ? 255 : r;
        oceanOutData[p4 + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        oceanOutData[p4 + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        oceanOutData[p4 + 3] = 255;
      }
    }
    oceanOutCtx.putImageData(oceanOutImg, 0, 0);
  }

  // 3. 100% Water-Space Particle Pool
  // Stride: [0:x, 1:y, 2:vx, 3:vyTurb, 4:age, 5:life, 6:size0, 7:alpha, 8:rot, 9:vrot, 10:stampIdx, 11:growRate]
  const MAX_P = 380;
  const STRIDE = 12;
  const pool = new Float32Array(MAX_P * STRIDE);
  let cursor = 0;
  let emitAcc = 0;
  let seeded = false;
  let lastStageW = 0;
  let lastStageH = 0;
  let flowTime2D = 0;

  function spawn(x, y, vx, vyTurb, life, size0, alpha, stampIdx, growRate, preAge = 0) {
    const b = cursor * STRIDE;
    pool[b] = x;
    pool[b + 1] = y;
    pool[b + 2] = vx;
    pool[b + 3] = vyTurb;
    pool[b + 4] = preAge > 0 ? preAge : 0.001;
    pool[b + 5] = life;
    pool[b + 6] = size0;
    pool[b + 7] = alpha;
    pool[b + 8] = Math.random() * Math.PI * 2;
    pool[b + 9] = (Math.random() - 0.5) * 0.48;
    pool[b + 10] = stampIdx;
    pool[b + 11] = growRate;
    cursor = (cursor + 1) % MAX_P;
  }

  function clearPool() {
    pool.fill(0);
    seeded = false;
  }

  function emitOneWaveSet(stageW, stageH, boatCx, boatCy, boatW, boatH, phys, waterVy, preAgeFrac = 0) {
    const bowY = boatCy - boatH * 0.492;
    const sternY = boatCy + boatH * 0.492;
    const mobileTight = stageW < 960 ? 0.78 : 1.0;

    // 1. Bow Stem Splash + Emerald-Turquoise Collar + Outward Breaking Bow Rollers
    if (bowY < stageH + 140 && bowY + boatH * 0.34 > -140) {
      // Bow tip froth burst
      if (Math.random() < 0.75) {
        const life = 0.55 + Math.random() * 0.32;
        const age = preAgeFrac * life;
        const vx = (Math.random() - 0.5) * boatW * 0.24 * mobileTight;
        const vyT = (Math.random() - 0.3) * 24;
        const drag = Math.exp(-age * 1.35);
        spawn(
          boatCx + (Math.random() - 0.5) * boatW * 0.08 + vx * age * (0.5 + 0.5 * drag),
          bowY + boatH * (0.004 + Math.random() * 0.025) + (waterVy + vyT) * age,
          vx * drag, vyT, life,
          boatW * (0.16 + Math.random() * 0.14) * mobileTight,
          0.74 + phys.wakeIntensity * 0.20,
          (Math.random() * 4) | 0,
          1.15, age
        );
      }

      for (const side of [-1, 1]) {
        // Pair each wave set with both an inner emerald-teal sheer parcel AND an outer whitewater roller
        for (let layer = 0; layer < 2; layer++) {
          const isTeal = layer === 0;
          const bowT = 0.025 + Math.random() * 0.255;
          const flareX = hullHalfWidthAt(bowT, boatW);
          const offsetOut = isTeal
            ? boatW * (0.012 + Math.random() * 0.050) * mobileTight
            : boatW * (0.055 + bowT * 0.34 + Math.random() * 0.072) * mobileTight;

          const vx = side * boatW * (isTeal ? (0.11 + phys.wakeIntensity * 0.10) : (0.17 + phys.wakeIntensity * 0.15 + Math.random() * 0.08)) * mobileTight;
          const vyT = (Math.random() - 0.25) * 28;
          const life = (isTeal ? 0.72 : 0.94) + phys.wakeIntensity * 0.48 + Math.random() * 0.30;
          const age = preAgeFrac * life;
          const drag = Math.exp(-age * 1.38);
          const dispX = vx * (1 - drag) / 1.38;

          spawn(
            boatCx + side * (flareX + offsetOut) + dispX,
            bowY + bowT * boatH + (waterVy + vyT) * age,
            vx * drag, vyT, life,
            boatW * (isTeal ? (0.20 + Math.random() * 0.16) : (0.18 + Math.random() * 0.20)) * mobileTight,
            isTeal ? (0.56 + phys.wakeIntensity * 0.22) : (0.64 + phys.wakeIntensity * 0.26),
            isTeal ? (4 + ((Math.random() * 4) | 0)) : ((Math.random() * 4) | 0),
            isTeal ? 1.02 : 1.40,
            age
          );
        }
      }
    }

    // 2. Tight Hull-Side Boundary Shear along Parallel Cargo Holds
    const visTop = Math.max(bowY + boatH * 0.26, -80);
    const visBot = Math.min(sternY - boatH * 0.06, stageH + 80);
    if (visBot > visTop) {
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -1 : 1;
        const sy0 = visTop + Math.random() * (visBot - visTop);
        const hullT = Math.max(0.24, Math.min(0.96, (sy0 - bowY) / boatH));
        const edgeX = hullHalfWidthAt(hullT, boatW);
        const isTeal = Math.random() < 0.38;
        const life = 0.58 + Math.random() * 0.36;
        const age = preAgeFrac * life;
        const vx = side * boatW * (0.048 + phys.wakeIntensity * 0.055 + Math.random() * 0.035) * mobileTight;
        const vyT = (Math.random() - 0.3) * 26;
        const drag = Math.exp(-age * 1.4);
        const dispX = vx * (1 - drag) / 1.4;

        spawn(
          boatCx + side * (edgeX + boatW * (isTeal ? 0.03 : 0.045) * mobileTight) + dispX,
          sy0 + (waterVy + vyT) * age,
          vx * drag, vyT, life,
          boatW * (0.16 + Math.random() * 0.16) * mobileTight,
          isTeal ? (0.48 + phys.wakeIntensity * 0.22) : (0.52 + phys.wakeIntensity * 0.28),
          isTeal ? (4 + ((Math.random() * 4) | 0)) : ((Math.random() * 4) | 0),
          1.12, age
        );
      }
    }

    // 3. Violent Twin-Propeller Stern Cavitation Boil (continuous turbulent river behind transom!)
    if (sternY < stageH + 260 && sternY > -360) {
      const propCount = phys.propellerWash > 0.45 ? 6 : 3;
      const trailSpan = Math.max(36, waterVy * 0.16 + 28);
      for (let k = 0; k < propCount; k++) {
        const isTeal = k % 3 === 0;
        const twinSide = (k % 2 === 0 ? -1 : 1);
        const rx = twinSide * (0.07 + Math.random() * 0.15) + (Math.random() - 0.5) * 0.18;
        const life = 0.95 + phys.propellerWash * 1.05 + Math.random() * 0.36;
        const age = preAgeFrac * life;
        const vx = (rx * boatW * (0.14 + phys.propellerWash * 0.16) + (Math.random() - 0.5) * 24) * mobileTight;
        const vyT = (24 + phys.propellerWash * 56) * (0.6 + Math.random() * 0.7);
        const drag = Math.exp(-age * 1.25);
        const dispX = vx * (1 - drag) / 1.25;
        const subY = ((k + Math.random()) / propCount) * trailSpan;

        spawn(
          boatCx + rx * boatW * mobileTight + dispX,
          sternY - 12 + subY + (waterVy + vyT) * age,
          vx * drag, vyT, life,
          boatW * (isTeal ? (0.30 + Math.random() * 0.24) : (0.24 + Math.random() * 0.22 + phys.propellerWash * 0.10)) * mobileTight,
          isTeal ? (0.62 + phys.propellerWash * 0.26) : (0.66 + phys.propellerWash * 0.26),
          isTeal ? (4 + ((Math.random() * 4) | 0)) : ((Math.random() * 4) | 0),
          1.38, age
        );
      }
    }
  }

  function render(ctx, stageW, stageH, dt, phys, boatCx, boatCy, boatW, boatH, rippleBuf) {
    const dprX = ctx.canvas.width / Math.max(1, stageW);
    const dprY = ctx.canvas.height / Math.max(1, stageH);

    flowTime2D += dt * (0.85 * phys.oceanSpeedMul);

    const tilePx = stageW < 960 ? 520 : 680;
    // EXACT downward ocean velocity in CSS pixels/sec matching oceanPattern scroll!
    const waterVy = 0.095 * phys.oceanSpeedMul * tilePx;

    if (!seeded || Math.abs(stageW - lastStageW) > 60 || Math.abs(stageH - lastStageH) > 60) {
      seeded = true;
      lastStageW = stageW;
      lastStageH = stageH;
      pool.fill(0);
      for (let i = 0; i < 64; i++) {
        emitOneWaveSet(stageW, stageH, boatCx, boatCy, boatW, boatH, phys, waterVy, i / 64);
      }
    }

    updateLivingOceanTile(flowTime2D);

    ctx.save();
    ctx.setTransform(dprX, 0, 0, dprY, 0, 0);

    // 1. Living swirling deep ocean background
    oceanPattern = ctx.createPattern(oceanOutC, 'repeat');
    const scale = tilePx / OW;
    const scrollPx = (phys.oceanOffsetY * tilePx) % tilePx;
    if (oceanPattern && typeof DOMMatrix !== 'undefined') {
      const m = new DOMMatrix().translate(Math.sin(phys.simTime * 0.14) * 14, scrollPx).scale(scale, scale);
      oceanPattern.setTransform(m);
      ctx.fillStyle = oceanPattern;
      ctx.fillRect(0, 0, stageW, stageH);
    } else {
      ctx.fillStyle = '#091829';
      ctx.fillRect(0, 0, stageW, stageH);
    }

    // 2. Soft feathered directional hull water shadow cast toward port-aft
    ctx.save();
    ctx.translate(boatCx, boatCy);
    ctx.rotate(phys.rollRad);
    ctx.shadowColor = 'rgba(2, 9, 17, 0.56)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = -boatW * 0.085;
    ctx.shadowOffsetY = boatW * 0.045;
    ctx.beginPath();
    const bowLocalY = -boatH * 0.492;
    ctx.moveTo(0, bowLocalY + 6);
    for (let i = 1; i <= 18; i++) {
      const frac = i / 18;
      const hw = hullHalfWidthAt(frac * 0.985, boatW) * 0.94;
      ctx.lineTo(hw, bowLocalY + frac * boatH * 0.985);
    }
    for (let i = 18; i >= 1; i--) {
      const frac = i / 18;
      const hw = hullHalfWidthAt(frac * 0.985, boatW) * 0.94;
      ctx.lineTo(-hw, bowLocalY + frac * boatH * 0.985);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 9, 17, 0.46)';
    ctx.fill();
    ctx.restore();

    // 3. Emit & advect 100% WATER-SPACE particles (strictly trailing behind sailing hull!)
    emitAcc += dt * (44 + phys.wakeIntensity * 38 + phys.propellerWash * 36);
    while (emitAcc >= 1) {
      emitAcc -= 1;
      emitOneWaveSet(stageW, stageH, boatCx, boatCy, boatW, boatH, phys, waterVy, 0);
    }

    const dragStep = Math.exp(-dt * 1.35);
    for (let i = 0; i < MAX_P; i++) {
      const b = i * STRIDE;
      const age = pool[b + 4];
      if (age <= 0) continue;
      const life = pool[b + 5];
      const nextAge = age + dt;
      if (nextAge >= life) {
        pool[b + 4] = 0;
        continue;
      }
      pool[b + 4] = nextAge;
      pool[b + 2] *= dragStep;
      pool[b] += pool[b + 2] * dt;
      // 100% WATER-SPACE ADVECTION: every particle drifts strictly at exact ocean speed waterVy!
      pool[b + 1] += (waterVy + pool[b + 3]) * dt;
      pool[b + 8] += pool[b + 9] * dt;
    }

    // Two-pass layered draw: Pass 0 = Emerald-Turquoise subsurface aeration, Pass 1 = Crisp lacy whitewater!
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < MAX_P; i++) {
        const b = i * STRIDE;
        const age = pool[b + 4];
        if (age <= 0) continue;
        const sIdx = pool[b + 10] | 0;
        const isTeal = sIdx >= 4;
        if ((pass === 0 && !isTeal) || (pass === 1 && isTeal)) continue;

        const life = pool[b + 5];
        const u = age / life;
        const fadeIn = Math.min(1, u * 7.5);
        const fadeOut = Math.pow(1 - u, 1.42);
        const a = Math.min(0.95, pool[b + 7] * fadeIn * fadeOut);
        if (a < 0.012) continue;

        const px = pool[b];
        const py = pool[b + 1];
        const sz = pool[b + 6] * (0.72 + u * pool[b + 11]);
        if (px + sz < -40 || px - sz > stageW + 40 || py + sz < -40 || py - sz > stageH + 40) continue;

        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(px, py);
        ctx.rotate(pool[b + 8]);
        ctx.drawImage(stamps[sIdx], -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }
    }

    // 4. Interactive touch/click water ripple rings in Canvas2D
    if (rippleBuf) {
      ctx.save();
      for (let r = 0; r < RIPPLE_COUNT; r++) {
        const rb = r * 4;
        const str = rippleBuf[rb + 3];
        if (str <= 0.001) continue;
        const age = Math.max(0, phys.simTime - rippleBuf[rb + 2]);
        if (age >= 2.0) continue;
        const rx = rippleBuf[rb] * stageW;
        const ry = rippleBuf[rb + 1] * stageH;
        const rad = age * 0.24 * stageH;
        const alpha = Math.exp(-age * 2.1) * str * 0.28;
        if (alpha > 0.01 && rad > 2) {
          ctx.beginPath();
          ctx.arc(rx, ry, rad, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(195, 232, 248, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  return { render, clearPool };
}

export function createOceanRenderer({ stage, oceanLayer, vesselRig, onTelemetry }) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const mountTarget = oceanLayer || stage;
  const physics = createVesselPhysics();

  if (!stage || !mountTarget) {
    return {
      start() {}, pause() {}, restartEntrance() {}, setPull() {}, releasePull() {},
      startSailAway() {}, addRipple() {}, destroy() {}, isWebGLActive: () => false
    };
  }

  let destroyed = false;
  let ready = false;
  let running = false;
  let mode = 'none';
  let rafId = 0;
  let lastFrameMs = performance.now();
  let flowTimeGL = 0;

  const rippleBuf = new Float32Array(RIPPLE_COUNT * 4);
  let rippleCursor = 0;
  let lastPointerRippleMs = 0;

  let glCanvas = null;
  let webglCtx = null;
  let ctx2d = null;
  let fallback2d = null;
  let oceanImg = null;
  let vesselAspect = 302 / 1213;

  function computeVesselLayout(stageW, stageH, phys) {
    const isMobile = stageW < 960;
    const baseW = isMobile
      ? Math.min(stageW * 0.72, 300)
      : Math.min(stageW * 0.355, stageH * 0.57, 520);
    const baseH = baseW / vesselAspect;
    const cx = stageW * 0.50;
    const idleBowY = isMobile ? stageH * 0.14 : stageH * 0.205;
    const baseCy = idleBowY + baseH * 0.50;
    const totalTravelPx = idleBowY + baseH + stageH * 0.15;
    const cy = baseCy - phys.advanceNorm * totalTravelPx + phys.heavePx;

    return { cx, cy, w: baseW * phys.scale, h: baseH * phys.scale, baseW, baseH };
  }

  function syncVesselRigDom(layout, phys) {
    if (!vesselRig) return;
    vesselRig.style.width = `${layout.baseW.toFixed(1)}px`;
    vesselRig.style.height = `${layout.baseH.toFixed(1)}px`;
    const tx = layout.cx - layout.baseW * 0.5;
    const ty = layout.cy - layout.baseH * 0.5;
    vesselRig.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${phys.rollRad.toFixed(4)}rad) scale(${phys.scale.toFixed(4)})`;
  }

  function mountFreshCanvas() {
    stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
    const c = document.createElement('canvas');
    c.className = 'ocean-gl-canvas';
    c.setAttribute('aria-hidden', 'true');
    mountTarget.insertBefore(c, mountTarget.firstChild);
    glCanvas = c;
  }

  function disposeWebGL() {
    if (webglCtx) {
      try {
        if (webglCtx.texOcean) webglCtx.gl.deleteTexture(webglCtx.texOcean);
        webglCtx.gl.deleteBuffer(webglCtx.vbo);
        webglCtx.gl.deleteProgram(webglCtx.program);
      } catch {
        // ignore
      }
      webglCtx = null;
    }
  }

  function resize() {
    if (!glCanvas) return;
    const rect = stage.getBoundingClientRect();
    const stageW = Math.max(2, Math.round(rect.width || window.innerWidth));
    const stageH = Math.max(2, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const bw = Math.max(2, Math.round(stageW * dpr));
    const bh = Math.max(2, Math.round(stageH * dpr));

    if (glCanvas.width !== bw || glCanvas.height !== bh) {
      glCanvas.width = bw;
      glCanvas.height = bh;
    }
    if (mode === 'webgl' && webglCtx) {
      webglCtx.gl.viewport(0, 0, bw, bh);
    }
  }

  function activateCanvas2DFallback() {
    if (destroyed || !oceanImg) return false;
    disposeWebGL();
    mountFreshCanvas();
    ctx2d = glCanvas.getContext('2d', { alpha: false });
    if (!ctx2d) return false;
    if (!fallback2d) fallback2d = createCanvas2DEngine(oceanImg);
    mode = 'canvas2d';
    resize();
    glCanvas.classList.add('is-ready');
    stage.classList.add('has-webgl-ocean');
    return true;
  }

  function drawFrame(nowMs) {
    if (!ready || destroyed) return;
    const dt = reducedMotion ? 0.008 : Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;

    const phys = physics.step(dt, nowMs);
    flowTimeGL += dt * (0.85 * phys.oceanSpeedMul);

    const rect = stage.getBoundingClientRect();
    const stageW = Math.max(2, rect.width || window.innerWidth);
    const stageH = Math.max(2, rect.height || window.innerHeight);

    const layout = computeVesselLayout(stageW, stageH, phys);
    syncVesselRigDom(layout, phys);

    if (typeof onTelemetry === 'function') {
      onTelemetry(phys);
    }

    if (mode === 'webgl' && webglCtx) {
      const { gl } = webglCtx;
      if (gl.isContextLost()) {
        if (activateCanvas2DFallback()) drawFrame(nowMs);
        return;
      }
      gl.useProgram(webglCtx.program);
      gl.uniform1i(webglCtx.uOcean, 0);
      gl.uniform2f(webglCtx.uStageRes, stageW, stageH);
      gl.uniform1f(webglCtx.uTime, phys.simTime);
      gl.uniform1f(webglCtx.uOceanOffset, phys.oceanOffsetY);
      gl.uniform1f(webglCtx.uFlowTime, flowTimeGL);
      gl.uniform2f(webglCtx.uBoatPos, layout.cx / stageW, layout.cy / stageH);
      gl.uniform2f(webglCtx.uBoatSize, layout.w / stageW, layout.h / stageH);
      gl.uniform1f(webglCtx.uPropWash, phys.propellerWash);
      gl.uniform1f(webglCtx.uWakePower, phys.wakeIntensity);
      gl.uniform4fv(webglCtx.uRipples, rippleBuf);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    if (mode === 'canvas2d' && fallback2d && ctx2d) {
      fallback2d.render(ctx2d, stageW, stageH, dt, phys, layout.cx, layout.cy, layout.w, layout.h, rippleBuf);
    }
  }

  function loop(nowMs) {
    if (!running || destroyed) return;
    if (document.hidden || stage.classList.contains('is-hidden')) {
      running = false;
      rafId = 0;
      return;
    }
    drawFrame(nowMs);
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (destroyed || !ready) return;
    if (document.hidden || stage.classList.contains('is-hidden')) return;
    if (running) return;
    lastFrameMs = performance.now();
    running = true;
    resize();
    rafId = requestAnimationFrame(loop);
  }

  function pause() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function restartEntrance() {
    physics.reset();
    fallback2d?.clearPool();
    lastFrameMs = performance.now();
    if (ready) {
      resize();
      drawFrame(performance.now());
      start();
    }
  }

  function setPull(ratio) { physics.setPull(ratio); }
  function releasePull(shouldSail) { physics.releasePull(shouldSail); }
  function startSailAway() { physics.triggerSail(performance.now()); start(); }

  function addRipple(clientX, clientY, strength = 0.85) {
    if (!ready || destroyed || stage.classList.contains('is-hidden')) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const u = (clientX - rect.left) / rect.width;
    const v = (clientY - rect.top) / rect.height;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;

    const base = rippleCursor * 4;
    rippleBuf[base] = u;
    rippleBuf[base + 1] = v;
    rippleBuf[base + 2] = physics.step(0.0001).simTime;
    rippleBuf[base + 3] = strength;
    rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT;
  }

  const onPointerMove = (e) => {
    const now = performance.now();
    if (now - lastPointerRippleMs < 110) return;
    lastPointerRippleMs = now;
    addRipple(e.clientX, e.clientY, 0.58);
  };

  const onVisibility = () => {
    if (document.hidden) pause();
    else if (!stage.classList.contains('is-hidden')) start();
  };

  const onResize = () => {
    resize();
    if (ready && !stage.classList.contains('is-hidden')) {
      drawFrame(performance.now());
    }
  };

  stage.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onResize, { passive: true });

  mountFreshCanvas();
  const singleGL = createSingleWebGL(glCanvas);
  if (singleGL) {
    webglCtx = singleGL;
    mode = 'webgl';
    glCanvas.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      if (ready && mode === 'webgl') {
        if (activateCanvas2DFallback()) drawFrame(performance.now());
      }
    });
  }

  Promise.all([
    loadImage(OCEAN_TILE_SRC),
    loadImage(VESSEL_IMG_SRC)
  ])
    .then(([oImg, vImg]) => {
      if (destroyed) return;
      oceanImg = oImg;
      if (vImg.naturalWidth && vImg.naturalHeight) {
        vesselAspect = vImg.naturalWidth / vImg.naturalHeight;
      }

      let webglHealthy = false;
      if (mode === 'webgl' && webglCtx) {
        webglCtx.texOcean = uploadTexture(webglCtx.gl, 0, oImg, true, true);
        ready = true;
        resize();
        drawFrame(performance.now());

        const px = new Uint8Array(4);
        const cx = Math.max(0, Math.floor(webglCtx.canvas.width * 0.5));
        const cy = Math.max(0, Math.floor(webglCtx.canvas.height * 0.5));
        webglCtx.gl.readPixels(cx, cy, 1, 1, webglCtx.gl.RGBA, webglCtx.gl.UNSIGNED_BYTE, px);
        webglHealthy = !webglCtx.gl.isContextLost() && px[3] > 200;
      }

      if (webglHealthy) {
        glCanvas.classList.add('is-ready');
        stage.classList.add('has-webgl-ocean');
      } else {
        ready = true;
        if (activateCanvas2DFallback()) {
          drawFrame(performance.now());
        } else {
          ready = false;
          stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
          return;
        }
      }

      vesselRig?.classList.add('is-ready');
      if (!document.hidden && !stage.classList.contains('is-hidden')) {
        start();
      }
    })
    .catch(() => {
      if (!destroyed) {
        stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
      }
    });

  return {
    start,
    pause,
    restartEntrance,
    setPull,
    releasePull,
    startSailAway,
    addRipple,
    isWebGLActive: () => ready && mode !== 'none',
    destroy() {
      destroyed = true;
      pause();
      stage.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', onResize);
      disposeWebGL();
      stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
      stage.classList.remove('has-webgl-ocean');
    }
  };
}
