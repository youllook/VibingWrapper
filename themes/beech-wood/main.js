// 山毛櫸林（beech-wood）：沿林間小路往前走、抬頭看太陽，樹冠把薄霧切成光束。無限系列。
// 網址參數：?state=idle|thinking|working|finishing|waiting|absent  ?season=spring|summer|autumn|winter（鎖定）  預設跟事件換季（?dwell=秒）；?cycle=秒/季 或 month
//           ?t=秒（固定時間）&freeze=1  ?day=1 / ?night=1  ?post=0  ?res=0.5（渲染解析度比例）  ?gui=1（幀時間）
import * as THREE from 'three';
import { growTree, leafTexture, barkTexture, twigTexture, rng } from './beech.js';
import { createPost } from './post.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? parseFloat(Q.get(k)) : d);

// ── 渲染器 ──
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
document.body.appendChild(renderer.domElement);
const RES = num('res', 0.5);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 400);

// ── 世界設定 ──
const STRIP = 18;                 // 一段林子的長度（m），前後複製
const STRIPS = [-1, 0, 1, 2, 3, 4, 5, 6];   // 段 k 佔 z ∈ (-(k+1)·18, -k·18]
const HALFW = 34;                 // 林子左右各幾公尺
const LANE = 2.6;                 // 小路半寬
const SUN_EL = num('sunEl', 48) * Math.PI / 180;
const SUN_AZ = num('sunAz', 6) * Math.PI / 180;   // 0＝正前方
const L = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();

// ── 季節 ──
// 每季自己的光：sunK 日光倍率、sunT 日光色偏（sunTm 混多少）、skyT 天色偏（skyTm）、skyK 天光倍率、
//              ambK 陰影補光、hazeK 霧、shaftK 光束、snowG 地上／枝上積雪
const SEASONS = {
  //           葉量   秋色  葉色（夏綠）                 逆光色              灰塵→雪
  spring: { leaf: 0.78, aut: 0.0, col: [0.46, 0.74, 0.16], trans: [0.8, 1.0, 0.35], snow: 0, snowG: 0,
            sunK: 0.95, sunT: [1, 1, 0.95], sunTm: 0.3, skyT: [0.78, 0.88, 0.8], skyTm: 0.45, skyK: 1.05, ambK: 1.7, hazeK: 1.2, shaftK: 0.75 },
  summer: { leaf: 1.0, aut: 0.0, col: [0.09, 0.27, 0.08], trans: [0.55, 0.85, 0.15], snow: 0, snowG: 0,
            sunK: 1.6, sunT: [1, 0.88, 0.66], sunTm: 0.4, skyT: [0.36, 0.56, 0.95], skyTm: 0.75, skyK: 0.9, ambK: 0.55, hazeK: 0.5, shaftK: 1.1 },
  autumn: { leaf: 0.88, aut: 1.0, col: [0.13, 0.36, 0.14], trans: [0.5, 0.82, 0.22], snow: 0, snowG: 0,
            sunK: 0.95, sunT: [1, 0.78, 0.5], sunTm: 0.45, skyT: [0.85, 0.74, 0.58], skyTm: 0.45, skyK: 0.9, ambK: 1.0, hazeK: 1.1, shaftK: 1.0 },
  winter: { leaf: 0.0, aut: 1.0, col: [0.13, 0.36, 0.14], trans: [0.5, 0.82, 0.22], snow: 1, snowG: 1,
            sunK: 0.28, sunT: [0.85, 0.9, 1], sunTm: 0.5, skyT: [0.55, 0.6, 0.66], skyTm: 0.6, skyK: 0.34, ambK: 1.2, hazeK: 0.7, shaftK: 0.15 },
};
const SNUM = ['leaf', 'aut', 'snow', 'snowG', 'sunK', 'sunTm', 'skyTm', 'skyK', 'ambK', 'hazeK', 'shaftK'];
const SCOL = ['col', 'trans', 'sunT', 'skyT'];
const ORDER = ['spring', 'summer', 'autumn', 'winter'];
// 預設跟 Claude 事件換季：待命＝春、思考／執行＝夏、收尾＝秋、等你／不在＝冬。
//   思考↔執行常互換，所以兩個都算夏天；每季至少停 DWELL 秒（?dwell=），收尾很短也看得到秋天。
// ?cycle=秒 改成四季輪播（照牆上時鐘算）；?cycle=month 跟真實月份；?season= 鎖定
const EVENT_SEASON = { idle: 'spring', thinking: 'summer', working: 'summer', finishing: 'autumn', waiting: 'winter', absent: 'winter' };
const BY = !Q.has('cycle') ? 'event' : Q.get('cycle') === 'month' ? 'month' : 'cycle';
const CYCLE = BY === 'cycle' ? num('cycle', 600) : 0;
const DWELL = BY === 'event' ? num('dwell', 30) : 0;
function seasonNow() {
  if (Q.has('season') && SEASONS[Q.get('season')]) return Q.get('season');
  if (BY === 'event') return EVENT_SEASON[stateName] || 'spring';
  if (BY === 'cycle') return ORDER[Math.floor(Date.now() / 1000 / CYCLE) % 4];
  const m = new Date().getMonth() + 1;
  return m <= 2 || m === 12 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
}

