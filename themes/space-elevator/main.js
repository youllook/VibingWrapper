// 太空電梯 · 步驟 4 材質（?gray=1 回到步驟 3 灰模、?ids=1 分層遮罩）
// 兩個場景疊著畫：far（公里單位：地球球面、雲殼、積雲堆）先畫，清深度後再畫 near（公尺單位：電梯艙、導軌、夾具）。
// 兩台相機各自對準目標圖（氛圍優先：導軌消失點與地平線分開調，不強求同一套光學）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeFar, orientEarth, R } from './far.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d);

export const PARAMS = {
  // near 相機：用構圖約束解——導軌消失點落在 (vpx, vpy)、艙中心落在 (cx, cy)（螢幕 0–1，y 往下），
  // 剩下的自由度只有「從哪一側看」cAz 與距離 cDist（決定艙多大）、視角 fov
  vpx: num('vpx', 0.39), vpy: num('vpy', 0.01), cx: num('cx', 0.185), cy: num('cy', 0.7075),
  cAz: num('cAz', 165), cDist: num('cDist', 18.75), fov: num('fov', 46.5),
  capSpin: num('capSpin', 0), capTip: num('capTip', 0), // 艙繞導軌轉幾度、前窗朝下（0）或朝上（180）
  // far 相機（公里／度）
  alt: num('alt', 150), pitch: num('pitch', -13.375), froll: num('froll', 1.5), ffov: num('ffov', 80),
  // 雲
  cloudAlt: num('cloudAlt', 2), cov: num('cov', 0.46), cfreq: num('cfreq', 0.035),
  bankAz: num('bankAz', -55), bankDist: num('bankDist', 150), bankH: num('bankH', 75), bankR: num('bankR', 60),
  // 地球：鏡頭正下方的經緯度與鏡頭朝向（0＝北）；太陽相對 far 鏡頭的方位／仰角
  lat0: num('lat0', 24), lon0: num('lon0', 124.5), heading: num('heading', 255),
  sunAz: num('sunAz', 70), sunEl: num('sunEl', 22),
};
const P = PARAMS;
const FREEZE = q.has('freeze');
const IDS = q.has('ids'); // 分層遮罩模式：近景紅、雲綠、地球藍、天空黑
const GRAY = q.has('gray'); // 灰模（步驟 3 的樣子）

const RAIL_X = 1.2, SEG = 20; // 導軌間距（夾具滾輪位置）與一節長度（m）

const renderer = new THREE.WebGLRenderer({ antialias: !IDS, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.autoClear = false;
document.body.appendChild(renderer.domElement);

const COL = { near: 0xff0000, cloud: 0x00ff00, earth: 0x0000ff };
const flat = (layer, gray) => (IDS ? new THREE.MeshBasicMaterial({ color: COL[layer] }) : new THREE.MeshLambertMaterial({ color: gray }));
const metal = (layer, color, rough = 0.32, m = 0.85) => (IDS || GRAY ? flat(layer, color) : new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: m }));

// ---------------- far 場景（km） ----------------
const far = new THREE.Scene();
far.background = new THREE.Color(0x000000);
const farCam = new THREE.PerspectiveCamera(P.ffov, 16 / 9, 0.05, 30000);
const sunDir = new THREE.Vector3(1, 0.3, 0).normalize();   // far 世界的太陽方向（applyCams 依鏡頭算）
const camPos = new THREE.Vector3();
const texL = new THREE.TextureLoader();
const ltex = (f) => { const t = texL.load('textures/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const F = makeFar({ ids: IDS, sunDir, camPos, tex: { dayG: ltex('earth_day_4k.webp'), dayD: ltex('eastasia_day.webp') } });
const { earth, cloudShell, bank, sky } = F;
const cloudMat = F.cloudMat;
far.add(sky, earth, cloudShell, bank);

// ---------------- near 場景（m） ----------------
const near = new THREE.Scene();
const nearCam = new THREE.PerspectiveCamera(P.fov, 16 / 9, 0.5, 60000);
near.add(new THREE.HemisphereLight(0x223355, 0x4a78b8, GRAY ? 1.4 : 0.35));   // 上：太空暗藍、下：地球反光
const nsun = new THREE.DirectionalLight(0xfff1dd, GRAY ? 1.2 : 3.2); near.add(nsun);
if (!IDS && !GRAY) {
  // 環境反射：上半黑藍太空、下半亮藍地球＋白雲（給艙窗玻璃與導軌金屬）
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 d; void main(){ float y=normalize(d).y; vec3 up=mix(vec3(.05,.15,.45),vec3(.005,.01,.04),smoothstep(0.,.6,y)); vec3 dn=mix(vec3(.35,.55,.9),vec3(.75,.82,.95),smoothstep(-.1,-.6,y)); gl_FragColor=vec4(y>0.?up:dn,1.); }',
  })));
  near.environment = new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.02).texture;
  near.environmentIntensity = 0.9;
}

