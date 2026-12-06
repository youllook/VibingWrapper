// 落羽松水岸（bald-cypress）：沿水邊兩排落羽松間的小路往前走，太陽從羽葉樹冠縫裡透下來，樹倒映在右邊水面。無限系列。
// 網址參數：?state=idle|thinking|working|finishing|waiting|absent  ?season=spring|summer|autumn|winter（鎖定）  預設跟事件換季（?dwell=秒）；?cycle=秒/季 或 month
//           ?t=秒（固定時間）&freeze=1  ?day=1 / ?night=1  ?post=0  ?res=0.5（渲染解析度比例）  ?gui=1（幀時間）
import * as THREE from 'three';
import { growTree, growKnees, leafTexture, barkTexture, twigTexture, rng } from './cypress.js';
import { createPost } from './post.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) ? parseFloat(Q.get(k)) : d);

// ── 渲染器 ──
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
document.body.appendChild(renderer.domElement);
const RES = num('res', 0.75);   // 0.5 在 1080p 桌面會糊；0.75 實測跟 0.5 同成本（約 7.8 ms），1.0 約 11.4 ms（2026-12-07）

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 400);

// ── 世界設定 ──
const STRIP = 18;                 // 一段林子的長度（m），前後複製
const STRIPS = [-1, 0, 1, 2, 3, 4, 5, 6, 7];   // 多一段：鏡頭每兩段（SPAN）才跳回
const SPAN = 2 * STRIP;            // 排法週期   // 段 k 佔 z ∈ (-(k+1)·18, -k·18]
const HALFW = 34;                 // 左邊林子寬
const LANE = 1.3;                 // 小路半寬
const ROW = 2.5;                  // 小路兩旁那排樹離中線
const WATER_Y = -0.18;            // 水面高度
const FAR = 50;                   // 對岸
const TAU = Math.PI * 2;
// 岸線：x＝shore(z)，週期跟一段林子一樣（18 m）
const shore = (z) => 6.6 + 0.9 * Math.sin(z * TAU / STRIP) + 0.5 * Math.sin(z * 2 * TAU / STRIP + 1.3);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 地面高度：岸邊往水裡斜下去，對岸再上來
const groundY = (x, z) => -0.6 * ss(shore(z) - 1.8, shore(z) + 0.8, x) + 0.8 * ss(FAR - 4, FAR, x);
const SHORE_GLSL = `float shoreX(float z){ return 6.6 + .9 * sin(z * ${(TAU / STRIP).toFixed(6)}) + .5 * sin(z * ${(2 * TAU / STRIP).toFixed(6)} + 1.3); }`;
const SUN_EL = num('sunEl', 40) * Math.PI / 180;
const SUN_AZ = num('sunAz', 8) * Math.PI / 180;   // 0＝正前方
const L = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();

