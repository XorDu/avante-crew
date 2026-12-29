// Unified Photorealistic Living-Surf & Monumental Full-Ship Engine (WebGL1 + Photographic Canvas2D)
// Renders 4 synchronized layers in a single rAF tick:
//   1. Seamless infinitely-scrolling photographic deep ocean (ocean-deep-tile.jpg) with bow-parting swell
//   2. Flow-map animated REAL photographic breaking bow waves (bow-surf-collar.png, extracted from ocean-bow-split.jpg)
//   3. Crisp high-contrast photographic lacy sea-foam Kelvin wake, midship hull spray & violent boiling
//      stern propeller cavitation (foam-spray-atlas.png — ZERO blurry fog blobs!)
//   4. Razor-sharp complete AVANTE dark-gunmetal merchant vessel (vessel-full-top.png)

import { createVesselPhysics } from './vesselPhysics.js';

const OCEAN_TILE_SRC = './assets/media/ocean-deep-tile.jpg';
const VESSEL_IMG_SRC = './assets/media/vessel-full-top.png';
const BOW_SURF_SRC = './assets/media/bow-surf-collar.png';
const FOAM_ATLAS_SRC = './assets/media/foam-spray-atlas.png';

const MAX_DPR = 1.5;
const RIPPLE_COUNT = 4;
const COLLAR_ASPECT = 472 / 880; // exact bow-surf-collar.png H/W ratio

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;

uniform sampler2D uOcean;
uniform sampler2D uBowSurf;
uniform sampler2D uFoamAtlas;
uniform vec2 uStageRes;
uniform float uTime;
uniform float uOceanOffset;
uniform float uFlowPhase;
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

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vNoise(p);
    p = rot * p * 2.06 + vec2(13.7, 29.3);
    a *= 0.5;
  }
  return v;
}

vec4 sampleBowCollar(vec2 uv) {
  if (uv.x <= 0.002 || uv.x >= 0.998 || uv.y <= 0.002 || uv.y >= 0.998) {
    return vec4(0.0);
  }
  return texture2D(uBowSurf, uv);
}

