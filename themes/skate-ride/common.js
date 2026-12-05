// 共用：里程驅動的路線與地形（JS 與 GLSL 同一組常數）、光與霧的 uniform、可無縫拼接的雜訊貼圖。
// 座標：滑板手固定在原點；路的平均走向是 −Z、海在 +X、山在 −X。世界往 +Z 流過去，方位不轉（太陽、雲、海浪都不用跟著轉），
// 轉的是滑板手與鏡頭（路的切線方向）。station s = 里程 − z；路中線 x = roadC(s)。
// 所有跟 s 有關的項都是 P＝960 的整數倍頻，GPU 只拿「里程 mod P」，跑一整天也不掉精度。
import * as THREE from 'three';
import { SEA, f } from './road.js';
export * from './road.js';

// 光與霧：雲、粒子、地形、樹、路邊物、遠景全部吃同一組（食譜 2 第 5 步）；賽璐珞式的兩段明暗＋雲影
export const LIGHT_GLSL = /* glsl */`
uniform vec3 uSun, uSunCol, uAmbCol, uFogCol, uFogSun;
uniform float uFogDen, uMist, uTime, uWind, uCover;
uniform vec2 uCloudSh;
uniform sampler2D uNoise, uLeaf, uTreeGate, uStamp, uTexRoad, uTexWall, uTexRock, uTexGrass; uniform float uKomo;
vec3 applyFog(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 dir = v/d;
  float hm = exp(-max(wp.y + ${f(SEA)}, 0.)*0.012);
  float f = 1. - exp(-d*(uFogDen + uMist*0.0011*hm));
  float sa = pow(max(dot(dir,uSun),0.),6.);
  return mix(c, mix(uFogCol,uFogSun,sa), f);
}
// 雲影：跟雲那一關同一張覆蓋雜訊、同一個位移，沿太陽方向投到地面
float cloudShade(vec3 wp){
  vec2 w = wp.xz + uSun.xz/max(uSun.y, 0.25)*(650. - wp.y) + uCloudSh;
  float cov = texture2D(uNoise, w/7200.).r*0.62 + texture2D(uNoise, w/2600. + .31).g*0.38;
  float th = mix(0.74, 0.30, uCover);
  return 1. - 0.6*smoothstep(th - 0.01, th + 0.11, cov*0.58 + 0.21);
}
float celBand(float ndl){ return smoothstep(-0.02, 0.10, ndl)*0.72 + smoothstep(0.5, 0.64, ndl)*0.28; }
vec3 celLit(vec3 alb, vec3 n, vec3 wp, float sh){
  return alb*(uSunCol*celBand(dot(n, uSun))*sh*cloudShade(wp) + uAmbCol*(0.62 + 0.38*n.y));
}
`;

const V3 = () => ({ value: new THREE.Vector3() }), F = v => ({ value: v });
export const U = {
  uD: F(0), uXA: F(0), uEd: F(0), uTime: F(0), uWind: F(0.5), uCover: F(0.45), uCloudSh: { value: new THREE.Vector2() },
  uSun: V3(), uSunCol: V3(), uAmbCol: V3(), uFogCol: V3(), uFogSun: V3(),
  uFogDen: F(0.0007), uMist: F(0.3), uNoise: { value: null }, uLeaf: { value: null }, uTreeGate: { value: null }, uStamp: { value: null }, uKomo: F(1),
  uTexRoad: { value: null }, uTexWall: { value: null }, uTexRock: { value: null }, uTexGrass: { value: null },
  uVegMap: { value: null }, uVegRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uVegGround: { value: new THREE.Vector3(0, 0.5, 1) },   // veg 的地面染色（lib/veg 的 VEG_GROUND_GLSL；vegside.js 好了才把強度打開）
};

