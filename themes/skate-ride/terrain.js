// 路、擋土牆、山坡、海崖（一張跟著路走的條帶網格）＋護欄、樹、電線桿與電線、路邊小物。
// 全部由同一個里程驅動（食譜 1：endless-riding-parallax）：
//  - 條帶網格的頂點是 (a＝到路中線的垂直距離, z＝離滑板手多遠)，頂點著色器用 common.js 的 mapPos() 擺到場景裡，
//    所以路緣、牆、護欄永遠貼著路；顏色在像素算（標線、接縫不會游動）。
//  - 路邊物是釘在 station 上的 instance：z = wrap(里程 − S)，一圈 P＝960 公尺；GPU 只收「里程 mod P」。
import * as THREE from 'three';
import { mergeGeometries } from './vendor/utils/BufferGeometryUtils.js';
import { U, P, RAIL, WALL, RW, TERRAIN_GLSL, LIGHT_GLSL, roadC2, roadC1 } from './common.js';

const rnd = (() => { let x = 987654321; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const ROWS = 340, Z_BACK = 0.22, Z_FAR = 1400;
const rowZ = j => { const t = -Z_BACK + (1 + Z_BACK) * j / ROWS; return -Math.sign(t) * Math.pow(Math.abs(t), 2.2) * Z_FAR; };

// ── 條帶：山（−700）→ 牆 → 路 → 路肩 → 崖 → 海床（＋125）──
export function makeTerrain() {
  const cols = [];
  for (let k = 56; k >= 0; k--) cols.push(-(WALL + 0.12 + 0.5 * (Math.pow(1.09, k) - 1) / 0.09));
  cols.push(-(WALL + 0.06), -WALL, -3.95, -RW, -RW / 2, 0, RW / 2, RW, 4.0, 4.7);
  for (let k = 1; k <= 30; k++) cols.push(4.7 + 0.6 * (Math.pow(1.11, k) - 1) / 0.11);
  const NI = cols.length, pos = new Float32Array(NI * (ROWS + 1) * 3), idx = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < NI; i++) pos.set([cols[i], 0, rowZ(j)], (j * NI + i) * 3);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < NI - 1; i++) { const a = j * NI + i, b = a + 1, c = a + NI, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: Object.assign({ uShadow: { value: 1 }, uSk: { value: new THREE.Vector4(0, 0, 0, 1.5) }, uSkDir: { value: new THREE.Vector2(0, -1) }, uWet: { value: 0 } }, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      varying vec3 vW, vN; varying float vA;
      void main(){
        float a = position.x, z = position.z;
        vec3 p = mapPos(a, z);
        float ea = max(0.35, abs(a)*0.05), ez = 0.6 + abs(z)*0.01;
        vec3 pa = mapPos(a + ea, z), pz = mapPos(a, z - ez);
        vN = normalize(cross(pa - p, pz - p)); vW = p; vA = a;
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      uniform float uShadow, uWet; uniform vec4 uSk; uniform vec2 uSkDir;
      varying vec3 vW, vN; varying float vA;
      float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; return length(pa - ba*clamp(dot(pa,ba)/max(dot(ba,ba),1e-5),0.,1.)); }
      float canopy(vec2 p){ return texture2D(uNoise, p/48.).a*0.65 + texture2D(uNoise, p/12.).r*0.35; }
      void main(){
        float a = vA, b = -a, z = vW.z, s = uD - z;
        vec2 gp = vec2(a, s);
        float fine = texture2D(uNoise, gp/4.).b, mid = texture2D(uNoise, gp/16.).a, big = texture2D(uNoise, gp/96.).r;
        vec3 V = normalize(cameraPosition - vW);
        vec3 nG = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(nG, V) < 0.) nG = -nG;
        vec3 n = normalize(vN);
        float ry = roadY(z), h = vW.y - ry, aw = fwidth(a)*0.75 + 1e-4;
        vec3 alb; float sh = 1., spec = 0.;
        if (abs(a) < WALL) {
          // 柏油：淺灰、補丁、輪跡；橘黃中線、白邊線
          n = nG;
          vec3 asph = vec3(0.155,0.16,0.18)*(0.86 + 0.28*fine)*(0.9 + 0.2*mid);
          asph = mix(asph, asph*0.8, smoothstep(.55,.7,big)*0.6);
          asph *= 1. - 0.10*(smoothstep(0.5,0.,abs(abs(a)-1.0)) + smoothstep(0.5,0.,abs(abs(a)-2.35)));
          float wear = 0.78 + 0.22*smoothstep(0.3,0.6,mid);
          asph = mix(asph, vec3(0.70,0.40,0.05), smoothstep(0.075+aw, 0.075-aw, abs(a))*wear);
          asph = mix(asph, vec3(0.62,0.62,0.59), smoothstep(0.075+aw, 0.075-aw, abs(abs(a)-3.02))*wear);
          spec = 1.;
          // 路肩：水泥、伸縮縫；牆腳與護欄下長雜草
          vec3 conc = vec3(0.29,0.285,0.27)*(0.85 + 0.3*mid);
          conc *= 1. - 0.35*smoothstep(0.03+fwidth(s), 0.03, abs(fract(s/3.)-.5)*3.);
          float weed = a < 0. ? smoothstep(WALL-0.55, WALL-0.05, b + (fine-.5)*0.5) : smoothstep(3.75, 4.3, a + (fine-.5)*0.6);
          conc = mix(conc, mix(vec3(0.04,0.12,0.025), vec3(0.11,0.22,0.045), mid), weed*0.9);
          float sm = smoothstep(RW - aw, RW + aw, abs(a));
          alb = mix(asph, conc, sm); spec *= 1. - sm;
        } else if (b >= WALL && b < WALL + 0.09 && nG.y < 0.6) {
          // 擋土牆：方塊分割、雨痕、牆腳青苔
          n = nG;
          float row = floor(h/0.6), bx = fract(s/1.2 + row*0.5), by = fract(h/0.6);
          float joint = max(smoothstep(0.035, 0.012, min(bx, 1.-bx)*1.2), smoothstep(0.03, 0.01, min(by, 1.-by)*0.6));
          float streak = texture2D(uNoise, vec2(s/3., h/14.)).a;
          alb = vec3(0.33,0.325,0.305)*(0.8 + 0.3*mid)*(1. - 0.3*joint)*(1. - 0.35*smoothstep(0.45,0.75,streak));
          alb = mix(alb, vec3(0.06,0.14,0.04), smoothstep(0.5, 0.1, h + (fine-.5)*0.6)*0.8);
          alb = mix(alb, vec3(0.07,0.17,0.04), smoothstep(wallH(s)-0.35, wallH(s), h + (fine-.5)*0.5)*0.9);
        } else if (a < 0.) {
          // 山坡：牆頂一圈草，再往上是一團一團的樹冠（雜訊當樹冠高度，擾動法線後照賽璐珞分段）
          float t = b - WALL - 0.12;
          vec2 hp = vec2(b + h*0.8, s);                                           // 陡坡上把高度算進去，紋理才不會被拉長
          float c0 = canopy(hp), e = 0.7 + length(vW - cameraPosition)*0.004;
          vec2 gr = vec2(canopy(hp + vec2(e,0.)) - c0, canopy(hp + vec2(0.,e)) - c0)/e;
          float fineH = texture2D(uNoise, hp/4.).b;
          float tree = smoothstep(1.2, 4.5, t + (mid-.5)*3.);
          n = normalize(n + vec3(-gr.x, 0., -gr.y)*11.*tree);
          vec3 grass = mix(vec3(0.04,0.115,0.022), vec3(0.095,0.19,0.036), fineH);
          float cc = c0 + (fineH - .5)*0.16;
          vec3 leaf = mix(vec3(0.014,0.060,0.034), vec3(0.050,0.150,0.036), smoothstep(0.40, 0.46, cc));
          leaf = mix(leaf, vec3(0.085,0.18,0.036), smoothstep(0.55, 0.60, cc));
          leaf = mix(leaf, vec3(0.13,0.225,0.042), smoothstep(0.68, 0.72, cc));
          alb = mix(grass, leaf, tree);
        } else {
          // 海崖：崖頂草、往下露出岩層、海面附近濕暗
          float drop = -h;
          vec2 cp = vec2(a + drop*0.8, s); fine = texture2D(uNoise, cp/4.).b; mid = texture2D(uNoise, cp/16.).a;
          vec3 grass = mix(vec3(0.045,0.12,0.022), vec3(0.11,0.195,0.038), fine);
          float strata = texture2D(uNoise, vec2(s/60., vW.y/5.)).a;
          vec3 rock = mix(vec3(0.13,0.105,0.085), vec3(0.31,0.25,0.17), smoothstep(0.3,0.7,strata))*(0.8 + 0.4*fine);
          float rk = smoothstep(2.5, 7., drop + (mid-.5)*6.)*smoothstep(0.90, 0.66, n.y + (mid-.5)*0.3);
          rk = max(rk, smoothstep(SEA - 7., SEA - 3., drop));
          alb = mix(grass, rock, rk);
          alb *= mix(1., 0.45, smoothstep(-SEA + 2.6, -SEA + 0.6, vW.y));
        }
        // 影子：護欄（橫樑＋每 4 公尺一根柱）、滑板手
        vec2 L = -uSun.xz/max(uSun.y, 0.16);
        if (abs(a) < WALL) {
          float k = roadK(s), sT = roadC1(s)*k, da = L.x*k + L.y*sT, dsT = L.x*sT - L.y*k;
          float hh = (a - RAIL)/(abs(da) > 1e-3 ? da : 1e-3);                // 這個點的影子來自護欄多高的地方
          float beam = smoothstep(0.44, 0.50, hh)*smoothstep(0.84, 0.78, hh);
          float post = step(0., hh)*smoothstep(0.80, 0.74, hh)*smoothstep(0.09, 0.05, abs(fract((s - hh*dsT)/4. + .5) - .5)*4.);
          sh *= 1. - 0.8*uShadow*max(beam, post)*smoothstep(0.08, 0.4, uSun.y)*smoothstep(-0.2, 0.3, a + RW);
          vec2 q = vW.xz - uSk.xy;
          float sd = min(seg(q, -uSkDir*0.38, uSkDir*0.38) - 0.07, seg(q, L*0.15, L*uSk.w) - 0.13);
          sh *= 1. - 0.8*uShadow*uSk.z*smoothstep(0.16, 0.0, sd);
        }
        vec3 col = alb*(uSunCol*mix(max(dot(n,uSun),0.), celBand(dot(n,uSun)), 0.85)*sh*cloudShade(vW) + uAmbCol*(0.62 + 0.38*n.y)*(0.8 + 0.2*sh));
        vec3 Hh = normalize(uSun + V);
        col += uSunCol*pow(max(dot(n,Hh),0.), mix(40.,200.,uWet))*(0.05 + 0.9*uWet)*spec*sh;      // 柏油反光
        gl_FragColor = vec4(applyFog(col, vW), 1.);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  return m;
}

// ── 護欄橫樑：一條 W 形斷面的帶子，跟條帶同一組 z 列 ──
export function makeRail() {
  const prof = [[-0.02, 0.46], [-0.075, 0.535], [-0.03, 0.62], [-0.075, 0.705], [-0.02, 0.78], [0.04, 0.78]];
  const rows = []; for (let j = 0; j <= ROWS; j++) { const z = rowZ(j); if (z > -620) rows.push(z); }
  const NI = prof.length, pos = new Float32Array(NI * rows.length * 3), idx = [];
  rows.forEach((z, j) => prof.forEach((p, i) => pos.set([p[0], p[1], z], (j * NI + i) * 3)));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < NI - 1; i++) { const a = j * NI + i, b = a + 1, c = a + NI, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({}, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      varying vec3 vW; varying float vS;
      void main(){ vec3 p = mapPos(RAIL + position.x, position.z); p.y = roadY(position.z) + position.y; vW = p; vS = uD - position.z; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      varying vec3 vW; varying float vS;
      void main(){
        vec3 V = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, V) < 0.) n = -n;
        float rust = texture2D(uNoise, vec2(vS/8., vW.y*2.)).a;
        vec3 alb = mix(vec3(0.66,0.67,0.67), vec3(0.42,0.28,0.17), smoothstep(0.62, 0.8, rust)*0.6);
        alb *= 1. - 0.25*smoothstep(0.06, 0.02, abs(fract(vS/4. + .5) - .5)*4.);                  // 接縫（對著柱子）
        gl_FragColor = vec4(applyFog(celLit(alb, n, vW, 1.), vW), 1.);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  return m;
}

// ── 釘在 station 上的 instance 池（一圈 P）。iA＝(S, a, 旋轉, 大小)，iB＝顏色變化等 ──
const POOL_VERT = /* glsl */`
  attribute vec4 iA, iB;
  uniform float uTail;
  float wrapZ(float S){ return mod(uD - S + (${P}. - uTail), ${P}.) - (${P}. - uTail); }
  vec3 rotY(vec3 q, float c, float s){ return vec3(c*q.x + s*q.z, q.y, -s*q.x + c*q.z); }
`;
function paint(geo, hex, glow = 0) {
  if (geo.index) geo = geo.toNonIndexed();
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b, glow], i * 4);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 4)); geo.deleteAttribute('uv'); return geo;
}
function pool(geo, inst, { tail = 60, glow = 0 } = {}) {
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.attributes[k] = geo.attributes[k];
  const a = new Float32Array(inst.length * 4), b = new Float32Array(inst.length * 4);
  inst.forEach((v, i) => { a.set([v.S, v.a, v.rot || 0, v.scale || 1], i * 4); b.set(v.b || [0, 0, 0, 0], i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = inst.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTail: { value: tail }, uGlow: { value: glow } }, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      ${POOL_VERT}
      attribute vec4 color;
      varying vec3 vW, vN; varying vec4 vC;
      void main(){
        float z = wrapZ(iA.x), s = uD - z, k = roadK(s), sT = roadC1(s)*k;
        // 自己的旋轉，再轉到路的切線方向
        float c0 = cos(iA.z), s0 = sin(iA.z);
        vec3 q = rotY(rotY(position*iA.w, c0, s0), k, -sT), nn = rotY(rotY(normal, c0, s0), k, -sT);
        vec3 p = mapPos(iA.y, z); p.y = roadY(z); p += q;
        vW = p; vN = nn; vC = color;
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      uniform float uGlow;
      varying vec3 vW, vN; varying vec4 vC;
      void main(){
        vec3 col = celLit(vC.rgb, normalize(vN), vW, 1.) + vC.rgb*vC.a*uGlow;
        gl_FragColor = vec4(applyFog(col, vW), 1.);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  return m;
}
const box = (w, h, d, x, y, z, hex, glow) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, glow);
const cyl = (r0, r1, h, x, y, z, hex, seg = 8, glow) => paint(new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), hex, glow);

// 曲率的極值（彎最急的地方）：反射鏡與警告牌擺這裡
export function bends() {
  const out = [], kap = s => roadC2(s) / Math.pow(1 + roadC1(s) ** 2, 1.5);
  for (let s = 2; s < P; s += 2) { const k = kap(s); if (Math.abs(k) > 0.011 && Math.abs(k) >= Math.abs(kap(s - 2)) && Math.abs(k) > Math.abs(kap(s + 2))) out.push({ s, k }); }
  return out;
}

export function makeRoadside() {
  const out = {};
  // 護欄柱：每 4 公尺一根，station 對齊（路面上的柱影靠這個對齊）
  out.posts = pool(mergeGeometries([box(0.11, 0.86, 0.11, 0.03, 0.4, 0, '#a9acad'), box(0.13, 0.02, 0.13, 0.03, 0.84, 0, '#8d9092')]),
    Array.from({ length: P / 4 }, (_, i) => ({ S: i * 4, a: RAIL })), { tail: 40 });
  // 電線桿：山側每 32 公尺一根；橫擔、礙子，有的掛變壓器、有的掛路燈
  const poleGeo = kind => mergeGeometries([
    cyl(0.11, 0.15, 9, 0, 4.5, 0, '#8f8b84', 8), box(1.7, 0.09, 0.09, 0, 8.3, 0, '#5d5a55'), box(1.1, 0.08, 0.08, 0, 7.5, 0, '#5d5a55'),
    ...[-0.72, 0, 0.72].map(x => cyl(0.045, 0.06, 0.16, x, 8.42, 0, '#d8d6cf', 6)),
    ...(kind === 1 ? [cyl(0.24, 0.24, 0.62, 0.34, 6.6, 0, '#77797b', 10), box(0.3, 0.06, 0.06, 0.17, 6.9, 0, '#5d5a55')] : []),
    ...(kind === 2 ? [box(1.5, 0.05, 0.05, 0.75, 6.2, 0, '#8f8b84'), box(0.46, 0.07, 0.18, 1.5, 6.16, 0, '#d9d6cc'), box(0.34, 0.02, 0.12, 1.5, 6.115, 0, '#fff2c8', 1)] : []),
  ]);
  const N_POLE = P / 32, poleA = -3.92;
  out.poles = [0, 1, 2].map(kind => pool(poleGeo(kind), Array.from({ length: N_POLE }, (_, i) => i).filter(i => (i % 5 === 2 ? 1 : i % 3 === 0 ? 2 : 0) === kind).map(i => ({ S: i * 32, a: poleA })), { tail: 70, glow: 1 }));
  // 電線：桿與桿之間的懸垂線（每條一個 instance、13 個點），兩端各自用 station 算位置，所以是直的弦、不會跟著路彎
  {
    const N = 13, t = new Float32Array(N * 3); for (let i = 0; i < N; i++) t[i * 3] = i / (N - 1);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t, 3));
    const wires = [[-0.72, 8.5, 0.5], [0, 8.5, 0.55], [0.72, 8.5, 0.5], [0.5, 7.56, 0.75], [-0.5, 7.56, 0.7]], a = new Float32Array(N_POLE * wires.length * 4);
    for (let i = 0; i < N_POLE; i++) wires.forEach((w, j) => a.set([i * 32, w[0], w[1], w[2]], (i * wires.length + j) * 4));
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(a.length), 4)); g.instanceCount = N_POLE * wires.length;
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uTail: { value: 70 } }, U),
      vertexShader: /* glsl */`
        ${LIGHT_GLSL}
        ${TERRAIN_GLSL}
        ${POOL_VERT}
        varying vec3 vW;
        vec3 top(float z){ float s = uD - z, k = roadK(s); vec3 p = mapPos(${poleA.toFixed(2)}, z); p.y = roadY(z) + iA.z; p.xz += vec2(k, roadC1(s)*k)*iA.y; return p; }
        void main(){
          float z = wrapZ(iA.x), t = position.x;
          vec3 p = mix(top(z), top(z - 32.), t); p.y -= iA.w*4.*t*(1. - t)*(1. + 0.06*sin(uTime*1.3 + iA.x + iA.y*3.)*uWind);
          vW = p; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */`
        ${LIGHT_GLSL}
        varying vec3 vW;
        void main(){ gl_FragColor = vec4(applyFog(vec3(0.035,0.04,0.055), vW), 1.); }`,
    });
    out.wires = new THREE.Line(g, mat); out.wires.frustumCulled = false; out.wires.matrixAutoUpdate = false;
  }
  // 彎道：外側一面反射鏡（橘桿、圓鏡、橘色遮簷），進彎前一面黃色菱形警告牌
  const B = bends();
  const disc = (r, t, zc, hex) => paint(new THREE.CylinderGeometry(r, r, t, 20).rotateX(Math.PI / 2).translate(0, 2.75, zc), hex);
  const mirror = mergeGeometries([cyl(0.045, 0.045, 2.7, 0, 1.35, 0, '#e2701c', 8), disc(0.42, 0.06, 0.05, '#e2701c'), disc(0.36, 0.02, 0.085, '#bfe0f2'),
    box(0.9, 0.05, 0.3, 0, 3.2, 0.14, '#e2701c')]);
  // 鏡面朝 +Z（來車方向）再往路內偏
  out.mirrors = pool(mirror, B.map(b => ({ S: b.s, a: b.k > 0 ? -4.25 : 4.42, rot: b.k > 0 ? -0.55 : 0.55 })), { tail: 60 });
  const sign = mergeGeometries([
    cyl(0.035, 0.035, 2.5, 0, 1.25, 0, '#b9bcbe', 6), paint(new THREE.BoxGeometry(0.62, 0.62, 0.02).rotateZ(Math.PI / 4).translate(0, 2.35, 0.03), '#f2c417'),
    box(0.07, 0.34, 0.024, 0, 2.39, 0.034, '#1c1c1e'), box(0.07, 0.07, 0.024, 0, 2.14, 0.034, '#1c1c1e'),
  ]);
  out.signs = pool(sign, B.filter((_, i) => i % 2 === 0).map(b => ({ S: (b.s - 38 + P) % P, a: 4.38, rot: 0 })), { tail: 60 });
  // 兩處小站：販賣機（白藍箱、亮面板）、長椅、站牌（圓牌＋時刻表）。靠著擋土牆
  const stop = mergeGeometries([
    box(1.0, 1.83, 0.62, 0, 0.93, 0, '#e9edf0'), box(0.9, 0.78, 0.02, 0, 1.3, 0.32, '#cfeaff', 0.9), box(0.9, 0.2, 0.02, 0, 0.74, 0.32, '#2a62c8'),
    box(0.9, 0.36, 0.02, 0, 0.32, 0.32, '#22272e'), box(1.02, 0.05, 0.66, 0, 1.87, 0, '#2a62c8'),
    ...[-0.3, -0.1, 0.1, 0.3].flatMap((x, i) => [box(0.09, 0.2, 0.03, x, 1.5, 0.325, ['#e8443a', '#f3a71c', '#3aa35a', '#e8e8e8'][i], 0.7), box(0.09, 0.2, 0.03, x, 1.18, 0.325, ['#3d7fe0', '#e8e8e8', '#e8443a', '#f3a71c'][i], 0.7)]),
    // 長椅
    box(1.5, 0.05, 0.4, 2.0, 0.43, 0.0, '#7fb3d9'), box(1.5, 0.3, 0.04, 2.0, 0.7, -0.2, '#7fb3d9'), box(0.05, 0.43, 0.36, 1.35, 0.21, 0, '#5c6166'), box(0.05, 0.43, 0.36, 2.65, 0.21, 0, '#5c6166'),
    // 站牌
    cyl(0.03, 0.03, 2.3, -1.3, 1.15, 0.25, '#b9bcbe', 6), paint(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 18).rotateX(Math.PI / 2).translate(-1.3, 2.3, 0.25), '#e85d2a'),
    paint(new THREE.CylinderGeometry(0.2, 0.2, 0.034, 18).rotateX(Math.PI / 2).translate(-1.3, 2.3, 0.25), '#f4f1e6'), box(0.36, 0.5, 0.03, -1.3, 1.62, 0.25, '#f4f1e6'),
    cyl(0.2, 0.24, 0.08, -1.3, 0.04, 0.25, '#77797b', 10),
  ]);
  // 小站面向路（+a 方向）：在路的座標系裡，自己的 +Z 轉到 +X
  out.stops = pool(stop, [236, 700].map(S => ({ S, a: -(WALL - 0.36), rot: Math.PI / 2 })), { tail: 60, glow: 1 });
  return out;
}

// ── 樹：一團一團的樹冠（幾顆抖過的二十面體）＋樹幹；長在山坡上（跟條帶同一個 mapPos），牆頂那一排最密 ──
export function makeTrees(small) {
  const parts = [];
  const blob = (r, x, y, z) => {
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(','); if (!seen.has(key)) seen.set(key, 0.82 + rnd() * 0.36); const k = seen.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.86, p.getZ(i) * k); }
    g.translate(x, y, z); const n = g.attributes.position.count, nor = new Float32Array(n * 3), q = g.attributes.position;
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3(q.getX(i) - x * 0.5, q.getY(i) - 1.3, q.getZ(i) - z * 0.5).normalize(); nor.set([v.x, v.y, v.z], i * 3); }   // 法線從整團的中心往外：整棵樹當一顆球打光
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return paint(g, '#ffffff');
  };
  parts.push(blob(1.0, 0, 1.75, 0), blob(0.78, 0.72, 1.45, 0.2), blob(0.72, -0.62, 1.5, -0.35), blob(0.66, 0.1, 1.4, 0.75), blob(0.6, -0.2, 2.35, 0.1));
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.11, 1.3, 6).translate(0, 0.55, 0), '#000000'));
  const geo = mergeGeometries(parts);
  const inst = [], n = small ? 380 : 620;
  for (let i = 0; i < n; i++) {
    const r = rnd(), sea = rnd() < 0.1;
    const a = sea ? 4.9 + rnd() * 2.2 : -(WALL + 0.9 + (r < 0.3 ? rnd() * 2.2 : Math.pow(rnd(), 1.6) * 75));
    inst.push({ S: rnd() * P, a, rot: rnd() * 6.283, scale: sea ? 0.28 + rnd() * 0.3 : 1.5 + rnd() * 1.7 + (-a > 20 ? 1 : 0), b: [rnd(), rnd(), rnd(), sea ? 1 : 0] });
  }
  const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.attributes[k] = geo.attributes[k];
  const a = new Float32Array(inst.length * 4), b = new Float32Array(inst.length * 4);
  inst.forEach((v, i) => { a.set([v.S, v.a, v.rot, v.scale], i * 4); b.set(v.b, i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = inst.length;
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTail: { value: 90 } }, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      ${POOL_VERT}
      attribute vec4 color;
      varying vec3 vW, vN, vL; varying vec3 vT; varying float vLeaf;
      void main(){
        float z = wrapZ(iA.x), c0 = cos(iA.z), s0 = sin(iA.z);
        vec3 q = rotY(position*iA.w*vec3(1., 0.85 + 0.4*iB.x, 1.), c0, s0);
        vec3 base = mapPos(iA.y, z); base.y -= 0.25*iA.w;
        float sway = sin(uTime*(1.1 + iB.y) + iA.x)*0.035*uWind*q.y;
        vec3 p = base + q + vec3(sway, 0., sway*0.6);
        vW = p; vL = q + iA.x; vN = rotY(normal, c0, s0); vLeaf = color.r;
        vT = vec3(iB.x, iB.z, iB.w);
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      varying vec3 vW, vN, vL; varying vec3 vT; varying float vLeaf;
      void main(){
        vec3 n = normalize(vN);
        float nz = texture2D(uNoise, vL.xz/3. + vL.y*0.31).b;
        float ndl = dot(n, uSun) + (nz - .5)*0.5;                                // 明暗交界帶一點葉叢的碎邊
        vec3 dark = vec3(0.014,0.060,0.036), mid = vec3(0.045,0.135,0.032), lit = vec3(0.10,0.205,0.04);
        mid = mix(mid, vec3(0.055,0.14,0.022), vT.y*0.6); lit = mix(lit, vec3(0.145,0.225,0.036), vT.x*0.5);
        vec3 alb = mix(dark, mid, smoothstep(-0.25, -0.12, ndl)); alb = mix(alb, lit, smoothstep(0.38, 0.5, ndl));
        if (vLeaf < 0.5) alb = vec3(0.075,0.05,0.035);
        vec3 col = alb*(uSunCol*(0.10 + 0.9*smoothstep(-0.3, 0.45, ndl))*cloudShade(vW) + uAmbCol*(0.55 + 0.35*n.y));
        gl_FragColor = vec4(applyFog(col, vW), 1.);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  return m;
}

// ── 路邊的草：護欄腳下、崖頂、擋土牆頂與牆腳。一池草葉每 96 公尺循環一次（96 整除 P，草釘在 station 上）──
export function makeGrass(small) {
  const L = 96, tail = 10, count = small ? 22000 : 44000;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -0.62, 0.5, 0, 0.62, 0.5, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const a = new Float32Array(count * 4), b = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const r = rnd(); let lat, h;
    if (r < 0.42) { lat = 3.5 + Math.pow(rnd(), 0.8) * 3.2; h = 0.12 + rnd() * 0.22 + (lat > 4.3 ? 0.12 : 0); }                       // 護欄腳下到崖頂
    else if (r < 0.85) { lat = -(WALL + 0.13 + Math.pow(rnd(), 1.5) * 3.4); h = 0.4 + rnd() * 0.45; }       // 牆頂
    else { lat = -(WALL - 0.03 - Math.pow(rnd(), 2) * 0.5); h = 0.16 + rnd() * 0.22; }                      // 牆腳
    a.set([rnd() * L, lat, rnd() * 6.283, h], i * 4); b.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = count;
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: Object.assign({}, U),
    vertexShader: /* glsl */`
      ${LIGHT_GLSL}
      ${TERRAIN_GLSL}
      attribute vec4 iA, iB;
      varying vec3 vCol, vW;
      void main(){
        float z = mod(uD - iA.x + ${L - tail}., ${L}.) - ${L - tail}.;
        vec3 p = mapPos(iA.y, z);
        vec2 gp = vec2(iA.y, uD - z);
        float gust = texture2D(uNoise, vec2(gp.x*0.03 - uTime*uWind*0.06, gp.y/120. + uTime*0.013)).a;
        float t = position.y, flower = step(0.955, iB.y), side = position.x, tt = t;
        if (flower > 0.5) { if (t > 0.4 && t < 0.6) { tt = 0.86; side *= 2.2; } if (t < 0.4) side *= 0.4; }
        float hgt = iA.w*smoothstep(0., 9., z + ${L - tail}.)*(1. + flower*0.25), wid = 0.011 + 0.013*iB.x;
        float sway = (0.10 + 0.7*gust)*uWind + sin(uTime*(2.2 + iB.z*2.5) + iB.z*40. + iA.x*0.6)*0.08*(0.4 + uWind);
        p.xz += vec2(cos(iA.z), sin(iA.z)*0.4)*side*wid + vec2(-0.8, 0.5)*sway*hgt*tt*tt;      // 風從海往山吹
        p.y += hgt*tt*(1. - 0.3*sway*sway*tt);
        vW = p;
        vec3 V = normalize(cameraPosition - p);
        vec3 c = mix(vec3(0.030,0.095,0.020), vec3(0.11,0.215,0.040), tt)*(0.8 + 0.4*iB.w);
        c = mix(c, vec3(0.19,0.21,0.06), step(0.8, iB.z)*0.5*tt);
        vec3 lit = c*(uSunCol*(0.45 + 0.25*gust)*cloudShade(p) + uAmbCol*0.9) + c*uSunCol*pow(max(dot(-V, uSun), 0.), 3.)*0.6*tt;
        if (flower > 0.5 && t > 0.4) { vec3 fc = iB.x < 0.45 ? vec3(0.80,0.78,0.70) : (iB.x < 0.8 ? vec3(0.80,0.55,0.08) : vec3(0.78,0.36,0.50)); lit = fc*(uSunCol*0.55*cloudShade(p) + uAmbCol*0.8); }
        vCol = lit;
        gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${LIGHT_GLSL}
      varying vec3 vCol, vW;
      void main(){ gl_FragColor = vec4(applyFog(vCol, vW), 1.); }`,
  });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false;
  return m;
}