// ── 狀態 ──
// speed 腳步 m/s、sun 日光強度、sunC 日光色、haze 霧密度、patch 霧斑濃淡、wind 風、dust 灰塵量、amb 天光、skyC 天色
const STATES = {
  idle:      { speed: 1.0, sun: 9,   sunC: '#fff1dc', haze: 0.014, patch: 0.5, wind: 0.35, dust: 1.0, amb: 1.0, skyC: '#b4cfcc' },
  thinking:  { speed: 0.4, sun: 6,   sunC: '#ffeedd', haze: 0.024, patch: 0.7, wind: 0.2,  dust: 0.7, amb: 1.05, skyC: '#d2d8d4' },
  working:   { speed: 1.8, sun: 11,  sunC: '#fff4e2', haze: 0.015, patch: 0.45, wind: 1.0, dust: 1.6, amb: 1.0, skyC: '#cddbd8' },
  finishing: { speed: 0.8, sun: 10,  sunC: '#ffd9a0', haze: 0.016, patch: 0.5, wind: 0.4,  dust: 1.2, amb: 0.9, skyC: '#e2d6c0' },
  waiting:   { speed: 0.0, sun: 9,   sunC: '#fff1dc', haze: 0.014, patch: 0.5, wind: 0.0,  dust: 1.0, amb: 1.0, skyC: '#b4cfcc' },
  absent:    { speed: 0.5, sun: 2.2, sunC: '#9fb4e0', haze: 0.018, patch: 0.5, wind: 0.2,  dust: 0.5, amb: 0.35, skyC: '#3a4660' },
};
const NIGHT = { sun: 1.6, sunC: '#a9bde6', amb: 0.22, skyC: '#1e2838' };
const SKY2STATE = { clear: 'idle', overcast: 'thinking', storm: 'working', clearing: 'finishing', waiting: 'waiting' };
const CONFIG = { polling: !Q.has('state'), clockHours: Q.has('day') ? 10.5 : Q.has('night') ? 22 : null };
const clockHours = () => CONFIG.clockHours != null ? CONFIG.clockHours : new Date().getHours() + new Date().getMinutes() / 60;
let stateName = Q.get('state') || 'idle', sessions = [null], season = seasonNow();
function applyState(sky, sess) {
  if (sess !== undefined) sessions = sess || [];
  const any = (sessions || []).some((x) => x);
  stateName = !any || sky === 'none' ? 'absent' : SKY2STATE[sky] || 'idle';
}
async function poll() {
  if (!CONFIG.polling) return;
  try { const j = await (await fetch('state.json', { cache: 'no-store' })).json(); applyState(j.state, j.sessions); } catch { /* 開發時沒有 bridge */ }
}
setInterval(poll, 1000); poll();
let seasonLock = Q.has('season'), seasonAt = -1e9;
function updateSeason(now = performance.now()) {
  if (seasonLock) return;
  const want = seasonNow();
  if (want !== season && now - seasonAt >= DWELL * 1000) { season = want; seasonAt = now; }
}
setInterval(updateSeason, 1000);

// 目前值（平滑追目標）
const COLS = ['sunC', 'skyC'];
const cur = {}; for (const k in STATES.idle) cur[k] = COLS.includes(k) ? new THREE.Color(STATES.idle[k]) : STATES.idle[k];
const seas = {}; for (const k of SNUM) seas[k] = SEASONS[season][k]; for (const k of SCOL) seas[k] = new THREE.Color().setRGB(...SEASONS[season][k]);

// ── 共用 uniform ──
const U = {
  uTime: { value: 0 }, uWind: { value: 0.3 },
  uL: { value: L }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() },
  uSunMap: { value: null }, uSunMat: { value: new THREE.Matrix4() },
  uLeaf: { value: 1 }, uAut: { value: 0 }, uLeafCol: { value: new THREE.Color() }, uTransCol: { value: new THREE.Color() },
  uTree: { value: 0 }, uWalk: { value: 0 }, uSnowG: { value: 0 },
};

// 共用 GLSL：太陽深度圖查詢（3×3 PCF）
const SUN_GLSL = /* glsl */`
  uniform sampler2D uSunMap; uniform mat4 uSunMat;
  float sunVis(vec3 wp, float bias){
    vec4 s = uSunMat * vec4(wp, 1.); vec3 q = s.xyz / s.w * .5 + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return .55;
    if (q.z > 1.) return 1.;
    // 12 點旋轉圓盤取樣：光斑邊緣柔一點，不會出現方塊
    float v = 0.; float r = 3.2 / 4096.;
    float a0 = fract(sin(dot(wp.xz, vec2(12.9898, 78.233))) * 43758.5) * 6.283;
    for (int i = 0; i < 12; i++) { float fi = float(i); float a = a0 + fi * 2.39996; float rr = r * sqrt((fi + .5) / 12.);
      v += step(q.z - bias, texture2D(uSunMap, q.xy + vec2(cos(a), sin(a)) * rr).r); }
    return v / 12.;
  }
  float sunVis1(vec3 wp){
    vec4 s = uSunMat * vec4(wp, 1.); vec3 q = s.xyz / s.w * .5 + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return .55;
    return step(q.z - .0004, texture2D(uSunMap, q.xy).r);
  }`;