void main() {
  float aspect = uStageRes.x / max(uStageRes.y, 1.0);
  vec2 worldUv = vec2(vUv.x * aspect, vUv.y);
  float tileScale = aspect < 0.85 ? 1.50 : 1.15;

  // Coordinates relative to monumental vessel center (isotropic world units!)
  vec2 rel = vec2((vUv.x - uBoatPos.x) * aspect, vUv.y - uBoatPos.y);
  float boatWWorld = max(0.02, uBoatSize.x * aspect);
  float boatHWorld = max(0.10, uBoatSize.y);
  float halfW = boatWWorld * 0.44;
  float halfL = boatHWorld * 0.492;
  float absX = abs(rel.x);
  float distFromBow = rel.y + halfL;
  float distBehindStern = rel.y - halfL;

  // Interactive cursor/touch water ripples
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
        float wave = sin(dist * 62.0 - age * 10.5);
        float decay = exp(-age * 1.85) * exp(-dist * 3.8) * rp.w;
        vec2 dir = dist > 0.0005 ? (d / dist) : vec2(0.0);
        rippleDisp += dir * (wave * ring * decay * 0.011);
        rippleGlint += wave * ring * decay * 0.095;
      }
    }
  }

  // Real physical bow-pressure wave parting (ocean swells push outward ahead & beside the prow!)
  float bowProx = exp(-pow((distFromBow - 0.06) / 0.26, 2.0)) * exp(-pow(absX / (boatWWorld * 0.95), 2.0));
  vec2 bowPush = vec2(sign(rel.x) * bowProx * 0.022 * (0.7 + uWakePower * 0.6), -bowProx * 0.010);

  // Dual-layer seamless infinite ocean advection with crisp Atlantic chop contrast
  vec2 uvPrimary = worldUv * tileScale - vec2(sin(uTime * 0.14) * 0.018, uOceanOffset) + rippleDisp + bowPush;
  vec2 uvSwell = worldUv * (tileScale * 0.62) - vec2(-uTime * 0.012, uOceanOffset * 1.32 + 0.37) + rippleDisp * 0.6;

  vec3 colA = texture2D(uOcean, fract(uvPrimary)).rgb;
  vec3 colB = texture2D(uOcean, fract(uvSwell)).rgb;
  vec3 oceanCol = mix(colA, colB, 0.30);

  float swell = fbm(worldUv * 6.8 - vec2(uTime * 0.09, uOceanOffset * 5.6));
  oceanCol *= (0.88 + swell * 0.27);
  oceanCol += vec3(0.76, 0.91, 1.0) * rippleGlint;

  // Flared bow-to-stern hull profile matching vessel-full-top.png
  float bowFrac = clamp(distFromBow / max(0.05, halfL * 0.56), 0.0, 1.0);
  float hullEdgeX = halfW * pow(smoothstep(0.0, 1.0, bowFrac), 0.72);
  float sternFrac = clamp((halfL - rel.y) / max(0.05, halfL * 0.22), 0.0, 1.0);
  hullEdgeX *= pow(smoothstep(0.0, 1.0, sternFrac), 0.45);

  // 1. Soft directional water shadow cast toward port-aft
  vec2 shRel = rel + vec2(halfW * 0.22, -halfW * 0.10);
  float shDistBow = shRel.y + halfL;
  float shBowFrac = clamp(shDistBow / max(0.05, halfL * 0.56), 0.0, 1.0);
  float shHalf = halfW * pow(smoothstep(0.0, 1.0, shBowFrac), 0.72);
  float shadowMask = (1.0 - smoothstep(0.86, 1.18, abs(shRel.x) / max(0.01, shHalf)))
                   * smoothstep(-0.02, 0.05, shDistBow)
                   * (1.0 - smoothstep(halfL * 0.96, halfL * 1.04, shRel.y));
  oceanCol *= (1.0 - shadowMask * 0.42);

  // 2. REAL PHOTOGRAPHIC LACY KELVIN WAKE & HULL-SIDE SPRAY (sampled from foam-spray-atlas.png — ZERO fog!)
  float photoWakeAlpha = 0.0;
  vec3 photoWakeRgb = vec3(0.85, 0.94, 0.97);
  if (distFromBow > 0.02) {
    float aft = max(0.0, distFromBow);
    float warp = (fbm(vec2(absX * 14.0, rel.y * 12.0 - uOceanOffset * 16.0)) - 0.5) * (0.028 + aft * 0.075);

    // Sample crisp real lacy photographic foam quadrant scrolling rapidly aft
    vec2 fUv1 = fract(vec2(absX * 3.4 - warp * 2.2, rel.y * 2.3 - uOceanOffset * 2.85)) * 0.48 + vec2(0.01, 0.51);
    vec2 fUv2 = fract(vec2(absX * 4.8 + warp * 1.8, rel.y * 3.2 - uOceanOffset * 3.65 + 0.37)) * 0.48 + vec2(0.51, 0.51);
    vec4 fm1 = texture2D(uFoamAtlas, fUv1);
    vec4 fm2 = texture2D(uFoamAtlas, fUv2);
    float crispTex = clamp(fm1.a * 0.85 + fm2.a * 0.65, 0.0, 1.0);
    vec3 crispCol = mix(fm1.rgb, fm2.rgb, 0.42);

    // Wide dramatic Kelvin wave arms trailing from the breaking bow collar down past the cargo holds
    float outsideHull = max(0.0, absX - hullEdgeX * 0.92);
    float kelvinX = hullEdgeX * 1.04 + aft * 0.25 + warp;
    float armWidth = boatWWorld * 0.16 + aft * 0.125;
    float armEnv = exp(-pow((absX - kelvinX) / max(0.02, armWidth), 2.0))
                 * smoothstep(0.08, 0.28, aft)
                 * exp(-aft * (0.72 - uWakePower * 0.25));

    // Hull-side whitewater turbulence rubbing past the 3 cargo holds
    float hullRub = exp(-pow(outsideHull / (boatWWorld * 0.14 + aft * 0.02), 2.0))
                  * smoothstep(0.10, 0.28, aft)
                  * (1.0 - smoothstep(halfL * 1.92, halfL * 2.08, aft));

    // Subtle aerated turquoise under-sheen right next to the steel plates
    float turqGlow = (armEnv * 0.45 + hullRub * 0.55) * (0.35 + uWakePower * 0.35);
    oceanCol = mix(oceanCol, vec3(0.15, 0.45, 0.54), clamp(turqGlow * 0.45, 0.0, 0.38));

    float wakeMask = clamp((armEnv * (0.85 + uWakePower * 0.55) + hullRub * (0.78 + uWakePower * 0.45)), 0.0, 1.0);
    float lacyAlpha = clamp(wakeMask * (crispTex * 1.35 + smoothstep(0.32, 0.85, crispTex) * 0.45), 0.0, 0.95);
    photoWakeAlpha = lacyAlpha;
    photoWakeRgb = mix(vec3(0.24, 0.56, 0.64), max(crispCol, vec3(0.86, 0.94, 0.98)), smoothstep(0.15, 0.65, crispTex));
  }

  // 3. VIOLENT BOILING PHOTOGRAPHIC STERN PROPELLER CAVITATION WAKE (dual counter-scrolling foam atlas!)
  if (distBehindStern > -0.06) {
    float aftS = max(0.0, distBehindStern);
    float churnWarp = (fbm(vec2(rel.x * 16.0, rel.y * 14.0 - uOceanOffset * 28.0)) - 0.5) * (0.030 + aftS * 0.075);
    float washWidth = halfW * (0.58 + 0.36 * uPropWash) + aftS * (0.105 + 0.06 * uPropWash);
    float centerBand = exp(-pow((absX + churnWarp * 0.65) / max(0.018, washWidth), 2.0));
    float startMask = smoothstep(-0.04, 0.025, distBehindStern);
    float lengthDecay = exp(-aftS * (1.55 - uPropWash * 0.78));

    vec2 pUv1 = fract(vec2(rel.x * 2.6 + churnWarp * 2.0, rel.y * 2.1 - uOceanOffset * 4.4)) * 0.48 + vec2(0.01, 0.01);
    vec2 pUv2 = fract(vec2(-rel.x * 3.4 - churnWarp * 1.6, rel.y * 2.8 - uOceanOffset * 5.6 + 0.41)) * 0.48 + vec2(0.51, 0.01);
    vec4 pf1 = texture2D(uFoamAtlas, pUv1);
    vec4 pf2 = texture2D(uFoamAtlas, pUv2);
    float propFroth = clamp(pf1.a * 0.92 + pf2.a * 0.82, 0.0, 1.0);
    vec3 propRgb = max(mix(pf1.rgb, pf2.rgb, 0.5), vec3(0.78, 0.92, 0.96));

    // Turquoise subsurface turbulence directly under twin propellers
    float subEnv = centerBand * startMask * lengthDecay;
    oceanCol = mix(oceanCol, vec3(0.18, 0.52, 0.60), clamp(subEnv * (0.35 + uPropWash * 0.38), 0.0, 0.62));

    float propCore = exp(-pow(absX / max(0.016, halfW * 0.62), 2.0)) * exp(-aftS * 3.8) * startMask;
    float sternAlpha = clamp(subEnv * propFroth * (1.20 + uPropWash * 0.85) + propCore * (0.62 + uPropWash * 0.45), 0.0, 0.96);
    if (sternAlpha > photoWakeAlpha) {
      photoWakeAlpha = sternAlpha;
      photoWakeRgb = mix(vec3(0.32, 0.66, 0.74), propRgb, smoothstep(0.15, 0.65, propFroth + propCore * 0.4));
    }
  }

  oceanCol = mix(oceanCol, photoWakeRgb, photoWakeAlpha * 0.92);

  // 4. FLOW-MAP ANIMATED REAL PHOTOGRAPHIC BREAKING BOW WAVE COLLAR (bow-surf-collar.png!)
  // Scales dynamically from 2.08x beam at idle -> 2.30x beam exploding outward at Full Ahead!
  float surgeScale = 1.0 + (uWakePower - 0.58) * 0.24;
  float collarW = boatWWorld * 2.08 * surgeScale;
  float collarH = collarW * 0.53636;
  float bowU = rel.x / collarW + 0.5;
  float bowV = (distFromBow / collarH) + 0.082;

  if (bowU > -0.05 && bowU < 1.05 && bowV > -0.05 && bowV < 1.05) {
    // Organic turbulence warp + dual-phase continuous outward-and-aft wave advection (Sea of Thieves style!)
    float nWobble = (fbm(vec2(bowU * 9.0, bowV * 7.0 - uFlowPhase * 2.4)) - 0.5);
    float nFine = (vNoise(vec2(bowU * 26.0, bowV * 20.0 - uFlowPhase * 5.5)) - 0.5);
    vec2 flowDir = vec2((bowU - 0.5) * 0.26, 0.30) + vec2(nWobble * 0.07, nFine * 0.03);

    float p0 = fract(uFlowPhase);
    float p1 = fract(uFlowPhase + 0.5);
    float blend = abs(2.0 * p0 - 1.0);

    vec2 uvAnchor = vec2(bowU + nWobble * 0.011, bowV + nFine * 0.008);
    vec2 uvFlow0 = vec2(bowU, bowV) - flowDir * p0 * 0.16;
    vec2 uvFlow1 = vec2(bowU, bowV) - flowDir * p1 * 0.16;

    vec4 cAnchor = sampleBowCollar(uvAnchor);
    vec4 cF0 = sampleBowCollar(uvFlow0);
    vec4 cF1 = sampleBowCollar(uvFlow1);
    vec4 cFlow = mix(cF0, cF1, blend);

    // Combine razor-sharp anchored breaking crest + continuously rolling/exploding dual-phase surf!
    float surfA = clamp(max(cAnchor.a * 0.96, cFlow.a * (0.86 + uWakePower * 0.22)), 0.0, 1.0);
    vec3 surfRgb = mix(cAnchor.rgb, cFlow.rgb, 0.44);
    // Boost crisp whitewater crest brilliance as vessel surges to Full Ahead!
    surfRgb = clamp(surfRgb * (1.02 + uWakePower * 0.12), 0.0, 1.0);
    oceanCol = mix(oceanCol, surfRgb, surfA * (0.94 + uWakePower * 0.06));
  }

  gl_FragColor = vec4(oceanCol, 1.0);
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

