// Unified Full-Ship Living-Ocean Renderer (WebGL1 + Photorealistic Organic-Foam Canvas2D)
// Renders 3 synchronized layers in a single rAF tick:
//   1. Seamless infinitely-scrolling photographic deep ocean (ocean-deep-tile.jpg)
//   2. Organic lacy sea-foam Kelvin V-wake, bow whiskers & boiling stern propeller wash
//      (ZERO geometric bars, ZERO airbrush blobs — real frothy maritime spray texture!)
//   3. Razor-sharp complete Handymax bulk carrier (vessel-full-top.png) with water shadow,
//      maritime roll/heave, interactive pull-to-sail response, and Full Ahead northward departure!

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
  float tileScale = aspect < 0.85 ? 1.55 : 1.18;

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
  vec2 uvPrimary = worldUv * tileScale - vec2(sin(uTime * 0.14) * 0.02, uOceanOffset) + rippleDisp;
  vec2 uvSwell = worldUv * (tileScale * 0.62) - vec2(-uTime * 0.012, uOceanOffset * 1.32 + 0.37) + rippleDisp * 0.6;

  vec3 colA = texture2D(uOcean, fract(uvPrimary)).rgb;
  vec3 colB = texture2D(uOcean, fract(uvSwell)).rgb;
  vec3 oceanCol = mix(colA, colB, 0.32);

  float swell = fbm(worldUv * 6.5 - vec2(uTime * 0.08, uOceanOffset * 5.2));
  oceanCol *= (0.90 + swell * 0.22);
  oceanCol += vec3(0.74, 0.89, 1.0) * rippleGlint;

  // Coordinates relative to vessel center
  vec2 rel = vec2((vUv.x - uBoatPos.x) * aspect, vUv.y - uBoatPos.y);
  float halfW = max(0.01, uBoatSize.x * aspect * 0.48);
  float halfL = max(0.05, uBoatSize.y * 0.48);
  float absX = abs(rel.x);
  float distFromBow = rel.y + halfL;
  float distBehindStern = rel.y - halfL;

  // 1. Soft directional water shadow cast toward port-aft
  vec2 shRel = rel + vec2(halfW * 0.36, -halfW * 0.14);
  float hullShapeX = abs(shRel.x) / max(0.005, halfW * (1.0 - 0.55 * pow(clamp(abs(shRel.y) / halfL, 0.0, 1.0), 3.2)));
  float hullShapeY = abs(shRel.y) / (halfL * 1.01);
  float shadowMask = (1.0 - smoothstep(0.86, 1.24, hullShapeX)) * (1.0 - smoothstep(0.92, 1.06, hullShapeY));
  oceanCol *= (1.0 - shadowMask * 0.46);

  // 2. Organic lacy bow whiskers & feathered Kelvin wake (warped by multi-octave FBM!)
  float foamTotal = 0.0;
  float fineSpray = 0.0;
  if (distFromBow > -0.02) {
    float aft = max(0.0, distFromBow);
    // Domain-warp the wake boundary organically so it NEVER looks like straight lines!
    float warp = (fbm(vec2(absX * 16.0, rel.y * 14.0 - uOceanOffset * 16.0)) - 0.5) * (0.022 + aft * 0.085);
    float hullCurve = halfW * smoothstep(0.0, halfL * 0.32, aft);
    float kelvinX = hullCurve * 0.90 + aft * 0.28 + warp;
    float armWidth = 0.016 + aft * 0.095;
    float armDist = abs(absX - kelvinX);

    float lacy = fbm(vec2(absX * 36.0 - warp * 12.0, rel.y * 28.0 - uOceanOffset * 26.0));
    float mist = vNoise(vec2(rel.x * 78.0, rel.y * 66.0 - uOceanOffset * 44.0));
    float waveCrest = 0.55 + 0.45 * sin(aft * 44.0 - uOceanOffset * 24.0 + lacy * 4.2);

    float bowFade = smoothstep(-0.004, 0.042, distFromBow) * exp(-aft * (2.35 - uWakePower * 0.85));
    float armEnv = exp(-pow(armDist / max(0.010, armWidth), 2.0)) * bowFade;
    // Cellular lacy breakup: high-threshold foam veins + airy turquoise under-sheen
    float lacyFoam = smoothstep(0.36, 0.82, lacy * 0.72 + mist * 0.36) * waveCrest;
    float aeratedSheen = armEnv * lacy * 0.36;

    // Hugging bow-cut spray right along the sharp steel bow flare
    float sideHug = exp(-pow(max(0.0, absX - hullCurve * 0.95) / (0.015 + aft * 0.018), 2.0))
                  * smoothstep(0.0, 0.025, aft)
                  * (1.0 - smoothstep(halfL * 1.45, halfL * 2.05, aft));
    float bowSplash = sideHug * smoothstep(0.28, 0.78, lacy * 0.65 + mist * 0.45) * (0.45 + uWakePower * 0.65);

    foamTotal += armEnv * lacyFoam * (0.52 + uWakePower * 0.68) + aeratedSheen + bowSplash * 0.62;
    fineSpray += armEnv * smoothstep(0.62, 0.92, mist) * 0.35;
  }

  // 3. Churning frothy stern propeller cavitation trail
  if (distBehindStern > -0.05) {
    float aftS = max(0.0, distBehindStern);
    float churnWarp = (fbm(vec2(rel.x * 20.0, rel.y * 18.0 - uOceanOffset * 28.0)) - 0.5) * (0.018 + aftS * 0.065);
    float washWidth = halfW * (0.36 + 0.34 * uPropWash) + aftS * (0.075 + 0.06 * uPropWash);
    float centerBand = exp(-pow((absX + churnWarp * 0.65) / max(0.010, washWidth), 2.0));
    float startMask = smoothstep(-0.04, 0.02, distBehindStern);
    float lengthDecay = exp(-aftS * (2.5 - uPropWash * 1.35));

    float churn1 = fbm(vec2(rel.x * 42.0, rel.y * 32.0 - uOceanOffset * 38.0));
    float churn2 = vNoise(vec2(rel.x * 84.0, rel.y * 72.0 - uOceanOffset * 58.0));
    float frothy = smoothstep(0.28 - uPropWash * 0.12, 0.80, churn1 * 0.62 + churn2 * 0.46);
    float propCore = exp(-pow(absX / max(0.008, halfW * 0.44), 2.0)) * exp(-aftS * 8.5) * startMask * (0.55 + 0.45 * churn1);

    foamTotal += centerBand * startMask * lengthDecay * (frothy * (0.40 + uPropWash * 0.85) + churn1 * 0.22) + propCore * uPropWash * 0.65;
    fineSpray += centerBand * startMask * lengthDecay * smoothstep(0.64, 0.92, churn2) * (0.28 + uPropWash * 0.35);
  }

  foamTotal = clamp(foamTotal + fineSpray, 0.0, 0.92);
  // Real aerated ocean foam color: deep sea-teal subsurface -> icy frothy white crests
  vec3 subsurface = vec3(0.18, 0.40, 0.50);
  vec3 crestWhite = vec3(0.86, 0.93, 0.96);
  vec3 foamCol = mix(subsurface, crestWhite, smoothstep(0.16, 0.72, foamTotal));
  oceanCol = mix(oceanCol, foamCol, smoothstep(0.04, 0.85, foamTotal) * 0.84);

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
    const stretchY = v < 2 ? 1.35 : 0.95; // elongated foam streaks + turbulent eddies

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
        const falloff = Math.pow(1 - dist, 1.85);
        const n1 = sNoise(x * 0.085, y * 0.085, seed);
        const n2 = sNoise(x * 0.21 + 5.2, y * 0.21 + 8.1, seed + 4);
        const n3 = sNoise(x * 0.44 + 1.9, y * 0.44 + 3.4, seed + 9);
        const fbm = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;

        // Lacy cellular froth pattern (veins & droplets, translucent teal edge -> crisp white crest)
        const froth = Math.max(0, Math.min(1, (fbm - 0.30) / 0.54));
        const density = falloff * (0.28 * fbm + 0.85 * froth * froth);
        const alpha = Math.max(0, Math.min(1, density * 1.15));

        const crest = Math.min(1, froth * 1.3);
        d[o] = Math.round(72 + crest * 168);     // R: deep aerated teal -> icy foam white
        d[o + 1] = Math.round(134 + crest * 112); // G
        d[o + 2] = Math.round(162 + crest * 90);  // B
        d[o + 3] = Math.round(alpha * 220);
      }
    }
    ctx.putImageData(img, 0, 0);
    sprites.push(c);
  }
  return sprites;
}

