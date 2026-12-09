// 海岸長板下坡 — 第 2 步黃金切片。
// 細節來源兩種：
//   遠景（天、雲、海、海灣、小鎮、山）＝一張圖（assets/plate.webp，可行概念圖去掉近景），釘在世界裡不動；即時只加海面閃光、浪、雲影。
//   近景走廊（路面、護欄、岩壁、草花、鳳凰木）＝照同一張圖畫的正視貼圖與去背圖卡，沿著固定曲率的螺旋路往後流。
// 滑板手是真 3D（skater.js，沿用 skate-ride）。
// 網址參數：?state=absent|clear|overcast|storm|clearing|waiting、?still=1 鏡頭不晃、?v=速度、?d=起始里程、?white=1 走廊顯示純色（對照白模）、?noplate=1、?mirror=0 滑板手不鏡像、?integ=0 關掉主角融入（黑位／包邊／柔化／接地陰影）
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import { makeSkater } from './skater.js';
import * as BufferGeometryUtils from './vendor/utils/BufferGeometryUtils.js';
import { createStates } from './states.js';
import { createPost } from './post.js';
import { createIntegrate, createContactShadow, HERO_LAYER } from './integrate.js';

const q = new URLSearchParams(location.search);
const R = 110, G = 0.09;
const RW = 3.3, WALL = 4.6, RAIL = 3.75, VERGE = 7, WALLH = 4.2;
const TH0 = -0.2, TH1 = 1.5;                       // 走廊網格涵蓋的角度（s ＝ −22 … 165 m）
const S0 = -14, SPAN = 176;                        // 圖卡流動的範圍：s ∈ [S0, S0+SPAN)，過了鏡頭就繞回最遠端
const CAM = { s: -4.8, off: 0.1, h: 1.8, yaw: 12, pitch: -9, fov: 50 };
const SUN = new THREE.Vector3(0.55, 0.78, 0.38).normalize();
const SPEED = q.get('v') != null ? +q.get('v') : 8;

const helixY = th => -G * R * th;
const onPath = (s, off, h, out = new THREE.Vector3()) => { const th = s / R, rho = R + off; return out.set(R - rho * Math.cos(th), helixY(th) + h, -rho * Math.sin(th)); };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// 走廊的地面高度（相對路面）：山側是岩壁頂＋山坡，海側是路肩再斜下去
const groundH = off => off < -WALL ? WALLH - 0.25 + (-WALL - off) * 0.55 : off <= RW ? 0 : off <= VERGE ? -(off - RW) * 0.07 : -(VERGE - RW) * 0.07 - (off - VERGE) * 0.85;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(CAM.fov, innerWidth / innerHeight, 0.25, 9000);
const camRoll = { v: 0 }, camAdd = { s: 0, off: 0, h: 0 };   // 狀態給的鏡頭平移（不轉：遠景圖只留了 8% 給晃動）
// ?pose=x,y,p,r（各 -1～1）：把鏡頭固定在晃動範圍的某個角落，檢查畫面邊緣用（第 3 步驗收）
const POSE = q.get('pose') ? q.get('pose').split(',').map(Number) : null;
function placeCam(t, neutral) {
  const P = neutral ? null : POSE, w = P ? P : [Math.sin(t * 0.23), Math.sin(t * 0.17), Math.sin(t * 0.21 + 2), null];
  const A = neutral ? { s: 0, off: 0, h: 0 } : camAdd;
  onPath(CAM.s + A.s, CAM.off + A.off + w[0] * 0.04, CAM.h + A.h + (P ? 0 : Math.sin(t * 0.31)) * 0.015, cam.position);
  cam.rotation.set(THREE.MathUtils.degToRad(CAM.pitch + w[2] * 0.1), THREE.MathUtils.degToRad(CAM.yaw + w[1] * 0.5) - CAM.s / R, P ? THREE.MathUtils.degToRad(2 * w[3]) : neutral ? 0 : camRoll.v, 'YXZ');
}
// 地面是受光材質：朝上的面「太陽＋天光」加起來約等於貼圖原色，影子裡只剩偏藍的天光
const sun = new THREE.DirectionalLight('#fff5d6', 2.5), hemi = new THREE.HemisphereLight('#aab6ff', '#8a9a78', 1.57);
sun.position.copy(SUN).multiplyScalar(180).add(new THREE.Vector3(6, 0, -28)); sun.target.position.set(6, 0, -28);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 20, far: 420 }); sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target, hemi);

const TL = new THREE.TextureLoader();
const tex = (name, o = {}) => { const t = TL.load('assets/' + name); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.wrapS = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.wrapT = o.clampT || o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; return t; };
const WHITE = !!q.get('white');
const TINT = { value: new THREE.Vector3(1, 1, 1) };   // 不受光的近景（岩壁、花草圖卡、樹）在黃昏時乘上的顏色

// ── 遠景：一張圖釘在世界裡（照鎖定的鏡頭擺，四邊多留 8% 給鏡頭晃動）──
const NOISE_GLSL = /* glsl */`
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }`;
// 遠景三塊各用各的：
//   天空與雲＝底圖（assets/plate.webp，可行概念圖原本畫的雲，不動）。
//   海＝Gemini 從切片畫面（?still=1&bare=1，只剩路、護欄、岩壁、樹）生的影片，接成 8 秒循環（assets/sea.mp4：浪一道道捲過、白沫、閃光）。
//      近景蓋住的地方已先用上面的海往下補（tools/sea_prep.py），鏡頭晃動露出來也不會看到影片裡的護欄。
//   陸地（山、小鎮）＝底圖 × Blender 影片（assets/far.mp4）裡的雲影灰階，影子照著山的起伏走。
const vid = src => { const v = Object.assign(document.createElement('video'), { src, loop: true, muted: true, playsInline: true, preload: 'auto' });
  if (window.__rec) v.pause(); else v.play().catch(() => {});      // 錄影工具用自己的時鐘：影片不自己播，每格對時間（見 tick）
  return v; };
