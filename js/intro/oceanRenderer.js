// Unified Monumental Full-Ship Living-Ocean Renderer (WebGL1 + Organic-Foam Canvas2D)
// Renders 3 synchronized layers in a single rAF tick:
//   1. Seamless infinitely-scrolling photographic deep ocean (ocean-deep-tile.jpg)
//   2. Roaring organic lacy sea-foam bow-breaking surf, Kelvin wake & boiling stern propeller wash
//      hugging the monumental flared steel bow (matching the visceral drama of ocean-bow-split.jpg!)
//   3. Razor-sharp complete AVANTE dark-gunmetal merchant vessel (vessel-full-top.png):
//      - IDLE: Colossal sharp bow & forecastle loom dead-center while the giant hull waits below
//      - FULL AHEAD: Entire 4:1 colossal ship (bow -> forecastle -> 3 cargo holds & 2 cranes ->
//        white bridge, orange lifeboats & crimson AVANTE funnel -> rounded stern) sails straight upward!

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
precision mediump float;

uniform sampler2D uOcean;
uniform vec2 uStageRes;
uniform float uTime;
uniform float uOceanOffset;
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

void main() {
  float aspect = uStageRes.x / max(uStageRes.y, 1.0);
  vec2 worldUv = vec2(vUv.x * aspect, vUv.y);
  float tileScale = aspect < 0.85 ? 1.50 : 1.15;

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
        rippleGlint += wave * ring * decay * 0.085;
      }
    }
  }

  // Dual-layer seamless infinite ocean advection
  vec2 uvPrimary = worldUv * tileScale - vec2(sin(uTime * 0.14) * 0.018, uOceanOffset) + rippleDisp;
  vec2 uvSwell = worldUv * (tileScale * 0.62) - vec2(-uTime * 0.012, uOceanOffset * 1.32 + 0.37) + rippleDisp * 0.6;

  vec3 colA = texture2D(uOcean, fract(uvPrimary)).rgb;
  vec3 colB = texture2D(uOcean, fract(uvSwell)).rgb;
  vec3 oceanCol = mix(colA, colB, 0.32);

  float swell = fbm(worldUv * 6.5 - vec2(uTime * 0.08, uOceanOffset * 5.2));
  oceanCol *= (0.90 + swell * 0.22);
  oceanCol += vec3(0.74, 0.89, 1.0) * rippleGlint;

  // Coordinates relative to monumental vessel center
  vec2 rel = vec2((vUv.x - uBoatPos.x) * aspect, vUv.y - uBoatPos.y);
  float halfW = max(0.01, uBoatSize.x * aspect * 0.44);
  float halfL = max(0.05, uBoatSize.y * 0.49);
  float absX = abs(rel.x);
  float distFromBow = rel.y + halfL;
  float distBehindStern = rel.y - halfL;

  // Exact flared bow-to-stern hull profile matching vessel-full-top.png
  float bowFrac = clamp(distFromBow / max(0.05, halfL * 0.56), 0.0, 1.0);
  float hullEdgeX = halfW * pow(smoothstep(0.0, 1.0, bowFrac), 0.72);
  // Taper slightly at rounded transom stern (last 10% of length)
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

  // 2. Dramatic roaring bow-breaking surf & billowing organic Kelvin wake (faithful to ocean-bow-split.jpg!)
  float foamTotal = 0.0;
  float fineSpray = 0.0;
  if (distFromBow > -0.04) {
    float aft = max(0.0, distFromBow);
    float warp = (fbm(vec2(absX * 13.0, rel.y * 11.0 - uOceanOffset * 15.0)) - 0.5) * (0.032 + aft * 0.085);
    float lacy = fbm(vec2(absX * 26.0 - warp * 9.0, rel.y * 22.0 - uOceanOffset * 25.0));
    float mist = vNoise(vec2(rel.x * 64.0, rel.y * 54.0 - uOceanOffset * 42.0));
    float crestWave = 0.52 + 0.48 * sin(aft * 32.0 - uOceanOffset * 22.0 + lacy * 4.5);

    // 2a. Intense turbulent bow-breaking collar flanking the sharp crimson prow (ocean-bow-split.jpg feel!)
    float outsideHull = max(0.0, absX - hullEdgeX * 0.90);
    float bowCollarBand = exp(-pow((outsideHull + warp * 0.55) / (0.055 + bowFrac * 0.145), 2.0))
                        * smoothstep(-0.025, 0.045, distFromBow)
                        * exp(-aft * (0.85 - uWakePower * 0.25));
    float bowFroth = smoothstep(0.24, 0.78, lacy * 0.68 + mist * 0.40) * crestWave;
    float turquoiseSub = bowCollarBand * smoothstep(0.18, 0.72, lacy) * 0.42;

    // 2b. Wide billowing Kelvin foam arms radiating off the flared bow shoulders
    float kelvinX = hullEdgeX * 0.96 + aft * 0.24 + warp * 1.15;
    float armWidth = 0.032 + aft * 0.115;
    float armDist = abs(absX - kelvinX);
    float armEnv = exp(-pow(armDist / max(0.016, armWidth), 2.0))
                 * smoothstep(0.01, 0.08, aft)
                 * exp(-aft * (1.20 - uWakePower * 0.42));
    float armLacy = smoothstep(0.32, 0.80, lacy * 0.70 + mist * 0.36) * crestWave;

    // 2c. Continuous hull-side white-water waterline foam along the cargo holds
    float hullRub = exp(-pow(outsideHull / (0.024 + aft * 0.016), 2.0))
                  * smoothstep(0.02, 0.08, aft)
                  * (1.0 - smoothstep(halfL * 1.92, halfL * 2.08, aft));
    float rubFoam = hullRub * smoothstep(0.28, 0.76, lacy * 0.62 + mist * 0.44) * (0.48 + uWakePower * 0.42);

    foamTotal += bowCollarBand * bowFroth * (0.68 + uWakePower * 0.52)
               + turquoiseSub
               + armEnv * armLacy * (0.48 + uWakePower * 0.56)
               + rubFoam * 0.58;
    fineSpray += (bowCollarBand + armEnv) * smoothstep(0.60, 0.90, mist) * 0.38;
  }

  // 3. Massive boiling frothy stern propeller cavitation wake directly behind rudder
  if (distBehindStern > -0.06) {
    float aftS = max(0.0, distBehindStern);
    float churnWarp = (fbm(vec2(rel.x * 16.0, rel.y * 14.0 - uOceanOffset * 28.0)) - 0.5) * (0.028 + aftS * 0.075);
    float washWidth = halfW * (0.48 + 0.34 * uPropWash) + aftS * (0.095 + 0.06 * uPropWash);
    float centerBand = exp(-pow((absX + churnWarp * 0.70) / max(0.016, washWidth), 2.0));
    float startMask = smoothstep(-0.05, 0.025, distBehindStern);
    float lengthDecay = exp(-aftS * (1.85 - uPropWash * 0.95));

    float churn1 = fbm(vec2(rel.x * 34.0, rel.y * 26.0 - uOceanOffset * 38.0));
    float churn2 = vNoise(vec2(rel.x * 74.0, rel.y * 62.0 - uOceanOffset * 58.0));
    float frothy = smoothstep(0.22 - uPropWash * 0.10, 0.76, churn1 * 0.62 + churn2 * 0.46);
    float propCore = exp(-pow(absX / max(0.012, halfW * 0.52), 2.0)) * exp(-aftS * 6.0) * startMask * (0.60 + 0.40 * churn1);

    foamTotal += centerBand * startMask * lengthDecay * (frothy * (0.52 + uPropWash * 0.82) + churn1 * 0.28)
               + propCore * (0.42 + uPropWash * 0.62);
    fineSpray += centerBand * startMask * lengthDecay * smoothstep(0.60, 0.90, churn2) * (0.34 + uPropWash * 0.36);
  }

  foamTotal = clamp(foamTotal + fineSpray, 0.0, 0.95);
  // Real Atlantic/Orinoco aerated ocean surf color: deep turquoise subsurface -> icy foam-white crests
  vec3 subsurface = vec3(0.20, 0.44, 0.54);
  vec3 crestWhite = vec3(0.90, 0.95, 0.98);
  vec3 foamCol = mix(subsurface, crestWhite, smoothstep(0.14, 0.68, foamTotal));
  oceanCol = mix(oceanCol, foamCol, smoothstep(0.03, 0.82, foamTotal) * 0.88);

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

