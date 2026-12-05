// 滑板下坡 — 場景組裝與渲染迴圈。骨架沿用「無限騎行」（endless-ride）與「破浪」（wave-ride），三招食譜在 docs/素材庫/mengto_ride_skills（MIT）：
//   1 endless-riding-parallax   → 這裡的 distance（路、護欄、電線桿、樹、海水位移）／landscape 閉環
//   2 ride-particles-and-clouds → particles.js、sky.js 的 makeCloudPass
//   3 scroll-fisheye-dolly-zoom → lens.js（w 由狀態給，不接滾輪）
// 海面是 lib/sea3d.js（用戶認可的範本，跟破浪同一份，只多一個水色掛點）。
// 網址參數：?state=absent|clear|overcast|storm|clearing|waiting、?hour=0–24（或 ?day=1／?night=1）、?full=1 全解析、?w=0–1 固定鏡頭寬度、?still=1 關閃電
import * as THREE from 'three';
import { U, P, SEA, GRADE, RAIL, TERRAIN_GLSL, roadC, roadC1, roadC2, roadE, roadE1, roadY, makeNoise, makeLeafTex, loadPainted } from './common.js';
import { createSea, makeSeaGrid } from './lib/sea3d.js';
import { makeTerrain, makeRail, makeRoadside } from './terrain.js';
import { makeVeg } from './vegside.js';
import { makeTrees } from './trees.js';
import { makeSkater } from './skater.js';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { makeSky, makeCloudPass } from './sky.js';
import { makeLandscape } from './coast.js';
import { makeParticles, CORRIDOR, SIDE } from './particles.js';
import { applyLens, makeComposite } from './lens.js';
import { createStates } from './states.js';

const q = new URLSearchParams(location.search);
const SMALL_CLOUD = innerWidth * innerHeight < 1.0e6;
const RES = q.get('full') ? 1 : 0.75;           // 場景渲染比例；雲再減半
const CLOUD_RES = SMALL_CLOUD ? 0.5 : 0.66, CLOUD_EVERY = +(q.get('cloudEvery') || 2);   // 雲每 2 格重算一次
const SMALL = innerWidth * innerHeight < 1.0e6;
// 追焦鏡頭（滑板手的朝向座標）：貼在後方偏海側、高度在腰到胸之間（pos[1] 是離鏡頭腳下路面的高度；鏡頭在上坡那一側，所以實際約在她胸口）。
// 看向前方偏海側：她落在畫面左三分之一，右邊留給海；巡航時身高約佔畫面 35–40%
const CAM = { fov: 50, pos: [1.05, 0.92, 3.9], look: [1.5, 0.75, -12], near: 0.3, far: 9000 };
const BAND = { x: [-0.52, 0.02], y: [-0.36, 0.26] };   // 她（胸口）在畫面上的容許範圍（NDC）：急彎、蹬地、煞車時超出就補鏡頭的偏航／俯仰
if (q.get('cam')) CAM.pos = q.get('cam').split(',').map(Number);      // 除錯：?cam=x,y,z、?look=x,y,z
if (q.get('look')) CAM.look = q.get('look').split(',').map(Number);
const LOOP = { period: 140, k: 6 };             // 遠景閉環：x = k·1.2(1−cos a)、z = k·12 sin a
const LANE = 0.4;                               // 滑板手平常偏海側一點

// ── 時段色盤（預設＝夏天午後；不在＝黃昏；?hour 可改）──
const C = h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const PAL = {
  day:    { el: 42, az: 3.72, sun: C('#ffdc98'), sunI: 3.1, amb: C('#8098e6'), ambI: 0.85, top: C('#0733b4'), hor: C('#74b6f2'), fog: C('#a9d2f4'), fogSun: C('#fff3da'), stars: 0, shadow: 1 },
  golden: { el: 11, az: 0.55, sun: C('#ffb468'), sunI: 3.2, amb: C('#8f8fd0'), ambI: 0.8,  top: C('#2f55b4'), hor: C('#ffc998'), fog: C('#e3b3a0'), fogSun: C('#ffc880'), stars: 0, shadow: 1 },
  dusk:   { el: 5,  az: 0.55, sun: C('#ff9858'), sunI: 2.3, amb: C('#6c78a8'), ambI: 0.6,  top: C('#24346a'), hor: C('#eea878'), fog: C('#9c8ea6'), fogSun: C('#ffae70'), stars: 0.15, shadow: 0.8 },
  night:  { el: 34, az: 0.95, sun: C('#9cb2e8'), sunI: 0.5, amb: C('#2c3c6a'), ambI: 0.4,  top: C('#050a1a'), hor: C('#18233f'), fog: C('#182238'), fogSun: C('#3c4c78'), stars: 1, shadow: 0.5 },
};
const hour = q.get('day') ? 10.5 : q.get('night') ? 22 : q.get('hour') != null ? +q.get('hour') : 13.5;
const TOD = hour >= 8.5 && hour < 16 ? 'day' : hour >= 16 && hour < 18.5 ? 'golden' : hour >= 18.5 && hour < 20 || hour >= 5.5 && hour < 8.5 ? 'dusk' : 'night';
const DUSK_TO = TOD === 'night' ? 'night' : TOD === 'day' ? 'golden' : 'dusk';
const pal = {}; for (const k in PAL.golden) pal[k] = typeof PAL.golden[k] === 'number' ? 0 : new THREE.Vector3();
function mixPal(a, b, t) { for (const k in pal) { if (typeof a[k] === 'number') pal[k] = a[k] + (b[k] - a[k]) * t; else pal[k].lerpVectors(a[k], b[k], t); } }