const farVid = vid('assets/far.mp4'), seaVid = vid('assets/sea.mp4');
const tFar = new THREE.VideoTexture(farVid), tSea = new THREE.VideoTexture(seaVid);
tSea.wrapS = tSea.wrapT = THREE.MirroredRepeatWrapping;   // 鏡頭晃到影片外：鏡射延伸，海的紋理會接下去（拉邊緣會變成一條條橫紋）
const tFarMask = TL.load('assets/far_mask.webp');
const plateU = { uMap: { value: tex('plate.webp', { clamp: true }) }, uMapD: { value: tex('plate_dusk.webp', { clamp: true }) }, uDusk: { value: 0 }, uVid: { value: tFar }, uSea: { value: tSea }, uMask: { value: tFarMask },
  uReady: { value: 0 }, uReadyS: { value: 0 }, uCloud: { value: 0 }, uT: { value: 0 }, uRot: { value: new THREE.Matrix3() }, uSize: { value: new THREE.Vector2() } };
farVid.addEventListener('loadeddata', () => { plateU.uReady.value = 1; });
seaVid.addEventListener('loadeddata', () => { plateU.uReadyS.value = 1; });
if (!q.get('noplate')) {
  placeCam(0, true); cam.updateMatrixWorld(true);
  const D = 6000, M = 1.08, h = 2 * D * Math.tan(THREE.MathUtils.degToRad(CAM.fov) / 2) * M, w = h * 16 / 9;
  plateU.uRot.value.setFromMatrix4(cam.matrixWorld); plateU.uSize.value.set(w / D, h / D);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: plateU, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      ${NOISE_GLSL}
      uniform sampler2D uMap, uMapD, uVid, uSea, uMask; uniform float uReady, uReadyS, uCloud, uT, uDusk; uniform mat3 uRot; uniform vec2 uSize; varying vec2 vUv;
      vec3 lin(vec3 v){ return mix(v/12.92, pow((v + 0.055)/1.055, vec3(2.4)), step(0.04045, v)); }   /* 影片貼圖 three 不會自動轉線性，自己轉 */
      void main(){
        vec3 pn = texture2D(uMap, vUv).rgb, p = mix(pn, texture2D(uMapD, vUv).rgb, uDusk); float m = texture2D(uMask, vUv).r;   /* 不在＝黃昏：換成從正午圖修的黃昏版（plate_dusk.webp）*/
        vec3 dv = uRot*vec3((vUv - 0.5)*uSize, -1.); float el = degrees(atan(dv.y, length(dv.xz)));
        float sky = smoothstep(-0.093, -0.05, el);                              /* 海平線以上＝天空 */
        vec2 su = 0.5 + (vUv - 0.5)*1.08;                                      /* sea.mp4 是切片鏡頭（不晃時）的畫面，底圖比畫面多 8% */
        /* 鏡頭晃到影片外面的那幾十個像素：貼圖設成鏡射延伸，不要露出底圖的靜止海 */
        vec3 vs = lin(texture2D(uSea, su).rgb);
        /* 影片裡零星的亮點（像螢火蟲，驗收 critic）換成旁邊的海色：比左右 9 像素都亮一截的孤點才換；橫向的浪線左右也亮，不受影響 */
        vec3 vl = lin(texture2D(uSea, su - vec2(9./1280., 0.)).rgb), vr = lin(texture2D(uSea, su + vec2(9./1280., 0.)).rgb);
        float lc = dot(vs, vec3(.3,.6,.1)), lr = max(dot(vl, vec3(.3,.6,.1)), dot(vr, vec3(.3,.6,.1)));
        vs = mix(vs, (vl + vr)*0.5, smoothstep(0.03, 0.25, (lc - lr)/max(lc, 1e-3)));
        /* 海影片是正午的：黃昏時用「影片÷正午圖」的比例（浪、白沫、閃光）乘在黃昏圖上 */
        vec3 sea = mix(mix(pn, vs, uReadyS), p*mix(vec3(1.), clamp(vs/max(pn, vec3(0.02)), 0.4, 2.5), uReadyS), uDusk);
        float cov = clamp((1. - lin(texture2D(uVid, vUv).rgb).g/0.8)/0.75, 0., 1.)*uReady;   /* far.mp4 的陸地：0.8＝晴，越暗＝雲影越深 */
        /* 思考（雲多）：多一層慢慢飄的大塊雲影，蓋在陸地和海上 */
        float cz = smoothstep(0.22, 0.62, vnoise(vUv*vec2(5., 9.) + vec2(uT*0.018, 0.)) * 0.65 + vnoise(vUv*vec2(13., 21.) + vec2(uT*0.03, 3.)) * 0.35)*uCloud;
        cov = max(cov, cz)*(1. - 0.85*uDusk);   /* 黃昏太陽已經下山：雲影收掉 */
        sea *= mix(vec3(1.), vec3(0.55, 0.64, 0.82), cz*0.9);
        vec3 land = p*mix(vec3(1.), vec3(0.50, 0.60, 0.84), cov*0.8);
        gl_FragColor = vec4(mix(mix(sea, p, sky), land, m), 1.);
        #include <colorspace_fragment>
      }` }));
  plate.position.copy(cam.position).add(cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(D)); plate.quaternion.copy(cam.quaternion);
  plate.renderOrder = -10; plate.frustumCulled = false; scene.add(plate);
} else scene.background = new THREE.Color('#7fb2e6');

// ── 走廊：沿螺旋的帶狀網格。uv＝（橫向公尺, 沿路公尺）÷ 貼圖邊長，貼圖的位移每格往後推 ──
const scrollers = [];   // { tex, len, axis }：每格 tex.offset[axis] = 里程 / len
function strip(offs, hFn, uvFn, material, o = {}) {
  const n = 220, pos = [], uv = [], col = [], idx = [], W = offs.length;
  for (let i = 0; i <= n; i++) { const th = TH0 + (TH1 - TH0) * i / n, s = th * R;
    offs.forEach((off, j) => { const v = onPath(s, off, hFn(off, j)); pos.push(v.x, v.y, v.z); const t = uvFn(off, s, j); uv.push(t[0], t[1]); const a = o.fade ? o.fade(off, s) : 1; col.push(1, 1, 1, a); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, b, a + 1, a + 1, b, b + 1)   /* 法線朝上 */; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (o.fade) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.castShadow = !!o.cast; m.frustumCulled = false; scene.add(m);
  m.receiveShadow = !!o.shadow;
  return m;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const basic = (map, o = {}) => WHITE ? new THREE.MeshBasicMaterial({ color: o.white || '#888', side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, ...o.mat });
const lit = (map, o = {}) => WHITE ? new THREE.MeshLambertMaterial({ color: o.white || '#888' }) : new THREE.MeshLambertMaterial({ map, ...o.mat });
// 近看補細節：貼圖解析度不夠的地方乘一層細顆粒（世界座標，跟著流）
function grain(material, amount, scale) {
  material.onBeforeCompile = sh => {
    sh.uniforms.uGrainOff = grainOff;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvG = uv;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; uniform vec2 uGrainOff; ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ vec2 g = (vG + uGrainOff)*${scale.toFixed(1)}; float n = vnoise(g)*0.5 + vnoise(g*2.3)*0.3 + vnoise(g*5.1)*0.2; diffuseColor.rgb *= 1. + (n - 0.5)*${amount.toFixed(2)}; }`);
  };
  return material;
}
const grainOff = { value: new THREE.Vector2() };