// ── 季節 ──
// 每季自己的光：sunK 日光倍率、sunT 日光色偏（sunTm 混多少）、skyT 天色偏（skyTm）、skyK 天光倍率、
//              ambK 陰影補光、hazeK 霧、shaftK 光束、snowG 地上／枝上積雪
const SEASONS = {
  //           葉量   秋色  葉色（夏綠）                 逆光色              灰塵→雪
  spring: { leaf: 0.85, aut: 0.0, col: [0.22, 0.64, 0.13], trans: [0.42, 0.86, 0.28], snow: 0, snowG: 0,
            sunK: 0.95, sunT: [1, 1, 0.95], sunTm: 0.3, skyT: [0.42, 0.72, 0.95], skyTm: 0.7, skyK: 0.88, ambK: 1.05, hazeK: 0.7, shaftK: 0.32 },
  summer: { leaf: 1.0, aut: 0.0, col: [0.11, 0.28, 0.08], trans: [0.28, 0.58, 0.1], snow: 0, snowG: 0,
            sunK: 1.6, sunT: [1, 0.88, 0.66], sunTm: 0.4, skyT: [0.48, 0.66, 0.95], skyTm: 0.75, skyK: 0.95, ambK: 0.9, hazeK: 0.5, shaftK: 0.5 },
  autumn: { leaf: 0.9, aut: 1.0, col: [0.13, 0.36, 0.14], trans: [0.5, 0.82, 0.22], snow: 0, snowG: 0,
            sunK: 1.05, sunT: [1, 0.9, 0.78], sunTm: 0.4, skyT: [0.6, 0.74, 0.95], skyTm: 0.8, skyK: 1.0, ambK: 1.45, hazeK: 0.6, shaftK: 0.3 },
  winter: { leaf: 0.0, aut: 1.0, col: [0.13, 0.36, 0.14], trans: [0.5, 0.82, 0.22], snow: 1, snowG: 1,
            sunK: 0.28, sunT: [0.85, 0.9, 1], sunTm: 0.5, skyT: [0.62, 0.74, 0.9], skyTm: 0.75, skyK: 1.0, ambK: 1.2, hazeK: 0.7, shaftK: 0.15 },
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
  idle:      { speed: 0.45, sun: 9,   sunC: '#fff1dc', haze: 0.014, patch: 0.5, wind: 0.35, dust: 1.0, amb: 1.0, skyC: '#b4cfcc' },
  thinking:  { speed: 0.28, sun: 6,   sunC: '#ffeedd', haze: 0.024, patch: 0.7, wind: 0.2,  dust: 0.7, amb: 1.05, skyC: '#d2d8d4' },
  working:   { speed: 0.7, sun: 11,  sunC: '#fff4e2', haze: 0.015, patch: 0.45, wind: 1.0, dust: 1.6, amb: 1.0, skyC: '#cddbd8' },
  finishing: { speed: 0.4, sun: 10,  sunC: '#ffe6c4', haze: 0.016, patch: 0.5, wind: 0.4,  dust: 1.2, amb: 0.9, skyC: '#c9d6de' },
  waiting:   { speed: 0.12, sun: 9,   sunC: '#fff1dc', haze: 0.014, patch: 0.5, wind: 0.0,  dust: 1.0, amb: 1.0, skyC: '#b4cfcc' },
  absent:    { speed: 0.22, sun: 2.2, sunC: '#9fb4e0', haze: 0.018, patch: 0.5, wind: 0.2,  dust: 0.5, amb: 0.35, skyC: '#3a4660' },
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
    // 16 點固定圓盤取樣（不每像素亂轉：亂轉會在樹幹上變成胡椒雜點）；太陽有大小，樹冠下的光斑邊緣要糊
    float v = 0.; float r = 7. / 4096.;
    for (int i = 0; i < 16; i++) { float fi = float(i); float a = fi * 2.39996; float rr = r * sqrt((fi + .5) / 16.);
      v += step(q.z - bias, texture2D(uSunMap, q.xy + vec2(cos(a), sin(a)) * rr).r); }
    return v / 16.;
  }
  float sunVis1(vec3 wp){
    vec4 s = uSunMat * vec4(wp, 1.); vec3 q = s.xyz / s.w * .5 + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return .55;
    return step(q.z - .0004, texture2D(uSunMap, q.xy).r);
  }`;

// ── 材質 ──
const leafTex = leafTexture(512), barkTex = barkTexture(), twigTex = twigTexture(512);

const barkMat = new THREE.ShaderMaterial({
  uniforms: { ...U, tBark: { value: barkTex } },
  vertexShader: /* glsl */`
    attribute float aSway, aTree; uniform float uTime, uWind;
    varying vec3 vW, vN; varying vec2 vUv; varying float vH;
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.);
      float sw = aSway * aSway * uWind;
      w.x += sw * (sin(uTime * .6 + aTree * 7.) * .35 + sin(uTime * 1.7 + aTree * 3.) * .08);
      w.z += sw * sin(uTime * .47 + aTree * 5.) * .25;
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vH = position.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tBark; uniform vec3 uL, uSunC, uAmb, uSkyC, cameraPos; uniform float uSnowG; ${SUN_GLSL}
    varying vec3 vW, vN; varying vec2 vUv; varying float vH;
    void main(){
      vec4 t = texture2D(tBark, vUv);
      // 外皮紅褐→風化灰褐（隨纖維帶亮度），剝落處紅橘內皮
      // 大塊灰紅斑：低頻雜訊（每棵樹不同），風化灰褐 ↔ 紅褐
      vec2 q = vUv * vec2(.9, .45) + vec2(vW.x * .37, vW.z * .29);
      vec2 qi = floor(q), qf = fract(q); qf = qf * qf * (3. - 2. * qf);
      float h00 = fract(sin(dot(qi, vec2(12.9, 78.2))) * 43758.5), h10 = fract(sin(dot(qi + vec2(1, 0), vec2(12.9, 78.2))) * 43758.5);
      float h01 = fract(sin(dot(qi + vec2(0, 1), vec2(12.9, 78.2))) * 43758.5), h11 = fract(sin(dot(qi + vec2(1, 1), vec2(12.9, 78.2))) * 43758.5);
      float wx = mix(mix(h00, h10, qf.x), mix(h01, h11, qf.x), qf.y);
      vec3 outer = mix(vec3(.4, .18, .11), vec3(.34, .25, .21), smoothstep(.3, .9, wx) * .22 + smoothstep(.7, .95, t.r) * .15);
      vec3 alb = mix(outer, vec3(.5, .2, .1), t.b * .5) * (.18 + 1.15 * t.r * t.r * 1.3);   // 溝更深、皮更亮
      // 凹凸：沿圓周方向的明暗梯度當法線擾動（纖維帶的側面受光）
      float b0 = texture2D(tBark, vUv, 2.).r, tr2 = texture2D(tBark, vUv + vec2(.015, 0.), 2.).r;   // 凹凸只用模糊層，近看才不會鋸齒閃
      vec3 tg = normalize(cross(vec3(0., 1., 0.), normalize(vN)) + 1e-4);
      alb = mix(alb, vec3(.24, .28, .12), t.g * smoothstep(2.2, 0., vH) * .8);   // 樹腳苔
      alb *= mix(.45, 1., smoothstep(${WATER_Y.toFixed(2)}, 1.4, vW.y));          // 近水濕暗
      vec3 n = normalize(normalize(vN) - tg * (tr2 - b0) * 4.);
      alb = mix(alb, vec3(dot(alb, vec3(.4, .4, .2))) * vec3(1., .92, .86), uSnowG * .45);   // 冬天樹皮乾、偏灰褐
      // 冬：枝幹朝上那面積雪
      alb = mix(alb, vec3(.8, .83, .88), uSnowG * .75 * smoothstep(.6, .92, n.y + (t.r - .5) * .25) * smoothstep(2., 6., vH));   // 只有粗枝朝上那面積雪
      float nl = max(dot(n, uL), 0.);
      float vis = nl > 0. ? sunVis(vW, .0006) : 0.;
      float sky = .45 + .55 * (n.y * .5 + .5);
      // 地面／對面樹幹的暖色反彈（落羽松林下是紅褐針葉土），背光面才不會死藍
      float bounce = .5 + .5 * max(0., -n.y) + .3 * (1. - abs(n.y));
      vec3 ambW = mix(uAmb, vec3(length(uAmb)) * vec3(.62, .55, .5), .25);   // 樹幹背光面別被天光染成深藍
      // 面向太陽那側天光多一點、背側少一點 → 看得出受光面；逆光時邊緣一圈暖亮（纖維透光）
      vec2 nh = normalize(n.xz + 1e-4), lh = normalize(uL.xz);
      float side = .42 + .58 * max(dot(nh, lh), -.2);
      vec3 V = normalize(cameraPos - vW);
      float rim = smoothstep(.72, .97, 1. - abs(dot(normalize(vN), V))) * pow(max(dot(-V, uL), 0.), 2.);   // 剪影邊一條亮線（纖維透光）
      // 逆光：朝鏡頭那面沒有直射，靠林中散射光撐住（跟日光強度成比例；天光 uAmb 只有日光的幾十分之一，單靠它樹幹會變黑剪影）
      vec3 fill = (ambW * sky * .55 + vec3(.55, .36, .22) * length(uAmb) * bounce * .3) * side + mix(uSkyC, vec3(.62, .5, .4), .5) * length(uSunC) * .05 * (.6 + .4 * bounce);
      vec3 c = alb * (uSunC * nl * vis + fill)
             + alb * vec3(1., .7, .45) * uSunC * rim * sunVis1(vW + normalize(vN) * .3) * .9;   // 只在剪影邊、有日照時
      gl_FragColor = vec4(c, 1.);
    }`,
});

const leafMat = new THREE.ShaderMaterial({
  uniforms: { ...U, tLeaf: { value: leafTex }, tTwig: { value: twigTex } },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`
    attribute vec3 aHub; attribute vec4 aRnd; attribute float aTree;
    uniform float uTime, uWind, uLeaf; uniform vec3 cameraPos;
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vR; varying float vKeep, vTwig, vTree;
    // 留不留：外側、樹冠頂先落（冬天落光）
    void main(){
      float order = aRnd.x * .45 + (1. - aRnd.y) * .45 + fract(aTree * 3.17) * .1;
      vKeep = step(1. - uLeaf, order); vTree = aTree;
      vTwig = (1. - vKeep) * step(aRnd.x, .8);                       // 落了葉：一半的卡改畫光禿細枝
      vec3 p = position;
      // 風：卡片繞卡心翻一點
      float ph = aRnd.x * 6.283 + aTree;
      float a = uWind * (.18 * sin(uTime * (1.3 + aRnd.x * 1.4) + ph) + .1 * sin(uTime * 3.7 + ph * 2.));
      vec3 d = p - aHub; float ca = cos(a), sa = sin(a);
      d = vec3(d.x * ca - d.y * sa, d.x * sa + d.y * ca, d.z);
      // 離鏡頭 5 m 內的葉卡縮掉：近處只留枝，否則一張張大羽葉擋在鏡頭前像蕨葉
      float near = smoothstep(2.5, 5.5, distance((modelMatrix * vec4(aHub, 1.)).xyz, cameraPos));
      p = aHub + d * max(vKeep, vTwig) * near;                          // 其餘落葉：縮成點
      vec4 w = modelMatrix * vec4(p, 1.);
      float sw = max(0., aRnd.z - .3) * max(0., aRnd.z - .3) * uWind;
      w.x += sw * (sin(uTime * .6 + aTree * 7.) * .35 + sin(uTime * 1.7 + aTree * 3.) * .08) * 1.3;
      w.z += sw * sin(uTime * .47 + aTree * 5.) * .3;
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vR = aRnd;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tLeaf, tTwig; uniform vec3 uL, uSunC, uAmb, uLeafCol, uTransCol, cameraPos; uniform float uAut, uLeaf;
    ${SUN_GLSL}
    varying vec3 vW, vN; varying vec2 vUv; varying vec4 vR; varying float vKeep, vTwig, vTree;
    void main(){
      if (vKeep < .5) {
        if (vTwig < .5 || texture2D(tTwig, vUv).a < .4) discard;
        gl_FragColor = vec4(vec3(.22, .13, .09) * (uAmb * .9 + uSunC * sunVis1(vW) * .14), 1.); return;
      }
      vec4 t = texture2D(tLeaf, vUv);
      if (t.a < .5) discard;
      float leafId = floor(t.g * 255. / 30.);
      float r = fract(vR.x * 13.7 + leafId * .37);
      // 秋：每棵樹轉色進度不同，外側、頂端先轉
      float turn = clamp(uAut * 1.6 - (fract(vTree * 5.31) * .7 + (1. - vR.y) * .5 + r * .25) + .35, 0., 1.);
      vec3 green = uLeafCol * (.8 + .4 * r);
      // 落羽松秋冬：橘 → 磚紅 → 紅褐
      vec3 yellow = mix(vec3(.46, .12, .045), vec3(.3, .08, .04), smoothstep(.35, 1.1, r + vR.y * .35));
      vec3 alb = mix(green, yellow, turn);
      alb *= .7 + .5 * t.r / .7;
      vec3 V = normalize(cameraPos - vW);
      vec3 n = normalize(vN); if (dot(n, V) < 0.) n = -n;              // 朝向看的人那一面
      float vis = sunVis(vW, .0009);
      float front = max(dot(n, uL), 0.);
      float back = max(-dot(n, uL), 0.);                               // 光從背面打過來 → 透光
      float fwd = pow(max(dot(-V, uL), 0.), 3.);
      vec3 trans = mix(uTransCol, alb * 1.4 + vec3(.1, .0, 0.), turn);
      vec3 c = alb * uSunC * front * vis * .9
             + trans * uSunC * back * vis * (.22 + .4 * fwd) * (.6 + .5 * t.r)
             + alb * uAmb * (.3 + .45 * vR.y);
      gl_FragColor = vec4(c, 1.);
    }`,
});
const camPosU = new THREE.Vector3();          // 畫倒影時換成鏡像相機位置
leafMat.uniforms.cameraPos = { value: camPosU };
barkMat.uniforms.cameraPos = { value: camPosU };

// 太陽深度圖用：只做鏤空
const depthBark = new THREE.ShaderMaterial({
  vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
});
const depthLeaf = new THREE.ShaderMaterial({
  uniforms: { tLeaf: { value: leafTex }, tTwig: { value: twigTex }, uLeaf: U.uLeaf },
  side: THREE.DoubleSide,
  vertexShader: /* glsl */`attribute vec4 aRnd; attribute vec3 aHub; attribute float aTree; uniform float uLeaf; varying vec2 vUv; varying float vKeep, vTwig;
    void main(){
      float order = aRnd.x * .45 + (1. - aRnd.y) * .45 + fract(aTree * 3.17) * .1;
      vKeep = step(1. - uLeaf, order);
      vTwig = (1. - vKeep) * step(aRnd.x, .8);
      vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(aHub + (position - aHub) * max(vKeep, vTwig), 1.); }`,
  fragmentShader: 'uniform sampler2D tLeaf, tTwig; varying vec2 vUv; varying float vKeep, vTwig; void main(){ if (vKeep > .5 ? texture2D(tLeaf, vUv).a < .5 : (vTwig < .5 || texture2D(tTwig, vUv).a < .4)) discard; gl_FragColor = vec4(1.); }',
});

// ── 長樹（原型）──
const t0 = performance.now();
const PROTO = {
  tall: [1, 2, 3, 4, 5, 6].map((s) => growTree('tall', s)),
  middle: [1, 2, 3, 4].map((s) => growTree('middle', s)),
  sapling: [1, 2, 3, 4].map((s) => growTree('sapling', s)),
};
const KNEES = [1, 2, 3, 4].map((s) => growKnees(s, 8 + s));
const growMs = performance.now() - t0;

// ── 一段的配置（z 方向首尾相接）──
// 左：小路兩旁、再往左一排（整齊行道樹，間距 4.5 m）＋左邊林子；右：一排行道樹 → 草地 → 岸 → 水裡的樹（帶膝根）→ 對岸林
function layout() {
  // 排法週期 SPAN＝兩段（36 m）：同一份排法每 18 m 複製一次會在縱深上一段段重複，看起來像種成格子
  const R = rng(num('seed', 6));
  const pts = [];
  const dz = (a, b) => { let d = Math.abs(a - b) % SPAN; return Math.min(d, SPAN - d); };
  const far = (x, z, r) => pts.every((p) => Math.hypot(p.x - x, dz(p.z, z)) > r);
  const add = (kind, x, z, o = {}) => pts.push({ kind, x, z: ((z % SPAN) + SPAN) % SPAN, ...o });
  const scatter = (n, test, gen, r, kindP, o) => {
    for (let i = 0, got = 0; i < 4000 && got < n; i++) {
      const [x, z] = gen(); if (!far(x, z, r)) continue;
      add(R() < kindP ? 'tall' : 'middle', x, z, o); got++;
      if (R() < 0.22) {                                            // 偶爾兩棵成叢
        const a = R() * 6.28, d = 1.1 + R() * 0.6, x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d;
        if (test(x2)) { add(R() < kindP ? 'tall' : 'middle', x2, z2, o); got++; }
      }
    }
  };
  // 小路兩旁：不分排，帶狀散布（小路 |x| < ROW - 0.3 保持淨空）
  scatter(16, (x) => x < -ROW + 0.3 && x > -ROW - 7, () => [-ROW + 0.2 - R() * 6.8, R() * SPAN], 2.4, 0.75);
  scatter(8, (x) => x > ROW - 0.3 && x < ROW + 2.6, () => [ROW - 0.2 + R() * 2.6, R() * SPAN], 2.4, 0.85);
  // 左邊林子
  scatter(36, () => false, () => [-9.5 - R() * (HALFW - 9.5), R() * SPAN], 4.2, 0.6);
  // 水裡和岸邊的樹（帶膝根）
  scatter(18, () => false, () => { const z = R() * SPAN; return [shore(z) - 0.8 + R() * 22, z]; }, 5.2, 0.6, { knee: true });
  // 對岸
  scatter(28, () => false, () => [FAR + 1 + R() * 18, R() * SPAN], 4.0, 0.5);
  // 小樹：左邊林下
  for (let i = 0; i < 3000 && pts.filter((p) => p.kind === 'sapling').length < 28; i++) {
    const x = -ROW - 1.5 - R() * 18, z = R() * SPAN;
    if (!far(x, z, 2.2)) continue;
    add('sapling', x, z);
  }
  pts.forEach((p, i) => { p.proto = (R() * PROTO[p.kind].length) | 0; p.rot = R() * 6.28; p.s = 0.8 + R() * 0.35; p.seed = R(); p.i = i; p.kp = (R() * KNEES.length) | 0; });
  return pts;
}
const LAYOUT = layout();

// 合併：每段、左右各一個網格（樹皮一個、葉一個），每棵樹的種子烤進 aTree → 一段只要 4 次繪製
function merge(items) {
  let nv = 0, ni = 0; for (const it of items) { nv += it.geo.attributes.position.count; ni += it.geo.index.count; }
  const names = Object.keys(items[0].geo.attributes);
  const out = {}; for (const n of names) out[n] = new Float32Array(nv * items[0].geo.attributes[n].itemSize);
  const tree = new Float32Array(nv), idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  for (const { geo, mat, seed } of items) {
    nm.getNormalMatrix(mat);
    const cnt = geo.attributes.position.count;
    for (const n of names) {
      const a = geo.attributes[n], sz = a.itemSize, o = out[n];
      for (let k = 0; k < cnt; k++) {
        if (n === 'position' || n === 'aHub') { v.fromBufferAttribute(a, k).applyMatrix4(mat); o.set([v.x, v.y, v.z], (vo + k) * 3); }
        else if (n === 'normal') { v.fromBufferAttribute(a, k).applyMatrix3(nm).normalize(); o.set([v.x, v.y, v.z], (vo + k) * 3); }
        else for (let c = 0; c < sz; c++) o[(vo + k) * sz + c] = a.array[k * sz + c];
      }
    }
    tree.fill(seed, vo, vo + cnt);
    const src = geo.index.array; for (let k = 0; k < src.length; k++) idx[io + k] = src[k] + vo;
    vo += cnt; io += src.length;
  }
  const g = new THREE.BufferGeometry();
  for (const n of names) g.setAttribute(n, new THREE.BufferAttribute(out[n], items[0].geo.attributes[n].itemSize));
  g.setAttribute('aTree', new THREE.BufferAttribute(tree, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return g;
}
const forest = new THREE.Group(); scene.add(forest);
const barkMeshes = [], leafMeshes = [], leftSide = [];
let triTotal = 0;
for (const k of STRIPS) for (const left of [true, false]) {
  const bark = [], leaves = [];
  for (const p of LAYOUT) {
    if ((p.x < 1.5) !== left) continue;
    if (Math.floor(p.z / STRIP) !== (((k % 2) + 2) % 2)) continue;   // 這段用排法的哪一半
    if (p.kind === 'sapling' && k > 3) continue;                  // 遠處小樹看不到
    const pr = PROTO[p.kind][p.proto];
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(p.x, groundY(p.x, p.z), -(k - (((k % 2) + 2) % 2)) * STRIP - p.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(p.s, p.s, p.s));
    bark.push({ geo: pr.bark, mat, seed: p.seed }); leaves.push({ geo: pr.leaves, mat, seed: p.seed });
    if (p.knee) bark.push({ geo: KNEES[p.kp], mat, seed: p.seed });
    triTotal += pr.tris;
  }
  if (!bark.length) continue;
  for (const [items, m0, dm, arr] of [[bark, barkMat, depthBark, barkMeshes], [leaves, leafMat, depthLeaf, leafMeshes]]) {
    const m = new THREE.Mesh(merge(items), m0);
    m.userData.depthMat = dm; m.matrixAutoUpdate = false;
    forest.add(m); arr.push(m); if (left) leftSide.push(m);
  }
}

// ── 地面：落羽松針葉＋卵石小路＋岸邊草，往水裡斜下去 ──
const groundMat = new THREE.ShaderMaterial({
  uniforms: { ...U },
  vertexShader: /* glsl */`varying vec3 vW; ${SHORE_GLSL}
    void main(){ vec4 w = modelMatrix * vec4(position, 1.);
      float sx = shoreX(w.z);
      w.y = -.6 * smoothstep(sx - 1.8, sx + .8, w.x) + .8 * smoothstep(${(FAR - 4).toFixed(1)}, ${FAR.toFixed(1)}, w.x);
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`uniform vec3 uL, uSunC, uAmb; uniform float uSnowG, uAut; ${SUN_GLSL} ${SHORE_GLSL} varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      vec2 p = vW.xz; float n = vn(p * 3.) * .5 + vn(p * .7) * .5, fine = h(floor(p * 14.));
      float lane = 1. - smoothstep(${(LANE * 0.5).toFixed(2)}, ${LANE.toFixed(2)}, abs(vW.x + .3 + .25 * sin(vW.z * .35)));
      float sx = shoreX(vW.z);
      // 針葉土（紅褐）、踩實的小路（灰褐）、岸邊草（綠）
      vec3 needle = mix(vec3(.30, .14, .07), vec3(.42, .2, .08), fine) * (.7 + .5 * n);
      vec3 path = vec3(.36, .3, .24) * (.75 + .4 * n);
      float grass = smoothstep(${(ROW + 0.8).toFixed(1)}, ${(ROW + 2.2).toFixed(1)}, vW.x) * (1. - smoothstep(sx - 1.2, sx - .3, vW.x)) + smoothstep(-.3, .6, n - .6) * .5 * step(vW.x, -1.);
      vec3 alb = mix(needle, path, lane);
      alb = mix(alb, mix(vec3(.09, .14, .04), vec3(.2, .21, .07), n) * (.7 + .5 * fine), clamp(grass, 0., 1.) * (1. - lane));
      alb = mix(alb, mix(vec3(.5, .22, .07), vec3(.36, .12, .05), fine), uAut * .5 * (1. - lane) * (1. - clamp(grass, 0., 1.)));  // 秋冬落葉
      // 卵石：大小不一的圓石，小路邊和樹下多
      vec2 g = p * 1.3, gi = floor(g), gf = fract(g); float stone = 0., sh = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)), id = gi + o;
        vec2 c = o + vec2(h(id), h(id + 9.1)) * .7 + .15 - gf;
        float r = .16 + .2 * h(id + 3.7), d = length(c * vec2(1., 1.25));
        float dens = .22 + .25 * (1. - lane) * step(abs(vW.x), ${(ROW + 1.5).toFixed(1)});
        if (h(id + 7.3) < dens && d < r) { stone = 1.; sh = 1. - d / r; }
      }
      alb = mix(alb, vec3(.5, .48, .44) * (.6 + .5 * sh) * (.85 + .3 * h(gi)), stone * (1. - smoothstep(sx - 1., sx, vW.x)));
      // 近水：濕、暗
      float wet = smoothstep(sx - 1.6, sx - .2, vW.x);
      alb *= 1. - .45 * wet;
      // 冬：地上積雪，小路被踩過露出一點泥
      float sn = uSnowG * clamp(1. - lane * .45 + (n - .5) * .5, 0., 1.) * (1. - wet);
      alb = mix(alb, vec3(.78, .81, .86) * (.92 + .1 * n), sn);
      vec3 c = alb * (uSunC * uL.y * sunVis(vW, .0006) + uAmb * .6); gl_FragColor = vec4(c, 1.); }`,
});
const GW = HALFW + 20 + FAR + 25, GL = STRIPS.length * STRIP + 80;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(GW, GL, Math.round(GW / 0.6), Math.round(GL / 2)).rotateX(-Math.PI / 2), groundMat);
ground.position.set(-HALFW - 20 + GW / 2, 0, -STRIPS.length * STRIP / 2 + STRIP); ground.userData.depthMat = depthBark;
ground.matrixAutoUpdate = false; ground.updateMatrix(); ground.frustumCulled = false;
scene.add(ground);

