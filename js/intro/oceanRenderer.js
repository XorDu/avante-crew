// Raw WebGL1 Living-Ocean Cinemagraph Engine for AVANTE Crew
// Primary path: synchronized left/right raw WebGL1 curtains running a dual-phase
// seamless flowmap shader with hull-mask protection, foam shimmer, interactive
// ripples, portrait crop bias, and gentle maritime heave/roll.
// Resilient fallback: if WebGL is unavailable, loses context, or fails the
// first-frame render health probe (e.g. headless SwiftShader), transparently
// engages an identical dual-phase flowmap Canvas 2D engine with native 1344x756
// masked steel-hull compositing.

const PHOTO_SRC = './assets/media/ocean-bow-split.jpg';
const MASK_SRC = './assets/media/ocean-bow-mask.png';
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

uniform sampler2D uPhoto;
uniform sampler2D uMask;
uniform vec2 uStageRes;
uniform vec2 uImageRes;
uniform float uHalf;
uniform float uTime;
uniform float uCropBiasY;
uniform float uIntroZoom;
uniform vec4 uRipples[4];

varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * valueNoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float lumaOf(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 stageToImageUv(vec2 stageUv) {
  float viewAspect = uStageRes.x / max(uStageRes.y, 1.0);
  float imgAspect = uImageRes.x / max(uImageRes.y, 1.0);

  vec2 scale;
  if (viewAspect > imgAspect) {
    scale = vec2(1.0, imgAspect / viewAspect);
  } else {
    scale = vec2(viewAspect / imgAspect, 1.0);
  }

  float biasZoom = 1.0 - abs(uCropBiasY) * 2.15;
  float heaveScale = 1.009 + 0.004 * sin(uTime * 0.48);
  float totalZoom = max(1.0, heaveScale * uIntroZoom);
  scale *= (biasZoom / totalZoom);

  // Subtle vessel roll (<= 0.22 deg) around bow-center pivot
  float rollRad = 0.0038 * sin(uTime * 0.36 + 0.7);
  float cr = cos(rollRad);
  float sr = sin(rollRad);

  vec2 centered = stageUv - vec2(0.5, 0.5);
  vec2 ar = vec2(centered.x * viewAspect, centered.y);
  vec2 rotAr = vec2(ar.x * cr - ar.y * sr, ar.x * sr + ar.y * cr);
  vec2 rotCentered = vec2(rotAr.x / max(viewAspect, 0.001), rotAr.y);

  float heaveY = 0.0018 * sin(uTime * 0.62);
  vec2 uv = rotCentered * scale + vec2(0.5, 0.5 + uCropBiasY + heaveY);
  return clamp(uv, vec2(0.002), vec2(0.998));
}

void main() {
  vec2 stageUv = vec2(vUv.x * 0.5 + uHalf * 0.5, vUv.y);
  vec2 imgUv = stageToImageUv(stageUv);

  float hullMask = texture2D(uMask, imgUv).r;
  float waterMask = 1.0 - smoothstep(0.12, 0.88, hullMask);
  vec3 baseCol = texture2D(uPhoto, imgUv).rgb;

  // Keep solid steel hull 100% razor-sharp with zero distortion
  if (waterMask <= 0.004) {
    gl_FragColor = vec4(baseCol, 1.0);
    return;
  }

  float dx = imgUv.x - 0.5;
  float absDx = abs(dx);
  float dyBow = imgUv.y - 0.255;

  // Bow-wake V-envelope flanking the advancing steel bow
  float wakeEnvelopeY = smoothstep(-0.08, 0.14, dyBow);
  float expectedHullHalf = clamp(max(0.0, dyBow) * 0.28 + 0.025, 0.02, 0.22);
  float distFromHull = max(0.0, absDx - expectedHullHalf);
  float wakeBand = wakeEnvelopeY * exp(-distFromHull * 6.8);
  float baseLuma = lumaOf(baseCol);
  float foamFactor = smoothstep(0.46, 0.80, baseLuma);

  // Smooth continuous symmetry factor across x = 0.5 (zero centerline seam above bow)
  float smoothSide = clamp(dx * 22.0, -1.0, 1.0);

  // Multi-octave organic ocean swell turbulence (continuous across centerline)
  vec2 swellCoord = imgUv * vec2(7.5, 9.0) - vec2(smoothSide * uTime * 0.14, uTime * 0.72);
  float n1 = fbm(swellCoord);
  float n2 = fbm(imgUv * vec2(12.0, 14.0) - vec2(-smoothSide * uTime * 0.11, uTime * 1.08) + vec2(3.7, 9.2));
  vec2 eddy = vec2(n1 - 0.5, n2 - 0.5);

  // Downward ocean current (+v) + outward lateral bow-wake spread + organic eddies
  float downSpeed = mix(0.075, 0.132, clamp(wakeBand * 0.85 + foamFactor * 0.45, 0.0, 1.0));
  float spreadSpeed = smoothSide * (0.048 * wakeBand + 0.024 * foamFactor) * smoothstep(0.005, 0.045, absDx);
  vec2 flow = vec2(spreadSpeed, downSpeed);
  flow += eddy * mix(vec2(0.036, 0.044), vec2(0.050, 0.058), wakeBand);

  // Interactive cursor/touch water ripples
  vec2 rippleDisp = vec2(0.0);
  float rippleGlint = 0.0;
  float viewAspect = uStageRes.x / max(uStageRes.y, 1.0);
  for (int i = 0; i < 4; i++) {
    vec4 rp = uRipples[i];
    if (rp.w > 0.001) {
      float age = max(0.0, uTime - rp.z);
      if (age < 2.2) {
        vec2 d = stageUv - rp.xy;
        d.x *= viewAspect;
        float dist = length(d);
        float radius = age * 0.24;
        float ring = exp(-pow((dist - radius) * 14.0, 2.0));
        float wave = sin(dist * 64.0 - age * 11.0);
        float decay = exp(-age * 1.85) * exp(-dist * 3.8) * rp.w;
        vec2 dir = dist > 0.0005 ? (d / dist) : vec2(0.0);
        rippleDisp += dir * (wave * ring * decay * 0.012);
        rippleGlint += wave * ring * decay * 0.09;
      }
    }
  }

  // Dual-phase triangle-wave crossfade with spatial phase jitter (seamless endless loop)
  float cycleRate = 0.44;
  float phaseJitter = fbm(imgUv * 3.6) * 0.28;
  float p0 = fract(uTime * cycleRate + phaseJitter);
  float p1 = fract(uTime * cycleRate + phaseJitter + 0.5);
  float blend = abs(p0 * 2.0 - 1.0);

  vec2 uv0 = clamp(imgUv - flow * (p0 - 0.5) + rippleDisp, vec2(0.002), vec2(0.998));
  vec2 uv1 = clamp(imgUv - flow * (p1 - 0.5) + rippleDisp, vec2(0.002), vec2(0.998));

  // Hull-edge guard: never pull dark hull pixels into adjacent foam wake
  float m0 = texture2D(uMask, uv0).r;
  float m1 = texture2D(uMask, uv1).r;
  vec3 c0 = mix(texture2D(uPhoto, uv0).rgb, baseCol, smoothstep(0.16, 0.52, m0));
  vec3 c1 = mix(texture2D(uPhoto, uv1).rgb, baseCol, smoothstep(0.16, 0.52, m1));
  vec3 waterCol = mix(c0, c1, blend);

  // Moving ocean-swell specular highlights & bright foam wake shimmer (continuous across x=0.5)
  float swellWave = fbm(vec2(absDx * 11.0, imgUv.y * 15.0) - vec2(uTime * 0.18, uTime * 1.32));
  float fineRipple = valueNoise(vec2(imgUv.x * 28.0, imgUv.y * 34.0) - vec2(smoothSide * uTime * 0.25, uTime * 2.2));
  float darkWaterMod = (swellWave - 0.48) * 0.22 + (fineRipple - 0.5) * 0.09;

  float waterLuma = lumaOf(waterCol);
  float liveFoam = smoothstep(0.50, 0.85, waterLuma);
  float foamSparkle = (fineRipple - 0.46) * 0.26 * liveFoam + (swellWave - 0.5) * 0.14 * wakeBand;

  vec3 oceanTint = vec3(0.86, 0.96, 1.06);
  waterCol += oceanTint * (darkWaterMod * (1.0 - liveFoam * 0.65) + foamSparkle + rippleGlint);
  waterCol = clamp(waterCol * (1.0 + (swellWave - 0.5) * 0.14), 0.0, 1.0);

  gl_FragColor = vec4(mix(baseCol, waterCol, waterMask), 1.0);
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

function uploadNpotTexture(gl, unit, image) {
  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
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

function createCurtainWebGL(canvas, halfIndex) {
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
    canvas,
    gl,
    program,
    vbo,
    halfIndex,
    textures: [],
    uPhoto: gl.getUniformLocation(program, 'uPhoto'),
    uMask: gl.getUniformLocation(program, 'uMask'),
    uStageRes: gl.getUniformLocation(program, 'uStageRes'),
    uImageRes: gl.getUniformLocation(program, 'uImageRes'),
    uHalf: gl.getUniformLocation(program, 'uHalf'),
    uTime: gl.getUniformLocation(program, 'uTime'),
    uCropBiasY: gl.getUniformLocation(program, 'uCropBiasY'),
    uIntroZoom: gl.getUniformLocation(program, 'uIntroZoom'),
    uRipples: gl.getUniformLocation(program, 'uRipples')
  };
}

// Smooth value noise for Canvas 2D twin flowmap engine
function jsHash(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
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

function jsFbm(x, y) {
  return (
    0.58 * jsNoise(x, y) +
    0.29 * jsNoise(x * 2.03 + 17.1, y * 2.03 + 31.7) +
    0.13 * jsNoise(x * 4.11 + 5.3, y * 4.11 + 11.9)
  );
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Twin Canvas2D Dual-Phase Flowmap Cinemagraph + Full-Res Masked Steel Hull
function createCanvas2DFallback(photoImg, maskImg) {
  const W = 640;
  const H = 360;
  const total = W * H;

  const srcC = document.createElement('canvas');
  srcC.width = W;
  srcC.height = H;
  const srcCtx = srcC.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(photoImg, 0, 0, W, H);
  const srcPixels = srcCtx.getImageData(0, 0, W, H).data;

  const mskC = document.createElement('canvas');
  mskC.width = W;
  mskC.height = H;
  const mskCtx = mskC.getContext('2d', { willReadFrequently: true });
  mskCtx.drawImage(maskImg, 0, 0, W, H);
  const mskPixels = mskCtx.getImageData(0, 0, W, H).data;

  // Precompute native 1344x756 razor-sharp masked steel hull overlay
  const natW = photoImg.naturalWidth || 1344;
  const natH = photoImg.naturalHeight || 756;
  const hullCanvas = document.createElement('canvas');
  hullCanvas.width = natW;
  hullCanvas.height = natH;
  const hullCtx = hullCanvas.getContext('2d', { willReadFrequently: true });
  hullCtx.drawImage(photoImg, 0, 0, natW, natH);
  const hullData = hullCtx.getImageData(0, 0, natW, natH);

  const natMaskC = document.createElement('canvas');
  natMaskC.width = natW;
  natMaskC.height = natH;
  const natMaskCtx = natMaskC.getContext('2d', { willReadFrequently: true });
  natMaskCtx.drawImage(maskImg, 0, 0, natW, natH);
  const natMaskData = natMaskCtx.getImageData(0, 0, natW, natH).data;

  for (let i = 0; i < hullData.data.length; i += 4) {
    const m = natMaskData[i] / 255;
    // Crisp interior hull, tight feathered outer waterline edge
    hullData.data[i + 3] = Math.round(smoothstep(0.28, 0.74, m) * 255);
  }
  hullCtx.putImageData(hullData, 0, 0);

  // Precompute per-pixel water mask, flow vectors, wake band, and phase jitter LUT
  const maskF = new Float32Array(total);
  const flowX = new Float32Array(total);
  const flowY = new Float32Array(total);
  const jitter = new Float32Array(total);
  const wakeLut = new Float32Array(total);
  const foamLut = new Float32Array(total);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    const dyBow = v - 0.255;
    const wakeEnvY = smoothstep(-0.08, 0.14, dyBow);
    const expHullHalf = Math.max(0.02, Math.min(0.22, Math.max(0, dyBow) * 0.28 + 0.025));

    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const p4 = idx * 4;
      const m = mskPixels[p4] / 255;
      maskF[idx] = m;

      const u = x / W;
      const dx = u - 0.5;
      const absDx = Math.abs(dx);
      const sideSign = dx >= 0 ? 1 : -1;
      const distHull = Math.max(0, absDx - expHullHalf);
      const wakeBand = wakeEnvY * Math.exp(-distHull * 6.8);
      const luma = (0.299 * srcPixels[p4] + 0.587 * srcPixels[p4 + 1] + 0.114 * srcPixels[p4 + 2]) / 255;
      const foam = smoothstep(0.46, 0.80, luma);

      const n1 = jsFbm(u * 7.2, v * 8.6) - 0.5;
      const n2 = jsFbm(u * 11.4 + 3.7, v * 13.0 + 9.2) - 0.5;

      const mixWake = Math.min(1, wakeBand * 0.85 + foam * 0.45);
      const downPx = (0.078 + (0.138 - 0.078) * mixWake + n2 * 0.044) * H;
      const spreadPx =
        (sideSign * (0.048 * wakeBand + 0.024 * foam) * smoothstep(0.005, 0.045, absDx) + n1 * 0.036) * W;

      flowX[idx] = spreadPx;
      flowY[idx] = downPx;
      jitter[idx] = jsFbm(u * 3.6, v * 3.6) * 0.28;
      wakeLut[idx] = wakeBand;
      foamLut[idx] = foam;
    }
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(W, H);
  const outData = outImg.data;

  function sampleRGB(fx, fy, fallbackIdx) {
    const cx = fx < 0 ? 0 : fx >= W - 1 ? W - 1.001 : fx;
    const cy = fy < 0 ? 0 : fy >= H - 1 ? H - 1.001 : fy;
    const x0 = cx | 0;
    const y0 = cy | 0;
    const i00 = y0 * W + x0;

    // Hull-edge guard: avoid dragging dark steel hull pixels into water wake
    if (maskF[i00] > 0.26) {
      const f4 = fallbackIdx * 4;
      return [srcPixels[f4], srcPixels[f4 + 1], srcPixels[f4 + 2]];
    }

    const tx = cx - x0;
    const ty = cy - y0;
    const itx = 1 - tx;
    const ity = 1 - ty;
    const w00 = itx * ity;
    const w10 = tx * ity;
    const w01 = itx * ty;
    const w11 = tx * ty;

    const p00 = i00 * 4;
    const p10 = p00 + 4;
    const p01 = p00 + W * 4;
    const p11 = p01 + 4;

    return [
      srcPixels[p00] * w00 + srcPixels[p10] * w10 + srcPixels[p01] * w01 + srcPixels[p11] * w11,
      srcPixels[p00 + 1] * w00 + srcPixels[p10 + 1] * w10 + srcPixels[p01 + 1] * w01 + srcPixels[p11 + 1] * w11,
      srcPixels[p00 + 2] * w00 + srcPixels[p10 + 2] * w10 + srcPixels[p01 + 2] * w01 + srcPixels[p11 + 2] * w11
    ];
  }

  function renderWaterBuffer(elapsedSec, rippleBuf, stageAspect) {
    const cycle = elapsedSec * 0.44;
    const waveShiftY = elapsedSec * 1.45;
    const waveShiftX = elapsedSec * 0.32;

    // Gather active interactive ripples
    const activeRipples = [];
    for (let r = 0; r < RIPPLE_COUNT; r++) {
      const b = r * 4;
      const strength = rippleBuf[b + 3];
      if (strength > 0.001) {
        const age = Math.max(0, elapsedSec - rippleBuf[b + 2]);
        if (age < 2.2) {
          activeRipples.push({
            rx: rippleBuf[b] * W,
            ry: rippleBuf[b + 1] * H,
            age,
            radius: age * 0.24 * H,
            decay: Math.exp(-age * 1.85) * strength
          });
        }
      }
    }

    for (let y = 0; y < H; y++) {
      const rowOff = y * W;
      const wy = y * 0.042 - waveShiftY;
      for (let x = 0; x < W; x++) {
        const idx = rowOff + x;
        const p4 = idx * 4;

        // Solid hull interior is overlaid at native 1344x756 on top — fast copy
        if (maskF[idx] > 0.92) {
          outData[p4] = srcPixels[p4];
          outData[p4 + 1] = srcPixels[p4 + 1];
          outData[p4 + 2] = srcPixels[p4 + 2];
          outData[p4 + 3] = 255;
          continue;
        }

        const p0 = (cycle + jitter[idx]) % 1;
        const p1 = (p0 + 0.5) % 1;
        const blend = Math.abs(p0 * 2 - 1);

        let rxDisp = 0;
        let ryDisp = 0;
        let rGlint = 0;
        if (activeRipples.length) {
          for (let k = 0; k < activeRipples.length; k++) {
            const rp = activeRipples[k];
            const ddx = (x - rp.rx) * (stageAspect / (W / H));
            const ddy = y - rp.ry;
            const dist = Math.hypot(ddx, ddy);
            const ringDiff = (dist - rp.radius) * 0.055;
            if (Math.abs(ringDiff) < 3.0) {
              const ring = Math.exp(-(ringDiff * ringDiff));
              const wv = Math.sin(dist * 0.24 - rp.age * 10.5);
              const amp = ring * wv * rp.decay * Math.exp(-dist * 0.012);
              const inv = dist > 0.5 ? 1 / dist : 0;
              rxDisp += ddx * inv * amp * 5.2;
              ryDisp += ddy * inv * amp * 5.2;
              rGlint += amp * 24;
            }
          }
        }

        const fx = flowX[idx];
        const fy = flowY[idx];
        const o0 = p0 - 0.5;
        const o1 = p1 - 0.5;

        const c0 = sampleRGB(x - fx * o0 + rxDisp, y - fy * o0 + ryDisp, idx);
        const c1 = sampleRGB(x - fx * o1 + rxDisp, y - fy * o1 + ryDisp, idx);
        const ib = 1 - blend;

        let r = c0[0] * ib + c1[0] * blend;
        let g = c0[1] * ib + c1[1] * blend;
        let b = c0[2] * ib + c1[2] * blend;

        // Traveling ocean-swell light modulation + white foam crest shimmer
        // Continuous symmetric coordinates across x = W*0.5 prevent any centerline seam
        const cxDist = Math.abs(x - W * 0.5);
        const swell = Math.sin(wy * 2.0 + cxDist * 0.036 - waveShiftX) *
                      Math.cos(wy * 1.25 - (x - W * 0.5) * 0.024 + waveShiftX * 0.55);
        const fine = Math.sin(y * 0.16 - elapsedSec * 4.2 + cxDist * 0.085);
        const foam = foamLut[idx];
        const wake = wakeLut[idx];

        const mod = swell * (13 + wake * 15) + fine * (5 + foam * 18) + rGlint;
        r = r + mod * 0.88;
        g = g + mod * 0.98;
        b = b + mod * 1.08;

        outData[p4] = r < 0 ? 0 : r > 255 ? 255 : r;
        outData[p4 + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        outData[p4 + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
        outData[p4 + 3] = 255;
      }
    }

    outCtx.putImageData(outImg, 0, 0);
  }

  function paintCurtain(ctx2d, halfIndex, stageW, stageH, elapsedSec, cropBiasY, introZoom) {
    const cw = ctx2d.canvas.width;
    const ch = ctx2d.canvas.height;
    const dprX = cw / Math.max(1, stageW * 0.5);
    const dprY = ch / Math.max(1, stageH);

    const viewAspect = stageW / Math.max(stageH, 1);
    const imgAspect = natW / Math.max(natH, 1);

    let drawW;
    let drawH;
    if (viewAspect > imgAspect) {
      drawW = stageW;
      drawH = stageW / imgAspect;
    } else {
      drawH = stageH;
      drawW = stageH * imgAspect;
    }

    const biasZoom = 1 / (1 - Math.abs(cropBiasY) * 2.15);
    const heaveScale = 1.009 + 0.004 * Math.sin(elapsedSec * 0.48);
    const totalScale = Math.max(1, heaveScale * introZoom * biasZoom);
    const rollRad = 0.0038 * Math.sin(elapsedSec * 0.36 + 0.7);
    const heaveY = 0.0018 * Math.sin(elapsedSec * 0.62) * drawH;

    ctx2d.save();
    ctx2d.setTransform(dprX, 0, 0, dprY, 0, 0);
    ctx2d.fillStyle = '#071322';
    ctx2d.fillRect(0, 0, stageW * 0.5 + 1, stageH + 1);

    // Transform into full-stage centered coordinate space (shifted by -halfIndex * stageW/2)
    ctx2d.translate(stageW * 0.5 - halfIndex * stageW * 0.5, stageH * 0.5);
    ctx2d.rotate(rollRad);
    ctx2d.scale(totalScale, totalScale);

    const offsetY = -cropBiasY * drawH - heaveY;
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = 'high';

    // 1. Living flowing ocean water layer
    ctx2d.drawImage(outCanvas, -drawW * 0.5, -drawH * 0.5 + offsetY, drawW, drawH);
    // 2. Native 1344x756 razor-sharp steel hull cutout on top
    ctx2d.drawImage(hullCanvas, -drawW * 0.5, -drawH * 0.5 + offsetY, drawW, drawH);

    ctx2d.restore();
  }

  return { renderWaterBuffer, paintCurtain };
}

export function createOceanRenderer({ stage, leftCurtain, rightCurtain }) {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!stage || !leftCurtain || !rightCurtain || reducedMotion) {
    return {
      start() {},
      pause() {},
      restartEntrance() {},
      destroy() {},
      isWebGLActive: () => false
    };
  }

  let destroyed = false;
  let ready = false;
  let running = false;
  let mode = 'none'; // 'webgl' | 'canvas2d'
  let rafId = 0;
  let startMs = performance.now();
  let entranceStartMs = performance.now();
  let elapsedSec = 0;
  let imgWidth = 1344;
  let imgHeight = 756;

  const rippleBuf = new Float32Array(RIPPLE_COUNT * 4);
  let rippleCursor = 0;
  let lastPointerRippleMs = 0;

  let leftCanvas = null;
  let rightCanvas = null;
  let webglContexts = [];
  let ctx2dLeft = null;
  let ctx2dRight = null;
  let fallbackEngine = null;
  let loadedPhoto = null;
  let loadedMask = null;

  function mountFreshCanvases() {
    stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
    const mk = (cls) => {
      const c = document.createElement('canvas');
      c.className = `ocean-gl-canvas ${cls}`;
      c.setAttribute('aria-hidden', 'true');
      return c;
    };
    leftCanvas = mk('ocean-gl-canvas-left');
    rightCanvas = mk('ocean-gl-canvas-right');
    leftCurtain.appendChild(leftCanvas);
    rightCurtain.appendChild(rightCanvas);
  }

  function disposeWebGL() {
    for (const ctx of webglContexts) {
      try {
        for (const tex of ctx.textures) ctx.gl.deleteTexture(tex);
        ctx.gl.deleteBuffer(ctx.vbo);
        ctx.gl.deleteProgram(ctx.program);
      } catch {
        // ignore if context already lost
      }
    }
    webglContexts = [];
  }

  function resize() {
    if (!leftCanvas || !rightCanvas) return;
    const rect = stage.getBoundingClientRect();
    const stageW = Math.max(2, Math.round(rect.width || window.innerWidth));
    const stageH = Math.max(2, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const halfCssW = Math.max(1, Math.ceil(stageW * 0.5));
    const backingW = Math.max(2, Math.round(halfCssW * dpr));
    const backingH = Math.max(2, Math.round(stageH * dpr));

    for (const c of [leftCanvas, rightCanvas]) {
      if (c.width !== backingW || c.height !== backingH) {
        c.width = backingW;
        c.height = backingH;
      }
    }

    if (mode === 'webgl') {
      for (const ctx of webglContexts) {
        ctx.gl.viewport(0, 0, backingW, backingH);
      }
    }
  }

  function activateCanvas2DFallback() {
    if (destroyed || !loadedPhoto || !loadedMask) return false;
    disposeWebGL();
    mountFreshCanvases();
    ctx2dLeft = leftCanvas.getContext('2d', { alpha: false });
    ctx2dRight = rightCanvas.getContext('2d', { alpha: false });
    if (!ctx2dLeft || !ctx2dRight) return false;

    if (!fallbackEngine) {
      fallbackEngine = createCanvas2DFallback(loadedPhoto, loadedMask);
    }
    mode = 'canvas2d';
    resize();
    leftCanvas.classList.add('is-ready');
    rightCanvas.classList.add('is-ready');
    stage.classList.add('has-webgl-ocean');
    return true;
  }

  function drawFrame(nowMs) {
    if (!ready || destroyed) return;
    elapsedSec = (nowMs - startMs) * 0.001;

    // Smooth breathe-in zoom 1.04 -> 1.0 over first 1.85s
    const introProgress = Math.min(1, Math.max(0, (nowMs - entranceStartMs) / 1850));
    const easeOut = 1 - Math.pow(1 - introProgress, 3);
    const introZoom = 1.0 + 0.04 * (1 - easeOut);

    const rect = stage.getBoundingClientRect();
    const stageW = Math.max(2, rect.width || window.innerWidth);
    const stageH = Math.max(2, rect.height || window.innerHeight);
    const aspect = stageW / stageH;
    const cropBiasY = aspect < 0.8 ? -0.032 : 0.0;

    if (mode === 'webgl') {
      for (const ctx of webglContexts) {
        const { gl } = ctx;
        if (gl.isContextLost()) {
          if (activateCanvas2DFallback()) {
            drawFrame(nowMs);
          }
          return;
        }
        gl.useProgram(ctx.program);
        gl.uniform1i(ctx.uPhoto, 0);
        gl.uniform1i(ctx.uMask, 1);
        gl.uniform2f(ctx.uStageRes, stageW, stageH);
        gl.uniform2f(ctx.uImageRes, imgWidth, imgHeight);
        gl.uniform1f(ctx.uHalf, ctx.halfIndex);
        gl.uniform1f(ctx.uTime, elapsedSec);
        gl.uniform1f(ctx.uCropBiasY, cropBiasY);
        gl.uniform1f(ctx.uIntroZoom, introZoom);
        gl.uniform4fv(ctx.uRipples, rippleBuf);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      return;
    }

    if (mode === 'canvas2d' && fallbackEngine && ctx2dLeft && ctx2dRight) {
      fallbackEngine.renderWaterBuffer(elapsedSec, rippleBuf, aspect);
      fallbackEngine.paintCurtain(ctx2dLeft, 0, stageW, stageH, elapsedSec, cropBiasY, introZoom);
      fallbackEngine.paintCurtain(ctx2dRight, 1, stageW, stageH, elapsedSec, cropBiasY, introZoom);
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
    entranceStartMs = performance.now();
    start();
  }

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
    rippleBuf[base + 2] = (performance.now() - startMs) * 0.001;
    rippleBuf[base + 3] = strength;
    rippleCursor = (rippleCursor + 1) % RIPPLE_COUNT;
  }

  const onPointerMove = (e) => {
    const now = performance.now();
    if (now - lastPointerRippleMs < 130) return;
    lastPointerRippleMs = now;
    addRipple(e.clientX, e.clientY, 0.65);
  };

  const onPointerDown = (e) => {
    addRipple(e.clientX, e.clientY, 1.0);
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
  stage.addEventListener('pointerdown', onPointerDown, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', onResize, { passive: true });

  mountFreshCanvases();
  const leftGL = createCurtainWebGL(leftCanvas, 0.0);
  const rightGL = createCurtainWebGL(rightCanvas, 1.0);
  if (leftGL && rightGL) {
    webglContexts = [leftGL, rightGL];
    mode = 'webgl';
    for (const ctx of webglContexts) {
      ctx.canvas.addEventListener('webglcontextlost', (ev) => {
        ev.preventDefault();
        if (ready && mode === 'webgl') {
          if (activateCanvas2DFallback()) {
            drawFrame(performance.now());
          }
        }
      });
    }
  }

  Promise.all([loadImage(PHOTO_SRC), loadImage(MASK_SRC)])
    .then(([photoImg, maskImg]) => {
      if (destroyed) return;
      loadedPhoto = photoImg;
      loadedMask = maskImg;
      imgWidth = photoImg.naturalWidth || 1344;
      imgHeight = photoImg.naturalHeight || 756;

      let webglHealthy = false;
      if (mode === 'webgl' && webglContexts.length === 2) {
        for (const ctx of webglContexts) {
          ctx.textures.push(uploadNpotTexture(ctx.gl, 0, photoImg));
          ctx.textures.push(uploadNpotTexture(ctx.gl, 1, maskImg));
        }
        ready = true;
        resize();
        drawFrame(performance.now());

        // 1x1 pixel health probe: verify WebGL actually rasterized non-empty opaque output
        const probeCtx = webglContexts[0];
        const px = new Uint8Array(4);
        const cx = Math.max(0, Math.floor(probeCtx.canvas.width * 0.5));
        const cy = Math.max(0, Math.floor(probeCtx.canvas.height * 0.5));
        probeCtx.gl.readPixels(cx, cy, 1, 1, probeCtx.gl.RGBA, probeCtx.gl.UNSIGNED_BYTE, px);
        webglHealthy = !probeCtx.gl.isContextLost() && px[3] > 200;
      }

      if (webglHealthy) {
        leftCanvas.classList.add('is-ready');
        rightCanvas.classList.add('is-ready');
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

      if (!stage.classList.contains('is-hidden')) {
        start();
      }
    })
    .catch(() => {
      // Silent graceful fallback to underlying <img class="ocean-split-img">
      disposeWebGL();
      stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
    });

  function destroy() {
    destroyed = true;
    pause();
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('resize', onResize);
    disposeWebGL();
    stage.querySelectorAll('.ocean-gl-canvas').forEach((el) => el.remove());
  }

  return {
    start,
    pause,
    restartEntrance,
    destroy,
    isWebGLActive: () => ready && mode !== 'none'
  };
}