const ROAD_L = 2 * RW * 1.5;                                                   // 柏油貼圖：橫向＝整個路寬，縱向 1.5 倍
const tRoad = tex('asphalt.webp'); scrollers.push({ tex: tRoad, len: ROAD_L, axis: 'y' });
strip(range(-RW, RW, 6), () => 0, (off, s) => [(off + RW) / (2 * RW), s / ROAD_L], grain(lit(tRoad, { white: '#63656a' }), 0.16, 90), { shadow: 0.5 });
const GND_L = 5;                                                               // 草地貼圖：5 m 一塊
const tGnd = tex('ground.webp'); scrollers.push({ tex: tGnd, len: GND_L, axis: 'y' });
const gndUV = (off, s) => [off / GND_L, s / GND_L];
strip(range(RW, VERGE, 3).concat(range(VERGE + 3, VERGE + 60, 12)), groundH, gndUV, grain(lit(tGnd, { white: '#69a556', mat: { vertexColors: true, transparent: true } }), 0.12, 14),
  { shadow: 0.42, fade: off => 1 - sm(VERGE + 25, VERGE + 58, off) });                                                   // 海側路肩與斜坡（往外淡進遠景圖）
if (q.get('hill') === '1') strip(   // 岩壁頂的山坡面：低角度看是一片平的深綠，拿掉，改靠灌木圖卡蓋（?hill=1 可叫回來對照）
  range(-WALL - 70, -WALL - 0.05, 12), groundH, gndUV, grain(basic(tGnd, { white: '#5d9950', mat: { vertexColors: true, transparent: true, color: '#5f8a5c' } }), 0.12, 14),
  { fade: off => sm(-WALL - 66, -WALL - 30, off) });                                                                      // 山坡
const tGut = tRoad.clone();   // 跟路面共用同一張圖（只上傳一次）
 tGut.repeat.set(0.035, 1); tGut.offset.x = 0.2; scrollers.push({ tex: tGut, len: ROAD_L, axis: 'y' });