// ── 渲染器與緩衝 ──
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.autoClear = true;
document.body.appendChild(renderer.domElement);
const gl = renderer.getContext();
let rt, cloudRT;
function makeTargets() {
  const w = Math.max(2, Math.round(innerWidth * RES)), h = Math.max(2, Math.round(innerHeight * RES));
  rt?.dispose(); cloudRT?.dispose();
  rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h) });
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  cloudRT = new THREE.WebGLRenderTarget(Math.round(w * CLOUD_RES), Math.round(h * CLOUD_RES), { type: THREE.HalfFloatType, depthBuffer: false });
}
makeTargets();

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(CAM.fov, innerWidth / innerHeight, CAM.near, CAM.far);
const baseCam = cam.clone();                     // 正常鏡頭（每格重建，鏡頭效果從它出發）

// ── 場景 ──
const noise = makeNoise(); U.uNoise.value = noise.tex2;
const leafTex = makeLeafTex(); U.uLeaf.value = leafTex.tex; loadPainted();
const sky = makeSky(); scene.add(sky);
const land = makeLandscape(noise); scene.add(land);          // 遠景全部掛這一個 transform
const terrain = makeTerrain(); scene.add(terrain);
const rail = makeRail(); scene.add(rail);
const side = makeRoadside(); scene.add(side.posts, ...side.poles, side.wires, side.mirrors, side.signs, side.stops);
const trees = makeTrees(SMALL); scene.add(trees);
// 路邊植被：veg（2026-12-05 取代手刻草葉池）；載入葉片實拍圖、烘替身要一點時間，好了才算 ready
const veg = makeVeg(renderer, SMALL); let vegReady = false; veg.ready.then(v => { if (v) scene.add(v.group); vegReady = true; });
// 海面：sea3d 範本（外觀公式不動）。水色掛點＝岸邊淺灘的藍綠；泡沫掛點＝貼著崖腳的碎浪＋白頭浪。水深用跟地形同一個 landY() 算
const seaU = { uD: U.uD, uXA: U.uXA, uEd: U.uEd, uNoise: U.uNoise, uTime: U.uTime, uLeaf: U.uLeaf, uTreeGate: U.uTreeGate, uKomo: U.uKomo, uWind: U.uWind, uSpark: { value: 0 }, uWhite: { value: 0 }, uShallow: { value: new THREE.Vector3() } };
const sea = createSea({
  geometry: makeSeaGrid({ near: 1.2, nearCells: 70, cells: SMALL ? 150 : 170, growth: SMALL ? 1.075 : 1.065, centerZ: -150 }),
  ahead: 0, opaque: true, waves: { wind: 2.6 }, foamUniforms: seaU,
  bodyGLSL: /* glsl */`
    uniform sampler2D uNoise, uLeaf, uTreeGate; uniform float uTime, uWhite, uKomo, uWind, uSpark; uniform vec3 uShallow;
    #define uSun uSunDir
    ${TERRAIN_GLSL}
    float gDep;
    vec3 seaBody(vec3 body, vec3 w){
      float s = uD - w.z, lat = w.x + uXA - roadC(s), a = lat > 0. ? lat*roadK(s) : lat;
      gDep = -SEA - landY(a, w.z);                                               // 這裡的水深
      return mix(body, uShallow, smoothstep(11., 0.5, gDep)*0.85);
    }`,
  foamGLSL: /* glsl */`
    float extraFoam(vec3 w, float crest){
      vec2 gp = vec2(w.x + uXA, uD - w.z);
      float n = texture2D(uNoise, gp/16. + vec2(0., uTime*0.02)).r, n2 = texture2D(uNoise, gp/4.).b;
      float surge = sin(uTime*0.7 + gp.y*KP*8. + n*6.)*0.5 + 0.5;
      float line = smoothstep(2.4 + 2.6*surge, 0.2, gDep)*(0.55 + 0.45*n2);       // 崖腳一圈白
      float lace = smoothstep(10., 2., gDep)*smoothstep(0.52, 0.72, n*0.6 + n2*0.45 + surge*0.14)*0.75;   // 再往外的碎白
      float cap = uWhite*smoothstep(0.16, 0.30, crest + (n2 - .5)*0.12);          // 白頭浪
      vec2 sp = w.xz*0.9 + vec2(uXA, -uD)*0.9; vec2 ci = floor(sp), cf = fract(sp) - .5;
      float hsh = fract(sin(dot(mod(ci, 960.), vec2(127.1, 311.7)))*43758.5453);
      float tw = smoothstep(0.86, 1., sin(uTime*(2. + 5.*hsh) + hsh*40.))*step(0.6, hsh)*smoothstep(0.46, 0.1, length(cf))*smoothstep(0.02, 0.10, crest + 0.06);
      float spark = tw*uSpark*smoothstep(60., 300., length(w.xz));
      return max(max(max(line, lace), cap), spark);
    }`,
});
sea.uniforms.uSunDir.value = U.uSun.value; sea.uniforms.uFogCol.value = U.uFogCol.value; sea.uniforms.uFogSun.value = U.uFogSun.value;   // 同一顆太陽、同一團霧
sea.mesh.position.y = -SEA; scene.add(sea.mesh);
const skater = makeSkater(); scene.add(skater.root);
// 真模型：載到了就換上去；載不到或 ?skater=box 就用積木人
let skaterReady = q.get('skater') === 'box';
if (!skaterReady) new GLTFLoader().load('models/skater_girl.glb', async g => {
  try { if (skater.attachModel(g.scene)) { skater.attachClips(await (await fetch('models/walk-clips.json')).json()); if (q.get('skate') !== 'proc') skater.attachSkate(await (await fetch('models/skate-clips.json')).json()); } } catch (e) { console.warn('skater model / clips failed', e); }   // 走路片段載不到：退回「滑過去坐下」
  skaterReady = true;
}, undefined, e => { console.warn('skater model not loaded', e); skaterReady = true; });
const motes = makeParticles(SMALL ? 420 : 900), leaves = makeParticles(SMALL ? 120 : 260, true); scene.add(motes, leaves);
const sunLight = new THREE.DirectionalLight('#fff', 1), hemi = new THREE.HemisphereLight('#fff', '#fff', 1);
scene.add(sunLight, sunLight.target, hemi);
const clouds = makeCloudPass(noise), post = makeComposite();
const states = createStates(q);

