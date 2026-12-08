// 海岸長板下坡 — 第 1 步白模：純色幾何＋真實的光，用來鎖鏡頭與明暗分區。
// 座標：滑板手的腳在原點，前進方向 −Z，海在 −X（左），山在 +X（右）。
// 路是固定半徑 R 的右彎下坡（螺旋），圓心在 (R, ·, 0)：沿路的弧長 s、到圓心的距離 rho。
// 因為曲率固定，東西沿 s 往後流的時候畫面結構不變——之後「往前走」就靠這個。
// 網址參數：?yaw= ?pitch= ?fov= ?cam=s,off,h（鏡頭除錯）、?nofig=1 不放人形
import * as THREE from 'three';

const q = new URLSearchParams(location.search);
const R = 110, G = 0.09, SL = -95;                 // 彎道半徑、坡度、海平面（在腳下 95 m）
const RW = 3.3, WALL = 4.6, RAIL = 3.75, VERGE = 7;  // 路半寬、山壁、護欄、路肩外緣（到路中線）
const TH0 = -0.5, TH1 = 2.6;                       // 近景網格涵蓋的角度
const CAM = { s: -4.8, off: 0.1, h: 1.8, yaw: 12, pitch: -9, fov: 50 };   // off＝往海側偏幾公尺
if (q.get('cam')) [CAM.s, CAM.off, CAM.h] = q.get('cam').split(',').map(Number);
for (const k of ['yaw', 'pitch', 'fov']) if (q.get(k) != null) CAM[k] = +q.get(k);
const SUN = new THREE.Vector3(0.55, 0.78, 0.38).normalize();   // 指向太陽：右後上方，高約 49°

// ── 小工具 ──
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const sm = t => t * t * (3 - 2 * t);
const smooth = (a, b, x) => sm(Math.min(1, Math.max(0, (x - a) / (b - a))));
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1 + 4) * 0.3 + noise(x * 4.3 + 2, y * 4.3 + 7) * 0.15;
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const helixY = th => -G * R * th;
const onPath = (s, off, h, out = new THREE.Vector3()) => { const th = s / R, rho = R + off; return out.set(R - rho * Math.cos(th), helixY(th) + h, -rho * Math.sin(th)); };
const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });

// ── 海岸線（陸地在線的右邊）：崖腳 → 月牙灣 → 岬角 → 遠岸 ──
const COAST = (() => {
  const key = [[-112, 700], [-112, -120], [-80, -300], [-10, -420], [-17, -747], [-104, -1029], [-302, -1247], [-560, -1400],
    [-760, -1385], [-800, -1470], [-640, -1570], [-620, -1900], [-800, -2600], [-1150, -3700], [-1800, -6200]];
  const pts = [];
  for (let i = 0; i < key.length - 1; i++) {
    const p0 = key[Math.max(0, i - 1)], p1 = key[i], p2 = key[i + 1], p3 = key[Math.min(key.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) { const t = k / 8, t2 = t * t, t3 = t2 * t;
      pts.push([0, 1].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3))); }
  }
  pts.push(key[key.length - 1]);
  return pts;
})();
// 到海岸線的距離（陸地為正）
function inland(x, z) {
  let best = 1e9, side = 1;
  for (let i = 0; i < COAST.length - 1; i++) {
    const [ax, az] = COAST[i], [bx, bz] = COAST[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const px = x - ax - dx * t, pz = z - az - dz * t, d = px * px + pz * pz;
    if (d < best) { best = d; side = dx * pz - dz * px > 0 ? 1 : -1; }   // 線往 −Z 走，右邊是陸地
  }
  return Math.sqrt(best) * side;
}
function farY(x, z) {
  const d = inland(x, z);
  if (d <= 0) return SL - 3 + Math.max(d, -60) * 0.05;
  const beach = Math.min(d, 45) * 0.04, plain = Math.max(0, d - 45) * 0.07 / (1 + d / 2500);
  const mtn = smooth(180, 1500, d) * (120 + 330 * fbm(x / 1100, z / 1100)) + smooth(60, 500, d) * 40 * fbm(x / 260 + 3, z / 260);
  // 我們腳下這座山：路在山腰，海側是一路斜下去的陡坡
  const rho = Math.hypot(x - R, z), th = Math.min(TH1, Math.max(TH0, Math.atan2(-z, R - x)));
  const home = helixY(th) + (rho > R + VERGE ? -(rho - R - VERGE) * 0.95 : 40 * smooth(R, 0, rho));
  return Math.max(SL + 0.5 + beach + plain + mtn, Math.min(home, SL + 0.5 + d * 1.2));
}
// 近景（極座標）的地面高度
const wallH = s => 2.2 + 2.2 * noise(s / 9, 3.3);
function nearY(th, rho) {
  const off = rho - R, y0 = helixY(th), x = R - rho * Math.cos(th), z = -rho * Math.sin(th);
  if (off < -WALL) { const t = -WALL - off; return THREE.MathUtils.lerp(y0 + wallH(th * R) + t * 0.62 + (fbm(x / 14, z / 14) - 0.5) * Math.min(t, 8) * 0.7, 46 + 4 * fbm(x / 30, z / 30), smooth(20, 100, t)); }
  if (off <= VERGE) return y0 - Math.max(0, off - RW) * 0.06;
  const t = off - VERGE;
  return THREE.MathUtils.lerp(y0 - 0.25, Math.max(SL - 3, farY(x, z)), smooth(0, 1, t / 75)) + (fbm(x / 11, z / 11) - 0.5) * Math.min(t, 10) * 0.5;
}

// ── 渲染器、鏡頭、光 ──
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2('#a9cdea', 0.00016);
const cam = new THREE.PerspectiveCamera(CAM.fov, innerWidth / innerHeight, 0.3, 30000);
function placeCam(t = 0) {
  // 鎖定的動幅：位置 ±0.1 m、偏航 ±1.5°
  onPath(CAM.s, CAM.off + Math.sin(t * 0.23) * 0.1, CAM.h + Math.sin(t * 0.31) * 0.04, cam.position);
  cam.rotation.set(THREE.MathUtils.degToRad(CAM.pitch), THREE.MathUtils.degToRad(CAM.yaw + Math.sin(t * 0.17) * 1.5) - CAM.s / R, 0, 'YXZ');
  cam.fov = CAM.fov; cam.updateProjectionMatrix();
}
const sun = new THREE.DirectionalLight('#fff1d6', 3.0);
sun.position.copy(SUN).multiplyScalar(260).add(new THREE.Vector3(8, 0, -40)); sun.target.position.set(8, 0, -40);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 600 });
scene.add(sun, sun.target, new THREE.HemisphereLight('#bcd6ff', '#7d8a6a', 1.6));