// 手繪貼圖（Codex 照目標圖的筆觸畫的可拼接方磚，textures/*.webp）：柏油、岩層、擋土牆、草地
export function loadPainted() {
  const L = new THREE.TextureLoader(), load = (n, u) => { const t = L.load('textures/' + n + '.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; u.value = t; };
  { const t = L.load('textures/komorebi.webp'); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; U.uStamp.value = t; }   // 四張手繪樹影（2×2），白＝太陽、黑＝葉影
  load('asphalt', U.uTexRoad); load('wall', U.uTexWall); load('rock', U.uTexRock); load('grassground', U.uTexGrass);
}

// 葉影貼圖（木漏れ日用，也拿來把樹冠的明暗交界打碎成葉叢的形狀）：一叢一叢的小葉片，可無縫拼接。白＝有葉子
export function makeLeafTex() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.fillStyle = '#000';             // 白＝葉子（影子），黑＝縫隙（光斑）
  const r = rng(2024), gauss = () => (r() + r() + r() - 1.5) * 1.15;
  for (let c = 0; c < 46; c++) {
    const cx = r() * S, cy = r() * S, rad = 26 + r() * 40, n = 8 + Math.floor(r() * 14);
    for (let i = 0; i < n; i++) {
      const x = cx + gauss() * rad, y = cy + gauss() * rad, w = 5 + r() * r() * 11, h = w * 0.74;
      for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) { g.beginPath(); g.ellipse(x + dx, y + dy, w, h, 0.5, 0, Math.PI * 2); g.fill(); }
    }
  }
  // 邊緣糊一點（光斑是軟的）；糊的時候九宮格貼一次，接縫才連續
  { const c2 = document.createElement('canvas'); c2.width = c2.height = S; const g2 = c2.getContext('2d'); g2.filter = 'blur(2.2px)'; for (let dx = -S; dx <= S; dx += S) for (let dy = -S; dy <= S; dy += S) g2.drawImage(cv, dx, dy); g.filter = 'none'; g.drawImage(c2, 0, 0); }
  const d = g.getImageData(0, 0, S, S).data, tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  const px = (x, y) => d[((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4] / 255;
  const sample = (u, v) => { const x = (u - Math.floor(u)) * S, y = (1 - (v - Math.floor(v))) * S, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
    return (px(x0, y0) * (1 - tx) + px(x0 + 1, y0) * tx) * (1 - ty) + (px(x0, y0 + 1) * (1 - tx) + px(x0 + 1, y0 + 1) * tx) * ty; };
  return { tex, sample };
}

// ── 可拼接雜訊 ──
function rng(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
const fade = t => t * t * (3 - 2 * t);
function normalize(a) {
  let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo); return a;
}
function fbm2(size, baseF, octs, seed) {
  const out = new Float32Array(size * size), r = rng(seed);
  let amp = 1;
  for (let o = 0; o < octs; o++) {
    const f = baseF << o, lat = new Float32Array(f * f); for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < size; y++) {
      const v = y / size * f, y0 = Math.floor(v), ty = fade(v - y0), ya = (y0 % f) * f, yb = ((y0 + 1) % f) * f;
      for (let x = 0; x < size; x++) {
        const u = x / size * f, x0 = Math.floor(u), tx = fade(u - x0), xa = x0 % f, xb = (x0 + 1) % f;
        const a = lat[ya + xa] + (lat[ya + xb] - lat[ya + xa]) * tx, b = lat[yb + xa] + (lat[yb + xb] - lat[yb + xa]) * tx;
        out[y * size + x] += (a + (b - a) * ty) * amp;
      }
    }
    amp *= 0.5;
  }
  return normalize(out);
}
function fbm3(size, baseF, octs, seed) {
  const out = new Float32Array(size ** 3), r = rng(seed); let amp = 1;
  for (let o = 0; o < octs; o++) {
    const f = baseF << o, lat = new Float32Array(f ** 3); for (let i = 0; i < lat.length; i++) lat[i] = r();
    const ix = new Int32Array(size * 2), tx = new Float32Array(size);
    for (let x = 0; x < size; x++) { const u = x / size * f, x0 = Math.floor(u); ix[x * 2] = x0 % f; ix[x * 2 + 1] = (x0 + 1) % f; tx[x] = fade(u - x0); }
    for (let z = 0, i = 0; z < size; z++) {
      const za = ix[z * 2] * f * f, zb = ix[z * 2 + 1] * f * f, tz = tx[z];
      for (let y = 0; y < size; y++) {
        const ya = ix[y * 2] * f, yb = ix[y * 2 + 1] * f, ty = tx[y];
        for (let x = 0; x < size; x++, i++) {
          const xa = ix[x * 2], xb = ix[x * 2 + 1], t = tx[x];
          const c00 = lat[za + ya + xa] + (lat[za + ya + xb] - lat[za + ya + xa]) * t, c10 = lat[za + yb + xa] + (lat[za + yb + xb] - lat[za + yb + xa]) * t;
          const c01 = lat[zb + ya + xa] + (lat[zb + ya + xb] - lat[zb + ya + xa]) * t, c11 = lat[zb + yb + xa] + (lat[zb + yb + xb] - lat[zb + yb + xa]) * t;
          const a = c00 + (c10 - c00) * ty, b = c01 + (c11 - c01) * ty;
          out[i] += (a + (b - a) * tz) * amp;
        }
      }
    }
    amp *= 0.5;
  }
  return normalize(out);
}
function worley3(size, f, seed) {
  const out = new Float32Array(size ** 3), r = rng(seed), pts = new Float32Array(f ** 3 * 3);
  for (let i = 0; i < pts.length; i++) pts[i] = r();
  const w = v => ((v % f) + f) % f;
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const px = x / size * f, py = y / size * f, pz = z / size * f, cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy, gz = cz + dz, k = (w(gz) * f * f + w(gy) * f + w(gx)) * 3;
      const ex = gx + pts[k] - px, ey = gy + pts[k + 1] - py, ez = gz + pts[k + 2] - pz, d2 = ex * ex + ey * ey + ez * ez;
      if (d2 < best) best = d2;
    }
    out[i] = 1 - Math.min(1, Math.sqrt(best));
  }
  return normalize(out);
}