const railGeo = new THREE.CylinderGeometry(0.3, 0.3, 40000, 12, 1);
railGeo.translate(0, 20000 - 400, 0);
for (const x of [-RAIL_X, RAIL_X]) { const r = new THREE.Mesh(railGeo, metal('near', 0xd6dbe2, 0.28, 0.9)); r.position.x = x; near.add(r); }
const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 40000, 10, 1).translate(0, 19600, 0), metal('near', 0x6d737c, 0.45, 0.8));
near.add(cable);

const capsule = new THREE.Group();   // 主艙：長軸沿導軌，前窗朝下（看著地球）；外層 capsule 繞導軌（Y）轉，內層把 +X 對到 −Y
const capInner = new THREE.Group(); capInner.rotation.z = -Math.PI / 2; capsule.add(capInner);
near.add(capsule);
const other = new THREE.Group();     // 對向下降艙
other.rotation.set(0, Math.PI, -Math.PI / 2);
other.position.set(0, 150, -2.45);
near.add(other);

let clampMeshes = []; const N_CLAMP = 160;
const loader = new GLTFLoader();
const grayify = (root, layer, gray) => root.traverse((o) => { if (o.isMesh) o.material = flat(layer, gray); });
const ready = Promise.all([
  loader.loadAsync('models/capsule.glb').then((g) => {
    if (IDS || GRAY) grayify(g.scene, 'near', 0xdedede);
    capInner.add(g.scene); other.add(g.scene.clone());
  }),
  loader.loadAsync('models/clamp.glb').then((g) => {
    if (IDS || GRAY) grayify(g.scene, 'near', 0x8c8c8c);
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, N_CLAMP);
      im.userData.base = o.matrixWorld.clone(); im.frustumCulled = false;
      near.add(im); clampMeshes.push(im);
    });
  }),
]);

// 夾具沿導軌一節一節往下捲（無限：取 mod SEG）
const _m = new THREE.Matrix4(), _r = new THREE.Matrix4().makeRotationX(Math.PI / 2);
function placeClamps(climb) {
  const off = -(climb % SEG);
  for (const im of clampMeshes) {
    for (let i = 0; i < N_CLAMP; i++) {
      const y = off + (i - 8) * SEG * (1 + Math.max(0, i - 40) * 0.08); // 遠處拉開（看不出來，省數量）
      _m.makeTranslation(0, y, 0).multiply(_r).multiply(im.userData.base);
      im.setMatrixAt(i, _m);
    }
    im.instanceMatrix.needsUpdate = true;
  }
}

