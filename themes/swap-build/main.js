// 拆塔蓋城（swap-build）
// 小溪兩岸：左岸圓塔、右岸城。同一批磚在兩邊來回：從來源最高處拆一塊、飛過溪、蓋到目的地最低的空位。
// 塔的磚數刻意比城少一塊 —— 城永遠差最後一塊頂石，執行中就拆城蓋回塔、再拆塔蓋城，一直循環。
// 做法參考 3d-construction-sequence 技能（MengTo/Skills，MIT）：線框先到、實體後落定、落定時暖光一閃。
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
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe8e2d0, 34, 70);
const cam = new THREE.PerspectiveCamera(26, 16 / 9, 1, 200);

const hemi = new THREE.HemisphereLight(0xfff2de, 0x6d7f6a, 1.6);
const sun = new THREE.DirectionalLight(0xffe0c0, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 70 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);

// ---------- 程式貼圖 ----------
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
// 石塊：每面四邊壓暗＋斑點，看起來有倒角和風化
const stoneTex = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#d9d0bf'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const v = 150 + rnd() * 90 | 0, a = 0.06 + rnd() * 0.1;
    g.fillStyle = `rgba(${v},${v - 8},${v - 20},${a})`;
    const r = 1 + rnd() * 4; g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(70,64,52,${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 2); }
  const edge = g.createLinearGradient(0, 0, 0, h);
  for (const [o, s] of [[0, 0.42], [0.09, 0], [0.91, 0], [1, 0.5]]) edge.addColorStop(o, `rgba(48,40,30,${s})`);
  g.fillStyle = edge; g.fillRect(0, 0, w, h);
  const e2 = g.createLinearGradient(0, 0, w, 0);
  for (const [o, s] of [[0, 0.35], [0.08, 0], [0.92, 0], [1, 0.35]]) e2.addColorStop(o, `rgba(48,40,30,${s})`);
  g.fillStyle = e2; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,248,230,0.18)'; g.fillRect(4, 4, w - 8, 3);
});
const grassTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#8a9a68'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const hue = 62 + rnd() * 30, l = 34 + rnd() * 22;
    g.fillStyle = `hsla(${hue},${18 + rnd() * 16}%,${l}%,${0.25 + rnd() * 0.3})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 2 + rnd() * 5);
  }
});
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(6, 3);

// ---------- 地面、小溪、橋、樹 ----------
const GX = 44, GZ = 26;
const groundGeo = new THREE.PlaneGeometry(GX, GZ, 120, 70); groundGeo.rotateX(-Math.PI / 2);
const CREEK_X = (z) => -0.4 + Math.sin(z * 0.32) * 0.9 + Math.sin(z * 0.11 + 1) * 0.8;
{
  const p = groundGeo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(), white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.abs(x - CREEK_X(z));
    let y = 0.06 * Math.sin(x * 0.7 + z * 0.4) + 0.05 * Math.cos(z * 0.9 - x * 0.3);
    if (d < 1.4) y -= (1 - d / 1.4) ** 1.5 * 0.55;           // 溪床
    y -= Math.max(0, Math.hypot(x, z) - 14) * 0.08;          // 遠處往下收，像一塊島
    p.setY(i, y);
    const bank = THREE.MathUtils.smoothstep(d, 0.8, 1.6);
    c.setRGB(0.62, 0.58, 0.46).lerp(white, bank);
    col.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  groundGeo.computeVertexNormals();
}
const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: grassTex, vertexColors: true, roughness: 1 }));
ground.receiveShadow = true; scene.add(ground);

const waterU = { time: { value: 0 }, tint: { value: new THREE.Color(0x5f8f94) }, glint: { value: 1 } };
const waterGeo = new THREE.PlaneGeometry(2.2, GZ, 8, 120); waterGeo.rotateX(-Math.PI / 2);
{
  const p = waterGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) + CREEK_X(z)); p.setY(i, -0.24); }
}
const water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 vw;void main(){vec4 w=modelMatrix*vec4(position,1.);vw=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: `uniform float time,glint;uniform vec3 tint;varying vec3 vw;
    void main(){
      vec2 p=vec2(vw.x*3.,vw.z*1.2-time*.9);
      float r=sin(p.x*1.3+sin(p.y*1.1))*.5+.5;
      float s=smoothstep(.985,1.,sin(vw.z*9.-time*1.6+sin(vw.x*11.+vw.z*3.)*2.)*.5+.5)*glint*smoothstep(.2,.8,sin(vw.z*1.3+vw.x*4.+time*.7)*.5+.5);
      vec3 c=mix(tint*.92,tint*1.05,r)+s*vec3(1.,.95,.8)*.35;
      gl_FragColor=vec4(c,.86);
      #include <colorspace_fragment>
    }`,
}));
scene.add(water);

const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.9 });
const bridge = new THREE.Group();
for (let i = 0; i < 9; i++) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.17), wood);
  b.position.set(0, 0.08 + Math.sin(i / 8 * Math.PI) * 0.12, -0.72 + i * 0.18); b.castShadow = b.receiveShadow = true; bridge.add(b);
}
for (const z of [-0.8, 0.8]) for (const x of [-1.2, 1.2]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.09), wood); post.position.set(x, 0.2, z); post.castShadow = true; bridge.add(post);
}
bridge.position.set(CREEK_X(4.2), 0, 4.2); bridge.rotation.y = 0.12; scene.add(bridge);

// 燈籠（夜裡亮）
const lantern = new THREE.Group();
{
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.1, 0.07), wood); pole.position.y = 0.55; pole.castShadow = true;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), new THREE.MeshStandardMaterial({ color: 0xffd39a, emissive: 0xffa040, emissiveIntensity: 0 }));
  box.position.y = 1.15; lantern.add(pole, box); lantern.userData.box = box;
}
lantern.position.set(bridge.position.x + 1.5, 0, 3.4); scene.add(lantern);
const lanternL = new THREE.PointLight(0xffa45a, 0, 9, 1.6); lanternL.position.set(lantern.position.x, 1.2, lantern.position.z); scene.add(lanternL);

const leaf = new THREE.MeshStandardMaterial({ color: 0x5d7a3e, roughness: 0.95, flatShading: true });
const leaf2 = new THREE.MeshStandardMaterial({ color: 0x7c8f45, roughness: 0.95, flatShading: true });
const bark = new THREE.MeshStandardMaterial({ color: 0x6a5240, roughness: 1 });
const trees = [];
function tree(x, z, s, kind) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.1 * s, 0.9 * s, 6), bark); trunk.position.y = 0.45 * s; g.add(trunk);
  if (kind) { for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry((0.75 - i * 0.18) * s, 0.9 * s, 7), leaf); c.position.y = (0.95 + i * 0.45) * s; g.add(c); } }
  else { for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.IcosahedronGeometry((0.55 - i * 0.08) * s, 0), i % 2 ? leaf2 : leaf); c.position.set((rnd() - 0.5) * 0.5 * s, (1.05 + i * 0.3) * s, (rnd() - 0.5) * 0.5 * s); g.add(c); } }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.set(x, 0, z); g.rotation.y = rnd() * 6; scene.add(g); trees.push(g);
}
for (const [x, z, s, k] of [[-12.5, -5, 1.4, 1], [-10.8, -6.6, 1.1, 0], [-13.8, -2.6, 1.0, 0], [-2.6, -7.5, 1.3, 1], [1.6, -8.2, 1.5, 1], [-0.2, -6.8, 0.9, 0],
  [11.8, -5.6, 1.2, 0], [13.6, -3.2, 1.5, 1], [10.6, -7.4, 1.1, 1], [-11.8, 4.6, 1.0, 0], [2.4, 7.2, 0.8, 0], [12.6, 5.0, 1.0, 1], [-4.4, 6.6, 0.7, 1]]) tree(x, z, s, k);
const rockM = new THREE.MeshStandardMaterial({ color: 0x9a978c, roughness: 1, flatShading: true });
for (let i = 0; i < 16; i++) {
  const z = -9 + i * 1.25, x = CREEK_X(z) + (i % 2 ? 1 : -1) * (1.0 + rnd() * 0.4);
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + rnd() * 0.16, 0), rockM);
  r.position.set(x, -0.05, z); r.scale.y = 0.6; r.rotation.set(rnd() * 3, rnd() * 3, 0); r.castShadow = r.receiveShadow = true; scene.add(r);
}

// 雲影：貼著地面的柔邊暗斑，慢慢往右飄（不是真的投影，邊緣才會軟）
const cloudU = { c: { value: [0, 1, 2, 3].map(i => new THREE.Vector4(-24 + i * 13, -6 + i * 3.6, 3.4 + i * 0.8, 2.2 + (i % 2) * 0.8)) }, k: { value: 0.22 } };
const cloudShade = new THREE.Mesh(groundGeo, new THREE.ShaderMaterial({
  uniforms: cloudU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: 'varying vec2 vp;void main(){vec4 w=modelMatrix*vec4(position,1.);vp=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader: 'uniform vec4 c[4];uniform float k;varying vec2 vp;void main(){float a=0.;for(int i=0;i<4;i++){vec2 d=(vp-c[i].xy)/c[i].zw;float r=length(d)+.12*sin(d.x*3.+d.y*2.+float(i));a=max(a,1.-smoothstep(.45,1.,r));}gl_FragColor=vec4(.05,.07,.12,a*k);}',
}));
scene.add(cloudShade);
const clouds = cloudU.c.value;

// ---------- 兩種布局 ----------
const S = 0.5, AX = -5.6, AZ = -0.4, BX = 5.8, BZ = -0.6;
const B = [];
const W = 11, D = 9, WH = 3;
const has = (a) => B.some(p => p[0] === a[0] && p[1] === a[1] && p[2] === a[2]);
for (let y = 0; y < WH; y++) for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
  if (!(i === 0 || j === 0 || i === W - 1 || j === D - 1)) continue;
  if (j === D - 1 && i === 5 && y < 2) continue;                  // 城門
  B.push([i, y, j]);
}
for (let i = 0; i < W; i += 2) { B.push([i, WH, D - 1]); B.push([i, WH, 0]); }   // 城垛
for (let j = 2; j < D - 1; j += 2) { B.push([0, WH, j]); B.push([W - 1, WH, j]); }
for (const [ci, cj, h] of [[0, 0, 5], [W - 2, 0, 6], [0, D - 2, 7], [W - 2, D - 2, 5]])
  for (let y = WH; y < h; y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const k = [ci + a, y, cj + b]; if (!has(k)) B.push(k); }
B.push([0.5, 7, D - 2 + 0.5]);                             // 頂石：永遠缺的那一塊
const toB = (p) => new THREE.Vector3(BX + (p[0] - (W - 1) / 2) * S, (p[1] + 0.5) * S, BZ + (p[2] - (D - 1) / 2) * S);
const ring = [];
for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const r = Math.hypot(i, j); if (r > 2.3 && r <= 3.6) ring.push([i, j, Math.atan2(j, i)]); }
ring.sort((a, b) => a[2] - b[2]);
const A = [];
for (let y = 0; A.length < B.length - 1; y++) for (const [i, j] of ring) { if (A.length >= B.length - 1) break; A.push([i, y, j]); }
const toA = (p) => new THREE.Vector3(AX + p[0] * S, (p[1] + 0.5) * S, AZ + p[2] * S);
const SLOTS = { A: A.map(toA), B: B.map(toB) };
const N = SLOTS.A.length;
const KEY = SLOTS.B.length - 1, keyPos = SLOTS.B[KEY];
// 蓋的順序：低的先，同層沿著繞圈掃；拆的順序反過來
function buildOrder(side) {
  const c = side === 'A' ? new THREE.Vector3(AX, 0, AZ) : new THREE.Vector3(BX, 0, BZ);
  return SLOTS[side].map((p, s) => [s, Math.round(p.y / S) * 10 + (Math.atan2(p.z - c.z, p.x - c.x) + Math.PI) / (2 * Math.PI)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
const ORDER = { A: buildOrder('A'), B: buildOrder('B').filter(s => s !== KEY) };

// ---------- 磚塊 ----------
const brickMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.85 });
const bricks = new THREE.InstancedMesh(new THREE.BoxGeometry(S * 0.97, S * 0.97, S * 0.97), brickMat, N);
bricks.castShadow = bricks.receiveShadow = true; bricks.frustumCulled = false;
bricks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(bricks);
const baseC = [], tmpC = new THREE.Color(), warm = new THREE.Color(1.6, 1.0, 0.55);
for (let i = 0; i < N; i++) {
  const h = Math.sin(i * 91.7) * 43758.5, r = h - Math.floor(h);
  const r2 = Math.sin(i * 12.9898) * 43758.5 % 1, grey = Math.abs(r2) > 0.72;
  baseC.push(new THREE.Color().setHSL(0.06 + r * 0.05, grey ? 0.05 + r * 0.06 : 0.14 + r * 0.18, 0.56 + Math.abs(r2) * 0.22));
  bricks.setColorAt(i, baseC[i]);
}
const brick = [];
const occ = { A: SLOTS.A.map((_, i) => i), B: SLOTS.B.map(() => -1) };   // 位置 → 磚
for (let i = 0; i < N; i++) brick.push({ side: 'A', slot: i, pos: SLOTS.A[i].clone(), fly: null, landed: -9 });

// 線框：技能的「線先到」
const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(S, S, S));
const wires = [];
function takeWire() {
  let w = wires.find(w => !w.visible);
  if (!w) { w = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); scene.add(w); wires.push(w); }
  w.visible = true; return w;
}
// 藍圖：思考時，對岸先用線框把要蓋的城描出來（由下往上）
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
// 頂石的空位：青色線框＋半透明光盒
const ghost = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x4ff2ff, transparent: true, depthWrite: false, fog: false }));
const ghostFill = new THREE.Mesh(new THREE.BoxGeometry(S, S, S), new THREE.MeshBasicMaterial({ color: 0x4ff2ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
ghost.add(ghostFill); ghost.position.copy(keyPos); ghost.scale.setScalar(1.05); ghost.visible = false; scene.add(ghost);
const haloTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(160,250,255,.55)'); r.addColorStop(1, 'rgba(80,240,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0x7ff6ff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false }));
halo.scale.setScalar(2.2); halo.position.copy(keyPos); scene.add(halo);
const keyLight = new THREE.PointLight(0x5ff0ff, 0, 4, 2); keyLight.position.copy(keyPos); scene.add(keyLight);

// 落地揚塵
const DUST = 240, dustPos = new Float32Array(DUST * 3), dustV = [], dustLife = new Float32Array(DUST), dustA = new Float32Array(DUST);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3)); dustGeo.setAttribute('a', new THREE.BufferAttribute(dustA, 1));
const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { scale: { value: 1 } },
  vertexShader: 'attribute float a;varying float va;uniform float scale;void main(){va=a;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=scale*(.5+.7*(1.-a))/-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'varying float va;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(.86,.8,.68,va*.35*(1.-d*2.));}',
}));
dust.frustumCulled = false; scene.add(dust);
for (let i = 0; i < DUST; i++) dustV.push(new THREE.Vector3());
let dustI = 0;
function puff(p, n = 5) {
  for (let k = 0; k < n; k++) {
    const i = dustI++ % DUST, a = Math.random() * 6.28;
    dustPos.set([p.x, p.y - S * 0.45, p.z], i * 3);
    dustV[i].set(Math.cos(a) * 0.5, 0.15 + Math.random() * 0.2, Math.sin(a) * 0.5); dustLife[i] = 1;
  }
}

// ---------- 搬運 ----------
const S_ = { t: 0, side: 'A', want: 'A', acc: 0, hold: 0, think: 0, bp: 0, reveal: -1, keyGlow: 0, zoom: 0, waitT: 0, evNext: 8, wave: -99, miss: -99, loose: null };
function count(side) { return occ[side].reduce((n, b, s) => n + (b >= 0 ? 1 : 0), 0); }
function settledOn(side) { return ORDER[side].filter(s => occ[side][s] >= 0 && !brick[occ[side][s]].fly && !brick[occ[side][s]].ev); }
function launch(from, to) {
  const src = settledOn(from); if (!src.length) return false;
  const dst = ORDER[to].find(s => occ[to][s] < 0); if (dst === undefined) return false;
  const fs = src[src.length - 1], bi = occ[from][fs];
  occ[from][fs] = -1; occ[to][dst] = bi;
  const b = brick[bi], p0 = b.pos.clone(), p1 = SLOTS[to][dst].clone(), dist = p0.distanceTo(p1);
  b.side = to; b.slot = dst;
  b.fly = { p0, p1, t0: S_.t + 0.22, dur: 0.85 + dist * 0.035, arc: 1.4 + dist * 0.2, w: takeWire(), axis: new THREE.Vector3(Math.sin(bi), 1, Math.cos(bi * 1.7)).normalize() };
  b.fly.w.position.copy(p1); b.fly.w.material.opacity = 0;
  return true;
}
// ---------- 待命事件卡：鬆磚／人浪／想念城 ----------
const EVENTS = ['loose', 'wave', 'miss'];
function event(name) {
  name = name || EVENTS[Math.floor(Math.random() * EVENTS.length)];
  if (name === 'wave') S_.wave = S_.t;
  else if (name === 'miss') S_.miss = S_.t;
  else if (name === 'loose') {
    const src = settledOn('A'); if (!src.length) return;
    const bi = occ.A[src[src.length - 1 - Math.floor(Math.random() * 6)] ?? src[src.length - 1]], b = brick[bi];
    const out = new THREE.Vector3(b.pos.x - AX, 0, b.pos.z - AZ).normalize();
    b.ev = { t0: S_.t, from: b.pos.clone(), ground: new THREE.Vector3(b.pos.x + out.x * 1.3, S * 0.5 - 0.02, b.pos.z + out.z * 1.3), out, spin: Math.random() * 6, puffed: false };
  }
  return name;
}
const EVQ = new THREE.Quaternion(), EVA = new THREE.Vector3();
// 回傳 true 表示這塊磚這一格由事件接管位置
function looseBrick(b, i) {
  const e = b.ev, k = S_.t - e.t0;
  if (k < 0.45) { V.copy(e.from); EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, Math.sin(k * 40) * 0.08); return V; }
  if (k < 1.15) {
    const u = (k - 0.45) / 0.7;
    V.lerpVectors(e.from, e.ground, u); V.y = e.from.y + (e.ground.y - e.from.y) * u * u + Math.sin(u * Math.PI) * 0.3;
    EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, u * 2.4); return V;
  }
  if (!e.puffed) { e.puffed = true; puff(e.ground, 7); }
  if (k < 3.2) { EVA.set(e.out.z, 0, -e.out.x); Q.setFromAxisAngle(EVA, 2.4); EVQ.setFromAxisAngle(EVA.set(0, 1, 0), e.spin); Q.premultiply(EVQ); return e.ground; }
  // 回位：沿用一般飛行（線框先到）
  b.ev = null; b.pos.copy(e.ground);
  b.fly = { p0: e.ground.clone(), p1: e.from.clone(), t0: S_.t + 0.22, dur: 1.0, arc: 1.2, w: takeWire(), axis: new THREE.Vector3(0, 1, 0) };
  b.fly.w.position.copy(e.from); b.fly.w.material.opacity = 0;
  return e.ground;
}
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3();
const top = { A: 0, B: 0 };
function updateBricks() {
  top.A = top.B = -1;
  for (const b of brick) if (!b.fly) top[b.side] = Math.max(top[b.side], b.pos.y);
  for (let i = 0; i < N; i++) {
    const b = brick[i], f = b.fly; let p = b.pos; Q.identity();
    if (b.ev) { p = looseBrick(b, i); }
    else if (f) {
      const u = (S_.t - f.t0) / f.dur;
      // 線框：起飛前就出現在目的地（青），快落地時轉暖，落地後淡出
      const wu = THREE.MathUtils.clamp((S_.t - f.t0 + 0.22) / (f.dur + 0.22), 0, 1);
      const fade = 1 - THREE.MathUtils.clamp((S_.t - f.t0 - f.dur) / 0.35, 0, 1);
      f.w.material.color.setRGB(0.2 + 0.8 * wu, 0.95 - 0.35 * wu, 1 - 0.7 * wu);
      f.w.material.opacity = Math.min(1, wu * 4) * fade * 0.9;
      if (u <= 0) p = f.p0;
      else if (u < 1) {
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        V.lerpVectors(f.p0, f.p1, e); V.y += Math.sin(Math.PI * e) * f.arc; p = V;
        Q.setFromAxisAngle(f.axis, (1 - e) ** 2 * Math.PI * 1.5);
      } else {
        if (b.landed < f.t0) { b.landed = S_.t; b.pos.copy(f.p1); puff(f.p1); }
        p = b.pos;
        if (fade <= 0) { f.w.visible = false; b.fly = null; }
      }
    } else if (b.side === 'A' && b.pos.y > top.A - S * 0.6 && S_.t - S_.wave < 3) {
      // 人浪：塔頂那圈依序跳起來，繞一圈
      const ang = (Math.atan2(b.pos.z - AZ, b.pos.x - AX) + Math.PI) / (2 * Math.PI);
      const d = (S_.t - S_.wave) / 2.4 - ang;
      if (d > 0 && d < 0.12) { V.copy(b.pos); V.y += Math.sin(d / 0.12 * Math.PI) * 0.32; p = V; }
    } else if (S_.think > 0.01 && b.side === S_.side && b.pos.y > top[b.side] - S * 1.1) {
      // 思考：最上面那圈輪流被抬起來掂一掂
      V.copy(b.pos); V.y += S_.think * Math.max(0, Math.sin(S_.t * 3.1 + i * 2.39)) ** 6 * 0.35; p = V;
    }
    M4.compose(p, Q, ONE); bricks.setMatrixAt(i, M4);
    const glow = Math.max(0, 1 - (S_.t - b.landed) / 0.6);
    bricks.setColorAt(i, tmpC.copy(baseC[i]).lerp(warm, glow * 0.6));
  }
  bricks.instanceMatrix.needsUpdate = true; bricks.instanceColor.needsUpdate = true;
}

// ---------- 狀態 ----------
// absent 不在／clear 待命／overcast 思考／storm 執行／clearing 收尾／waiting 等你
const STATES = {
  absent:   { label: '不在', rate: 10, goal: 'A' },
  clear:    { label: '待命', rate: 10, goal: 'A' },
  overcast: { label: '思考', rate: 10, goal: 'A', think: 1, bp: 1 },
  storm:    { label: '執行', rate: 9, goal: 'loop' },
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

const CB = new THREE.Vector3(), LB = new THREE.Vector3(), CP = new THREE.Vector3();
function step(dt) {
  dt *= P.tscale;
  S_.t += dt;
  const st = STATES[cur];
  const flying = brick.some(b => b.fly);
  // 目標岸
  if (st.goal === 'loop') {
    // 執行中：蓋好（城差頂石）就停一下讓頂石空位閃，再整批搬回去；塔蓋回來也停一下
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

  // 思考：塔頂掂磚＋對岸藍圖由下往上描
  const k = 1 - Math.exp(-dt * 2.5);
  S_.think += ((st.think || 0) * (S_.side === 'A' ? 1 : 0) - S_.think) * k;
  S_.bp += ((st.bp || 0) - S_.bp) * k;
  S_.reveal = cur === 'overcast' ? Math.min(4.5, S_.reveal + dt * 0.9) : S_.reveal;
  // 待命時隨機抽事件卡
  if (cur === 'clear' && count('A') === N && !flying && !brick.some(b => b.ev)) { S_.evNext -= dt; if (S_.evNext <= 0) { event(); S_.evNext = 14 + Math.random() * 12; } }
  else if (cur !== 'clear') S_.evNext = Math.max(S_.evNext, 8);
  BP.material.uniforms.alpha.value = S_.bp;
  BP.material.uniforms.reveal.value = S_.reveal;
  const mk = S_.t - S_.miss;   // 想念城：只亮城的地基那一層
  if (mk < 2.2 && S_.bp < 0.05) { BP.material.uniforms.reveal.value = 0.8; BP.material.uniforms.alpha.value = mk < 0.6 ? mk / 0.6 : 1 - (mk - 0.6) / 1.6; }
  // 等你久等：塔原本的地基浮出淡線框
  S_.waitT = cur === 'waiting' ? S_.waitT + dt : 0;
  BPA.material.uniforms.alpha.value += ((S_.waitT > 45 && count('A') === 0 ? 0.7 : 0) - BPA.material.uniforms.alpha.value) * k * 0.5;
  BPA.material.uniforms.reveal.value = 0.8; BPA.material.uniforms.time.value = S_.t;
  BP.material.uniforms.time.value = S_.t;
  // 頂石空位：城蓋滿（只差頂石）時閃
  const bFull = count('B') === N && !flying;
  const keyOn = bFull && (st.key || st.goal === 'loop') ? 1 : 0;
  S_.keyGlow += (keyOn - S_.keyGlow) * (1 - Math.exp(-dt * 6));
  const pulse = 0.5 + 0.5 * Math.sin(S_.t * 4.2);
  ghost.visible = S_.keyGlow > 0.02;
  ghost.material.opacity = S_.keyGlow * (0.4 + 0.6 * pulse);
  ghostFill.material.opacity = S_.keyGlow * (0.1 + 0.3 * pulse);
  ghost.position.y = keyPos.y + Math.sin(S_.t * 2) * 0.04;
  keyLight.intensity = S_.keyGlow * (0.6 + 1.2 * pulse) * 3;
  halo.material.opacity = S_.keyGlow * (0.35 + 0.5 * pulse); halo.position.y = ghost.position.y; halo.visible = ghost.visible;

  updateBricks();
  for (let i = 0; i < DUST; i++) {
    if (dustLife[i] <= 0) { dustA[i] = 0; continue; }
    dustLife[i] -= dt * 1.3; dustV[i].multiplyScalar(1 - dt * 2.5);
    dustPos[i * 3] += dustV[i].x * dt; dustPos[i * 3 + 1] += dustV[i].y * dt; dustPos[i * 3 + 2] += dustV[i].z * dt;
    dustA[i] = Math.max(0, dustLife[i]);
  }
  dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.a.needsUpdate = true;

  waterU.time.value = S_.t;
  for (const [i, t] of trees.entries()) t.rotation.z = Math.sin(S_.t * 0.8 + i) * 0.012;
  skyUpdate();
  // 鏡頭慢慢晃；城差頂石時推近空位，久等時再拉回來「回頭看」塔的地基
  const zt = keyOn ? (S_.waitT > 45 ? 0.25 : 1) : 0;
  S_.zoom += (zt - S_.zoom) * (1 - Math.exp(-dt * 2.2));
  const z = S_.zoom * S_.zoom * (3 - 2 * S_.zoom);
  CB.set(4.5 + Math.sin(S_.t * 0.05) * 0.5, 12.8, 26.5 + Math.cos(S_.t * 0.04) * 0.3);
  LB.set(0.4, 1.0, -0.9);
  CP.copy(keyPos).add(CB.clone().sub(keyPos).multiplyScalar(0.55));
  cam.position.lerpVectors(CB, CP, z);
  cam.lookAt(V.lerpVectors(LB, keyPos, z * 0.85));
  for (const c of clouds) { c.x += dt * 0.55; if (c.x > 28) c.x = -28; }
}

// ---------- 天色（跟真實時間或 ?day / ?night / ?hour=） ----------
const KEYS = [   // 時：天空頂、地平、太陽色、太陽強度、半球光、水色
  [0, 0x18243a, 0x2c3a52, 0x8fa6d8, 0.55, 0.45, 0x2c4656],
  [5, 0x2c3c5a, 0x8a7a80, 0xffb08a, 0.9, 0.7, 0x4c6670],
  [7, 0x9fbfd2, 0xf0d2b0, 0xffd2a0, 2.6, 1.3, 0x5f8f94],
  [11, 0xa9c8d6, 0xe8e2d0, 0xfff0dc, 3.4, 1.7, 0x5f8f94],
  [16, 0xa4c0cc, 0xf0d8b4, 0xffdcb0, 3.0, 1.5, 0x5f8f94],
  [18.3, 0x6f7f9c, 0xf0a878, 0xff9a60, 1.8, 0.9, 0x6a7e88],
  [20, 0x26344e, 0x4a4a62, 0x9fb0e0, 0.7, 0.55, 0x34505e],
  [24, 0x18243a, 0x2c3a52, 0x8fa6d8, 0.55, 0.45, 0x2c4656],
];
function hours() { if (CONFIG.clockHours != null) return CONFIG.clockHours; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
function keyAt(h) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  const col = (j) => new THREE.Color(a[j]).lerp(new THREE.Color(b[j]), t);
  return { top: col(1), hor: col(2), sun: col(3), si: a[4] + (b[4] - a[4]) * t, hi: a[5] + (b[5] - a[5]) * t, water: col(6) };
}
const bgCanvas = document.createElement('canvas'); bgCanvas.width = 4; bgCanvas.height = 256;
const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
let lastH = -1;
function skyUpdate() {
  const h = hours();
  if (Math.abs(h - lastH) < 0.01) return; lastH = h;
  const K = keyAt(h);
  const g = bgCanvas.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#' + K.top.getHexString()); gr.addColorStop(0.8, '#' + K.hor.getHexString()); gr.addColorStop(1, '#' + K.hor.getHexString());
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); bgTex.needsUpdate = true;
  scene.fog.color.copy(K.hor);
  sun.color.copy(K.sun); sun.intensity = K.si; hemi.intensity = K.hi;
  waterU.tint.value.copy(K.water);
  const night = THREE.MathUtils.clamp(1 - (K.si - 0.6) / 0.6, 0, 1);
  waterU.glint.value = 1 - night * 0.7;
  // 太陽：白天從左邊繞過來；夜裡月光從右上
  const ang = THREE.MathUtils.clamp((h - 6) / 12, 0, 1) * Math.PI;
  if (night > 0.5) sun.position.set(12, 16, 8);
  else sun.position.set(-16 * Math.cos(ang), 5 + 14 * Math.max(0.2, Math.sin(ang)), 10);
  lanternL.intensity = night * 6; lantern.userData.box.material.emissiveIntensity = night * 3;
  renderer.toneMappingExposure = 1.0 + night * 0.35;
}

// ---------- 迴圈、暫停、解析度 ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h;
  cam.fov = 26 * Math.max(1, (16 / 9) / cam.aspect) ** 0.8;   // 直的螢幕也裝得下兩岸
  cam.updateProjectionMatrix();
  dust.material.uniforms.scale.value = h * renderer.getPixelRatio();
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
function draw() { renderer.render(scene, cam); }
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
window.theme = { PARAMS: P, STATES, CONFIG, S: S_, AR, applyState, requestState, step, draw, jump, renderer, scene, cam, count, event };