// ── 模擬狀態 ──
const sim = { distance: +(q.get('d') || 180), t: 0, v: states.cur.speed, loopT: 0, travel: 0, drift: 0, cloudX: 0, cloudZ: 0, mistX: 0, w: states.cur.w, frame: 0, flash: 0, nextStrike: 6,
  carvePh: 0, komo: 1, camYaw: null, pushTimer: 4.5, seed: 12345, lean: 0, aSk: LANE, heading: 0 };
const prevVP = new THREE.Matrix4(), tmp = new THREE.Vector3(), c0 = new THREE.Vector3(), grey = new THREE.Vector3(), subject = new THREE.Vector3(), bodyCol = new THREE.Vector3(), look = new THREE.Vector3(), chestW = new THREE.Vector3();
const lum = v => v.x * 0.2126 + v.y * 0.7152 + v.z * 0.0722;
const rand = () => ((sim.seed = (sim.seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const rotY = (v, x, z, yaw) => v.set(x * Math.cos(yaw) - z * Math.sin(yaw), 0, x * Math.sin(yaw) + z * Math.cos(yaw));   // 朝向座標 → 場景（yaw＝往 +X 偏的角度）
let firstFrame = true;
const FIX_W = q.get('w') != null ? +q.get('w') : null, STILL = !!q.get('still');

function tick(dt) {
  states.update(dt); const c = states.cur, st = skater.st;
  sim.t += dt; sim.frame++;
  const k = x => 1 - Math.exp(-x * dt);
  // 0) 速度：下坡自己會滑，起步與偶爾補一腳用蹬的；停下來用腳煞；坐在護欄上時要先站起來才走
  const goal = st.off ? 0 : c.speed, cruising = goal > 0.1;
  let braking = false;
  if (cruising) {
    sim.pushTimer -= dt * (c.tuck < 0.3 ? 1 : 0);
    if (sim.v < goal * 0.5 && goal > sim.v + 0.5) skater.startPush(3);
    else if (sim.pushTimer <= 0 && c.tuck < 0.3) { skater.startPush(2); sim.pushTimer = 9 + rand() * 7; }
    const r = goal > sim.v ? 0.22 + 1.1 * st.drive : 0.5;
    sim.v += (goal - sim.v) * k(r) + st.drive * 0.5 * dt;
  } else {
    braking = sim.v > 0.3; sim.v = Math.max(0, sim.v - (1.2 + 0.35 * sim.v) * dt * (sim.v > 0.3 ? 1 : 0.5));
    sim.pushTimer = 4.5;
  }
  const v = sim.v, stopped = !cruising && v < 0.3;

  // 1) 一個累積里程驅動一切（JS double）；GPU 只拿「里程 mod P」。里程是沿平均走向（−Z）量的，實際速度沿路的切線
  const d0 = sim.distance % P, cT0 = 1 / Math.hypot(1, roadC1(d0));
  sim.distance += v * cT0 * dt;
  const d = sim.distance, dP = d % P, c1 = roadC1(dP), cT = 1 / Math.hypot(1, c1);
  // 刻滑：左右一個 S（幅度與長度由狀態給），偏航與側傾都算進去
  const om = 2 * Math.PI * v / c.carveLen, amp = c.carve * Math.min(1, v / 3);
  sim.carvePh = (sim.carvePh + om * dt) % (Math.PI * 2);
  const aSk = LANE + amp * Math.sin(sim.carvePh), aDot = amp * Math.cos(sim.carvePh) * om, aDD = -amp * Math.sin(sim.carvePh) * om * om;
  sim.aSk += (aSk - sim.aSk) * (v > 0.3 ? 1 : 0);
  const XA = roadC(dP) + sim.aSk / cT, roadYaw = Math.atan(c1);
  const heading = roadYaw + Math.atan2(aDot, Math.max(v, 1.5)) * Math.min(1, v / 1.5);
  const latAcc = v * v * roadC2(dP) * cT * cT * cT + aDD;
  sim.lean += (THREE.MathUtils.clamp(Math.atan(latAcc / 9.81), -0.55, 0.55) - sim.lean) * k(6);
  sim.heading = heading;
  U.uD.value = dP; U.uXA.value = XA; U.uEd.value = roadE(dP); U.uTime.value = sim.t % 3600; U.uWind.value = c.wind; U.uCover.value = c.cover;
  const ry = z => roadY(z, dP);
  // 遠景：140 秒封閉的相機相對小迴圈（接縫處位置與速度都連續）
  sim.loopT += dt * Math.min(1, v / 8);
  const la = 2 * Math.PI * (sim.loopT % LOOP.period) / LOOP.period;
  land.position.set(LOOP.k * 1.2 * (1 - Math.cos(la)), -SEA, LOOP.k * 12 * Math.sin(la));

  // 2) 色盤與天氣
  mixPal(PAL[TOD], PAL[DUSK_TO], c.dusk);
  const el = THREE.MathUtils.degToRad(pal.el), az = pal.az;
  U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));     // 白天：左後上方（樹影落在路上）；黃昏：前方海上
  U.uSunCol.value.copy(pal.sun).multiplyScalar(pal.sunI * c.sun);
  grey.setScalar(lum(U.uSunCol.value)); U.uSunCol.value.lerp(grey, c.dark * 0.6);
  U.uAmbCol.value.copy(pal.amb).multiplyScalar(pal.ambI * (1 + 0.3 * c.cover) * (1 - 0.4 * c.dark));
  grey.setScalar(lum(U.uAmbCol.value)); U.uAmbCol.value.lerp(grey, c.dark * 0.5);
  const fogL = lum(pal.fog);
  U.uFogCol.value.copy(pal.fog).lerp(tmp.set(0.36, 0.40, 0.46).multiplyScalar(fogL * 1.3), c.dark * 0.85).multiplyScalar(1 - 0.5 * c.dark);
  U.uFogSun.value.copy(pal.fogSun).multiplyScalar(0.6 + 0.4 * Math.min(1.2, c.sun)).lerp(U.uFogCol.value, c.dark * 0.8);
  U.uFogDen.value = 0.00016 + 0.0009 * c.mist + 0.00025 * c.dark;
  U.uMist.value = c.mist;
  const su = sky.material.uniforms;
  su.uSkyTop.value.copy(pal.top).lerp(tmp.set(0.2, 0.23, 0.28).multiplyScalar(lum(pal.top) * 2), c.dark * 0.85);
  su.uSkyHor.value.copy(pal.hor).lerp(U.uFogCol.value, 0.1).lerp(tmp.set(0.86, 0.80, 0.62).multiplyScalar(lum(pal.hor) * 1.25), c.dark * 0.9);   // 暴風：雲底下留一道亮的天際
  su.uSunVis.value = 1 - c.dark; su.uStars.value = pal.stars * (1 - c.cover);
  // 海面吃同一組：反射的天空、太陽、霧。水色偏飽和的藍（動畫感），淺灘藍綠；暴風時偏灰綠
  const eu = sea.uniforms, light = THREE.MathUtils.clamp(0.25 + 0.75 * lum(U.uAmbCol.value) / 0.62, 0.12, 1.15);
  tmp.copy(su.uSkyHor.value).lerp(su.uSkyTop.value, 0.62 * (1 - c.dusk)); eu.uSkyH.value.setRGB(tmp.x * 0.9, tmp.y * 0.9, tmp.z * 0.9);
  tmp.copy(su.uSkyTop.value).lerp(su.uSkyHor.value, 0.4 * c.cover); eu.uSkyZ.value.setRGB(tmp.x, tmp.y, tmp.z);
  bodyCol.set(0.004, 0.085, 0.36).lerp(tmp.set(0.03, 0.085, 0.095), c.dark * 0.8).lerp(tmp.set(0.10, 0.07, 0.16), c.dusk * 0.5).multiplyScalar(light);
  eu.uBody.value.setRGB(bodyCol.x, bodyCol.y, bodyCol.z); eu.uUnder.value.setRGB(bodyCol.x * 0.3, bodyCol.y * 0.3, bodyCol.z * 0.3);
  seaU.uShallow.value.set(0.03, 0.46, 0.50).lerp(tmp.set(0.10, 0.22, 0.20), c.dark * 0.8).multiplyScalar(light); seaU.uWhite.value = c.white; seaU.uSpark.value = THREE.MathUtils.clamp(c.sun * 1.3 - 0.3, 0, 1) * (1 - c.dusk);
  eu.uSunCol.value.copy(U.uSunCol.value).multiplyScalar(1 / 3.3);
  tmp.copy(U.uAmbCol.value).multiplyScalar(0.8).addScaledVector(U.uSunCol.value, 0.26); eu.uFoamCol.value.setRGB(tmp.x, tmp.y, tmp.z);
  eu.uFogDen.value = U.uFogDen.value + U.uMist.value * 0.0011;
  const shadow = THREE.MathUtils.clamp(c.sun * 1.3 - 0.25, 0, 1) * pal.shadow, tu = terrain.material.uniforms;
  tu.uShadow.value = shadow; tu.uWet.value = c.wet;
  // 滑板手用 three 的 toon 材質：燈跟共用 uniform 同步（×π 對齊自寫 shader 的亮度）
  // 她身上的葉影：同一個公式在 CPU 算一次（胸口高度），拿來調主光
  { const L = 5 / Math.max(U.uSun.value.y, 0.3), pa = sim.aSk - U.uSun.value.x * L, ps = dP + U.uSun.value.z * L, sm = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    const mass = trees.userData.shade(sim.aSk, dP) * U.uKomo.value;   // 只取大塊的樹蔭（碎光在她身上不投影）
    sim.komo += ((1 - mass * 0.55) - sim.komo) * k(5); }
  U.uKomo.value = THREE.MathUtils.clamp(c.sun * 1.3 - 0.25, 0, 1) * (1 - c.dusk * 0.5);
  sunLight.color.setRGB(U.uSunCol.value.x, U.uSunCol.value.y, U.uSunCol.value.z); sunLight.intensity = Math.PI * (0.25 + 0.75 * sim.komo);
  sunLight.position.copy(U.uSun.value).multiplyScalar(50); sunLight.target.position.set(0, 1, 0);
  hemi.color.setRGB(U.uAmbCol.value.x, U.uAmbCol.value.y, U.uAmbCol.value.z); hemi.groundColor.setRGB(U.uAmbCol.value.x * 0.7, U.uAmbCol.value.y * 0.68, U.uAmbCol.value.z * 0.6); hemi.intensity = Math.PI;
  const lampOn = THREE.MathUtils.smoothstep(Math.max(c.dusk, TOD === 'night' ? 1 : 0, c.dark), 0.3, 0.75);
  for (const m of [...side.poles, side.stops]) m.material.uniforms.uGlow.value = 0.25 + lampOn * 5;
  const bc = land.userData.beacon.material, sweep = Math.pow(0.5 + 0.5 * Math.sin(sim.t * 0.9), 6);
  bc.opacity = Math.min(1, lampOn * 1.2) * (0.12 + 0.88 * sweep); bc.color.setRGB(9, 7, 4);

  // 3) 滑板手：朝向跟著路的切線＋刻滑、板頭順著坡往下、過彎內傾、輪子照實際滑過的距離轉
  const dRail = RAIL - sim.aSk;
  skater.update(dt, sim.t, {
    speed: v, spin: v * dt / 0.029, yaw: -heading, pitch: Math.atan((roadE1(dP) - GRADE) * cT), lean: sim.lean,
    carve: THREE.MathUtils.clamp(latAcc / 3.5, -1, 1), tuck: c.tuck * Math.min(1, v / 6), braking, stopped,
    look: states.state === 'waiting', sit: states.state === 'absent' && v < 0.05, dRail, wind: c.wind,
  });
  skater.root.updateMatrix();
  chestW.copy(skater.chest).applyMatrix4(skater.root.matrix);
  if (firstFrame) subject.copy(chestW); else { subject.x += (chestW.x - subject.x) * k(5); subject.z += (chestW.z - subject.z) * k(5); subject.y += (chestW.y - subject.y) * k(2.5); }
  // 影子落點：人在板上時是原點，坐在護欄上時移過去
  const useP = skater.SQ.cw > 0, sx = useP ? st.px : st.sitE * dRail, sz = useP ? st.pz : 0;
  tu.uSk.value.set(sx * Math.cos(roadYaw) - sz * Math.sin(roadYaw), sx * Math.sin(roadYaw) + sz * Math.cos(roadYaw), shadow * (1 - 0.4 * st.sitE), st.height * (1 - 0.3 * st.sitE));
  tu.uSkDir.value.set(Math.sin(heading), -Math.cos(heading));

  // 4) 鏡頭：跟在後面、朝向慢半拍（彎道上看得到側面，海會盪進盪出）；再套鎖主體的 dolly zoom（w 由狀態緩動）
  const yawT = Math.atan(roadC1((dP + 10) % P)) * 0.92;                          // 看前面一點的路
  sim.camYaw = sim.camYaw == null ? yawT : sim.camYaw + (yawT - sim.camYaw) * k(1.3 * Math.min(1, 0.25 + v / 5));
  const run = Math.min(1, v / 8);
  // 等你：再靠近一點（看得到臉與揮手）；坐在護欄上：拉遠拉高，主角是夕陽下的海
  const zoom = 1 - 0.16 * st.look + 0.75 * st.sitE;
  rotY(tmp, (CAM.pos[0] + Math.sin(sim.t * 0.23) * 0.1) * (1 - 0.5 * st.sitE), (CAM.pos[2] + Math.sin(sim.t * 0.17) * 0.1) * zoom, sim.camYaw);
  // 鏡頭不出路面：換成路的座標夾住橫向位置
  { const sC = dP - tmp.z, kC = 1 / Math.hypot(1, roadC1(sC)), aC = (tmp.x + XA - roadC(sC)) * kC; tmp.x += (THREE.MathUtils.clamp(aC, -2.6, 3.1) - aC) / kC; }
  baseCam.position.set(tmp.x, ry(tmp.z) + CAM.pos[1] + 0.25 * st.look + 0.7 * st.sitE + Math.sin(sim.t * 0.31 + 1) * 0.035 + Math.sin(sim.t * 7.3) * 0.003 * run, tmp.z);
  rotY(look, CAM.look[0], CAM.look[2], sim.camYaw); look.y = ry(look.z) * 0.8 + CAM.look[1];
  // 坐在護欄上：鏡頭轉去看人與他面前的海
  if (st.sitE > 0.001) { rotY(tmp, dRail + 5, -9, sim.camYaw); tmp.y = 0.3; look.lerp(tmp, st.sitE * 0.75); }
  if (st.look > 0.001) look.lerp(tmp.copy(subject).setY(subject.y + 0.25), st.look * 0.3);
  baseCam.lookAt(look);
  baseCam.rotateZ(sim.lean * 0.12 + Math.sin(sim.t * 0.4) * 0.005);
  baseCam.fov = CAM.fov; baseCam.aspect = cam.aspect; baseCam.updateProjectionMatrix(); baseCam.updateMatrixWorld(true);
  c0.copy(subject).project(baseCam);
  // 她不出框：胸口超出容許範圍就補偏航／俯仰（坐在護欄上時右邊放寬，她本來就在右邊）
  { const hiX = BAND.x[1] + 0.6 * st.sitE, lx = THREE.MathUtils.clamp(c0.x, BAND.x[0], hiX), ly = THREE.MathUtils.clamp(c0.y, BAND.y[0], BAND.y[1]);
    if (lx !== c0.x || ly !== c0.y) {
      const th = Math.tan(THREE.MathUtils.degToRad(CAM.fov) / 2);
      baseCam.rotateY(-Math.atan((c0.x - lx) * th * cam.aspect)); baseCam.rotateX(Math.atan((c0.y - ly) * th));
      baseCam.updateMatrixWorld(true); c0.copy(subject).project(baseCam);
    } }
  sim.w = FIX_W != null ? FIX_W : c.w;
  const lens = applyLens(cam, { pos: baseCam.position, quat: baseCam.quaternion, tanHalf: Math.tan(THREE.MathUtils.degToRad(CAM.fov) / 2) },
    subject, c0, sim.w, (x, z) => ry(z) + 0.4);
  const pu = post.mat.uniforms, asp = cam.aspect, cx = c0.x * 0.5 + 0.5, cy = c0.y * 0.5 + 0.5;
  pu.uCenter.value.set(cx, cy); pu.uCurve.value = lens.curve; pu.uAspect.value = asp;
  pu.uMaxR2.value = Math.pow(Math.max(cx, 1 - cx) * asp, 2) + Math.pow(Math.max(cy, 1 - cy), 2);
  pu.uExposure.value = c.exposure * (TOD === 'night' ? 1.5 : 1); pu.uSat.value = c.sat;

  // 5) 粒子：走廊深度用滑過的距離推進，風再加一點（從海往山吹）；上一格的值留著拉殘影
  const dTravel = (v + c.wind * 1.5) * dt, dDrift0 = -c.wind * 2.6 * dt;
  sim.travel = (sim.travel + dTravel) % CORRIDOR; sim.drift = (((sim.drift + dDrift0) % SIDE) + SIDE) % SIDE; sim.drift2 = ((((sim.drift2 || 0) + dDrift0 * 3.2) % SIDE) + SIDE) % SIDE;
  if (firstFrame) prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);   // 沒有歷史：這一格不拉殘影
  for (const pt of [motes, leaves]) { const m = pt.material.uniforms, lf = pt === leaves, dDrift = (lf ? 3.2 : 1) * dDrift0;
    m.uTravel.value.set(sim.travel, sim.travel - dTravel); m.uDrift.value.set(lf ? sim.drift2 : sim.drift, (lf ? sim.drift2 : sim.drift) - dDrift); m.uTimeP.value.set(sim.t % 3600, sim.t % 3600 - dt);
    m.uCam.value.copy(cam.position); m.uYaw.value.set(Math.cos(sim.camYaw), Math.sin(sim.camYaw)); m.uSlope.value = GRADE * 0.8;
    m.uAspect.value = asp; m.uPx.value = 2 / rt.height; m.uPrevVP.value.copy(prevVP); m.uActive.value = lf ? THREE.MathUtils.clamp((c.wind - 0.75) / 0.8, 0, 1) : c.part; m.uStreak.value = lf ? 1.4 : c.streak; pt.visible = m.uActive.value > 0.004; }

  // 6) 雲與海霧：風推雜訊；雲影用同一個位移。海霧釘在海水座標，從海平面往上漫
  sim.cloudX = (sim.cloudX - (5 + 16 * c.wind) * dt) % 889200; sim.cloudZ = (sim.cloudZ - (2 + 4 * c.wind + v * 0.25) * dt) % 889200;
  sim.mistX = (sim.mistX - (1.5 + 5 * c.wind) * dt) % 240;
  const cu = clouds.mat.uniforms;
  cu.uDark.value = c.dark; cu.uCloudOff.value.set(sim.cloudX, sim.cloudZ); U.uCloudSh.value.set(sim.cloudX, sim.cloudZ);
  cu.uMistOff.value.set(sim.mistX + XA, -(d % 240)); cu.uMistBase.value = -SEA; cu.uMistTop.value = 5 + 44 * c.mist;
  cu.uSkyHor.value.copy(su.uSkyHor.value); cu.uFrame.value = 0; cu.uRain.value = 0;
  // 執行（暴風）時偶爾一道雲內閃電：只亮雲，畫面整體只帶一點
  if (states.state === 'storm' && c.dark > 0.6 && !STILL) { sim.nextStrike -= dt; if (sim.nextStrike <= 0) { sim.flash = 1; sim.nextStrike = 9 + Math.random() * 12; } }
  sim.flash *= Math.exp(-dt * 5); if (sim.flash < 0.003) sim.flash = 0;
  const fl = sim.flash * (0.6 + 0.4 * Math.sin(sim.t * 55));
  cu.uFlash.value = fl; pu.uFlash.value = fl * 0.035;
  // 7) 海：海水座標 = 場景座標 + (滑板手的絕對橫向位置, −里程)，長浪相位／漣漪／陣風都在 CPU 用 double 折好
  sea.setTravel(XA, -d); sea.setAmp(c.swell, c.chop); sea.update(sim.t, cam);
  veg.update(sim.t, cam, rt.height);
  firstFrame = false;
}