// ---------------- 相機 ----------------
const D2R = Math.PI / 180;
function applyCams() {
  const sp = P.capSpin * D2R;
  capsule.rotation.set(0, sp, 0); capInner.rotation.set(0, 0, -Math.PI / 2 + P.capTip * D2R);
  capsule.position.set(Math.sin(sp) * 2.45, 0, Math.cos(sp) * 2.45); // 抱軌那面（−Z）永遠朝導軌
  nearCam.fov = P.fov; nearCam.updateProjectionMatrix();
  const tv = Math.tan(P.fov * D2R / 2), th = tv * nearCam.aspect;
  const ray = (sx, sy) => new THREE.Vector3((2 * sx - 1) * th, (1 - 2 * sy) * tv, -1).normalize();
  const dVp = ray(P.vpx, P.vpy), dC = ray(P.cx, P.cy);
  const alpha = dVp.angleTo(dC), az = P.cAz * D2R;
  // 世界：導軌方向 +Y；相機→艙的方向 u 與 +Y 夾 alpha
  const u = new THREE.Vector3(Math.sin(alpha) * Math.sin(az), Math.cos(alpha), Math.sin(alpha) * Math.cos(az));
  nearCam.position.copy(capsule.position).addScaledVector(u, -P.cDist);
  const frame = (a, b) => { const a2 = b.clone().addScaledVector(a, -b.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, a2, new THREE.Vector3().crossVectors(a, a2)); };
  const A = frame(dVp, dC), B = frame(new THREE.Vector3(0, 1, 0), u);
  nearCam.quaternion.setFromRotationMatrix(B.multiply(A.transpose()));

  farCam.position.set(0, P.alt, 0);
  farCam.rotation.set(P.pitch * D2R, 0, P.froll * D2R, 'YXZ');
  farCam.fov = P.ffov; farCam.updateProjectionMatrix(); farCam.updateMatrixWorld();
  cloudShell.scale.setScalar((R + P.cloudAlt) / (R + 8));
  cloudMat.uniforms.cov.value = P.cov; cloudMat.uniforms.freq.value = P.cfreq;
  orientEarth(earth, P.lat0, P.lon0, P.heading);
  camPos.copy(farCam.position); sky.position.copy(camPos);
  F.skyMat.uniforms.dip.value = Math.acos(R / (R + P.alt));
  // 太陽：相對 far 鏡頭的方位（右為正）／仰角 → far 世界；near 用同一個「鏡頭空間方向」，兩邊打光一致
  const sa = P.sunAz * D2R, se = P.sunEl * D2R;
  const sView = new THREE.Vector3(Math.sin(sa) * Math.cos(se), Math.sin(se), -Math.cos(sa) * Math.cos(se));
  sunDir.copy(sView).applyQuaternion(farCam.quaternion).normalize();
  nearCam.updateMatrixWorld();
  nsun.position.copy(sView).applyQuaternion(nearCam.quaternion).multiplyScalar(100);
  // 積雲堆擺在 far 相機的左前方（方位角相對鏡頭正前方 −Z）
  const ba = P.bankAz * D2R;
  bank.position.set(Math.sin(ba) * P.bankDist, P.bankH, -Math.cos(ba) * P.bankDist);
  bank.scale.setScalar(P.bankR);
  F.bankMat.uniforms.camObj.value.copy(camPos).sub(bank.position).divideScalar(P.bankR);
  F.bankMat.uniforms.sunObj.value.copy(sunDir);
}

function resize(w = innerWidth, h = innerHeight) {
  renderer.setSize(w, h, false);
  nearCam.aspect = farCam.aspect = w / h;
  applyCams();
}
addEventListener('resize', () => resize());

function draw() {
  renderer.clear();
  renderer.render(far, farCam);
  renderer.clearDepth();
  renderer.render(near, nearCam);
}

let climb = 0, last = performance.now(), paused = false;
function loop(now) {
  requestAnimationFrame(loop);
  if (paused || document.hidden) { last = now; return; }
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!FREEZE) climb += dt * 60; // 灰模：固定 60 m/s
  placeClamps(climb);
  draw();
}

// 給驗收工具：在指定尺寸下畫一張（遮罩模式時就是分層色塊），回傳 dataURL
function mask(w = 480, h = 270) {
  const cw = renderer.domElement.width, ch = renderer.domElement.height;
  resize(w, h); placeClamps(climb); draw();
  const url = renderer.domElement.toDataURL('image/png');
  resize(cw, ch); return url;
}
function set(o) { Object.assign(P, o); applyCams(); placeClamps(climb); draw(); }

window.theme = { PARAMS, ready, mask, set, draw, F, far, near };
window.wpPause = (on) => { paused = !!on; };

resize();
ready.then(() => { placeClamps(climb); draw(); window.theme.loaded = true; });
requestAnimationFrame(loop);