// ── 材質 ──
const leafTex = leafTexture(256), barkTex = barkTexture(), twigTex = twigTexture(256);

const barkMat = new THREE.ShaderMaterial({
  uniforms: { ...U, tBark: { value: barkTex } },
  vertexShader: /* glsl */`
    attribute float aSway; uniform float uTime, uWind, uTree;
    varying vec3 vW, vN; varying vec2 vUv; varying float vH;
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.);
      float sw = aSway * aSway * uWind;
      w.x += sw * (sin(uTime * .6 + uTree * 7.) * .35 + sin(uTime * 1.7 + uTree * 3.) * .08);
      w.z += sw * sin(uTime * .47 + uTree * 5.) * .25;
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vH = position.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tBark; uniform vec3 uL, uSunC, uAmb; uniform float uSnowG; ${SUN_GLSL}
    varying vec3 vW, vN; varying vec2 vUv; varying float vH;
    void main(){
      vec4 t = texture2D(tBark, vUv);
      vec3 alb = vec3(.36, .37, .35) * (.55 + .8 * t.r);
      alb = mix(alb, vec3(.42, .48, .30), t.g * .35);              // 地衣
      alb *= mix(.55, 1., smoothstep(0., 1.2, vH));                  // 樹腳泥土色暗
      vec3 n = normalize(vN);
      // 冬：枝幹朝上那面積雪
      alb = mix(alb, vec3(.8, .83, .88), uSnowG * smoothstep(.3, .65, n.y + (t.r - .5) * .3));
      float nl = max(dot(n, uL), 0.);
      float vis = nl > 0. ? sunVis(vW, .0006) : 0.;
      float sky = .45 + .55 * (n.y * .5 + .5);
      vec3 c = alb * (uSunC * nl * vis + uAmb * sky * .8);
      gl_FragColor = vec4(c, 1.);
    }`,
});