function uploadOceanTexture(gl, image) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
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
    canvas, gl, program, vbo, tex: null,
    uOcean: gl.getUniformLocation(program, 'uOcean'),
    uStageRes: gl.getUniformLocation(program, 'uStageRes'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uOceanOffset: gl.getUniformLocation(program, 'uOceanOffset'),
    uBoatPos: gl.getUniformLocation(program, 'uBoatPos'),
    uBoatSize: gl.getUniformLocation(program, 'uBoatSize'),
    uPropWash: gl.getUniformLocation(program, 'uPropWash'),
    uWakePower: gl.getUniformLocation(program, 'uWakePower'),
    uRipples: gl.getUniformLocation(program, 'uRipples')
  };
}

// Fast deterministic value noise for baking realistic frothy lacy sea-foam sprites once at boot
function sHash(x, y, seed) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function sNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = sHash(ix, iy, seed);
  const b = sHash(ix + 1, iy, seed);
  const c = sHash(ix, iy + 1, seed);
  const d = sHash(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function bakeOrganicFoamSprites() {
  // Bake 4 distinct wispy, frothy, lacy sea-foam spray stamps (96x96) — ZERO round airbrush blobs!
  const sprites = [];
  const S = 96;
  const half = S * 0.5;
  for (let v = 0; v < 4; v++) {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    const seed = 11.3 + v * 37.9;
    const stretchY = v < 2 ? 1.32 : 0.94;

    for (let y = 0; y < S; y++) {
      const ny = (y - half) / (half * stretchY);
      for (let x = 0; x < S; x++) {
        const nx = (x - half) / half;
        const dist = Math.hypot(nx, ny);
        const o = (y * S + x) * 4;
        if (dist >= 1.0) {
          d[o + 3] = 0;
          continue;
        }
        const falloff = Math.pow(1 - dist, 1.75);
        const n1 = sNoise(x * 0.085, y * 0.085, seed);
        const n2 = sNoise(x * 0.21 + 5.2, y * 0.21 + 8.1, seed + 4);
        const n3 = sNoise(x * 0.44 + 1.9, y * 0.44 + 3.4, seed + 9);
        const fbm = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;

        const froth = Math.max(0, Math.min(1, (fbm - 0.34) / 0.48));
        const lacyCrest = Math.pow(froth, 1.45);
        const density = falloff * (0.16 * fbm + 0.96 * lacyCrest);
        const alpha = Math.max(0, Math.min(1, density * 1.32));

        const crest = Math.min(1, froth * 1.48);
        d[o] = Math.round(78 + crest * 174);      // R: crisp sea-teal subsurface -> brilliant foam white
        d[o + 1] = Math.round(146 + crest * 107); // G
        d[o + 2] = Math.round(172 + crest * 83);  // B
        d[o + 3] = Math.round(alpha * 242);
      }
    }
    ctx.putImageData(img, 0, 0);
    sprites.push(c);
  }
  return sprites;
}

// Photorealistic Organic-Foam Canvas 2D Engine (ZERO geometric bars, ZERO smooth circles, ZERO GC)
function createCanvas2DEngine(oceanImg) {
  const sprites = bakeOrganicFoamSprites();
  const MAX_P = 360;
  // Particle fields: [x, y, vx, vy, age, life, size0, alpha, rot, vrot, spriteIdx]
  const STRIDE = 11;
  const pool = new Float32Array(MAX_P * STRIDE);
  let cursor = 0;
  let emitAcc = 0;
  let seeded = false;
  let pattern = null;

  function spawn(x, y, vx, vy, life, size0, alpha, spriteIdx) {
    const b = cursor * STRIDE;
    pool[b] = x;
    pool[b + 1] = y;
    pool[b + 2] = vx;
    pool[b + 3] = vy;
    pool[b + 4] = 0.001;
    pool[b + 5] = life;
    pool[b + 6] = size0;
    pool[b + 7] = alpha;
    pool[b + 8] = (Math.random() - 0.5) * 0.8;
    pool[b + 9] = (Math.random() - 0.5) * 0.28;
    pool[b + 10] = spriteIdx;
    cursor = (cursor + 1) % MAX_P;
  }

  function clearPool() {
    pool.fill(0);
    seeded = false;
  }

  function emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, preAgeFrac = 0) {
    const bowY = boatCy - boatH * 0.49;
    const sternY = boatCy + boatH * 0.485;
    const speedPx = 128 * phys.oceanSpeedMul;
    const halfW = boatW * 0.43;

    // 1. Roaring Port & Starboard Bow-Breaking Surf (traced tightly along the flared steel prow!)
    if (bowY < stageH + 140 && bowY + boatH * 0.34 > -140) {
      for (const side of [-1, 1]) {
        const bowT = Math.random(); // 0 at razor tip -> 1 at forecastle shoulder
        const flareX = halfW * Math.pow(bowT, 0.72);
        // Scale lateral spread proportionally to beam so mobile (390px) keeps lush bow surf inside frame!
        const spreadVx = side * boatW * (0.075 + phys.wakeIntensity * 0.095 + Math.random() * 0.045);
        const vy = speedPx * (0.86 + Math.random() * 0.22);
        const life = 0.85 + phys.wakeIntensity * 0.78 + Math.random() * 0.32;
        const age = preAgeFrac * life;
        const sx = boatCx + side * (flareX * 0.94 + Math.random() * boatW * 0.06) + spreadVx * age;
        const sy = bowY + bowT * boatH * 0.25 + vy * age;
        spawn(
          sx, sy,
          spreadVx * (0.84 - preAgeFrac * 0.24),
          vy,
          life,
          boatW * (0.26 + Math.random() * 0.32),
          (0.36 + phys.wakeIntensity * 0.42) * (0.78 + Math.random() * 0.30),
          (Math.random() * 4) | 0
        );
        if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
      }
    }

    // 2. Hull-side white water streaks hugging visible cargo holds & midship gunwales
    const visTop = Math.max(bowY + boatH * 0.22, -80);
    const visBot = Math.min(sternY - boatH * 0.06, stageH + 80);
    if (visBot > visTop) {
      const side = Math.random() >= 0.5 ? 1 : -1;
      const life = 0.56 + Math.random() * 0.34;
      const age = preAgeFrac * life;
      const vx = side * boatW * (0.032 + phys.wakeIntensity * 0.042 + Math.random() * 0.024);
      const vy = speedPx * 0.96;
      const sy0 = visTop + Math.random() * (visBot - visTop);
      spawn(
        boatCx + side * (halfW * 1.01 + boatW * 0.02) + vx * age,
        sy0 + vy * age,
        vx, vy, life,
        boatW * (0.20 + Math.random() * 0.20),
        0.26 + phys.wakeIntensity * 0.26,
        (Math.random() * 2) | 0
      );
      if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
    }

    // 3. Massive Boiling Stern Propeller Cavitation Trail (continuous staggered column directly behind rudder!)
    if (sternY < stageH + 260 && sternY > -320) {
      const propCount = phys.propellerWash > 0.45 ? 4 : 2;
      for (let k = 0; k < propCount; k++) {
        const rx = Math.random() - 0.5;
        const life = 1.05 + phys.propellerWash * 1.15 + Math.random() * 0.35;
        const age = preAgeFrac * life;
        const trailOffset = (k / propCount) * boatW * 0.55;
        const vx = rx * boatW * (0.055 + phys.propellerWash * 0.085);
        const vy = speedPx * (0.76 + Math.random() * 0.34);
        spawn(
          boatCx + rx * boatW * (0.34 + phys.propellerWash * 0.22) + vx * age,
          sternY - 4 + trailOffset + Math.random() * 14 + vy * age,
          vx, vy, life,
          boatW * (0.36 + Math.random() * 0.40 + phys.propellerWash * 0.22),
          (0.36 + phys.propellerWash * 0.48) * (0.74 + Math.random() * 0.34),
          2 + ((Math.random() * 2) | 0)
        );
        if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
      }
    }
  }

  function render(ctx, stageW, stageH, dt, phys, boatCx, boatCy, boatW, boatH) {
    const dprX = ctx.canvas.width / Math.max(1, stageW);
    const dprY = ctx.canvas.height / Math.max(1, stageH);

    // Pre-populate roaring living bow surf on frame 0 so the giant prow is splitting white surf immediately!
    if (!seeded) {
      seeded = true;
      for (let i = 0; i < 64; i++) {
        emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, i / 64);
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

    // 2. Emit continuous organic frothy surf & propeller cavitation sets
    emitAcc += dt * (38 + phys.propellerWash * 64);
    while (emitAcc >= 1) {
      emitAcc -= 1;
      emitOneWaveSet(stageH, boatCx, boatCy, boatW, boatH, phys, 0);
    }

    // 3. Draw organic lacy sea-foam stamps (aerated teal subsurface + frothy white crests)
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
      const fadeIn = Math.min(1, u * 7);
      const fadeOut = Math.pow(1 - u, 1.42);
      const a = pool[b + 7] * fadeIn * fadeOut;
      if (a < 0.008) continue;

      const sz = pool[b + 6] * (0.76 + u * 1.90);
      const sprite = sprites[pool[b + 10] | 0];

      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(pool[b], pool[b + 1]);
      ctx.rotate(pool[b + 8]);
      ctx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    }
    ctx.restore();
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
    // Monumental, imposing beam matching the beloved massive bow presence of ocean-bow-split.jpg!
    const baseW = isMobile
      ? Math.min(stageW * 0.72, 300)
      : Math.min(stageW * 0.355, stageH * 0.57, 520);
    const baseH = baseW / vesselAspect;
    const cx = stageW * 0.50; // Dead-center monumental symmetry on BOTH desktop & mobile!
    const idleBowY = isMobile ? stageH * 0.14 : stageH * 0.205;
    const baseCy = idleBowY + baseH * 0.50;
    // Full-length northward travel: bow -> holds & cranes -> white bridge & funnel -> stern clear the lens!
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
        if (webglCtx.tex) webglCtx.gl.deleteTexture(webglCtx.tex);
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

  Promise.all([loadImage(OCEAN_TILE_SRC), loadImage(VESSEL_IMG_SRC)])
    .then(([oImg, vImg]) => {
      if (destroyed) return;
      oceanImg = oImg;
      if (vImg.naturalWidth && vImg.naturalHeight) {
        vesselAspect = vImg.naturalWidth / vImg.naturalHeight;
      }

      let webglHealthy = false;
      if (mode === 'webgl' && webglCtx) {
        webglCtx.tex = uploadOceanTexture(webglCtx.gl, oImg);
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