function render() {
  renderer.setRenderTarget(rt); renderer.render(scene, cam);
  prevVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  if (sim.frame % CLOUD_EVERY === 0 || !render.did) {
    const cu = clouds.mat.uniforms;
    cu.uDepth.value = rt.depthTexture; cu.uProjInv.value.copy(cam.projectionMatrixInverse); cu.uCamWorld.value.copy(cam.matrixWorld);
    renderer.setRenderTarget(cloudRT); renderer.render(clouds.scene, cam);
    render.did = true;
  }
  const pu = post.mat.uniforms; pu.uScene.value = rt.texture; pu.uDepth.value = rt.depthTexture; pu.uCloud.value = cloudRT.texture; pu.uCloudPx.value.set(1 / cloudRT.width, 1 / cloudRT.height);
  renderer.setRenderTarget(null); renderer.render(post.scene, cam);
}

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; makeTargets(); render.did = false; });

// ── 迴圈：30 fps 上限；wpPause／分頁隱藏時停 ──
const clock = { last: performance.now(), acc: 0, frames: 0 };
let paused = false;
window.wpPause = on => { paused = !!on; };
const stat = { frameMs: 0 };
renderer.setAnimationLoop(now => {
  if (paused || document.hidden) { clock.last = now; return; }
  const dt = Math.min(0.1, (now - clock.last) / 1000); clock.last = now;
  clock.acc += dt; if (clock.acc < 1 / 30 - 0.002) return;
  const step = clock.acc; clock.acc = 0;
  const t0 = performance.now();
  tick(step); render();
  stat.frameMs += (performance.now() - t0 - stat.frameMs) * 0.05;   // CPU 端送出一格的時間（GPU 時間用 theme.bench()）
  if (!window.__ready && skaterReady && ++clock.frames > 1) window.__ready = true;
});

