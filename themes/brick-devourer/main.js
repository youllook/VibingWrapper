// 吞噬者積木版（brick-devourer）
// 黃昏的積木海：左邊一堆半沉在水裡的積木礁石，右邊同一批積木疊成海洋吞噬者 —— 兩條拱起的觸手＋中間張開的巨口。
// 礁石堆的磚數比吞噬者少一塊：吞噬者永遠差最後一塊（左上的「眼」），執行中就崩回礁石、再長出來，一直循環。
// 前景一艘積木小漁船，吞噬者越完整，船就越被吸向那張嘴。
// 搬運引擎沿用拆塔蓋城（swap-build）；做法參考 3d-construction-sequence 技能（MengTo/Skills，MIT）。
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const P = {
  res: q.has('res') ? +q.get('res') : 0.5,
  tscale: q.has('tscale') ? +q.get('tscale') : 1,
};

// ---------- 渲染器、場景 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(P.res);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0a868, 40, 150);   // 海面遠處融進地平線
const cam = new THREE.PerspectiveCamera(26, 16 / 9, 1, 300);

const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x1e4a78, 1.0);
const sun = new THREE.DirectionalLight(0xffe0c0, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 12, bottom: -12, near: 1, far: 80 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4; sun.shadow.blurSamples = 12;
scene.add(hemi, sun, sun.target);

function canvasTex(w, h, paint, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const M4tmp = new THREE.Matrix4();

// ---------- 幾何小工具 ----------
// 圓角方塊：把方塊頂點往內縮再沿法線推出半徑，邊角就是圓的（塑膠積木的柔邊）
function roundBox(sx, sy, sz, r, seg = 4) {
  const g = new THREE.BoxGeometry(sx, sy, sz, seg, seg, seg), p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const ix = sx / 2 - r, iy = sy / 2 - r, iz = sz / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(THREE.MathUtils.clamp(v.x, -ix, ix), THREE.MathUtils.clamp(v.y, -iy, iy), THREE.MathUtils.clamp(v.z, -iz, iz));
    const d = v.clone().sub(c); if (d.lengthSq() > 0) v.copy(c.add(d.normalize().multiplyScalar(r)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
function merge(list) {   // 只合併 position／normal／uv
  const out = { position: [], normal: [], uv: [] };
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    for (const k in out) out[k].push(...g.attributes[k].array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  return g;
}
// 1×1 積木：圓角方塊＋頂上一顆凸點
function brickGeo(size) {
  const body = roundBox(size * 0.97, size * 0.97, size * 0.97, size * 0.05);
  const stud = new THREE.CylinderGeometry(size * 0.3, size * 0.3, size * 0.18, 20); stud.translate(0, size * 0.485 + size * 0.09, 0);
  return merge([body, stud]);
}

// ---------- 海：一格格半透明藍色水磚，各自上下浮 ----------
const seaU = { uTime: { value: 0 }, uAmp: { value: 1 } };
const WAVE_GLSL = 'float tw(vec2 p,float t){return (.05*sin(p.x*.9+t*1.3)+.04*sin(p.y*1.1-t*1.+p.x*.3)+.025*sin((p.x+p.y)*2.1+t*2.2));}';
const tw = (x, z, t) => (0.05 * Math.sin(x * 0.9 + t * 1.3) + 0.04 * Math.sin(z * 1.1 - t + x * 0.3) + 0.025 * Math.sin((x + z) * 2.1 + t * 2.2)) * seaU.uAmp.value;
function waveMat(opts) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaU.uTime; sh.uniforms.uAmp = seaU.uAmp;
    sh.vertexShader = 'uniform float uTime,uAmp;\n' + WAVE_GLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        transformed.y += tw(vec2(instanceMatrix[3].x, instanceMatrix[3].z), uTime) * uAmp;
      #endif`);
    // 水磚透光：斜看時邊緣亮（菲涅耳），像玻璃磚吃到天光
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `
      { float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); gl_FragColor.rgb += diffuseColor.rgb * .25 + fr * .06; }
      #include <dithering_fragment>`);
  };
  return m;
}
const TS = 1.0, SEA_X = 28, SEA_Z0 = -75, SEA_Z1 = 15;
const tileGeo = roundBox(TS * 0.965, 0.3, TS * 0.965, 0.035, 2); tileGeo.translate(0, -0.15, 0);
const seaMat = waveMat({ color: 0x2460a0, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.8, envMapIntensity: 1.3 });
const NX = Math.round(2 * SEA_X / TS), NZ = Math.round((SEA_Z1 - SEA_Z0) / TS);
const tiles = new THREE.InstancedMesh(tileGeo, seaMat, NX * NZ);
tiles.receiveShadow = true; tiles.frustumCulled = false;
{
  let n = 0; const c = new THREE.Color();
  for (let a = 0; a < NX; a++) for (let b = 0; b < NZ; b++) {
    const x = -SEA_X + (a + 0.5) * TS, z = SEA_Z0 + (b + 0.5) * TS;
    M4tmp.makeTranslation(x, 0, z); tiles.setMatrixAt(n, M4tmp);
    const k = rnd();
    c.setRGB(1, 1, 1).multiplyScalar(0.82 + k * 0.32);
    if (k > 0.93) c.setRGB(1.25, 1.3, 1.35);   // 少數幾格比較亮（反光）
    tiles.setColorAt(n++, c);
  }
}
scene.add(tiles);
// 水底：深藍，讓透明水磚有深度；水下的積木也看得到
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * SEA_X, SEA_Z1 - SEA_Z0), new THREE.MeshStandardMaterial({ color: 0x0a2c50, roughness: 1 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, -1.7, (SEA_Z0 + SEA_Z1) / 2); scene.add(floor);
// 水磚以外的遠海：一整片同色反光面，霧把它融進地平線
const farSea = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), new THREE.MeshStandardMaterial({ color: 0x2460a0, roughness: 0.1, envMapIntensity: 1.3 }));
farSea.rotation.x = -Math.PI / 2; farSea.position.set(0, -0.06, SEA_Z0 - 100); scene.add(farSea);
for (const s of [-1, 1]) {
  const side = farSea.clone(); side.scale.set(0.25, (SEA_Z1 - SEA_Z0) / 200, 1); side.position.set(s * (SEA_X + 50), -0.06, (SEA_Z0 + SEA_Z1) / 2); scene.add(side);
}

// ---------- 兩種布局 ----------
const S = 0.6, AX = -5.0, AZ = 1.2, BX = 4.9, BZ = 1.0;
// B：吞噬者（格點：i 左右、y 高、j 前後；j=0 是面向鏡頭的最前排）
const Bmap = new Map();
const addB = (i, y, j, shade = 1) => { if (y < 0) return; const k = i + ',' + y + ',' + j; if (!Bmap.has(k)) Bmap.set(k, [i, y, j, shade]); };
const inArch = (cx, cy, r, leg) => cx <= r && (cy <= leg || Math.hypot(cx, cy - leg) <= r);
// 巨口：一圈厚拱，往後延伸 4 排；最後一排把洞封起來當喉嚨（暗）
for (let i = -4; i <= 4; i++) for (let y = 0; y <= 8; y++) for (let j = 0; j <= 3; j++) {
  const cx = Math.abs(i), cy = y + 0.5;
  if (!inArch(cx, cy, 3.6, 3)) continue;
  const inner = inArch(cx, cy, 1.7, 3);
  if (inner && j < 3) continue;
  addB(i, y, j, inner ? 0.22 : (j > 0 && inArch(cx, cy, 2.7, 3) ? 0.5 : 1));
}
// 背：嘴後面隆起的半個殼（只放外殼）
{
  const inside = (i, y, j) => (i / 4.3) ** 2 + ((y + 0.5) / 7.4) ** 2 + ((j - 3) / 3.8) ** 2 <= 1;
  for (let i = -5; i <= 5; i++) for (let y = 0; y <= 8; y++) for (let j = 4; j <= 7; j++) {
    if (!inside(i, y, j)) continue;
    if ([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]].some(([a, b, c]) => !inside(i + a, y + b, j + c))) addB(i, y, j, 0.85);
  }
}
// 觸手：從嘴的肩膀拱起、高過嘴，再插回海裡（二次貝茲曲線，截面 2×2）
for (const s of [-1, 1]) {
  const p0 = [s * 3.2, 4.8], p1 = [s * 5.4, 12.6], p2 = [s * 9.6, -0.5];
  for (let t = 0; t <= 1; t += 0.004) {
    const u = 1 - t, x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
    const tx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), ty = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]), l = Math.hypot(tx, ty);
    for (const d of [-0.5, 0.5]) for (const j of [1, 2]) addB(Math.round(x - ty / l * d), Math.floor(y + tx / l * d), j);
  }
  // 觸手腳邊、嘴的肩膀：幾塊踏階（之後長苔）
  for (const [i, y, j] of [[9, 0, 0], [9, 0, 3], [10, 0, 1], [10, 0, 2], [8, 0, 0], [8, 0, 3], [5, 0, 0], [5, 0, 1], [5, 1, 0], [6, 0, 0], [5, 0, 2]]) addB(s * i, y, j, 1);
}
const B = [...Bmap.values()];
// 永遠缺的那一塊：嘴前排、左肩最高那塊（吞噬者的「眼」）
{
  let k = -1;
  B.forEach((p, n) => { if (p[0] === -3 && p[2] === 0 && (k < 0 || p[1] > B[k][1])) k = n; });
  B.push(B.splice(k, 1)[0]);
}
const toB = (p) => new THREE.Vector3(BX + p[0] * S, (p[1] + 0.5) * S + 0.02, BZ + (2 - p[2]) * S);
// A：半沉在海裡的礁石堆 —— 由下往上、由內往外填成一個錐，底下兩層在水面下
const A = [];
{
  const cand = [];
  for (let i = -8; i <= 8; i++) for (let j = -7; j <= 7; j++) for (let y = 0; y < 16; y++) {
    const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, noise = n - Math.floor(n);
    cand.push([i, y, j, y + Math.hypot(i, j * 1.15) * 0.85 + noise * 1.6]);
  }
  cand.sort((a, b) => a[3] - b[3]);
  for (let k = 0; k < B.length - 1; k++) A.push(cand[k]);
}
const A_BASE = -0.75;
const toA = (p) => new THREE.Vector3(AX + p[0] * S, (p[1] + 0.5) * S + A_BASE, AZ + p[2] * S);
const SLOTS = { A: A.map(toA), B: B.map(toB) };
const SHADE = { A: A.map(() => 1), B: B.map(p => p[3]) };
const N = SLOTS.A.length;
const KEY = SLOTS.B.length - 1, keyPos = SLOTS.B[KEY];
// 蓋的順序：低的先，同層沿著繞圈掃；拆的順序反過來
function buildOrder(side) {
  const c = side === 'A' ? new THREE.Vector3(AX, 0, AZ) : new THREE.Vector3(BX, 0, BZ);
  return SLOTS[side].map((p, s) => [s, Math.round(p.y / S) * 10 + (Math.atan2(p.z - c.z, p.x - c.x) + Math.PI) / (2 * Math.PI)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
const ORDER = { A: buildOrder('A'), B: buildOrder('B').filter(s => s !== KEY) };

// ---------- 積木 ----------
const BRICK_GEO = brickGeo(S);
const brickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, envMapIntensity: 0.9 });
const bricks = new THREE.InstancedMesh(BRICK_GEO, brickMat, N);
bricks.castShadow = bricks.receiveShadow = true; bricks.frustumCulled = false;
bricks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(bricks);
// 灰白為主，偏暖偏冷一點；約一成是苔綠
const baseC = [], tmpC = new THREE.Color(), warm = new THREE.Color(1.6, 1.0, 0.55);
for (let i = 0; i < N; i++) {
  const h = Math.sin(i * 91.7) * 43758.5, r = h - Math.floor(h);
  const h2 = Math.sin(i * 37.3 + 4) * 9137.1, r2 = h2 - Math.floor(h2);
  baseC.push(r2 < 0.11 ? new THREE.Color().setHSL(0.2 + r * 0.03, 0.62, 0.42) : new THREE.Color().setHSL(0.08 + r * 0.5, 0.04 + r2 * 0.05, 0.72 + r * 0.16));
  bricks.setColorAt(i, baseC[i]);
}
const brick = [];
const occ = { A: SLOTS.A.map((_, i) => i), B: SLOTS.B.map(() => -1) };   // 位置 → 磚
for (let i = 0; i < N; i++) brick.push({ side: 'A', slot: i, pos: SLOTS.A[i].clone(), fly: null, landed: -9 });

// 線框（藍圖用）
const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(S, S, S));
const wires = [];
function takeWire() {
  let w = wires.find(w => !w.visible);
  if (!w) { w = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); scene.add(w); wires.push(w); }
  w.visible = true; return w;
}
// 藍圖：思考時，海上先用青色線框把吞噬者描出來（由下往上）
function blueprint(side) {
  const pos = [], hy = [];
  const e = edgeGeo.attributes.position;
  SLOTS[side].forEach((p, s) => { if (side === 'B' && s === KEY) return; for (let i = 0; i < e.count; i++) { pos.push(e.getX(i) + p.x, e.getY(i) + p.y, e.getZ(i) + p.z); hy.push(p.y); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('hy', new THREE.Float32BufferAttribute(hy, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { reveal: { value: -1 }, alpha: { value: 0 }, time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float hy;varying float vh;void main(){vh=hy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float reveal,alpha,time;varying float vh;void main(){float a=smoothstep(reveal,reveal-.6,vh)*alpha*(.75+.25*sin(time*6.+vh*9.));if(a<.01)discard;gl_FragColor=vec4(.3,.9,1.,a*.5);}',
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; scene.add(l); return l;
}
const BP = blueprint('B'), BPA = blueprint('A');
// 缺的那塊：青色線框＋半透明光盒
const ghost = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x4ff2ff, transparent: true, depthWrite: false, fog: false }));
const ghostFill = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), new THREE.MeshBasicMaterial({ color: 0x4ff2ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
ghost.add(ghostFill); ghost.position.copy(keyPos); ghost.scale.setScalar(1.05); ghost.visible = false; scene.add(ghost);
const haloTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(160,250,255,.55)'); r.addColorStop(1, 'rgba(80,240,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0x7ff6ff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
halo.scale.setScalar(1.1); halo.position.copy(keyPos); scene.add(halo);
const keyLight = new THREE.PointLight(0x5ff0ff, 0, 4, 2); keyLight.position.copy(keyPos); scene.add(keyLight);

// ---------- 小漁船 ----------
const boat = new THREE.Group();
{
  const hullM = new THREE.MeshStandardMaterial({ color: 0x9a4c22, roughness: 0.35 });
  const creamM = new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.35 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: 0.1 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; boat.add(o); return o; };
  add(roundBox(0.9, 0.26, 0.5, 0.04), hullM, -0.05, 0.08, 0);
  const bow = add(roundBox(0.36, 0.26, 0.36, 0.04), hullM, 0.38, 0.08, 0); bow.rotation.y = Math.PI / 4; bow.scale.set(1, 1, 1);
  add(roundBox(0.96, 0.07, 0.54, 0.02), creamM, 0.0, 0.24, 0);
  add(roundBox(0.4, 0.3, 0.38, 0.03), creamM, -0.12, 0.42, 0);
  add(new THREE.BoxGeometry(0.41, 0.1, 0.39), glassM, -0.12, 0.47, 0);
  add(roundBox(0.48, 0.05, 0.44, 0.02), creamM, -0.12, 0.6, 0);
  for (const [x, z] of [[-0.25, -0.1], [-0.25, 0.1], [0.01, -0.1], [0.01, 0.1]]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), creamM, x, 0.645, z);
  add(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 8), creamM, -0.12, 0.9, 0);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffa040, emissiveIntensity: 0 });
  boat.userData.lamp = add(new THREE.BoxGeometry(0.08, 0.09, 0.08), lampM, 0.1, 0.68, 0);
}
boat.scale.setScalar(1.8);
scene.add(boat);
const boatLight = new THREE.PointLight(0xff9a40, 0, 4, 2); scene.add(boatLight);
const boatHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffa050, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
boatHalo.scale.setScalar(0.9); scene.add(boatHalo);
// 船尾的白色小方磚浪花
const WAKE = 16;
const wake = new THREE.InstancedMesh(BRICK_GEO, new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35 }), WAKE);
wake.castShadow = false; wake.receiveShadow = true; wake.frustumCulled = false; scene.add(wake);
const WAX = new THREE.Vector3(1, 1, 1).normalize();
const wakeSeed = [...Array(WAKE)].map(() => [rnd(), rnd(), rnd()]);
const BOAT = { prog: 0, x: 0, z: 0, yaw: 0 };