strip([-WALL, -RW + 0.06], () => 0.01, (off, s) => [(off + WALL) / (WALL - RW), s / ROAD_L], lit(tGut, { white: '#8f8a7c', mat: { color: '#c9c6bd' } }), { shadow: 0.5 });   // 山側邊溝（借柏油的一條）；多伸進路面下 6 cm，接縫不會透出後面的遠景圖
// 岩壁：正視貼圖＋高度圖。裂縫真的往山裡凹（頂點位移），表面的明暗用高度圖的坡度現算；兩者都跟著貼圖一起往後流
const WALL_L = (WALLH + 0.6) * 1.5;
const tWall = tex('wall.webp', { clampT: true }); scrollers.push({ tex: tWall, len: WALL_L, axis: 'x' });
{ // 影子：原本那條平的帶子留著只投影，不畫
  const m = strip([0, 1], (off, j) => j ? WALLH + 0.6 : -0.05, (off, s, j) => [s / WALL_L, j], basic(tWall, { white: '#a59b86', mat: { alphaTest: 0.5, color: '#e4e6ee', colorWrite: WHITE, depthWrite: WHITE } }), { cast: true }), p = m.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const th = TH0 + (TH1 - TH0) * Math.floor(i / 2) / 220, v = onPath(th * R, -WALL - (i % 2 ? 0.35 : 0), i % 2 ? WALLH + 0.6 : -0.05); p.setXYZ(i, v.x, v.y, v.z); }
  p.needsUpdate = true;
}
if (!WHITE) {
  const tWallH = TL.load('assets/wall_h.webp'); tWallH.wrapS = THREE.RepeatWrapping; tWallH.wrapT = THREE.ClampToEdgeWrapping; tWallH.anisotropy = 8;
  const sA = -14, sB = 150, NS = 900, NV = 36, sv = [], idx = [];
  for (let i = 0; i <= NS; i++) { const u = i / NS, s = sA + (sB - sA) * u * (0.35 + 0.65 * u);            // 近的切細、遠的切粗
    for (let j = 0; j <= NV; j++) sv.push(s, j / NV, 0); }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uMap: { value: tWall }, uH: { value: tWallH }, uOff: { value: tWall.offset }, uTint: TINT },
    vertexShader: /* glsl */`
      uniform sampler2D uH; uniform vec2 uOff; varying vec2 vUv; varying float vS;
      void main(){
        float s = position.x, v = position.y; vUv = vec2(s/${WALL_L.toFixed(3)} + uOff.x, v); vS = s;
        float hgt = texture2D(uH, vUv).r, edge = smoothstep(0., 0.06, v)*smoothstep(1., 0.9, v);
        float off = ${(-WALL).toFixed(2)} - 0.35*v - (1. - hgt)*0.36*edge, h = mix(-0.05, ${(WALLH + 0.6).toFixed(2)}, v);
        float th = s/${R.toFixed(1)}, rho = ${R.toFixed(1)} + off;
        gl_Position = projectionMatrix*viewMatrix*vec4(${R.toFixed(1)} - rho*cos(th), ${(-G * R).toFixed(3)}*th + h, -rho*sin(th), 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap, uH; uniform vec3 uTint; varying vec2 vUv; varying float vS;
      void main(){
        vec4 c = texture2D(uMap, vUv); if (c.a < 0.5) discard;
        vec2 e = vec2(1./340., 1./256.);
        float h0 = texture2D(uH, vUv).r, hx = texture2D(uH, vUv + vec2(e.x, 0.)).r - texture2D(uH, vUv - vec2(e.x, 0.)).r, hy = texture2D(uH, vUv + vec2(0., e.y)).r - texture2D(uH, vUv - vec2(0., e.y)).r;
        vec3 n = normalize(vec3(-hx*3.4, -hy*3.4, 1.));
        // 岩壁背對太陽：亮的是頭頂的天光與路面反上來的光（固定在岩壁自己的座標：x 沿路、y 朝上、z 朝路）
        float sky = max(dot(n, normalize(vec3(-0.30, 0.80, 0.52))), 0.), bounce = max(dot(n, normalize(vec3(0.2, -0.6, 0.77))), 0.);
        vec3 lightC = vec3(0.80, 0.82, 0.88)*0.56 + vec3(1.0, 0.99, 0.95)*sky*0.62 + vec3(1.0, 0.93, 0.80)*bounce*0.20;
        c.rgb *= lightC*mix(0.70, 1.05, smoothstep(0.05, 0.75, h0));       /* 凹進去的地方照不到天，暗下去 */
        gl_FragColor = vec4(c.rgb*uTint, 1.);
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; scene.add(m);
}
// 護欄：W 形鋼板照真的斷面拉出來（兩道凸稜、中間凹槽、有板厚），受光、接影子；柱子是真的方柱，中間夾一塊墊塊
const BEAM_L = 8;   // 貼圖＝兩個柱距
const tBeam = tex('beam.webp', { clampT: true }); scrollers.push({ tex: tBeam, len: BEAM_L, axis: 'x' });
{
  const B0 = 0.50, B1 = 0.86, T = 0.028;                                      // 梁的下緣、上緣、板厚
  const front = [[0.040, 0], [0.012, 0.05], [-0.040, 0.20], [-0.046, 0.27], [-0.028, 0.36], [0.012, 0.50], [-0.028, 0.64], [-0.046, 0.73], [-0.040, 0.80], [0.012, 0.95], [0.040, 1]];
  const prof = front.concat(front.slice().reverse().map(p => [p[0] + T, p[1]])); prof.push(prof[0]);           // 正面由下往上、背面由上往下，繞一圈
  strip(prof.map((p, j) => RAIL + p[0] + j * 1e-6), (off, j) => B0 + (B1 - B0) * prof[j][1], (off, s, j) => [s / BEAM_L, prof[j][1]],
    WHITE ? new THREE.MeshLambertMaterial({ color: '#d9d6cc', side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ map: tBeam, side: THREE.DoubleSide, color: '#f2f0ea' }), { cast: true, shadow: 0.5 });
}
const POST_GAP = 4, posts = new THREE.InstancedMesh(BufferGeometryUtils.mergeGeometries([new THREE.BoxGeometry(0.12, 0.9, 0.14).translate(0, 0.42, 0), new THREE.BoxGeometry(0.20, 0.26, 0.16).translate(0, 0.72, 0)]), WHITE ? new THREE.MeshLambertMaterial({ color: '#cfcbbf' }) : new THREE.MeshLambertMaterial({ map: tex('post.webp', { clamp: true }) }), Math.ceil(SPAN / POST_GAP));
posts.castShadow = true; posts.frustumCulled = false; scene.add(posts);

// ── 去背圖卡：草、花、灌木。位置在頂點著色器裡沿螺旋算，里程一動就整批往後流 ──
const CARD_GLSL = /* glsl */`
uniform float uDist, uTime, uWind; uniform vec3 uRight;
attribute vec4 aA;   // s0, 橫向 off, 高度 m, 圖集第幾格
attribute vec3 aB;   // 寬高比, 相位, 根部高度
varying vec2 vUv; varying float vY, vFar;
void main(){
  float s = mod(aA.x - uDist - (${S0.toFixed(1)}), ${SPAN.toFixed(1)}) + (${S0.toFixed(1)});
  float th = s/${R.toFixed(1)}, rho = ${R.toFixed(1)} + aA.y;
  vec3 base = vec3(${R.toFixed(1)} - rho*cos(th), ${(-G * R).toFixed(3)}*th + aB.z, -rho*sin(th));
  float grow = smoothstep(${(S0 + SPAN).toFixed(1)}, ${(S0 + SPAN - 18).toFixed(1)}, s);
  float h = aA.z*grow, y = position.y;
  // 風：根不動、越上面彎越多；一陣一陣（沿路推過去的慢波）加上自己的快抖
  float gust = 0.55 + 0.45*sin(uTime*0.6 - s*0.11 + aB.y);
  float bend = y*y*(0.10*gust + 0.035*sin(uTime*2.3 + aB.y*7.) + 0.012*sin(uTime*5.9 + aB.y*13.))*uWind*h;
  vec3 p = base + uRight*(position.x*h*aB.x + bend) + vec3(0., y*h - bend*0.25, 0.);
  vUv = vec2((mod(aA.w, 3.) + uv.x)/3., (aA.w < 2.5 ? 0.5 : 0.) + uv.y*0.5);
  vY = y; vFar = smoothstep(45., 150., s);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}`;
const cardU = { uDist: { value: 0 }, uTime: { value: 0 }, uWind: { value: 1 }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uMap: { value: tex('plants.webp', { clamp: true }) }, uTint: TINT };
{
  const A = [], B = [];
  const put = (s, off, h, cell, baseH) => { A.push(s, off, h, cell); B.push(1, rnd() * 6.283, baseH ?? groundH(off)); };
  for (let s = S0; s < S0 + SPAN; s += 0.55) {
    // 海側：護欄外一排芒草，護欄腳下小花，斜坡上灌木
    const clump = Math.sin(s * 0.21) + Math.sin(s * 0.083 + 2) > 0.1;   // 芒草一叢一叢，中間留空看得到海
    if (clump && rnd() < 0.75) put(s + rnd() * 0.5, RAIL + 0.6 + rnd() * 1.6, 1.3 + rnd() * 0.9, Math.floor(rnd() * 3));
    if (clump && rnd() < 0.35) put(s + rnd() * 0.5, RAIL + 2.0 + rnd() * 2.5, 1.4 + rnd() * 1.0, Math.floor(rnd() * 3));
    if (!clump && rnd() < 0.7) put(s + rnd() * 0.5, RAIL + 0.6 + rnd() * 2.5, 0.8 + rnd() * 0.6, 5);
    if (!clump && rnd() < 0.4) put(s + rnd() * 0.5, RAIL + 0.5 + rnd() * 1.2, 0.6 + rnd() * 0.45, Math.floor(rnd() * 3));   // 空檔也留矮芒草：看得到海，但不像缺一塊（驗收 critic pose_ll）
    if (rnd() < 0.75) put(s + rnd() * 0.5, RW + 0.12 + rnd() * (RAIL - RW - 0.2), 0.32 + rnd() * 0.3, rnd() < 0.6 ? 3 : 4);
    if (rnd() < 0.35) put(s + rnd() * 0.5, RAIL + 0.25 + rnd() * 0.5, 0.45 + rnd() * 0.35, rnd() < 0.5 ? 3 : 4);
    if (rnd() < 0.5) put(s + rnd() * 0.5, VERGE + 1 + rnd() * 18, 1.3 + rnd() * 1.6, 5);
    // 山側：岩壁腳的花草，岩壁頂的灌木與芒草
    if (rnd() < 0.7) put(s + rnd() * 0.5, -WALL + 0.12 + rnd() * (WALL - RW - 0.3), 0.3 + rnd() * 0.45, rnd() < 0.45 ? 3 : 4);
    if (rnd() < 0.8) put(s + rnd() * 0.5, -WALL - 0.5 - rnd() * 1.5, 1.0 + rnd() * 1.1, rnd() < 0.7 ? 5 : Math.floor(rnd() * 3), WALLH + 0.15);
    put(s + rnd() * 0.5, -WALL - 2.2 - rnd() * 5, 1.6 + rnd() * 1.6, 5); put(s + rnd() * 0.5, -WALL - 6 - rnd() * 10, 2.0 + rnd() * 2.2, 5);
    // 岩壁頂的山坡從低角度看是一大片斜的平面：灌木排密一點，把它蓋成一叢一叢的樹林
    put(s + rnd() * 0.5, -WALL - 1.0 - rnd() * 4, 1.4 + rnd() * 1.4, 5); put(s + rnd() * 0.5, -WALL - 4 - rnd() * 8, 1.8 + rnd() * 2.0, 5); if (rnd() < 0.7) put(s + rnd() * 0.5, -WALL - 12 - rnd() * 14, 2.4 + rnd() * 2.6, 5);
  }
  const g = new THREE.InstancedBufferGeometry(), q0 = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.index = q0.index; g.setAttribute('position', q0.attributes.position); g.setAttribute('uv', q0.attributes.uv);
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 3));
  g.instanceCount = A.length / 4;
  const cards = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: cardU, side: THREE.DoubleSide, vertexShader: CARD_GLSL,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec3 uTint; varying vec2 vUv; varying float vY, vFar;
      void main(){ vec4 c = texture2D(uMap, vUv); if (c.a < 0.5) discard;
        c.rgb *= mix(0.72, 1.0, smoothstep(0., 0.35, vY));                    // 根部暗一點：貼地
        c.rgb = mix(c.rgb, vec3(0.62, 0.78, 0.86), vFar*0.22);               // 遠處帶一點空氣
        c.rgb *= uTint;
        gl_FragColor = vec4(${WHITE ? 'vec3(0.45, 0.62, 0.36)' : 'c.rgb'}, 1.);
        #include <colorspace_fragment>
      }` }));
  cards.frustumCulled = false; scene.add(cards);
  window.__cards = g.instanceCount;
}