// ── 天空與積雲 ──
{
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float h = normalize(d).y; vec3 c = mix(vec3(.62,.80,.95), vec3(.10,.30,.74), pow(clamp(h*1.6,0.,1.), .6)); gl_FragColor = vec4(c,1.); }' });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(25000, 32, 16), m); sky.renderOrder = -10; scene.add(sky);
  // 海平線上一整排積雲：一朵＝一堆球，底部壓平
  const g = new THREE.SphereGeometry(1, 10, 8), cm = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3c4', emissiveIntensity: 0.55, fog: false });
  const N = 900, inst = new THREE.InstancedMesh(g, cm, N), o = new THREE.Object3D(); let n = 0;
  for (let c = 0; c < 34 && n < N; c++) {
    const az = THREE.MathUtils.degToRad(-75 + c * 4.6 + rnd() * 3), dist = 12000 + rnd() * 5000, big = 0.6 + 1.5 * Math.pow(rnd(), 1.6) + (c > 14 && c < 26 ? 0.8 : 0);
    const cx = Math.sin(az) * dist, cz = -Math.cos(az) * dist, base = 350 + rnd() * 250, w = 1000 * big;
    for (let i = 0; i < 26 && n < N; i++) {
      const u = (rnd() - 0.5) * 2, up = (1 - u * u) * rnd(), r = (200 + 260 * rnd()) * big * (0.6 + 0.6 * up);
      o.position.set(cx + Math.cos(az) * u * w, base + up * 850 * big + r * 0.5, cz + Math.sin(az) * u * w + (rnd() - 0.5) * 500);
      o.scale.set(r, r * 0.9, r); o.updateMatrix(); inst.setMatrixAt(n++, o.matrix);
    }
  }
  inst.count = n; scene.add(inst);
}