// 落水／出水的水花：白色小點，往上噴再落下
const DUST = 320, dustPos = new Float32Array(DUST * 3), dustV = [], dustLife = new Float32Array(DUST), dustA = new Float32Array(DUST);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('a', new THREE.BufferAttribute(dustA, 1));
const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { scale: { value: 1 } },
  vertexShader: 'attribute float a;varying float va;uniform float scale;void main(){va=a;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=scale*(.35+.4*(1.-a))/-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'varying float va;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(.92,.96,1.,va*.75*(1.-d*2.));}',
}));
dust.frustumCulled = false; scene.add(dust);
for (let i = 0; i < DUST; i++) dustV.push(new THREE.Vector3());
let dustI = 0;
function puff(p, n = 5, up = 0.6) {
  for (let k = 0; k < n; k++) {
    const i = dustI++ % DUST, a = Math.random() * 6.28, r = 0.3 + Math.random() * 0.5;
    dustPos.set([p.x, p.y, p.z], i * 3);
    dustV[i].set(Math.cos(a) * r, up + Math.random() * up, Math.sin(a) * r); dustLife[i] = 1;
  }
}

// ---------- 搬運 ----------
const S_ = { t: 0, side: 'A', want: 'A', acc: 0, hold: 0, think: 0, bp: 0, reveal: -1, keyGlow: 0, zoom: 0, waitT: 0, evNext: 8, wave: -99, miss: -99, loose: null, amp: 1 };
function count(side) { return occ[side].reduce((n, b) => n + (b >= 0 ? 1 : 0), 0); }
function settledOn(side) { return ORDER[side].filter(s => occ[side][s] >= 0 && !brick[occ[side][s]].fly && !brick[occ[side][s]].ev); }
function launch(from, to) {
  const src = settledOn(from); if (!src.length) return false;
  const dst = ORDER[to].find(s => occ[to][s] < 0); if (dst === undefined) return false;
  const fs = src[src.length - 1], bi = occ[from][fs];
  occ[from][fs] = -1; occ[to][dst] = bi;
  const b = brick[bi], p0 = b.pos.clone(), p1 = SLOTS[to][dst].clone(), dist = p0.distanceTo(p1);
  b.side = to; b.slot = dst;
  b.fly = { p0, p1, t0: S_.t + 0.22, dur: 0.85 + dist * 0.035, arc: 1.6 + dist * 0.2, w: takeWire(), axis: new THREE.Vector3(Math.sin(bi), 1, Math.cos(bi * 1.7)).normalize(), out: p0.y > 0.2, inn: p1.y > 0.2 };
  b.fly.w.position.copy(p1); b.fly.w.material.opacity = 0;
  return true;
}
// ---------- 待命事件卡：鬆磚落水／礁石人浪／海上閃過吞噬者的影子 ----------
const EVENTS = ['loose', 'wave', 'miss'];
function event(name) {
  name = name || EVENTS[Math.floor(Math.random() * EVENTS.length)];
  if (name === 'wave') S_.wave = S_.t;
  else if (name === 'miss') S_.miss = S_.t;
  else if (name === 'loose') {
    const src = settledOn('A'); if (!src.length) return;
    const bi = occ.A[src[src.length - 1 - Math.floor(Math.random() * 6)] ?? src[src.length - 1]], b = brick[bi];
    const out = new THREE.Vector3(b.pos.x - AX, 0, b.pos.z - AZ).normalize();
    b.ev = { t0: S_.t, from: b.pos.clone(), ground: new THREE.Vector3(b.pos.x + out.x * 1.6, S * 0.25, b.pos.z + out.z * 1.6), out, spin: Math.random() * 6, puffed: false };
  }
  return name;
}
const EVQ = new THREE.Quaternion(), EVA = new THREE.Vector3();
function looseBrick(b) {
  const e = b.ev, k = S_.t - e.t0;
  if (k < 0.45) { V.copy(e.from); EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, Math.sin(k * 40) * 0.08); return V; }
  if (k < 1.15) {
    const u = (k - 0.45) / 0.7;
    V.lerpVectors(e.from, e.ground, u); V.y = e.from.y + (e.ground.y - e.from.y) * u * u + Math.sin(u * Math.PI) * 0.3;
    EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, u * 2.4); return V;
  }
  if (!e.puffed) { e.puffed = true; puff(e.ground, 14, 0.9); }
  if (k < 3.2) {   // 浮在水上跟著浪晃
    EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, 2.4 + Math.sin(S_.t * 2) * 0.1); EVQ.setFromAxisAngle(EVA.set(0, 1, 0), e.spin); Q.premultiply(EVQ);
    V.copy(e.ground); V.y += tw(V.x, V.z, S_.t); return V;
  }
  b.ev = null; b.pos.copy(e.ground);
  b.fly = { p0: e.ground.clone(), p1: e.from.clone(), t0: S_.t + 0.22, dur: 1.0, arc: 1.2, w: takeWire(), axis: new THREE.Vector3(0, 1, 0), out: true, inn: e.from.y > 0.2 };
  b.fly.w.position.copy(e.from); b.fly.w.material.opacity = 0;
  return e.ground;
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), Qj = new THREE.Quaternion(), Ej = new THREE.Euler(), SPL = new THREE.Vector3();
const top = { A: 0, B: 0 };
function updateBricks() {
  top.A = top.B = -9;
  for (const b of brick) if (!b.fly) top[b.side] = Math.max(top[b.side], b.pos.y);
  for (let i = 0; i < N; i++) {
    const b = brick[i], f = b.fly; let p = b.pos; Q.identity();
    if (b.ev) { p = looseBrick(b); }
    else if (f) {
      const u = (S_.t - f.t0) / f.dur;
      f.w.material.opacity = 0;
      if (u <= 0) p = f.p0;
      else if (u < 1) {
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        V.lerpVectors(f.p0, f.p1, e); V.y += Math.sin(Math.PI * e) * f.arc; p = V;
        Q.setFromAxisAngle(f.axis, (1 - e) ** 2 * Math.PI * 1.5);
        // 從水下飛出、或落進水下的那一刻：水面噴一團水花
        if (!f.splashOut && !f.out && V.y > 0) { f.splashOut = true; puff(SPL.set(V.x, 0.05, V.z), 9, 0.8); }
        if (!f.splashIn && !f.inn && e > 0.5 && V.y < 0) { f.splashIn = true; puff(SPL.set(V.x, 0.05, V.z), 9, 0.8); }
      } else {
        if (b.landed < f.t0) { b.landed = S_.t; b.pos.copy(f.p1); if (f.inn) puff(SPL.copy(f.p1).setY(f.p1.y - S * 0.45), 3, 0.3); }
        p = b.pos;
        f.w.visible = false; b.fly = null;
      }
    } else if (b.side === 'A' && b.pos.y > top.A - S * 0.6 && S_.t - S_.wave < 3) {
      // 人浪：礁石頂那圈依序跳起來，繞一圈
      const ang = (Math.atan2(b.pos.z - AZ, b.pos.x - AX) + Math.PI) / (2 * Math.PI);
      const d = (S_.t - S_.wave) / 2.4 - ang;
      if (d > 0 && d < 0.12) { V.copy(b.pos); V.y += Math.sin(d / 0.12 * Math.PI) * 0.32; p = V; }
    } else if (S_.think > 0.01 && b.side === S_.side && b.pos.y > top[b.side] - S * 1.1) {
      // 思考：最上面那圈輪流被抬起來掂一掂
      V.copy(b.pos); V.y += S_.think * Math.max(0, Math.sin(S_.t * 3.1 + i * 2.39)) ** 6 * 0.35; p = V;
    }
    if (!f && !b.ev) {   // 落定的積木只微歪一點點（積木是卡上去的，比石頭整齊）
      Qj.setFromEuler(Ej.set(Math.sin(i * 3.7) * 0.012, Math.sin(i * 1.9 + b.slot) * 0.02, Math.sin(i * 5.3) * 0.012)); Q.multiply(Qj);
    }
    M4.compose(p, Q, ONE); bricks.setMatrixAt(i, M4);
    const glow = Math.max(0, 1 - (S_.t - b.landed) / 0.6);
    const shade = !f && !b.ev ? SHADE[b.side][b.slot] : 1;
    bricks.setColorAt(i, tmpC.copy(baseC[i]).multiplyScalar(shade).lerp(warm, glow * 0.45));
  }
  bricks.instanceMatrix.needsUpdate = true; bricks.instanceColor.needsUpdate = true;
}