// ── 鳳凰木：整棵的側面圖卡＋幾片橫在路上方的枝葉卡（影子會落在路上）──
const trees = [], tinted = [];   // tinted：黃昏時 color 跟著 TINT
{
  const mTree = new THREE.MeshBasicMaterial({ map: tex('tree.webp', { clamp: true }), alphaTest: 0.5, side: THREE.DoubleSide });
  const mBr = new THREE.MeshBasicMaterial({ map: tex('branch.webp', { clamp: true }), alphaTest: 0.5, side: THREE.DoubleSide });
  tinted.push(mTree, mBr);
  const TS = 200; let s = -30;
  while (s < TS - 30) {
    const g = new THREE.Group(), size = 0.9 + rnd() * 0.5, card = new THREE.Mesh(new THREE.PlaneGeometry(15, 10).translate(-2.6, 5, 0), mTree);
    g.add(card);   // 整棵的圖卡側對太陽，影子會變一條線：影子交給下面橫著的枝葉卡
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 5.0), mBr); b.position.set(-1.5 - rnd() * 7.5, 6.6 + rnd() * 1.6, (rnd() - 0.5) * 9); b.rotation.set(-Math.PI / 2 + 0.35 + rnd() * 0.45, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.6, 'YXZ');   /* 往鏡頭這邊傾，遠看是一片葉子不是一條線 */ b.castShadow = true; g.add(b); }
    g.scale.setScalar(size); g.userData = { s0: s, off: -WALL - 2.2 - rnd() * 2, span: TS }; scene.add(g); trees.push(g);
    s += 30 + rnd() * 22;
  }
}