function uploadTexture(gl, unit, image, repeat = true) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  const isPow2 = (v) => (v & (v - 1)) === 0;
  const pot = isPow2(image.naturalWidth || image.width) && isPow2(image.naturalHeight || image.height);
  const wrap = (repeat && pot) ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (pot) gl.generateMipmap(gl.TEXTURE_2D);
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
    texOcean: null, texBowSurf: null, texFoamAtlas: null,
    uOcean: gl.getUniformLocation(program, 'uOcean'),
    uBowSurf: gl.getUniformLocation(program, 'uBowSurf'),
    uFoamAtlas: gl.getUniformLocation(program, 'uFoamAtlas'),
    uStageRes: gl.getUniformLocation(program, 'uStageRes'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uOceanOffset: gl.getUniformLocation(program, 'uOceanOffset'),
    uFlowPhase: gl.getUniformLocation(program, 'uFlowPhase'),
    uBoatPos: gl.getUniformLocation(program, 'uBoatPos'),
    uBoatSize: gl.getUniformLocation(program, 'uBoatSize'),
    uPropWash: gl.getUniformLocation(program, 'uPropWash'),
    uWakePower: gl.getUniformLocation(program, 'uWakePower'),
    uRipples: gl.getUniformLocation(program, 'uRipples')
  };
}