// ---------- 狀態 ----------
// absent 不在／clear 待命／overcast 思考／storm 執行／clearing 收尾／waiting 等你
const STATES = {
  absent:   { label: '不在', rate: 10, goal: 'A' },
  clear:    { label: '待命', rate: 10, goal: 'A' },
  overcast: { label: '思考', rate: 10, goal: 'A', think: 1, bp: 1 },
  storm:    { label: '執行', rate: 9, goal: 'loop', amp: 1.6 },
  clearing: { label: '收尾', rate: 6, goal: 'A' },
  waiting:  { label: '等你', rate: 28, goal: 'B', key: 1 },
};
const CONFIG = { polling: !q.has('state'), clockHours: q.has('day') ? 10.5 : q.has('night') ? 22 : q.has('hour') ? +q.get('hour') : null };
let cur = null;
function applyState(s) {
  const n = s && STATES[s] ? s : 'absent';
  if (n === cur) return;
  cur = n; S_.acc = 0;
  if (STATES[n].goal === 'loop') { S_.want = S_.side === 'A' ? 'B' : 'A'; S_.hold = 0; }
  if (n === 'overcast') S_.reveal = -0.5;
}
applyState(q.get('state') || 'absent');
async function requestState() {
  if (!CONFIG.polling) return;
  try { const j = await (await fetch('state.json', { cache: 'no-store' })).json(); applyState(j.state); } catch { /* 開發時沒有 bridge */ }
}
if (CONFIG.polling) { requestState(); setInterval(requestState, 1000); }