// ── 遠景：海、海岸地形、小鎮 ──
{
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000).rotateX(-Math.PI / 2), mat('#2f7fd2'));
  sea.position.y = SL; scene.add(sea);
  // 淺灘（貼著沙灘的一圈藍綠）與沙灘：沿海岸線拉帶子
  const band = (d0, d1, y, color) => {
    const pos = [], idx = [];
    for (let i = 0; i < COAST.length; i++) {
      const a = COAST[Math.max(0, i - 1)], b = COAST[Math.min(COAST.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;   // 朝陸地
      pos.push(COAST[i][0] + nx * d0, y, COAST[i][1] + nz * d0, COAST[i][0] + nx * d1, y, COAST[i][1] + nz * d1);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, mat(color, { side: THREE.DoubleSide })));
  };
  band(-260, 0, SL + 0.15, '#4fc4d6'); band(-26, 0, SL + 0.3, '#eef6f4');
  const NX = 230, NZ = 260, x0 = -2600, x1 = 4200, z0 = -6400, z1 = 700;
  const g = new THREE.PlaneGeometry(1, 1, NX, NZ), p = g.attributes.position, col = [];
  const cSand = new THREE.Color('#e8d9b0'), cGreen = new THREE.Color('#4f8f4a'), cFar = new THREE.Color('#5c8f6a'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = x0 + (x1 - x0) * (p.getX(i) + 0.5), z = z0 + (z1 - z0) * (0.5 - p.getY(i));
    let y = farY(x, z);
    const rho = Math.hypot(x - R, z), th = Math.atan2(-z, R - x);
    if (rho < R + VERGE + 80 && th > TH0 && th < TH1) y = Math.min(y, nearY(th, rho) - 1.5);   // 近景網格底下讓開
    p.setXYZ(i, x, y, z);
    const d = inland(x, z); c.copy(cSand).lerp(cGreen, smooth(30, 55, d)).lerp(cFar, smooth(600, 2500, d)); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  scene.add(new THREE.Mesh(g, mat('#fff', { vertexColors: true })));
  // 小鎮：沙灘後面一片白色小方塊＋一座塔
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), town = new THREE.InstancedMesh(box, mat('#f4f1ea'), 420), o = new THREE.Object3D(); let n = 0;
  for (let i = 0; i < 6000 && n < 419; i++) {
    const x = -700 + rnd() * 1300, z = -430 - rnd() * 1250, d = inland(x, z);
    if (d < 55 || d > 430 || rnd() > 1.1 - d / 520) continue;
    o.position.set(x, farY(x, z) - 0.5, z); o.rotation.y = rnd() * 3; o.scale.set(9 + rnd() * 9, 5 + rnd() * 7, 8 + rnd() * 8); o.updateMatrix(); town.setMatrixAt(n++, o.matrix);
  }
  o.position.set(-60, farY(-60, -860), -860); o.rotation.y = 0.4; o.scale.set(7, 34, 7); o.updateMatrix(); town.setMatrixAt(n++, o.matrix);
  town.count = n; scene.add(town);
}

// ── 近景走廊：山、岩壁、路、路肩、崖 ──
function strip(offs, nTh, color, fn, shadow = [true, true]) {
  const pos = [], idx = [], W = offs.length;
  for (let i = 0; i <= nTh; i++) { const th = TH0 + (TH1 - TH0) * i / nTh; for (const off of offs) { const v = fn(th, off); pos.push(v.x, v.y, v.z); } }
  for (let i = 0; i < nTh; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, { side: THREE.DoubleSide })); m.castShadow = shadow[0]; m.receiveShadow = shadow[1]; scene.add(m); return m;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const ground = (th, off) => { const rho = R + off; return new THREE.Vector3(R - rho * Math.cos(th), nearY(th, rho), -rho * Math.sin(th)); };
const flat = h => (th, off) => onPath(th * R, off, h);
strip(range(-R + 2, -WALL - 0.01, 40), 340, '#5d9950', ground);                                              // 山坡
strip([0, 1], 340, '#a59b86', (th, k) => onPath(th * R, -WALL, k ? wallH(th * R) : -0.05));                    // 岩壁
strip(range(-WALL, -RW, 1), 340, '#8f8a7c', flat(0.02));                                                      // 山側邊溝
strip(range(-RW, RW, 4), 340, '#63656a', flat(0), [false, true]);                                             // 路面
strip(range(RW, VERGE, 3), 340, '#8fc86a', ground);                                                           // 海側路肩
strip(range(VERGE, VERGE + 80, 24), 340, '#5fa257', ground);                                                  // 崖
for (const [a, b, c] of [[-0.20, -0.08, '#e9b93a'], [0.08, 0.20, '#e9b93a'], [-3.05, -2.93, '#e8e6df'], [2.93, 3.05, '#e8e6df']])
  strip([a, b], 340, c, flat(0.015), [false, true]);                                                          // 黃色雙線、白邊線
// 護欄：橫梁＋每 4 m 一根柱
strip([0, 1], 340, '#d9d6cc', (th, k) => onPath(th * R, RAIL, k ? 0.82 : 0.50));
{
  const post = new THREE.BoxGeometry(0.14, 0.85, 0.14).translate(0, 0.42, 0), N = Math.floor((TH1 - TH0) * R / 4);
  const inst = new THREE.InstancedMesh(post, mat('#cfcbbf'), N), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) { const s = TH0 * R + i * 4; onPath(s, RAIL + 0.08, -0.05, o.position); o.rotation.y = -s / R; o.updateMatrix(); inst.setMatrixAt(i, o.matrix); }
  inst.castShadow = true; scene.add(inst);
}

