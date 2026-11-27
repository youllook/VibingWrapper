// 共用：里程驅動的路線與地形（JS 與 GLSL 同一組常數）、光與霧的 uniform、可無縫拼接的雜訊貼圖。
// 座標：滑板手固定在原點；路的平均走向是 −Z、海在 +X、山在 −X。世界往 +Z 流過去，方位不轉（太陽、雲、海浪都不用跟著轉），
// 轉的是滑板手與鏡頭（路的切線方向）。station s = 里程 − z；路中線 x = roadC(s)。
// 所有跟 s 有關的項都是 P＝960 的整數倍頻，GPU 只拿「里程 mod P」，跑一整天也不掉精度。
import * as THREE from 'three';

export const P = 960, SEA = 34;                  // 海面在滑板手腳下 34 公尺
export const GRADE = 0.13, LD = 170;             // 下坡：腳下坡度 13%，往前以 170 公尺的尺度趨平（跑步機式的下坡，永遠在坡上）
export const RW = 3.3, WALL = 4.6, RAIL = 3.95;  // 路半寬、山側擋土牆、海側護欄（都是到路中線的垂直距離）
const K = 2 * Math.PI / P;
const CA = [34, 8, 4], CN = [3, 5, 8], CP = [0, 1.3, 2.6];     // 路中線：三個諧波（最大偏航約 49°）
const EA = [0.9, 0.35], EN = [4, 9], EP = [0.5, 2.1];          // 路面起伏
const sum = (A, N, Ph, f) => s => { let v = 0; for (let i = 0; i < A.length; i++) v += f(A[i], K * N[i], K * N[i] * s + Ph[i]); return v; };
export const roadC = sum(CA, CN, CP, (a, k, p) => a * Math.sin(p));
export const roadC1 = sum(CA, CN, CP, (a, k, p) => a * k * Math.cos(p));
export const roadC2 = sum(CA, CN, CP, (a, k, p) => -a * k * k * Math.sin(p));
export const roadE = sum(EA, EN, EP, (a, k, p) => a * Math.sin(p));
export const roadE1 = sum(EA, EN, EP, (a, k, p) => a * k * Math.cos(p));
export const tiltF = z => (z < 0 ? -GRADE * LD * (1 - Math.exp(z / LD)) : GRADE * z);
// 滑板手座標 z 處的路面高度（d＝里程）
export const roadY = (z, d) => roadE(d - z) - roadE(d) + tiltF(z);

const f = v => (Number.isInteger(v) ? v + '.' : String(v));
const glsum = (A, N, Ph, fn) => A.map((a, i) => fn(f(a), `KP*${f(N[i])}`, `KP*${f(N[i])}*s+${f(Ph[i])}`)).join(' + ');
export const TERRAIN_GLSL = /* glsl */`
uniform float uD, uXA, uEd;      // 里程 mod P、滑板手的絕對橫向位置、roadE(里程)
const float KP = ${K}, SEA = ${f(SEA)}, RW = ${f(RW)}, WALL = ${f(WALL)}, RAIL = ${f(RAIL)};
float roadC(float s){ return ${glsum(CA, CN, CP, (a, k, p) => `${a}*sin(${p})`)}; }
float roadC1(float s){ return ${glsum(CA, CN, CP, (a, k, p) => `${a}*${k}*cos(${p})`)}; }
float roadE(float s){ return ${glsum(EA, EN, EP, (a, k, p) => `${a}*sin(${p})`)}; }
float roadK(float s){ float c = roadC1(s); return inversesqrt(1. + c*c); }      // cos(偏航)
float tiltF(float z){ return z < 0. ? ${f(-GRADE * LD)}*(1. - exp(z/${f(LD)})) : ${f(GRADE)}*z; }
float roadY(float z){ return roadE(uD - z) - uEd + tiltF(z); }
float wallH(float s){ return 1.5 + 1.9*texture2D(uNoise, vec2(0.37, s/240.)).r; }
// a＝到路中線的垂直距離（＋海側、−山側）。山側：擋土牆→陡坡→山；海側：路肩→崖→海床
float landY(float a, float z){
  float s = uD - z, ry = roadY(z), y;
  if (a < 0.) {
    float b = -a, t = max(b - (WALL + 0.12), 0.);
    float n1 = texture2D(uNoise, vec2(b/320., s/320.)).r, n2 = texture2D(uNoise, vec2(b/60., s/60.) + .4).g;
    float rise = t*0.9/(1. + t/45.) + t*0.26;
    y = ry + wallH(s)*smoothstep(WALL, WALL + 0.06, b) + rise*(0.55 + 0.9*n1) + (n2 - .5)*min(t, 14.)*0.9;
  } else {
    float t = max(a - 4.7, 0.);
    float w = 13. + 30.*texture2D(uNoise, vec2(0.61, s/480.)).g;
    float m = smoothstep(0., 1., t/w);
    float n = texture2D(uNoise, vec2(a/40., s/40.)).a;
    y = mix(ry, -SEA - 9., m) + (n - .5)*18.*m*(1. - m);
  }
  float cape = smoothstep(-900., -1380., z);                                     // 最遠端：整片陸地沉進海裡，變成前方的岬角
  return mix(y, -SEA - 14., cape*cape*(3. - 2.*cape));
}
// (a, z) → 場景座標。橫斷面沿 X 軸切（不沿路的法線），路彎得再急也不會摺到自己；近路處把橫向除以 cos 維持真實寬度
vec3 mapPos(float a, float z){
  float s = uD - z, k = roadK(s);
  float sc = a > 0. ? 1./k : mix(1./k, 1., smoothstep(8., 40., -a));
  return vec3(a*sc + roadC(s) - uXA, landY(a, z), z);
}
`;

// 光與霧：雲、粒子、地形、樹、路邊物、遠景全部吃同一組（食譜 2 第 5 步）；賽璐珞式的兩段明暗＋雲影
export const LIGHT_GLSL = /* glsl */`
uniform vec3 uSun, uSunCol, uAmbCol, uFogCol, uFogSun;
uniform float uFogDen, uMist, uTime, uWind, uCover;
uniform vec2 uCloudSh;
uniform sampler2D uNoise;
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
  uFogDen: F(0.0007), uMist: F(0.3), uNoise: { value: null },
};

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