// Photorealistic Organic-Foam Canvas 2D Engine (ZERO geometric V-lines, ZERO smooth circles, ZERO GC)
function createCanvas2DEngine(oceanImg) {
  const sprites = bakeOrganicFoamSprites();
  const MAX_P = 280;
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
    pool[b + 8] = (Math.random() - 0.5) * 0.7;
    pool[b + 9] = (Math.random() - 0.5) * 0.25;
    pool[b + 10] = spriteIdx;
    cursor = (cursor + 1) % MAX_P;
  }

  function clearPool() {
    pool.fill(0);
    seeded = false;
  }

  function emitOneWaveSet(boatCx, boatCy, boatW, boatH, phys, preAgeFrac = 0) {
    const bowY = boatCy - boatH * 0.455;
    const sternY = boatCy + boatH * 0.475;
    const speedPx = 112 * phys.oceanSpeedMul;
    const r1 = Math.random() - 0.5;
    const r2 = Math.random();

    // 1. Port & Starboard Bow-Cut Kelvin Spray (natural frothy breaking crests, NO solid straight bar!)
    for (const side of [-1, 1]) {
      const jitterY = Math.random() * boatH * 0.14;
      const spreadVx = side * (30 + phys.wakeIntensity * 34 + Math.random() * 14);
      const vy = speedPx * (0.86 + Math.random() * 0.18);
      const life = 0.95 + phys.wakeIntensity * 0.85 + Math.random() * 0.35;
      const age = preAgeFrac * life;
      const sx = boatCx + side * (boatW * (0.18 + (jitterY / boatH) * 0.9)) + spreadVx * age;
      const sy = bowY + boatH * 0.04 + jitterY + vy * age;
      spawn(
        sx, sy,
        spreadVx * (0.88 - preAgeFrac * 0.25),
        vy,
        life,
        boatW * (0.28 + Math.random() * 0.34),
        (0.24 + phys.wakeIntensity * 0.34) * (0.75 + Math.random() * 0.35),
        (Math.random() * 4) | 0
      );
      if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
    }

    // 2. Hull-side waterline white foam streaks hugging midship
    if (r2 > 0.35) {
      const side = r1 >= 0 ? 1 : -1;
      const life = 0.55 + Math.random() * 0.35;
      const age = preAgeFrac * life;
      const vx = side * (10 + Math.random() * 12);
      const vy = speedPx * 0.95;
      spawn(
        boatCx + side * boatW * 0.48 + vx * age,
        boatCy + (Math.random() - 0.5) * boatH * 0.55 + vy * age,
        vx, vy, life,
        boatW * (0.18 + Math.random() * 0.18),
        0.18 + phys.wakeIntensity * 0.22,
        (Math.random() * 2) | 0
      );
      if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
    }

    // 3. Boiling Stern Propeller Cavitation Trail (layered frothy turbulence directly behind rudder)
    const propCount = phys.propellerWash > 0.45 ? 2 : 1;
    for (let k = 0; k < propCount; k++) {
      const rx = (Math.random() - 0.5);
      const life = 0.95 + phys.propellerWash * 1.15 + Math.random() * 0.35;
      const age = preAgeFrac * life;
      const vx = rx * (14 + phys.propellerWash * 28);
      const vy = speedPx * (0.72 + Math.random() * 0.36);
      spawn(
        boatCx + rx * boatW * (0.24 + phys.propellerWash * 0.20) + vx * age,
        sternY - 4 + Math.random() * 12 + vy * age,
        vx, vy, life,
        boatW * (0.34 + Math.random() * 0.40 + phys.propellerWash * 0.26),
        (0.26 + phys.propellerWash * 0.46) * (0.72 + Math.random() * 0.38),
        2 + ((Math.random() * 2) | 0)
      );
      if (age > 0) pool[((cursor - 1 + MAX_P) % MAX_P) * STRIDE + 4] = age;
    }
  }

  function render(ctx, stageW, stageH, dt, phys, boatCx, boatCy, boatW, boatH) {
    const dprX = ctx.canvas.width / Math.max(1, stageW);
    const dprY = ctx.canvas.height / Math.max(1, stageH);

    // Pre-populate natural living wake on frame 0 so the ocean is already alive immediately!
    if (!seeded) {
      seeded = true;
      for (let i = 0; i < 44; i++) {
        emitOneWaveSet(boatCx, boatCy, boatW, boatH, phys, i / 44);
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

    // 2. Emit continuous organic frothy wake sets
    emitAcc += dt * (28 + phys.propellerWash * 62);
    while (emitAcc >= 1) {
      emitAcc -= 1;
      emitOneWaveSet(boatCx, boatCy, boatW, boatH, phys, 0);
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
      const fadeOut = Math.pow(1 - u, 1.45);
      const a = pool[b + 7] * fadeIn * fadeOut;
      if (a < 0.008) continue;

      const sz = pool[b + 6] * (0.72 + u * 1.85);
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
  let vesselAspect = 224 / 1080;

  function computeVesselLayout(stageW, stageH, phys) {
    const isMobile = stageW < 960;
    const baseH = isMobile
      ? Math.min(stageH * 0.44, 390)
      : Math.min(stageH * 0.74, 720);
    const baseW = baseH * vesselAspect;
    const cx = isMobile ? stageW * 0.50 : stageW * 0.66;
    const baseCy = isMobile ? stageH * 0.365 : stageH * 0.50;
    const cy = baseCy - phys.advanceNorm * stageH + phys.heavePx;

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

    const phys = physics.step(dt);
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
  function startSailAway() { physics.triggerSail(); start(); }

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
      if (!stage.classList.contains('is-hidden')) {
        start();
      }
    })
    .catch(() => {
      disposeWebGL();
      vesselRig?.classList.add('is-ready');
    });

  function destroy() {
    destroyed = true;
    pause();
    stage.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);
    disposeWebGL();
    stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
  }

  return {
    start, pause, restartEntrance, setPull, releasePull, startSailAway, addRipple, destroy,
    isWebGLActive: () => ready && mode !== 'none'
  };
}