// ── 路邊的東西：鳳凰木、芒草、灌木（位置之後會沿 s 流動）──
const blob = new THREE.SphereGeometry(1, 14, 10), cone = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
const add = (geo, color, p, sc, rot) => { const m = new THREE.Mesh(geo, mat(color)); m.position.copy(p); m.scale.set(...sc); if (rot) m.rotation.set(...rot); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
function flameTree(s, off, lean, size = 1) {
  const base = ground(s / R, off), top = onPath(s + 1.2, off + lean, 0).setY(base.y + 5.2 * size);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * size, 0.30 * size, 1, 8).translate(0, 0.5, 0), mat('#6a5544'));
  trunk.position.copy(base); trunk.scale.y = base.distanceTo(top); trunk.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(base).normalize());
  trunk.castShadow = true; scene.add(trunk);
  // 傘形樹冠：幾片壓扁的球，紅花在上、綠葉在下緣
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * 6.283 * 2 + rnd(), r = (i ? 1.5 + 3.2 * rnd() : 0) * size, p = top.clone().add(new THREE.Vector3(Math.cos(a) * r, (1.1 - r / size * 0.22) * size + rnd() * 0.7, Math.sin(a) * r));
    add(blob, i % 4 === 1 ? '#4d9a48' : '#e2572c', p, [(1.9 + rnd()) * size, (1.0 + rnd() * 0.5) * size, (1.9 + rnd()) * size]);
  }
}
flameTree(10, -6.2, 3.6, 1.55); flameTree(52, -8.5, 2.5, 1.25); flameTree(92, -8, 2, 1.1); flameTree(31, -11, 1.5, 0.9);
for (let i = 0; i < 46; i++) {   // 海側：芒草叢（近）、灌木（遠）
  const s = -4 + i * 2.6 + rnd() * 1.5, off = RAIL + 0.7 + rnd() * 2.6, p = ground(s / R, off);
  if (s < 16 || rnd() < 0.35) for (let k = 0; k < 5; k++) add(cone, '#c2dc86', p.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.9, -0.1, (rnd() - 0.5) * 0.9)), [0.22, 1.3 + rnd() * 1.1, 0.22], [(rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5 - 0.25]);
  else add(blob, '#4a8c45', p, [0.9 + rnd(), 0.6 + rnd() * 0.7, 0.9 + rnd()]);
}
for (let i = 0; i < 30; i++) {   // 山側：岩壁腳的草叢與壁頂的灌木
  const s = -2 + i * 4 + rnd() * 2, top = rnd() < 0.6, p = onPath(s, -WALL - (top ? 0.8 + rnd() * 2 : -0.5), top ? wallH(s) + 0.3 : 0.15);
  add(blob, top ? '#4a8c45' : '#7bb158', p, top ? [1.1 + rnd(), 0.7 + rnd() * 0.6, 1.1 + rnd()] : [0.5, 0.3, 0.5]);
}

// ── 人形比例尺（1.65 m，站在長板上；成品換成真 3D 滑板手）──
if (!q.get('nofig')) {
  const fig = new THREE.Group(), body = mat('#f2f2f0'), jeans = mat('#4a6fa8');
  const part = (g, m, y, sc) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.scale.set(...sc); o.castShadow = true; fig.add(o); };
  part(new THREE.BoxGeometry(1, 1, 1), mat('#b98a5a'), 0.11, [0.24, 0.025, 1.0]);
  part(new THREE.CapsuleGeometry(0.5, 1, 6, 10), jeans, 0.55, [0.34, 0.42, 0.30]);
  part(new THREE.CapsuleGeometry(0.5, 1, 6, 10), body, 1.18, [0.36, 0.30, 0.26]);
  part(blob, mat('#3a2c26'), 1.56, [0.115, 0.125, 0.115]);
  onPath(0, -0.3, 0, fig.position); fig.rotation.z = -0.10; fig.rotation.y = 0.12; scene.add(fig);
}

// ── 迴圈與測試介面 ──
let t = 0, last = performance.now();
function frame(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt; placeCam(q.get('still') ? 0 : t); renderer.render(scene, cam); requestAnimationFrame(frame); }
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });
placeCam(0); renderer.render(scene, cam); requestAnimationFrame(frame);
window.theme = { scene, cam, renderer, CAM, CONFIG: { polling: false, clockHours: null }, applyState() {}, setSessions() {}, requestState() {}, ready: true };
window.__ready = true;