// =========================================================================
// PHOTOREALISTIC CANVAS 2D ENGINE (REAL PHOTOGRAPHIC BOW SURF + LACY ATLAS!)
// Uses bow-surf-collar.png (dual-phase surging) + foam-spray-atlas.png (2x2 real foam patches)
// ZERO procedural fog clouds, ZERO geometric V-bars, ZERO GC!
// =========================================================================
function createCanvas2DEngine(oceanImg, bowSurfImg, foamAtlasImg) {
  const MAX_P = 320;
  // Particle fields: [x, y, vx, vy, age, life, size0, alpha, rot, vrot, quadIdx]
  const STRIDE = 11;
  const pool = new Float32Array(MAX_P * STRIDE);
  let cursor = 0;
  let emitAcc = 0;
  let seeded = false;
  let pattern = null;
  let flowPhase = 0;

  function spawn(x, y, vx, vy, life, size0, alpha, quadIdx) {
    const b = cursor * STRIDE;
    pool[b] = x;
    pool[b + 1] = y;
    pool[b + 2] = vx;
    pool[b + 3] = vy;
    pool[b + 4] = 0.001;
    pool[b + 5] = life;
    pool[b + 6] = size0;
    pool[b + 7] = alpha;
    pool[b + 8] = (Math.random() - 0.5) * 0.65;
    pool[b + 9] = (Math.random() - 0.5) * 0.24;
    pool[b + 10] = quadIdx;
    cursor = (cursor + 1) % MAX_P;
  }

  function clearPool() {
    pool.fill(0);
    seeded = false;
  }

  function emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, preAgeFrac = 0) {
    const bowY = boatCy - boatH * 0.492;
    const sternY = boatCy + boatH * 0.486;
    const speedPx = 148 * phys.oceanSpeedMul;
    const halfW = boatW * 0.43;

    // 1. Streaming Photographic Lacy Kelvin Breakers rolling outward & aft off the bow collar!
    if (bowY < stageH + 160 && bowY + boatH * 0.42 > -160) {
      for (const side of [-1, 1]) {
        const bowT = 0.25 + Math.random() * 0.85; // starts seamlessly inside lower collar -> sweeps aft!
        const flareX = halfW * Math.pow(Math.min(1, bowT), 0.72);
        const spreadVx = side * boatW * (0.095 + phys.wakeIntensity * 0.115 + Math.random() * 0.05);
        const vy = speedPx * (0.88 + Math.random() * 0.22);
        const life = 0.92 + phys.wakeIntensity * 0.80 + Math.random() * 0.34;
        const age = preAgeFrac * life;
        const sx = boatCx + side * (flareX * 1.04 + boatW * (0.08 + Math.random() * 0.14)) + spreadVx * age;
        const sy = bowY + bowT * boatH * 0.26 + vy * age;
        // Pick port-matching (0,2) or starboard-matching (1,3) real photographic foam patches!
        const quadIdx = (side < 0 ? 0 : 1) + (Math.random() > 0.45 ? 2 : 0);
        spawn(
          sx, sy,
          spreadVx * (0.84 - preAgeFrac * 0.24),
          vy,
          life,
          boatW * (0.28 + Math.random() * 0.28),
          (0.56 + phys.wakeIntensity * 0.34) * (0.78 + Math.random() * 0.28),
          quadIdx
        );
        if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
      }
    }

    // 2. Crisp Hull-Side Whitewater Spray rushing along the 3 massive cargo holds
    const visTop = Math.max(bowY + boatH * 0.22, -90);
    const visBot = Math.min(sternY - boatH * 0.05, stageH + 90);
    if (visBot > visTop) {
      const side = Math.random() >= 0.5 ? 1 : -1;
      const life = 0.62 + Math.random() * 0.36;
      const age = preAgeFrac * life;
      const vx = side * boatW * (0.045 + phys.wakeIntensity * 0.055 + Math.random() * 0.025);
      const vy = speedPx * 0.96;
      const sy0 = visTop + Math.random() * (visBot - visTop);
      const quadIdx = side < 0 ? 2 : 3;
      spawn(
        boatCx + side * (halfW * 1.04 + boatW * 0.04) + vx * age,
        sy0 + vy * age,
        vx, vy, life,
        boatW * (0.24 + Math.random() * 0.22),
        0.48 + phys.wakeIntensity * 0.32,
        quadIdx
      );
      if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
    }

    // 3. Violent Boiling Photographic Twin-Propeller Cavitation Wake directly behind rudder!
    if (sternY < stageH + 280 && sternY > -340) {
      const propCount = phys.propellerWash > 0.45 ? 5 : 3;
      for (let k = 0; k < propCount; k++) {
        const isCenterCore = k < 2;
        const rx = (Math.random() - 0.5) * (isCenterCore ? 0.45 : 1.0);
        const life = 1.05 + phys.propellerWash * 1.10 + Math.random() * 0.35;
        const age = preAgeFrac * life;
        const trailOffset = isCenterCore ? (Math.random() * 24) : ((k / propCount) * boatW * 0.52);
        const vx = rx * boatW * (0.045 + phys.propellerWash * 0.08);
        const vy = speedPx * (0.72 + Math.random() * 0.32);
        spawn(
          boatCx + rx * boatW * (isCenterCore ? 0.24 : (0.38 + phys.propellerWash * 0.22)) + vx * age,
          sternY - 12 + trailOffset + Math.random() * 14 + vy * age,
          vx, vy, life,
          boatW * (isCenterCore ? (0.30 + Math.random() * 0.24) : (0.36 + Math.random() * 0.36 + phys.propellerWash * 0.20)),
          (isCenterCore ? 0.72 : (0.58 + phys.propellerWash * 0.38)) * (0.78 + Math.random() * 0.28),
          (Math.random() * 4) | 0
        );
        if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
      }
    }
  }

  function render(ctx, stageW, stageH, dt, phys, boatCx, boatCy, boatW, boatH) {
    const dprX = ctx.canvas.width / Math.max(1, stageW);
    const dprY = ctx.canvas.height / Math.max(1, stageH);

    flowPhase += dt * (0.72 * phys.oceanSpeedMul);

    if (!seeded) {
      seeded = true;
      for (let i = 0; i < 58; i++) {
        emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, i / 58);
      }
    }

    ctx.save();
    ctx.setTransform(dprX, 0, 0, dprY, 0, 0);

    // 1. Infinite seamless photographic deep ocean scroll
    if (!pattern) pattern = ctx.createPattern(oceanImg, 'repeat');
    const tilePx = stageW < 960 ? 520 : 680;
    const scale = tilePx / 1024;
    const scrollPx = (phys.oceanOffsetY * tilePx) % tilePx;
    if (pattern && typeof DOMMatrix !== 'undefined') {
      const m = new DOMMatrix().translate(Math.sin(phys.simTime * 0.14) * 14, scrollPx).scale(scale, scale);
      pattern.setTransform(m);
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, stageW, stageH);
    } else {
      ctx.fillStyle = '#091829';
      ctx.fillRect(0, 0, stageW, stageH);
    }

    // 2. Emit & draw crisp REAL PHOTOGRAPHIC lacy sea-foam patches (Kelvin wake, midship spray & stern boil!)
    emitAcc += dt * (34 + phys.propellerWash * 56);
    while (emitAcc >= 1) {
      emitAcc -= 1;
      emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, 0);
    }

    if (foamAtlasImg) {
      ctx.save();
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
        pool[b] += pool[b + 2] * dt;
        pool[b + 1] += pool[b + 3] * dt;
        pool[b + 8] += pool[b + 9] * dt;

        const u = nextAge / life;
        const fadeIn = Math.min(1, u * 6.5);
        const fadeOut = Math.pow(1 - u, 1.38);
        const a = Math.min(0.95, pool[b + 7] * fadeIn * fadeOut);
        if (a < 0.01) continue;

        const sz = pool[b + 6] * (0.78 + u * 1.48);
        const q = pool[b + 10] | 0;
        const sx = (q % 2) * 256;
        const sy = ((q >> 1) & 1) * 256;

        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(pool[b], pool[b + 1]);
        ctx.rotate(pool[b + 8]);
        ctx.drawImage(foamAtlasImg, sx, sy, 256, 256, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }
      ctx.restore();
    }

    // 3. REAL PHOTOGRAPHIC DUAL-PHASE SURGING BREAKING BOW WAVE COLLAR (bow-surf-collar.png!)
    // Locked tightly onto the sharp steel prow — boils, swells outward & rolls continuously at 60fps!
    const bowTipY = boatCy - boatH * 0.492;
    const surgeMul = 1.0 + (phys.wakeIntensity - 0.58) * 0.22;
    const collarW = boatW * 2.08 * surgeMul;
    const collarH = collarW * COLLAR_ASPECT;
    if (bowSurfImg && bowTipY - collarH * 0.15 < stageH + 80 && bowTipY + collarH * 1.1 > -80) {
      ctx.save();
      ctx.translate(boatCx, bowTipY);
      ctx.rotate(phys.rollRad);

      // Anchored crisp primary breaking crest right at the crimson bow flare
      const breath = 1.0 + Math.sin(phys.simTime * 3.1) * 0.016;
      const w0 = collarW * breath;
      const h0 = collarH * breath;
      ctx.globalAlpha = Math.min(1, 0.92 + phys.wakeIntensity * 0.08);
      ctx.drawImage(bowSurfImg, -w0 * 0.5, -h0 * 0.082, w0, h0);

      // Two out-of-phase surging breaker waves rolling outward & aft off the steel prow!
      for (let k = 0; k < 2; k++) {
        const p = (flowPhase + k * 0.5) % 1.0;
        const env = Math.sin(p * Math.PI); // silky 0 -> 1 -> 0 cross-fade
        const sw = collarW * (1.0 + p * 0.11);
        const sh = collarH * (1.0 + p * 0.09);
        const dy = p * collarH * 0.12;
        ctx.globalAlpha = env * (0.48 + phys.wakeIntensity * 0.28);
        ctx.drawImage(bowSurfImg, -sw * 0.5, -sh * 0.082 + dy, sw, sh);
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
  let flowPhaseGL = 0;

  const rippleBuf = new Float32Array(RIPPLE_COUNT * 4);
  let rippleCursor = 0;
  let lastPointerRippleMs = 0;

  let glCanvas = null;
  let webglCtx = null;
  let ctx2d = null;
  let fallback2d = null;
  let oceanImg = null;
  let bowSurfImg = null;
  let foamAtlasImg = null;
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
        if (webglCtx.texBowSurf) webglCtx.gl.deleteTexture(webglCtx.texBowSurf);
        if (webglCtx.texFoamAtlas) webglCtx.gl.deleteTexture(webglCtx.texFoamAtlas);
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
    if (!fallback2d) fallback2d = createCanvas2DEngine(oceanImg, bowSurfImg, foamAtlasImg);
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
    flowPhaseGL += dt * (0.68 * phys.oceanSpeedMul);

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
      gl.uniform1i(webglCtx.uBowSurf, 1);
      gl.uniform1i(webglCtx.uFoamAtlas, 2);
      gl.uniform2f(webglCtx.uStageRes, stageW, stageH);
      gl.uniform1f(webglCtx.uTime, phys.simTime);
      gl.uniform1f(webglCtx.uOceanOffset, phys.oceanOffsetY);
      gl.uniform1f(webglCtx.uFlowPhase, flowPhaseGL);
      gl.uniform2f(webglCtx.uBoatPos, layout.cx / stageW, layout.cy / stageH);
      gl.uniform2f(webglCtx.uBoatSize, layout.w / stageW, layout.h / stageH);
      gl.uniform1f(webglCtx.uPropWash, phys.propellerWash);
      gl.uniform1f(webglCtx.uWakePower, phys.wakeIntensity);
      gl.uniform4fv(webglCtx.uRipples, rippleBuf);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    if (mode === 'canvas2d' && fallback2d && ctx2d) {
      fallback2d.render(ctx2d, stageW, stageH, dt, phys, layout.cx, layout.cy, layout.w, layout.h);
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
    loadImage(VESSEL_IMG_SRC),
    loadImage(BOW_SURF_SRC),
    loadImage(FOAM_ATLAS_SRC)
  ])
    .then(([oImg, vImg, bImg, fImg]) => {
      if (destroyed) return;
      oceanImg = oImg;
      bowSurfImg = bImg;
      foamAtlasImg = fImg;
      if (vImg.naturalWidth && vImg.naturalHeight) {
        vesselAspect = vImg.naturalWidth / vImg.naturalHeight;
      }

      let webglHealthy = false;
      if (mode === 'webgl' && webglCtx) {
        webglCtx.texOcean = uploadTexture(webglCtx.gl, 0, oImg, true);
        webglCtx.texBowSurf = uploadTexture(webglCtx.gl, 1, bImg, false);
        webglCtx.texFoamAtlas = uploadTexture(webglCtx.gl, 2, fImg, true);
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