export function makeNoise() {
  const S = 256, ch = [fbm2(S, 4, 6, 11), fbm2(S, 4, 6, 29), fbm2(S, 32, 3, 47), fbm2(S, 8, 5, 71)];
  const d2 = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) d2[i * 4 + c] = ch[c][i] * 255;
  const tex2 = new THREE.DataTexture(d2, S, S, THREE.RGBAFormat);
  tex2.wrapS = tex2.wrapT = THREE.RepeatWrapping; tex2.magFilter = THREE.LinearFilter; tex2.minFilter = THREE.LinearMipmapLinearFilter; tex2.generateMipmaps = true; tex2.needsUpdate = true;
  const N = 64, base = fbm3(N, 4, 4, 5), w4 = worley3(N, 4, 7), w8 = worley3(N, 8, 13), w16 = worley3(N, 16, 17);
  const d3 = new Uint8Array(N ** 3 * 4);
  for (let i = 0; i < N ** 3; i++) {
    d3[i * 4] = Math.min(1, Math.max(0, base[i] * 0.62 + w4[i] * 0.48 - 0.05)) * 255;   // 大形：fbm＋胞狀（積雲的團塊感）
    d3[i * 4 + 1] = (w8[i] * 0.6 + w16[i] * 0.4) * 255;                                // 邊緣侵蝕用的細節
    d3[i * 4 + 2] = base[i] * 255; d3[i * 4 + 3] = 255;
  }
  const tex3 = new THREE.Data3DTexture(d3, N, N, N);
  tex3.format = THREE.RGBAFormat; tex3.wrapS = tex3.wrapT = tex3.wrapR = THREE.RepeatWrapping; tex3.magFilter = tex3.minFilter = THREE.LinearFilter; tex3.unpackAlignment = 1; tex3.needsUpdate = true;
  const sample = (c, u, v) => {   // CPU 端取樣（遠山用）
    const a = ch[c], x = ((u % 1) + 1) % 1 * S, y = ((v % 1) + 1) % 1 * S, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0;
    const g = (i, j) => a[(j % S) * S + (i % S)];
    return (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
  };
  return { tex2, tex3, sample };
}