const leafMat = new THREE.ShaderMaterial({
  uniforms: { ...U, tLeaf: { value: leafTex }, tTwig: { value: twigTex } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec3 aHub; attribute vec4 aRnd;
    uniform float uTime, uWind, uTree, uLeaf;
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vR; varying float vKeep, vTwig;
    // 留不留：外側、樹冠頂先落（冬天）；小樹和中樹下半部留著乾葉（枯葉宿存）
    void main(){
      float marc = aRnd.w > 1.5 ? 1. : (aRnd.w > .5 && aRnd.z < .55 ? 1. : 0.);
      float order = aRnd.x * .45 + (1. - aRnd.y) * .45 + fract(uTree * 3.17) * .1;
      vKeep = max(step(1. - uLeaf, order), marc);
      vTwig = (1. - vKeep) * step(aRnd.x, .5);                       // 落了葉：一半的卡改畫光禿細枝
      vec3 p = position;
      // 風：卡片繞卡心翻一點
      float ph = aRnd.x * 6.283 + uTree;
      float a = uWind * (.18 * sin(uTime * (1.3 + aRnd.x * 1.4) + ph) + .1 * sin(uTime * 3.7 + ph * 2.));
      vec3 d = p - aHub; float ca = cos(a), sa = sin(a);
      d = vec3(d.x * ca - d.y * sa, d.x * sa + d.y * ca, d.z);
      p = aHub + d * max(vKeep, vTwig);                                 // 其餘落葉：縮成點
      vec4 w = modelMatrix * vec4(p, 1.);
      float sw = max(0., aRnd.z - .3) * max(0., aRnd.z - .3) * uWind;
      w.x += sw * (sin(uTime * .6 + uTree * 7.) * .35 + sin(uTime * 1.7 + uTree * 3.) * .08) * 1.3;
      w.z += sw * sin(uTime * .47 + uTree * 5.) * .3;
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vR = aRnd;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tLeaf, tTwig; uniform vec3 uL, uSunC, uAmb, uLeafCol, uTransCol, cameraPos; uniform float uAut, uTree, uLeaf;
    ${SUN_GLSL}
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vR; varying float vKeep, vTwig;
    void main(){
      if (vKeep < .5) {
        if (vTwig < .5 || texture2D(tTwig, vUv).a < .4) discard;
        gl_FragColor = vec4(vec3(.16, .14, .13) * (uAmb * .9 + uSunC * sunVis1(vW) * .12), 1.); return;
      }
      vec4 t = texture2D(tLeaf, vUv);
      if (t.a < .5) discard;
      float leafId = floor(t.g * 255. / 60.);
      float r = fract(vR.x * 13.7 + leafId * .37);
      // 秋：每棵樹轉色進度不同，外側、頂端先轉
      float turn = clamp(uAut * 1.6 - (fract(uTree * 5.31) * .7 + (1. - vR.y) * .5 + r * .25) + .35, 0., 1.);
      vec3 green = uLeafCol * (.8 + .4 * r);
      vec3 yellow = mix(vec3(.9, .68, .1), vec3(.78, .4, .08), smoothstep(.8, 1.25, r + vR.y * .4));
      vec3 dry = vec3(.55, .36, .2);
      bool marc = vR.w > 1.5 || (vR.w > .5 && vR.z < .55);
      vec3 alb = mix(green, yellow, turn);
      if (uLeaf < .5 && marc) alb = mix(alb, dry, smoothstep(.5, 0., uLeaf));
      alb *= .7 + .5 * t.r / .7;
      vec3 V = normalize(cameraPos - vW);
      vec3 n = normalize(vN); if (dot(n, V) < 0.) n = -n;              // 朝向看的人那一面
      float vis = sunVis(vW, .0009);
      float front = max(dot(n, uL), 0.);
      float back = max(-dot(n, uL), 0.);                               // 光從背面打過來 → 透光
      float fwd = pow(max(dot(-V, uL), 0.), 3.);
      vec3 trans = mix(uTransCol, alb * 1.6 + vec3(.15, .08, 0.), turn);
      vec3 c = alb * uSunC * front * vis * .9
             + trans * uSunC * back * vis * (.35 + 1.1 * fwd) * (.6 + .5 * t.r)
             + alb * uAmb * (.16 + .34 * vR.y);
      gl_FragColor = vec4(c, 1.);
    }`,
});
leafMat.uniforms.cameraPos = { value: camera.position };

// 太陽深度圖用：只做鏤空
const depthBark = new THREE.ShaderMaterial({
  vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
});
const depthLeaf = new THREE.ShaderMaterial({
  uniforms: { tLeaf: { value: leafTex }, tTwig: { value: twigTex }, uLeaf: U.uLeaf, uTree: U.uTree },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`attribute vec4 aRnd; attribute vec3 aHub; uniform float uLeaf, uTree; varying vec2 vUv; varying float vKeep, vTwig;
    void main(){ float marc = aRnd.w > 1.5 ? 1. : (aRnd.w > .5 && aRnd.z < .55 ? 1. : 0.);
      float order = aRnd.x * .45 + (1. - aRnd.y) * .45 + fract(uTree * 3.17) * .1;
      vKeep = max(step(1. - uLeaf, order), marc);
      vTwig = (1. - vKeep) * step(aRnd.x, .5);
      vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(aHub + (position - aHub) * max(vKeep, vTwig), 1.); }`,
  fragmentShader: 'uniform sampler2D tLeaf, tTwig; varying vec2 vUv; varying float vKeep, vTwig; void main(){ if (vKeep > .5 ? texture2D(tLeaf, vUv).a < .5 : (vTwig < .5 || texture2D(tTwig, vUv).a < .4)) discard; gl_FragColor = vec4(1.); }',
});

// ── 長樹（原型）──
const t0 = performance.now();
const PROTO = {
  tall: [1, 2, 3, 4, 5, 6].map((s) => growTree('tall', s)),
  middle: [1, 2, 3, 4].map((s) => growTree('middle', s)),
  sapling: [1, 2, 3, 4, 5].map((s) => growTree('sapling', s)),
};
const growMs = performance.now() - t0;

// ── 一段林子的配置（z 方向首尾相接）──
function layout() {
  const R = rng(num('seed', 3));
  const pts = [];
  const dz = (a, b) => { let d = Math.abs(a - b) % STRIP; return Math.min(d, STRIP - d); };
  const far = (x, z, r, kinds) => pts.every((p) => !kinds.includes(p.kind) || Math.hypot(p.x - x, dz(p.z, z)) > r);
  // 光的缺口：沒有高樹，下面長小樹
  const gaps = [{ x: -9, z: 5, r: 5 }, { x: 11, z: 13, r: 5.5 }, { x: 22, z: 2, r: 5 }, { x: -24, z: 12, r: 5 }];
  const inGap = (x, z) => gaps.some((g) => Math.hypot(g.x - x, dz(g.z, z)) < g.r);
  for (let i = 0; i < 4000 && pts.filter((p) => p.kind === 'tall').length < 22; i++) {
    const x = (R() * 2 - 1) * HALFW, z = R() * STRIP;
    if (Math.abs(x) < LANE + 0.8 || inGap(x, z) || !far(x, z, 7.2, ['tall'])) continue;
    pts.push({ kind: 'tall', x, z });
  }
  for (let i = 0; i < 3000 && pts.filter((p) => p.kind === 'middle').length < 12; i++) {
    const x = (R() * 2 - 1) * HALFW, z = R() * STRIP;
    if (Math.abs(x) < LANE + 0.5 || !far(x, z, 3.2, ['tall']) || !far(x, z, 5, ['middle'])) continue;
    pts.push({ kind: 'middle', x, z });
  }
  // 小樹：缺口光柱下面、小路兩旁
  for (const g of gaps) for (let k = 0; k < 3; k++) {
    const a = R() * 6.28, r = R() * g.r * 0.8;
    pts.push({ kind: 'sapling', x: g.x + Math.cos(a) * r, z: ((g.z + Math.sin(a) * r) % STRIP + STRIP) % STRIP });
  }
  for (let i = 0; i < 2000 && pts.filter((p) => p.kind === 'sapling').length < 26; i++) {
    const side = R() < 0.5 ? -1 : 1, x = side * (LANE + 0.6 + R() * 4), z = R() * STRIP;
    if (!far(x, z, 1.8, ['tall', 'middle', 'sapling'])) continue;
    pts.push({ kind: 'sapling', x, z });
  }
  pts.forEach((p, i) => { p.proto = (R() * PROTO[p.kind].length) | 0; p.rot = R() * 6.28; p.s = 0.88 + R() * 0.24; p.seed = R(); p.i = i; });
  return pts;
}
const LAYOUT = layout();

const forest = new THREE.Group(); scene.add(forest);
const barkMeshes = [], leafMeshes = [];
let triTotal = 0;
for (const k of STRIPS) for (const p of LAYOUT) {
  const pr = PROTO[p.kind][p.proto];
  const z = -k * STRIP - p.z;
  if (p.kind === 'sapling' && k > 3) continue;                    // 遠處小樹看不到
  const seed = p.seed;                                            // 每段同一棵樹同一個種子 → 首尾一致
  const mk = (geo, mat, depthMat, arr) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(p.x, 0, z); m.rotation.y = p.rot; m.scale.setScalar(p.s);
    m.userData.depthMat = depthMat; m.userData.seed = seed;
    m.onBeforeRender = () => { U.uTree.value = seed; m.material.uniformsNeedUpdate = true; };
    m.matrixAutoUpdate = false; m.updateMatrix();
    forest.add(m); arr.push(m);
  };
  mk(pr.bark, barkMat, depthBark, barkMeshes);
  mk(pr.leaves, leafMat, depthLeaf, leafMeshes);
  triTotal += pr.tris;
}

// ── 地面：落葉土 ──
const groundMat = new THREE.ShaderMaterial({
  uniforms: { ...U },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`uniform vec3 uL, uSunC, uAmb; uniform float uSnowG; ${SUN_GLSL} varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    void main(){ vec2 p = vW.xz * 3.; float n = h(floor(p)) * .5 + h(floor(p * .37)) * .5;
      float lane = 1. - smoothstep(${(LANE * 0.4).toFixed(1)}, ${LANE.toFixed(1)}, abs(vW.x));
      vec3 alb = mix(vec3(.30, .17, .08), vec3(.36, .26, .16), lane) * (.7 + .5 * n);
      // 冬：地上積雪，小路被踩過露出一點泥
      float sn = uSnowG * clamp(1. - lane * .45 + (n - .5) * .5, 0., 1.);
      alb = mix(alb, vec3(.78, .81, .86) * (.92 + .1 * n), sn);
      vec3 c = alb * (uSunC * uL.y * sunVis(vW, .0006) + uAmb * .6); gl_FragColor = vec4(c, 1.); }`,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALFW * 2 + 40, STRIPS.length * STRIP + 80).rotateX(-Math.PI / 2), groundMat);
ground.position.z = -STRIPS.length * STRIP / 2 + STRIP; ground.userData.depthMat = depthBark;
scene.add(ground);

// ── 天空（含太陽盤）──
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uL: U.uL, uSunC: U.uSunC, uSkyC: U.uSkyC },
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: /* glsl */`uniform vec3 uL, uSunC, uSkyC; varying vec3 vD;
    void main(){ vec3 d = normalize(vD); float mu = dot(d, uL);
      vec3 c = uSkyC * (1.1 - .35 * max(d.y, 0.));
      c += uSunC * (pow(max(mu, 0.), 14.) * .3 + pow(max(mu, 0.), 96.) * 1.);
      c += uSunC * smoothstep(.9994, .9997, mu) * 40.;
      gl_FragColor = vec4(c, 1.); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat);
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

// ── 太陽深度圖：林子不動，畫一次就好（季節落葉時重畫）──
const SUNRES = 4096;
const sunRT = new THREE.WebGLRenderTarget(SUNRES, SUNRES, { depthBuffer: true });
sunRT.depthTexture = new THREE.DepthTexture(SUNRES, SUNRES, THREE.UnsignedIntType);
sunRT.depthTexture.minFilter = sunRT.depthTexture.magFilter = THREE.NearestFilter;
const sunCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
function fitSunCam() {
  // 把整片林子（含樹冠高度）投影到太陽座標，算正交範圍
  const zMin = -(STRIPS[STRIPS.length - 1] + 1) * STRIP, zMax = -STRIPS[0] * STRIP;
  const c = new THREE.Vector3(0, 12, (zMin + zMax) / 2);
  sunCam.position.copy(c).addScaledVector(L, 120); sunCam.lookAt(c); sunCam.updateMatrixWorld();
  const inv = sunCam.matrixWorldInverse, b = new THREE.Box3();
  for (const x of [-HALFW - 6, HALFW + 6]) for (const y of [0, 34]) for (const z of [zMin, zMax]) b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(inv));
  sunCam.left = b.min.x; sunCam.right = b.max.x; sunCam.bottom = b.min.y; sunCam.top = b.max.y;
  sunCam.near = -b.max.z - 5; sunCam.far = -b.min.z + 5; sunCam.updateProjectionMatrix();
  U.uSunMat.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
}
fitSunCam();
function drawSunMap() {
  const saved = [];
  scene.traverse((o) => { if (o.isMesh) { saved.push([o, o.material]); if (o.userData.depthMat) o.material = o.userData.depthMat; else o.visible = false; } });
  sky.visible = false; motes.visible = false;
  renderer.setRenderTarget(sunRT); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, sunCam);
  saved.forEach(([o, m]) => { o.material = m; o.visible = true; }); motes.visible = true;
  renderer.setRenderTarget(null);
  U.uSunMap.value = sunRT.depthTexture;
}

// ── 灰塵／雪 ──
const MOTES = 20000, BOX = new THREE.Vector3(36, 24, 40);
const motePos = new Float32Array(MOTES * 3), moteRnd = new Float32Array(MOTES);
{ const R = rng(99); for (let i = 0; i < MOTES; i++) { motePos.set([R() * BOX.x, R() * BOX.y, R() * BOX.z], i * 3); moteRnd[i] = R(); } }
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
moteGeo.setAttribute('aR', new THREE.BufferAttribute(moteRnd, 1));
const moteMat = new THREE.ShaderMaterial({
  uniforms: { ...U, uBox: { value: BOX }, uOrigin: { value: new THREE.Vector3() }, uSnow: { value: 0 }, uDust: { value: 1 }, uPx: { value: 1 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`attribute float aR; uniform vec3 uBox, uOrigin, uL, uSunC, uAmb, cameraPos; uniform float uTime, uSnow, uDust, uWind, uPx;
    ${SUN_GLSL}
    varying vec3 vC; varying float vA;
    void main(){
      vec3 p = position;
      // 灰塵：慢慢飄、翻滾；雪：往下落
      p += vec3(sin(uTime * .13 + aR * 40.) * 1.2 + uTime * .15 * uWind, sin(uTime * .09 + aR * 30.) * .8, cos(uTime * .11 + aR * 20.) * 1.2);
      p.y -= uSnow * uTime * (.7 + aR * .5);
      vec3 rel = mod(p - uOrigin, uBox); vec3 w = uOrigin + rel;
      vec3 V = normalize(cameraPos - w);
      float lit = sunVis1(w);
      float fwd = pow(max(dot(-V, uL), 0.), 6.);
      float tw = .55 + .45 * sin(uTime * (2. + aR * 5.) + aR * 60.);     // 翻滾閃爍
      float edge = smoothstep(0., 3., rel.z) * smoothstep(0., 3., uBox.z - rel.z) * smoothstep(0., 3., rel.x) * smoothstep(0., 3., uBox.x - rel.x);
      float on = step(aR, .5 * uDust + uSnow);
      vec3 dust = uSunC * lit * (.02 + .5 * fwd) * tw;
      vec3 snow = (uAmb * .5 + uSunC * lit * (.05 + .2 * fwd)) * .6;
      vC = mix(dust, snow, uSnow) * edge * on; vA = 1.;
      vec4 mv = viewMatrix * vec4(w, 1.);
      gl_PointSize = mix(1.6 + aR * 1.6, 3.5 + aR * 4.5, uSnow) * uPx * 6. / max(1., -mv.z) * 3.;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float a = smoothstep(.5, .1, length(d)); gl_FragColor = vec4(vC * a, 1.); }',
});
moteMat.uniforms.cameraPos = { value: camera.position };
const motes = new THREE.Points(moteGeo, moteMat); motes.frustumCulled = false; scene.add(motes);

// ── 場景 RT（帶深度貼圖，給光束那關用）──
const sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true });
sceneRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);

// ── 光束：沿視線走 32 步查太陽深度圖，累積散射 ──
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const fogMat = new THREE.ShaderMaterial({
  uniforms: {
    ...U, tScene: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() }, uHaze: { value: 0.02 }, uPatch: { value: 0.5 }, uNear: { value: 0.1 }, uFar: { value: 400 }, uFrame: { value: 0 }, uSteps: { value: 32 }, uShaft: { value: 2.6 },
  },
  depthTest: false, depthWrite: false,
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tScene, tDepth; uniform mat4 uInvProj, uCamW; uniform vec3 uCamPos, uL, uSunC, uAmb, uSkyC;
    uniform float uHaze, uPatch, uNear, uFar, uTime, uFrame, uWalk, uShaft; uniform int uSteps;
    ${SUN_GLSL}
    varying vec2 vUv;
    float hash3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float dens(vec3 p){
      // 霧斑：週期跟一段林子一樣（z 每 18 m 重複），會慢慢飄
      vec3 q = vec3(p.x * .09 + uTime * .02, p.y * .12, mod(p.z, 18.) / 18. * 2.);
      float n = vnoise(q * vec3(1., 1., 1.)) * .65 + vnoise(q * 2.3 + 5.) * .35;
      float h = exp(-max(p.y, 0.) / 22.);
      return uHaze * h * mix(1., 2. * n, uPatch);
    }
    float hg(float mu, float g){ float g2 = g * g; return (1. - g2) / (4. * 3.14159 * pow(1. + g2 - 2. * g * mu, 1.5)); }
    void main(){
      vec3 col = texture2D(tScene, vUv).rgb;
      float zb = texture2D(tDepth, vUv).r;
      vec4 v = uInvProj * vec4(vUv * 2. - 1., zb * 2. - 1., 1.); v /= v.w;
      vec3 vp = (uCamW * vec4(v.xyz, 1.)).xyz;
      vec3 rd = normalize(vp - uCamPos);
      float dist = zb >= 1. ? 110. : min(length(vp - uCamPos), 110.);
      float mu = dot(rd, uL);
      float ph = mix(hg(mu, .72), 1. / (4. * 3.14159), .25) * 4. * 3.14159;   // 歸一成平均 1
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uFrame * .618);
      // 非均勻步長：近處密
      float T = 1.; vec3 ins = vec3(0.);
      float prev = 0.;
      for (int i = 0; i < 48; i++) {
        if (i >= uSteps) break;
        float f = (float(i) + jit) / float(uSteps);
        float tt = dist * f * f;
        float ds = dist * ((float(i) + 1.) * (float(i) + 1.) - float(i) * float(i)) / float(uSteps * uSteps);
        vec3 p = uCamPos + rd * tt;
        float d = dens(p);
        float lit = sunVis1(p);
        vec3 s = (uSunC * lit * ph * .05 * uShaft + uAmb * .2) * d;
        float a = exp(-d * ds);
        ins += T * s * (1. - a) / max(d, 1e-5);
        T *= a;
      }
      gl_FragColor = vec4(col * T + ins, 1.);
    }`,
});
const fogScene = new THREE.Scene();
{ const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fogMat); m.frustumCulled = false; fogScene.add(m); }
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const SHAFT = num('shaft', 2.6);

// ── 後製 ──
const POST_ON = Q.get('post') !== '0';
const post = createPost(renderer, { tone: 'aces', exposure: 0.7, bloom: 0.24, threshold: 1.6, warm: 0.12, cool: 0.42, lens: num('lens', 0.6), vignette: 0.18, grain: 0.03, sat: 0.92, contrast: 1.08 });

// ── 尺寸 ──
let W = 1, H = 1;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = Math.max(2, Math.round(innerWidth * dpr * RES)); H = Math.max(2, Math.round(innerHeight * dpr * RES));
  renderer.setSize(W, H, false);
  renderer.domElement.style.width = '100vw'; renderer.domElement.style.height = '100vh';
  camera.aspect = W / H; camera.updateProjectionMatrix();
  sceneRT.setSize(W, H); post.setSize(W, H);
  moteMat.uniforms.uPx.value = H / 540;
}
addEventListener('resize', resize); resize();

// ── 主迴圈 ──
let paused = false, walk = num('walk', 0), clk = num('t', 0), last = performance.now(), frameNo = 0;
const FREEZE = Q.has('freeze');
window.wpPause = (on) => { paused = !!on; };
const tmpC = new THREE.Color();
let sunDirty = true, lastLeaf = -1;

function step(now, dt) {
  // 狀態與季節平滑過渡
  const tgt = STATES[stateName] || STATES.idle;
  const h = clockHours(), night = (h >= 19 || h < 6) ? 1 : h >= 18 ? h - 18 : h < 7 ? 7 - h : 0;
  const k = 1 - Math.exp(-dt / 2.5);
  for (const key in tgt) {
    if (COLS.includes(key)) {
      tmpC.set(tgt[key]); if (night && stateName !== 'absent' && NIGHT[key]) tmpC.lerp(new THREE.Color(NIGHT[key]), night);
      cur[key].lerp(tmpC, k);
    } else {
      let v = tgt[key]; if (night && stateName !== 'absent' && NIGHT[key] != null) v = v + (NIGHT[key] - v) * night;
      cur[key] += (v - cur[key]) * k;
    }
  }
  const S = SEASONS[season], ks = 1 - Math.exp(-dt / (BY === 'event' ? 4 : 8));
  for (const k of SNUM) seas[k] += (S[k] - seas[k]) * ks;
  for (const k of SCOL) seas[k].lerp(tmpC.setRGB(...S[k]), ks);
  if (Math.abs(seas.leaf - lastLeaf) > 0.01) { sunDirty = true; lastLeaf = seas.leaf; }

  if (!FREEZE) { clk += dt; walk += cur.speed * dt; }
  U.uTime.value = clk; U.uWind.value = cur.wind; U.uWalk.value = walk;
  // 季節的光：狀態給底色，季節再偏色、乘倍率
  U.uSunC.value.copy(cur.sunC).lerp(seas.sunT, seas.sunTm).multiplyScalar(cur.sun * seas.sunK);
  U.uSkyC.value.copy(cur.skyC).lerp(seas.skyT, seas.skyTm).multiplyScalar(seas.skyK);
  U.uAmb.value.copy(U.uSkyC.value).multiplyScalar(0.3 * cur.amb * seas.ambK);
  U.uLeaf.value = seas.leaf; U.uAut.value = seas.aut; U.uLeafCol.value.copy(seas.col); U.uTransCol.value.copy(seas.trans);
  U.uSnowG.value = seas.snowG;

  // 鏡頭：沿小路往前走，抬頭看太陽，每 18 m 跳回（畫面一樣）
  const z = -(walk % STRIP);
  const bob = Math.sin(walk * Math.PI) * 0.025 * Math.min(1, cur.speed);
  camera.position.set(Math.sin(clk * 0.07) * 0.35, 1.7 + bob, z);
  const pitch = num('pitch', 36) * Math.PI / 180 + Math.sin(clk * 0.11) * 0.012;
  const yaw = Math.sin(clk * 0.05) * 0.03;
  camera.rotation.set(pitch, yaw, Math.sin(clk * 0.08) * 0.006, 'YXZ');
  camera.updateMatrixWorld();
  sky.position.copy(camera.position);

  moteMat.uniforms.uOrigin.value.set(camera.position.x - BOX.x / 2, 0, camera.position.z - BOX.z * 0.85);
  moteMat.uniforms.uSnow.value = seas.snow; moteMat.uniforms.uDust.value = cur.dust;
  fogMat.uniforms.uHaze.value = cur.haze * seas.hazeK;
  fogMat.uniforms.uShaft.value = SHAFT * seas.shaftK; fogMat.uniforms.uPatch.value = cur.patch;

  draw();
}

function draw() {
  if (sunDirty) { drawSunMap(); sunDirty = false; }
  renderer.setRenderTarget(sceneRT); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.render(scene, camera);
  const fu = fogMat.uniforms;
  fu.tScene.value = sceneRT.texture; fu.tDepth.value = sceneRT.depthTexture;
  fu.uInvProj.value.copy(camera.projectionMatrixInverse); fu.uCamW.value.copy(camera.matrixWorld); fu.uCamPos.value.copy(camera.position);
  fu.uFrame.value = (frameNo++) % 64;
  renderer.setRenderTarget(POST_ON ? post.target : null);
  renderer.render(fogScene, ortho);
  if (POST_ON) post.render(performance.now() / 1000, null);
}

// 30 fps 上限
let acc = 0, fpsT = 0, fpsN = 0, fpsMs = 0;
const gui = Q.has('gui') ? Object.assign(document.body.appendChild(document.createElement('div')), { style: 'position:fixed;left:8px;top:8px;font:12px monospace;color:#fff;background:#0008;padding:4px 6px' }) : null;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (paused || document.hidden) return;
  acc += dt; if (acc < 1 / 31) return;
  const t1 = performance.now();
  step(now, Math.min(acc, 0.1)); acc = 0;
  if (gui) { fpsMs += performance.now() - t1; fpsN++; if (now - fpsT > 1000) { gui.textContent = `${(fpsMs / fpsN).toFixed(1)} ms cpu · ${fpsN} fps · ${W}×${H} · ${(triTotal / 1e6).toFixed(2)} M tris · grow ${growMs | 0} ms · ${stateName}/${season}`; fpsT = now; fpsN = 0; fpsMs = 0; } }
}
requestAnimationFrame(frame);

window.theme = {
  scene, camera, renderer, STATES, PARAMS: STATES, CONFIG, applyState, U, cur, seas, PROTO, LAYOUT, fogMat, post,
  requestState: () => stateName, setState: (n) => { stateName = n; },
  setSessions: (a) => { sessions = a || []; },
  setSeason: (s) => { if (s === 'auto') { seasonLock = false; seasonAt = -1e9; updateSeason(); } else { seasonLock = true; season = s; } },
  season: () => season,
  setRes: (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); sceneRT.setSize(w, h); post.setSize(w, h); W = w; H = h; },
  // 量 GPU：每格畫完讀一個像素強迫同步；parts 可關掉 fog／post／leaves 看各自成本
  bench: (n = 30) => { const gl = renderer.getContext(), px = new Uint8Array(4); step(performance.now(), 1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t = performance.now(); for (let i = 0; i < n; i++) { step(performance.now(), 1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(2); },
  leafMeshes, barkMeshes,
  // 立刻跳到目標值（截圖用）
  settle: () => { for (let i = 0; i < 120; i++) step(performance.now(), 0.5); },
  advance: (sec) => { for (let i = 0; i < sec * 30; i++) step(performance.now(), 1 / 30); },
  stats: { growMs, triTotal, meshes: barkMeshes.length * 2, proto: Object.fromEntries(Object.entries(PROTO).map(([k, a]) => [k, a.map((p) => p.cards)])) },
  shot: async (name = 'shot.png', w = 1920, h = 1080) => {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); sceneRT.setSize(w, h); post.setSize(w, h);
    step(performance.now(), 0);
    const blob = await new Promise((r) => renderer.domElement.toBlob(r, name.endsWith('.jpg') ? 'image/jpeg' : 'image/png', 0.9));
    const st = await (await fetch('/_save/' + name, { method: 'PUT', body: blob })).status;
    resize(); return st;
  },
};