const CB = new THREE.Vector3(), LB = new THREE.Vector3(), CP = new THREE.Vector3(), BQ = new THREE.Quaternion(), BE = new THREE.Euler();
function step(dt) {
  dt *= P.tscale;
  S_.t += dt;
  const st = STATES[cur];
  const flying = brick.some(b => b.fly);
  if (st.goal === 'loop') {
    // 執行中：長好（差一塊）就停一下讓空位閃，再整隻崩回礁石；礁石堆回來也停一下
    if (count(S_.want) === N && !flying) {
      S_.hold += dt;
      if (S_.hold > (S_.want === 'B' ? 4.0 : 1.2)) { S_.want = S_.want === 'B' ? 'A' : 'B'; S_.hold = 0; }
    }
  } else S_.want = st.goal;
  const from = S_.want === 'A' ? 'B' : 'A';
  if (count(from) > 0) {
    S_.acc += dt * st.rate;
    while (S_.acc >= 1) { S_.acc -= 1; if (!launch(from, S_.want)) { S_.acc = 0; break; } }
  } else S_.acc = 0;
  if (count('B') !== count('A')) S_.side = count('B') > count('A') ? 'B' : 'A';

  const k = 1 - Math.exp(-dt * 2.5);
  S_.think += ((st.think || 0) * (S_.side === 'A' ? 1 : 0) - S_.think) * k;
  S_.bp += ((st.bp || 0) - S_.bp) * k;
  S_.reveal = cur === 'overcast' ? Math.min(7, S_.reveal + dt * 1.2) : S_.reveal;
  S_.amp += ((st.amp || 1) - S_.amp) * k * 0.4; seaU.uAmp.value = S_.amp;
  if (cur === 'clear' && count('A') === N && !flying && !brick.some(b => b.ev)) { S_.evNext -= dt; if (S_.evNext <= 0) { event(); S_.evNext = 14 + Math.random() * 12; } }
  else if (cur !== 'clear') S_.evNext = Math.max(S_.evNext, 8);
  BP.material.uniforms.alpha.value = S_.bp;
  BP.material.uniforms.reveal.value = S_.reveal;
  const mk = S_.t - S_.miss;   // 海上閃過吞噬者的影子：只亮最底一層
  if (mk < 2.2 && S_.bp < 0.05) { BP.material.uniforms.reveal.value = 0.8; BP.material.uniforms.alpha.value = mk < 0.6 ? mk / 0.6 : 1 - (mk - 0.6) / 1.6; }
  S_.waitT = cur === 'waiting' ? S_.waitT + dt : 0;
  BPA.material.uniforms.alpha.value += ((S_.waitT > 45 && count('A') === 0 ? 0.7 : 0) - BPA.material.uniforms.alpha.value) * k * 0.5;
  BPA.material.uniforms.reveal.value = 0.8 + A_BASE + S * 2; BPA.material.uniforms.time.value = S_.t;
  BP.material.uniforms.time.value = S_.t;
  // 缺的那塊：吞噬者長滿（只差一塊）時閃
  const bFull = count('B') === N && !flying;
  const keyOn = bFull && (st.key || st.goal === 'loop') ? 1 : 0;
  S_.keyGlow += (keyOn - S_.keyGlow) * (1 - Math.exp(-dt * 6));
  const pulse = 0.5 + 0.5 * Math.sin(S_.t * 4.2);
  ghost.visible = S_.keyGlow > 0.02;
  ghost.material.opacity = S_.keyGlow * (0.4 + 0.6 * pulse);
  ghostFill.material.opacity = S_.keyGlow * (0.1 + 0.3 * pulse);
  ghost.position.y = keyPos.y + Math.sin(S_.t * 2) * 0.04;
  keyLight.intensity = S_.keyGlow * (0.6 + 1.2 * pulse) * 0.8;
  halo.material.opacity = S_.keyGlow * (0.2 + 0.3 * pulse); halo.position.y = ghost.position.y; halo.visible = ghost.visible;

  updateBricks();
  for (let i = 0; i < DUST; i++) {
    if (dustLife[i] <= 0) { dustA[i] = 0; continue; }
    dustLife[i] -= dt * 1.4; dustV[i].x *= 1 - dt * 1.5; dustV[i].z *= 1 - dt * 1.5; dustV[i].y -= dt * 3.2;
    dustPos[i * 3] += dustV[i].x * dt; dustPos[i * 3 + 1] += dustV[i].y * dt; dustPos[i * 3 + 2] += dustV[i].z * dt;
    if (dustPos[i * 3 + 1] < -0.05) dustLife[i] = 0;
    dustA[i] = Math.max(0, dustLife[i]);
  }
  dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.a.needsUpdate = true;

  seaU.uTime.value = S_.t;
  // 小船：吞噬者越完整，越被吸向那張嘴
  BOAT.prog += (count('B') / N - BOAT.prog) * (1 - Math.exp(-dt * 0.6));
  const pr = BOAT.prog * BOAT.prog * (3 - 2 * BOAT.prog);
  BOAT.x = THREE.MathUtils.lerp(0.4, 3.4, pr) + Math.sin(S_.t * 0.21) * 0.25;
  BOAT.z = THREE.MathUtils.lerp(6.6, 3.8, pr) + Math.sin(S_.t * 0.17 + 1) * 0.2;
  const toMouth = Math.atan2(-(BZ + S * 2 - BOAT.z), BX - BOAT.x);
  BOAT.yaw += (THREE.MathUtils.lerp(0.25, toMouth, 0.4 + 0.6 * pr) - BOAT.yaw) * (1 - Math.exp(-dt));
  const by = tw(BOAT.x, BOAT.z, S_.t);
  boat.position.set(BOAT.x, by - 0.04, BOAT.z);
  BE.set(Math.sin(S_.t * 1.7) * 0.05 * S_.amp, BOAT.yaw, Math.sin(S_.t * 1.3 + 0.7) * 0.04 * S_.amp, 'YXZ'); boat.quaternion.setFromEuler(BE);
  const fx = Math.cos(BOAT.yaw), fz = -Math.sin(BOAT.yaw);
  for (let i = 0; i < WAKE; i++) {
    const [r1, r2, r3] = wakeSeed[i], life = (S_.t * 0.5 + r1) % 1, back = 0.55 + life * 2.2, side = (r2 - 0.5) * (0.3 + life * 1.1);
    const x = BOAT.x - fx * back + -fz * side, z = BOAT.z - fz * back + fx * side;
    const s = (0.28 + r3 * 0.22) * (1 - life) * (1 - life * 0.3);
    M4tmp.compose(V.set(x, tw(x, z, S_.t) + 0.04, z), Q.setFromAxisAngle(WAX, r3 * 3), SPL.setScalar(Math.max(0.001, s)));
    wake.setMatrixAt(i, M4tmp);
  }
  wake.instanceMatrix.needsUpdate = true;
  const lp = boat.userData.lamp.getWorldPosition(SPL); boatLight.position.copy(lp).y += 0.1; boatHalo.position.copy(lp);

  skyUpdate();
  // 鏡頭慢慢晃；吞噬者差一塊時推近空位，久等時再拉回來
  const zt = keyOn ? (S_.waitT > 45 ? 0.25 : 1) : 0;
  S_.zoom += (zt - S_.zoom) * (1 - Math.exp(-dt * 2.2));
  const z = S_.zoom * S_.zoom * (3 - 2 * S_.zoom);
  CB.set(1.6 + Math.sin(S_.t * 0.05) * 0.5, 5.6 + Math.sin(S_.t * 0.07) * 0.15, 22 + Math.cos(S_.t * 0.04) * 0.3);   // 低機位：看得到地平線和天空
  LB.set(0.8, 2.4, -2);
  CP.copy(keyPos).add(CB.clone().sub(keyPos).multiplyScalar(0.86));
  cam.position.lerpVectors(CB, CP, z);
  cam.lookAt(V.lerpVectors(LB, keyPos, z * 0.85));
}