// ── 測試介面（themes/README.md）──
window.theme = {
  scene, cam, renderer, skater, sea, land, terrain, side, sim, states, U, PAL, CAM, LOOP, stat,
  STATES: states.STATES, PARAMS: states.PARAMS, CONFIG: states.CONFIG,
  applyState: states.applyState, setSessions: states.setSessions, requestState: states.applyState,
  get frameMs() { return stat.frameMs; },
  get ready() { return skaterReady && vegReady; },
  get veg() { return veg.veg; },
  strike() { sim.flash = 1; },
  push(n = 3) { skater.startPush(n); },
  // 手動推進（截圖、隱藏視窗用）：step(dt, n)；snap＝數值直接到位（速度、坐下也是）
  step(dt = 1 / 30, n = 1, snap = false) {
    if (snap) { states.snap(); sim.v = states.cur.speed; if (states.state === 'absent') { skater.st.sit = 1; skater.st.snapSit = true; } }
    for (let i = 0; i < n; i++) { tick(dt); if (i >= n - 3) render(); }
  },
  render,
  // 量每格毫秒：連跑 n 格，每格後讀 1 像素逼 GPU 做完
  bench(n = 120) {
    const px = new Uint8Array(4); for (let i = 0; i < 10; i++) { tick(1 / 30); render(); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { tick(1 / 30); render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    return (performance.now() - t0) / n;
  },
  gpu() { const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); },
};
if (states.state === 'absent') { skater.st.sit = 1; skater.st.snapSit = true; }
tick(1 / 30); render();
console.log('skate-ride ready', TOD, 'tris', renderer.info.render.triangles);