// ── 飄落的鳳凰花瓣（小尺度的動作）：在鏡頭前的一個盒子裡循環，往後流、往海那邊飄 ──
const petalU = { uT: { value: 0 }, uDist: { value: 0 }, uPx: { value: innerHeight }, uAmt: { value: 1 } };   // uAmt：花瓣量（1＝平常，執行中 3）
{
  const N = 300, a = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) a[i] = rnd();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(a, 3));
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: petalU, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      uniform float uT, uDist, uPx, uAmt; attribute vec3 aR; varying float vS; varying float vA;
      void main(){
        float s = mod(aR.x*60. - uDist - uT*0.6, 60.) - 6.;                      // 沿路 −6 … 54 m
        float fall = mod(aR.y*7. - uT*(0.5 + aR.z*0.5), 7.);                    // 高度 0 … 7 m，慢慢落
        float off = -5. + aR.z*9. + (7. - fall)*0.5 + sin(uT*1.3 + aR.x*40.)*0.35;   // 從山側往海側飄
        float th = s/${R.toFixed(1)}, rho = ${R.toFixed(1)} + off;
        vec3 p = vec3(${R.toFixed(1)} - rho*cos(th), ${(-G * R).toFixed(3)}*th + fall, -rho*sin(th));
        vec4 mv = viewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*mv;
        vS = 0.6 + 0.4*sin(uT*6. + aR.y*50.);                                  // 翻面：忽亮忽暗
        vA = aR.x*6.28 + uT*(0.8 + aR.z);                                       // 花瓣邊落邊轉
        gl_PointSize = uPx*0.055*(0.7 + aR.y*0.6)/max(-mv.z, 0.5) * step(fract(aR.z*91.7)*3.3, uAmt);   // 只顯示前 uAmt/3.3 的花瓣
      }`,
    fragmentShader: /* glsl */`
      varying float vS; varying float vA;
      void main(){ vec2 d = gl_PointCoord - 0.5; d = mat2(cos(vA), -sin(vA), sin(vA), cos(vA))*d;   /* 花瓣形：斜的長橢圓、一頭尖、邊緣軟，不是圓點（驗收 critic） */
        d.x *= 2.2 + (1. - vS)*2.0; d.y *= 1.0 + 0.6*smoothstep(-0.3, 0.4, d.y); float r = dot(d, d); if (r > 0.16) discard;
        gl_FragColor = vec4(mix(vec3(0.62, 0.12, 0.05), vec3(0.95, 0.36, 0.12), vS*(1. - r*3.)), 1. - smoothstep(0.08, 0.16, r));
        #include <colorspace_fragment>
      }` }));
  pts.frustumCulled = false; scene.add(pts);
}

// ── 滑板手（真 3D）──
const skater = makeSkater(); const skWrap = new THREE.Group(); skWrap.add(skater.root); scene.add(skWrap);
if (q.get('bare')) { skWrap.visible = false; scene.traverse(o => { const u = o.material && o.material.uniforms; if (u && (u === cardU || u === petalU)) o.visible = false; }); }   // 只留路、護欄、岩壁、樹：拿去給影片模型當輸入圖用
skater.root.traverse(o => o.layers.enable(HERO_LAYER));
let skaterReady = q.get('skater') === 'box';
if (!skaterReady) new GLTFLoader().load('models/skater_girl.glb', async g => {
  try { if (skater.attachModel(g.scene)) { skater.attachClips(await (await fetch('models/walk-clips.json')).json()); skater.attachSkate(await (await fetch('models/skate-clips.json')).json()); } } catch (e) { console.warn('skater', e); }
  skater.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } o.layers.enable(HERO_LAYER); }); skaterReady = true;
}, undefined, () => { skaterReady = true; });

// ── 模擬 ──
const states = createStates(q), post = createPost(renderer, { dither: 1 });
post.setSize(innerWidth, innerHeight);
// 主角融入（themes/_lib/integrate.js）：她是算的、背景是畫的。黑位實測（2026-12-10，畫面最暗 0.5%）：背景暗部偏藍（B≈0.04），她的暗部是中性灰（B≈0.015），亮度差不多 → 只補藍。白天、黃昏各一組，跟 dusk 內插
const INTEG = q.get('integ') !== '0', BLACK = { day: [0, 0.002, 0.022], dusk: [0, 0, 0.014] };
const integ = createIntegrate(renderer, INTEG ? { wrap: 0.35, wrapRadius: 10, soften: 0.3, black: BLACK.day.slice() } : {});
integ.setSize(innerWidth, innerHeight);
const contact = createContactShadow({ radius: 0.28, stretch: 2.4, opacity: 0.65, softness: 0.75 }), ROAD_N = new THREE.Vector3(0, 1, -G).normalize();
if (INTEG) scene.add(contact.mesh);
const sim = { t: 0, dist: +(q.get('d') || 0), v: q.get('v') != null ? SPEED : states.cur.speed, ph: 0, lean: 0, pushT: 0.5, rel: 0, relV: 0, vc: 0, base: 0 };
sim.vc = sim.base = sim.v;
// 她在畫面裡的前後（2026-12-10 用戶：踢之前要慢下來、踢出去要衝遠一點）：
// rel＝她比原位往前多少公尺，看「現在速度落在蹬地速度～最高速之間的哪裡」：
// 最高速時在前方 REL_FAR（用戶指定的前紅圈，約蹬地處前 5 m），滑行掉速慢慢退回，掉到該蹬地時在 REL_NEAR（靠近鏡頭）。
// 蹲低衝坡（暴風）也算高速，待在前面；停下來回原位。rel 用彈簧追過去，鏡頭速度由 rel 反推（路面照鏡頭速度捲）。
const REL_NEAR = -0.5, REL_FAR = 4.5, REL_W = 0.9;
// 滑行：沒蹬就慢慢掉到目標的 COAST 倍；掉到 KICK 倍以下就蹬；蹬地把速度推回目標的 PEAK 倍
const COAST = 0.8, KICK = 0.87, PEAK = 1.08;
const MIRROR = q.get('mirror') !== '0';   // 鏡像：她面向海（goofy），不在時才走得到海側的護欄坐下
const STILL = !!q.get('still'), tmp = new THREE.Vector3(), o3 = new THREE.Object3D();
// 受光的近景（路、草地、護欄）在黃昏時也乘一層，草地的黃綠才壓得下來
const litMats = []; scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.isMeshLambertMaterial && !litMats.some(x => x.m === m)) litMats.push({ m, c: m.color.clone() }); });
const tmpC = new THREE.Color();
const DUSK = { sun: new THREE.Color('#ff9c66'), sky: new THREE.Color('#9488d8'), gnd: new THREE.Color('#6c5a78'), tint: new THREE.Vector3(0.72, 0.58, 0.70) };
function tick(dt) {
  states.update(dt); const c = states.cur, st = skater.st;
  sim.t += dt; const t = sim.t, k = x => 1 - Math.exp(-x * dt);
  // 速度：下坡自己滑，起步與偶爾補一腳用蹬的；停下來用腳煞；坐在護欄上時要先站起來才走
  const goal = st.off ? 0 : (q.get('v') != null ? SPEED : c.speed), cruising = goal > 0.1;
  let braking = false;
  if (cruising && c.tuck >= 0.3) {   // 蹲低衝坡：靠重力，不蹬
    sim.v += (goal - sim.v) * k(goal > sim.v ? 0.22 : 0.5);
  } else if (cruising) {
    if (sim.v < goal * 0.5 && goal > sim.v + 0.5) skater.startPush(3);
    else if (sim.v < goal * (KICK - 0.03 * sim.pushT)) { skater.startPush(2); sim.pushT = rnd(); }   // 門檻每次差一點，節奏不機械
    if (st.drive > 0) sim.v += st.drive * 4.0 * Math.max(0, goal * PEAK - sim.v) * dt;              // 只有腳著地那一段在加速
    else if (sim.v > goal * PEAK) sim.v += (goal * PEAK - sim.v) * k(0.25);                         // 換狀態變慢時慢慢收回來（太快會衝到鏡頭前）
    else sim.v += (goal * COAST - sim.v) * k(0.12);                                                  // 滑行慢慢掉速
  } else { braking = sim.v > 0.3; sim.v = Math.max(0, sim.v - (1.2 + 0.35 * sim.v) * dt * (sim.v > 0.3 ? 1 : 0.5)); sim.pushT = 0.5; }
  const stopped = !cruising && sim.v < 0.3;
  // 鏡頭像被彈簧拉著跟她（臨界阻尼）；路面照鏡頭的速度捲，她在畫面裡的前後由 rel 決定
  sim.base += ((cruising ? goal : 0) - sim.base) * k(0.35);   // 目標速度慢慢跟（換狀態時不會一下甩到另一頭）
  const fast = c.tuck >= 0.3 ? 1 : sm(KICK - 0.01, 0.99, sim.v / Math.max(sim.base, 0.5));
  const relT = cruising ? REL_NEAR + (REL_FAR - REL_NEAR) * fast : 0;
  const r0 = sim.rel; sim.relV += (REL_W * REL_W * (relT - sim.rel) - 2 * REL_W * sim.relV) * dt; sim.rel += sim.relV * dt;
  sim.vc = sim.v - (sim.rel - r0) / Math.max(dt, 1e-4);
  sim.dist += sim.vc * dt; const d = sim.dist;
  for (const s of scrollers) s.tex.offset[s.axis] = (d / s.len) % 1;
  grainOff.value.set(0, (d / ROAD_L) % 64);
  cardU.uDist.value = d % SPAN; cardU.uTime.value = t; cardU.uWind.value = c.wind;
  petalU.uT.value = t; petalU.uDist.value = d % 60; petalU.uPx.value = innerHeight; petalU.uAmt.value = c.petal;
  for (let i = 0; i < posts.count; i++) { const s = ((i * POST_GAP - d - S0) % SPAN + SPAN) % SPAN + S0; onPath(s, RAIL + 0.15, -0.06, o3.position); o3.rotation.set(0, -s / R, 0); o3.updateMatrix(); posts.setMatrixAt(i, o3.matrix); }
  posts.instanceMatrix.needsUpdate = true;
  if (window.__rec && farVid.duration && !farVid.seeking) farVid.currentTime = t % farVid.duration;
  if (window.__rec && seaVid.duration && !seaVid.seeking) seaVid.currentTime = t % seaVid.duration;
  // 光：太陽強弱與雲影（思考時一陣一陣暗下來）；天光補一點，影子不會黑掉
  const gust = c.cloud * (0.55 + 0.45 * Math.sin(t * 0.21) * Math.sin(t * 0.077 + 1));
  sun.intensity = 2.5 * c.sun * (1 - 0.55 * gust); hemi.intensity = 1.57 * (1 + 0.22 * (1 - Math.min(1, c.sun)) + 0.15 * gust);
  plateU.uCloud.value = c.cloud; plateU.uT.value = t; plateU.uDusk.value = c.dusk;
  // 黃昏：太陽壓低轉橘（方向不變，還是右後方，跟黃昏圖的山後夕陽同一邊），天光轉藍紫，不受光的近景乘一層粉紫
  sun.color.set('#fff5d6').lerp(DUSK.sun, c.dusk); sun.intensity *= 1 - 0.55 * c.dusk;
  hemi.color.set('#aab6ff').lerp(DUSK.sky, c.dusk); hemi.groundColor.set('#8a9a78').lerp(DUSK.gnd, c.dusk); hemi.intensity *= 1 - 0.12 * c.dusk;
  for (const L of litMats) L.m.color.copy(L.c).multiply(tmpC.setRGB(1 - 0.18 * c.dusk, 1 - 0.30 * c.dusk, 1 - 0.16 * c.dusk));
  TINT.value.set(1, 1, 1).lerp(DUSK.tint, c.dusk); for (const m of tinted) m.color.setRGB(TINT.value.x, TINT.value.y, TINT.value.z);
  Object.assign(post.params, { exposure: c.exposure, sat: c.sat, warm: c.warm, cool: c.cool });
  // 滑板手：左右刻滑（一個 S 約 30 m），過彎內傾
  // 左右刻滑幅度 ×0.75（2026-12-10 用戶：左右偏移略減）
  const om = 2 * Math.PI * sim.v / 30, amp = 0.75 * c.carve * Math.min(1, sim.v / 3); sim.ph = (sim.ph + om * dt) % 6.283;
  const off = -0.25 + amp * Math.sin(sim.ph), aDot = amp * Math.cos(sim.ph) * om, latAcc = sim.v * sim.v / R - amp * Math.sin(sim.ph) * om * om;
  sim.lean += (THREE.MathUtils.clamp(Math.atan(latAcc / 9.81), -0.5, 0.5) - sim.lean) * k(6);
  onPath(sim.rel, off, 0, skWrap.position);
  const MS = MIRROR ? -1 : 1; skWrap.scale.x = MS;
  skater.update(dt, t, { speed: sim.v, spin: sim.v * dt / 0.029, yaw: MS * Math.atan2(-aDot, Math.max(sim.v, 0.01)), pitch: -Math.atan(G), lean: -MS * sim.lean,
    carve: THREE.MathUtils.clamp(-MS * latAcc / 3.5, -1, 1), tuck: c.tuck * Math.min(1, sim.v / 6), braking, stopped,
    look: states.state === 'waiting', sit: MIRROR && states.state === 'absent' && sim.v < 0.05, dRail: RAIL - off, wind: c.wind, cph: q.get('cph') === '0' ? null : sim.ph / 6.283 });   // 動捕片段跟著刻滑相位走；?cph=0 看舊的（片段自己播）
  if (INTEG) {
    contact.place(tmp.copy(skWrap.position).addScaledVector(ROAD_N, 0.004), ROAD_N, Math.PI / 2 + MS * Math.atan2(-aDot, Math.max(sim.v, 0.01)), st.sitE * 2);
    for (let i = 0; i < 3; i++) integ.params.black[i] = BLACK.day[i] + (BLACK.dusk[i] - BLACK.day[i]) * c.dusk;
  }
  // 鏡頭：不在時退後、往海那邊挪（她坐在護欄上）；等你時往前靠一點
  camAdd.s = -2.2 * st.sitE + 0.8 * st.look; camAdd.off = 1.3 * st.sitE; camAdd.h = -0.15 * st.sitE;
  placeCam(STILL ? 0 : t);
  cam.updateMatrixWorld(true); cardU.uRight.value.set(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
  for (const g of trees) { const u = g.userData, s = ((u.s0 - d + 30) % u.span + u.span) % u.span - 30; onPath(s, u.off, WALLH + 0.3, g.position); g.rotation.y = -s / R + Math.sin(t * 0.5 + u.s0) * 0.012 * c.wind; }
  camRoll.v = STILL ? 0 : -sim.lean * 0.03 * Math.min(1, sim.v / 4) + Math.sin(t * 0.4) * 0.0015;   // 晃動縮到約四成（2026-12-10 用戶：晃太多）
}
function render() { renderer.setRenderTarget(post.target); renderer.render(scene, cam); integ.apply(scene, cam, post.target); post.render(sim.t); }
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight); integ.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

// ── 迴圈：30 fps 上限；wpPause／分頁隱藏時停 ──
const clock = { last: performance.now(), acc: 0 }; let paused = false;
window.wpPause = on => { paused = !!on; };
const stat = { frameMs: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  if (paused || document.hidden) { clock.last = now; return; }
  const dt = Math.min(0.1, (now - clock.last) / 1000); clock.last = now;
  clock.acc += dt; if (clock.acc < 1 / 30 - 0.002) return;
  const step = clock.acc; clock.acc = 0; const t0 = performance.now();
  tick(step); render(); stat.frameMs += (performance.now() - t0 - stat.frameMs) * 0.05;
}
if (states.state === 'absent' && MIRROR) { skater.st.sit = 1; skater.st.snapSit = true; sim.v = 0; }
tick(1 / 30); render(); requestAnimationFrame(frame);
window.theme = { scene, cam, renderer, sim, skater, CAM, stat, states, post, integ, contact, STATES: states.STATES, PARAMS: states.PARAMS, CONFIG: states.CONFIG,
  applyState: states.applyState, setSessions: states.setSessions, requestState: states.applyState, get ready() { return skaterReady; },
  step(dt = 1 / 30, n = 1, snap = false) {
    if (snap) { states.snap(); sim.v = sim.vc = sim.base = states.cur.speed; sim.rel = sim.relV = 0; if (states.state === 'absent' && MIRROR) { skater.st.sit = 1; skater.st.snapSit = true; } }
    for (let i = 0; i < n; i++) tick(dt); render();
  },
  bench(n = 120) { const gl = renderer.getContext(), px = new Uint8Array(4); const t0 = performance.now(); for (let i = 0; i < n; i++) { tick(1 / 30); render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t0) / n; } };
window.__three = { renderer, scene, cam };   // 量效能用
window.__ready = true;