// ---------- 天色（跟真實時間或 ?day / ?night / ?hour=） ----------
const KEYS = [   // 時：天空頂、地平、太陽色、太陽強度、半球光、海色
  [0, 0x070d1e, 0x16223a, 0xa8c0f0, 2.2, 0.35, 0x0c2a48],
  [5, 0x24345a, 0x8a7a90, 0xffb08a, 0.9, 0.5, 0x1a4870],
  [7, 0x6f9ad0, 0xf0c8a0, 0xffd2a0, 2.6, 0.9, 0x2a74b0],
  [11, 0x5f98d4, 0xd4e2ec, 0xfff0dc, 3.2, 1.0, 0x2a7cc0],
  [15, 0x5486c0, 0xf0d0a8, 0xffdcb0, 3.2, 1.1, 0x2a70b4],
  [17, 0x34508a, 0xf6a060, 0xffae60, 3.8, 1.0, 0x2460a0],
  [18.4, 0x343f78, 0xe88a70, 0xffa060, 3.0, 1.0, 0x204c88],
  [20, 0x121c38, 0x2e3658, 0x9fb0e0, 0.9, 0.35, 0x10304e],
  [24, 0x070d1e, 0x16223a, 0xa8c0f0, 2.2, 0.35, 0x0c2a48],
];
function hours() { if (CONFIG.clockHours != null) return CONFIG.clockHours; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
function keyAt(h) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  const col = (j) => new THREE.Color(a[j]).lerp(new THREE.Color(b[j]), t);
  return { top: col(1), hor: col(2), sun: col(3), si: a[4] + (b[4] - a[4]) * t, hi: a[5] + (b[5] - a[5]) * t, water: col(6) };
}
// 背景：天空漸層＋幾條被夕陽勾邊的雲
const HZ = 0.26;   // 地平線在畫面由上往下的位置（機位決定）
const bgCanvas = document.createElement('canvas'); bgCanvas.width = 512; bgCanvas.height = 256;
const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
function paintSky(K, gold, night, sunX) {
  const g = bgCanvas.getContext('2d'), W = 512, H = 256, hex = (c) => '#' + c.getHexString();
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, hex(K.top)); gr.addColorStop(HZ * 0.6, hex(K.top.clone().lerp(K.hor, 0.45))); gr.addColorStop(HZ, hex(K.hor)); gr.addColorStop(1, hex(K.hor));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) {
    const y = H * HZ * (0.06 + r() ** 1.3 * 0.86), x = r() * W, w = 40 + r() * 140, h = 4 + r() * 12;
    const fy = y / (H * HZ);   // 越低越接近地平線色
    const base = K.top.clone().lerp(K.hor, fy * 0.7).multiplyScalar(0.78 - night * 0.2);
    const near = Math.max(0, 1 - Math.abs(x - sunX * W) / (W * 0.45));
    const lit = base.clone().lerp(K.sun, (0.25 + 0.6 * near) * gold * (1 - night));
    g.globalAlpha = 0.25 + r() * 0.35;
    const cg = g.createLinearGradient(0, y - h, 0, y + h);
    cg.addColorStop(0, hex(base)); cg.addColorStop(1, hex(lit));
    g.fillStyle = cg; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(x + (r() - 0.5) * w, y - h * 0.4, w * 0.6, h * 0.8, 0, 0, 7); g.fill();
  }
  g.globalAlpha = 1; bgTex.needsUpdate = true;
}
// 反射用的環境：同一套天色畫在球上，PMREM 給積木和水磚的反光
const envU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: new THREE.Vector3() }, sea: { value: new THREE.Color() } };
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, uniforms: envU,
  vertexShader: 'varying vec3 vd;void main(){vd=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'uniform vec3 top,hor,sunC,sunD,sea;varying vec3 vd;void main(){vec3 d=normalize(vd);vec3 c=d.y>0.?mix(hor,top,smoothstep(0.,.45,d.y)):mix(hor*.6,sea*.5,smoothstep(0.,-.2,d.y));c+=sunC*pow(max(dot(d,sunD),0.),48.)*3.+sunC*pow(max(dot(d,sunD),0.),6.)*.25;gl_FragColor=vec4(c,1.);}',
})));
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null, lastH = -1, lastEnvH = -99;
function skyUpdate() {
  const h = hours();
  if (Math.abs(h - lastH) < 0.01) return; lastH = h;
  const K = keyAt(h);
  scene.fog.color.copy(K.hor);
  sun.color.copy(K.sun); sun.intensity = K.si; hemi.intensity = K.hi;
  hemi.color.copy(K.top).lerp(new THREE.Color(0xd4dce8), 0.55);   // 積木陰面要灰白、不要粉紫 hemi.groundColor.copy(K.water).multiplyScalar(0.6);
  seaMat.color.copy(K.water); farSea.material.color.copy(K.water);
  const night = h >= 20.5 || h < 4.5 ? 1 : h > 19.5 ? h - 19.5 : h < 5.5 ? 5.5 - h : 0;
  // 太陽：早上右後方、午後繞到左後方，低角度逆光；夜裡月光從右上
  const ang = THREE.MathUtils.clamp((h - 6) / 12, 0, 1) * Math.PI;
  if (night > 0.5) sun.position.set(13, 14, -8);
  else sun.position.set(16 * Math.cos(ang), 4 + 14 * Math.max(0.2, Math.sin(ang)), -2);
  const lampOn = Math.max(night, h > 17.4 ? THREE.MathUtils.smoothstep(h, 17.4, 18.3) : 0);
  boatLight.intensity = lampOn * 6; boat.userData.lamp.material.emissiveIntensity = lampOn * 3;
  boatHalo.material.opacity = lampOn * 0.6;
  const gold = THREE.MathUtils.smoothstep(h, 14.5, 16.5) * (1 - THREE.MathUtils.smoothstep(h, 19.2, 20.2)) + 0.6 * THREE.MathUtils.smoothstep(h, 5.5, 6.5) * (1 - THREE.MathUtils.smoothstep(h, 8.5, 10));
  const sunX = h < 12 ? 0.94 : 0.06;
  if (Math.abs(h - lastEnvH) > 0.08) {
    lastEnvH = h;
    paintSky(K, gold, night, sunX);
    envU.top.value.copy(K.top); envU.hor.value.copy(K.hor); envU.sunC.value.copy(K.sun).multiplyScalar(1 - night * 0.6); envU.sea.value.copy(K.water);
    envU.sunD.value.copy(sun.position).normalize();
    const rt2 = pmrem.fromScene(envScene, 0, 0.1, 100);
    if (envRT) envRT.dispose(); envRT = rt2; scene.environment = rt2.texture;
  }
  const U = postMat.uniforms;
  U.grade.value = 0.25 + 0.75 * gold; U.cool.value = night * 0.45; U.moonAmt.value = night;
  U.sunUV.value.set(sunX, 1 - HZ + 0.012); U.sunAmt.value = gold * (1 - night);
  U.glowC.value.copy(K.sun).multiplyScalar(0.45 * gold);
  renderer.toneMappingExposure = 1.08 - night * 0.15;
}