// ── 水面：平面倒影（鏡像相機畫一張半解析度）＋漣漪＋太陽閃光；秋冬岸邊漂著紅褐落葉 ──
const reflRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true });
const reflCam = new THREE.PerspectiveCamera();
const texMat = new THREE.Matrix4();
const waterMat = new THREE.ShaderMaterial({
  uniforms: { ...U, tRefl: { value: reflRT.texture }, uTexMat: { value: texMat }, uCam: { value: new THREE.Vector3() } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */`uniform sampler2D tRefl; uniform mat4 uTexMat; uniform vec3 uCam, uL, uSunC, uAmb, uSkyC; uniform float uTime, uWind, uAut, uLeaf;
    ${SUN_GLSL} ${SHORE_GLSL} varying vec3 vW;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      vec2 p = vW.xz; float t = uTime;
      float amp = .25 + uWind * .9;
      vec2 nrm = vec2(sin(p.x * 1.7 + t * .9) + sin(p.x * 3.1 - p.y * 2.3 + t * 1.6) * .5 + (vn(p * 2. + t * .3) - .5) * 1.5,
                      sin(p.y * 1.3 - t * .7) + sin(p.y * 2.9 + p.x * 1.9 - t * 1.3) * .5 + (vn(p * 2. - t * .25 + 4.) - .5) * 1.5) * .02 * amp;
      vec3 n = normalize(vec3(nrm.x, 1., nrm.y));
      vec3 V = normalize(uCam - vW);
      float fres = .04 + .96 * pow(1. - max(dot(n, V), 0.), 5.);
      vec4 rc = uTexMat * vec4(vW, 1.);
      vec2 ruv = rc.xy / rc.w + nrm * .07;
      vec2 px = vec2(.0016, .0028);
      vec3 refl = (texture2D(tRefl, ruv).rgb * 2. + texture2D(tRefl, ruv + px).rgb + texture2D(tRefl, ruv - px).rgb
                 + texture2D(tRefl, ruv + vec2(px.x, -px.y)).rgb + texture2D(tRefl, ruv + vec2(-px.x, px.y)).rgb) / 6.;
      vec3 deep = vec3(.03, .07, .06) * (uAmb * 2.2 + uSunC * .04);
      vec3 c = mix(deep, refl, clamp(.45 + fres, 0., 1.));
      float vis = sunVis1(vW);
      c += uSunC * pow(max(dot(reflect(-V, n), uL), 0.), 300.) * 3. * vis;
      // 落葉浮在岸邊：秋天開始、冬天最多
      float sx = shoreX(vW.z);
      float mat = smoothstep(.55, .75, vn(p * .45) * .6 + vn(p * 2.3) * .4) * smoothstep(sx + 7., sx, vW.x) * uAut * (1.2 - uLeaf);
      vec3 leafC = mix(vec3(.45, .17, .06), vec3(.3, .1, .04), h(floor(p * 9.))) * (uSunC * .12 * (.4 + .6 * vis) + uAmb * .6);
      c = mix(c, leafC, clamp(mat, 0., .9));
      gl_FragColor = vec4(c, 1.); }`,
});
const water = new THREE.Mesh(new THREE.PlaneGeometry(FAR + 4, GL).rotateX(-Math.PI / 2), waterMat);
water.position.set((FAR + 4) / 2 + 1.5, WATER_Y, ground.position.z); water.matrixAutoUpdate = false; water.updateMatrix(); water.frustumCulled = false;
scene.add(water);

// ── 天空（含太陽盤）──
const skyMat = new THREE.ShaderMaterial({
  uniforms: { uL: U.uL, uSunC: U.uSunC, uSkyC: U.uSkyC },
  side: THREE.BackSide, depthWrite: false,
  vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
  fragmentShader: /* glsl */`uniform vec3 uL, uSunC, uSkyC; varying vec3 vD;
    void main(){ vec3 d = normalize(vD); float mu = dot(d, uL);
      // 地平線淡、天頂深藍（uSkyC 當地平線色，天頂往藍偏）；太陽附近才淡白
      float up = clamp(d.y, 0., 1.);
      float lum = dot(uSkyC, vec3(.3, .55, .15));
      vec3 hor = max(mix(vec3(lum), uSkyC, 2.2), 0.) * 1.05;               // 加飽和：晴天藍
      vec3 zen = lum * vec3(.1, .55, 1.3);
      vec3 c = mix(hor, zen, pow(up, .5));
      c = mix(uSkyC * vec3(.78, .9, .86), c, smoothstep(.0, .3, up));   // 地平線一帶：遠林的藍綠霧，不是平的藍布
      c *= ${num('skyk', 1.6).toFixed(3)};
      c += uSunC * (pow(max(mu, 0.), 24.) * .08 + pow(max(mu, 0.), 200.) * .5);
      c += uSunC * (smoothstep(.9994, .9997, mu) * 8. + pow(max(mu, 0.), 2000.) * .6);   // 一顆太陽＋一圈柔光，不要碎成一團白點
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
  for (const x of [-HALFW - 6, FAR + 22]) for (const y of [-1, 30]) for (const z of [zMin, zMax]) b.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(inv));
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
      vec3 dust = uSunC * lit * (.008 + .22 * fwd) * tw;
      vec3 snow = (uAmb * .5 + uSunC * lit * (.05 + .2 * fwd)) * .4;
      vC = mix(dust, snow, uSnow) * edge * on; vA = 1.;
      vec4 mv = viewMatrix * vec4(w, 1.);
      // 近鏡頭的不畫（否則糊成大光圈，像第二顆太陽／鏡頭水滴）；點大小有上限
      vC *= smoothstep(1.2, 3.5, -mv.z);
      gl_PointSize = min(mix(1. + aR, 1.6 + aR * 1.6, uSnow) * uPx * 6. / max(1., -mv.z) * 3., mix(3., 5., uSnow) * uPx);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float a = smoothstep(.5, .3, length(d)); gl_FragColor = vec4(vC * a, 1.); }',
});
moteMat.uniforms.cameraPos = { value: camPosU };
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
      float dist = zb >= 1. ? mix(110., 18., smoothstep(.0, .45, rd.y)) : min(length(vp - uCamPos), 110.);   // 天空：平視方向霧濃（遠林融進藍霧），抬頭才是乾淨藍天   // 天空少蓋一點霧，藍才透得出來
      float mu = dot(rd, uL);
      float ph = mix(hg(mu, .45), 1. / (4. * 3.14159), .35) * 4. * 3.14159;   // 歸一成平均 1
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
        vec3 s = (uSunC * lit * ph * .05 * uShaft + uSkyC * .35) * d;   // 空氣帶天藍，不是黃白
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

const SHAFT = num('shaft', 1.7);

// ── 後製 ──
const POST_ON = Q.get('post') !== '0';
const post = createPost(renderer, { tone: 'aces', exposure: num('exposure', 0.5), bloom: 0.24, threshold: 1.6, warm: num('warm', 0.05), cool: 0.2, lens: num('lens', 0.6), vignette: 0.18, grain: 0.012, sat: num('sat', 1.2), contrast: 1.08 });

// ── 尺寸 ──
let W = 1, H = 1;
function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = Math.max(2, Math.round(innerWidth * dpr * RES)); H = Math.max(2, Math.round(innerHeight * dpr * RES));
  renderer.setSize(W, H, false);
  renderer.domElement.style.width = '100vw'; renderer.domElement.style.height = '100vh';
  camera.aspect = W / H; camera.updateProjectionMatrix();
  sceneRT.setSize(W, H); post.setSize(W, H); reflRT.setSize(W >> 1, H >> 1);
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
      cur[key] += (v - cur[key]) * (key === 'speed' ? 1 - Math.exp(-dt / 7) : k);   // 腳步慢慢加減速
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

  // 鏡頭：沿小路往前走，微微抬頭看太陽，每 36 m（SPAN）跳回（畫面一樣）
  const z = -(walk % SPAN);
  const bob = Math.sin(walk * Math.PI * 0.8) * 0.01 * Math.min(1, cur.speed * 1.5);   // 很輕的步伐起伏
  camera.position.set(-0.4 + Math.sin(clk * 0.07) * 0.25, 1.65 + bob, z);
  // 四季都仰 27°、偏右 10°：看樹幹和樹冠，不拍地面（用戶定 2026-12-05）
  const pitch = num('pitch', 27) * Math.PI / 180 + Math.sin(clk * 0.11) * 0.012;
  const yaw = -num('yaw', 10) * Math.PI / 180 + Math.sin(clk * 0.05) * 0.03;
  camera.rotation.set(pitch, yaw, Math.sin(clk * 0.08) * 0.006, 'YXZ');
  camera.updateMatrixWorld();
  sky.position.copy(camera.position); camPosU.copy(camera.position);

  moteMat.uniforms.uOrigin.value.set(camera.position.x - BOX.x / 2, 0, camera.position.z - BOX.z * 0.85);
  moteMat.uniforms.uSnow.value = seas.snow; moteMat.uniforms.uDust.value = cur.dust;
  fogMat.uniforms.uHaze.value = cur.haze * seas.hazeK;
  fogMat.uniforms.uShaft.value = SHAFT * seas.shaftK; fogMat.uniforms.uPatch.value = cur.patch;

  draw();
}

function draw() {
  if (sunDirty) { drawSunMap(); sunDirty = false; }
  renderReflection();
  waterMat.uniforms.uCam.value.copy(camera.position);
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

// ── 倒影：照 three.js Reflector 的做法，鏡像相機＋斜近平面裁掉水面以下 ──
const reflPlane = new THREE.Plane(), clipPlane = new THREE.Vector4(), qv = new THREE.Vector4();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
function renderReflection() {
  const c = camera.position, Wy = WATER_Y;
  reflCam.position.set(c.x, 2 * Wy - c.y, c.z);
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  fwd.y = -fwd.y; upv.y = -upv.y;
  reflCam.up.copy(upv); reflCam.lookAt(reflCam.position.clone().add(fwd));
  reflCam.far = camera.far; reflCam.updateMatrixWorld();
  reflCam.projectionMatrix.copy(camera.projectionMatrix);
  texMat.copy(BIAS).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
  // 斜近平面
  reflPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, Wy, 0)).applyMatrix4(reflCam.matrixWorldInverse);
  clipPlane.set(reflPlane.normal.x, reflPlane.normal.y, reflPlane.normal.z, reflPlane.constant);
  const e = reflCam.projectionMatrix.elements;
  qv.set((Math.sign(clipPlane.x) + e[8]) / e[0], (Math.sign(clipPlane.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clipPlane.multiplyScalar(2 / clipPlane.dot(qv));
  e[2] = clipPlane.x; e[6] = clipPlane.y; e[10] = clipPlane.z + 1 - 0.003; e[14] = clipPlane.w;
  // 只畫看得到的：小路右邊的樹、天空
  ground.visible = water.visible = motes.visible = false; for (const m of leftSide) m.visible = false;
  camPosU.copy(reflCam.position); sky.position.copy(reflCam.position);
  renderer.setRenderTarget(reflRT); renderer.setClearColor(0x000000, 1); renderer.clear();
  renderer.render(scene, reflCam);
  ground.visible = water.visible = motes.visible = true; for (const m of leftSide) m.visible = true;
  camPosU.copy(camera.position); sky.position.copy(camera.position);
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
  setRes: (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); sceneRT.setSize(w, h); post.setSize(w, h); reflRT.setSize(w >> 1, h >> 1); W = w; H = h; },
  // 量 GPU：每格畫完讀一個像素強迫同步；parts 可關掉 fog／post／leaves 看各自成本
  bench: (n = 30) => { const gl = renderer.getContext(), px = new Uint8Array(4); step(performance.now(), 1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t = performance.now(); for (let i = 0; i < n; i++) { step(performance.now(), 1 / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return +((performance.now() - t) / n).toFixed(2); },
  leafMeshes, barkMeshes,
  // 立刻跳到目標值（截圖用）
  settle: () => { for (let i = 0; i < 120; i++) step(performance.now(), 0.5); },
  advance: (sec) => { for (let i = 0; i < sec * 30; i++) step(performance.now(), 1 / 30); },
  stats: { growMs, triTotal, meshes: barkMeshes.length * 2, proto: Object.fromEntries(Object.entries(PROTO).map(([k, a]) => [k, a.map((p) => p.cards)])) },
  shot: async (name = 'shot.png', w = 1920, h = 1080) => {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); sceneRT.setSize(w, h); post.setSize(w, h); reflRT.setSize(w >> 1, h >> 1);
    step(performance.now(), 0);
    const blob = await new Promise((r) => renderer.domElement.toBlob(r, name.endsWith('.jpg') ? 'image/jpeg' : 'image/png', 0.9));
    const st = await (await fetch('/_save/' + name, { method: 'PUT', body: blob })).status;
    resize(); return st;
  },
};