// ---------- 移軸失焦（微縮模型感）＋調色＋太陽／月亮 ----------
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const postMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2(1, 1) }, focus: { value: 0.45 }, amount: { value: 1 },
    grade: { value: 0 }, cool: { value: 0 }, sunUV: { value: new THREE.Vector2(0.06, 0.725) }, sunAmt: { value: 0 }, glowC: { value: new THREE.Color(0) }, moonUV: { value: new THREE.Vector2(0.84, 0.9) }, moonAmt: { value: 0 } },
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res,sunUV,moonUV;uniform float focus,amount,grade,cool,moonAmt,sunAmt;uniform vec3 glowC;varying vec2 vUv;
    void main(){
      float r=smoothstep(.12,.5,abs(vUv.y-focus))*amount*res.y*.007;
      vec4 acc=texture2D(tDiffuse,vUv);
      for(int i=0;i<20;i++){float a=float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/20.)*r/res;acc+=texture2D(tDiffuse,vUv+o);}
      vec4 c=acc/21.;
      float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
      c.rgb=mix(c.rgb,c.rgb*vec3(.8,.88,1.15),(1.-smoothstep(.0,.3,lum))*grade);
      c.rgb*=mix(vec3(1.),vec3(1.14,1.02,.84),smoothstep(.15,.9,lum)*grade);
      c.rgb=mix(c.rgb,lum*vec3(.75,.88,1.2),cool);
      c.rgb+=vec3(.01,.02,.045)*(1.-smoothstep(.0,.1,lum));
      vec2 a=vec2(res.x/res.y,1.);
      float sd=length((vUv-sunUV)*a);
      c.rgb+=glowC*exp(-sd*3.2)+glowC*exp(-sd*14.)*1.5;
      c.rgb+=sunAmt*vec3(1.,.86,.62)*smoothstep(.02,.014,sd)*3.;
      float md=length((vUv-moonUV)*a);
      c.rgb+=moonAmt*(vec3(1.,.98,.92)*smoothstep(.024,.019,md)*3.+vec3(.5,.6,.9)*exp(-md*14.)*.35);
      vec2 q=vUv-.5; c.rgb*=1.-dot(q*vec2(1.,1.3),q*vec2(1.,1.3))*.6;
      gl_FragColor=vec4(c.rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

// ---------- 迴圈、暫停、解析度 ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h;
  cam.fov = 30 * Math.max(1, (16 / 9) / cam.aspect) ** 0.8;
  cam.updateProjectionMatrix();
  dust.material.uniforms.scale.value = h * renderer.getPixelRatio();
  const pr = renderer.getPixelRatio(); rt.setSize(Math.round(w * pr), Math.round(h * pr)); postMat.uniforms.res.value.set(w * pr, h * pr);
}
addEventListener('resize', resize); resize();
let paused = false, last = performance.now(), lastDraw = -1e9;
window.wpPause = (on) => { paused = !!on; };
const AR = { res: P.res, ema: 33, slow: 0, good: 0, t: 0, upAt: -1e9, cap: P.res, on: !q.has('res') };
function autoRes(iv) {
  if (!AR.on || iv > 500) return;
  AR.t += iv; AR.ema += (iv - AR.ema) * 0.1;
  AR.slow = AR.ema > 40 ? AR.slow + iv : 0;
  AR.good = AR.ema < 35 ? AR.good + iv : 0;
  let r = AR.res;
  if (AR.slow > 2000 && AR.res > 0.3) { if (AR.t - AR.upAt < 30000) AR.cap = AR.res * 0.99; r = Math.max(0.3, AR.res * 0.85); }
  else if (AR.good > 20000 && AR.res / 0.85 <= AR.cap + 1e-6) { r = Math.min(P.res, AR.res / 0.85); AR.upAt = AR.t; }
  if (r !== AR.res) { AR.res = r; AR.slow = AR.good = 0; AR.ema = 33; renderer.setPixelRatio(r); resize(); }
}
function draw() {
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (paused || document.hidden) { last = performance.now(); return; }
  if (now - lastDraw < 1000 / 30 - 2) return;
  autoRes(now - lastDraw);
  lastDraw = now;
  const pn = performance.now(), dt = Math.min(0.1, (pn - last) / 1000); last = pn;
  step(dt); draw();
}
requestAnimationFrame(loop);
function jump(state, secs) { applyState(state); for (let i = 0; i < secs * 30; i++) step(1 / 30); draw(); }
window.theme = { PARAMS: P, STATES, CONFIG, S: S_, AR, N, applyState, requestState, step, draw, jump, renderer, scene, cam, count, event };
