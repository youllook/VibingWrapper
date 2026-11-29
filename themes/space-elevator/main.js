// 太空電梯 · 步驟 3 擺景（灰模）
// 兩個場景疊著畫：far（公里單位：地球球面、雲殼、積雲堆）先畫，清深度後再畫 near（公尺單位：電梯艙、導軌、夾具）。
// 兩台相機各自對準目標圖（氛圍優先：導軌消失點與地平線分開調，不強求同一套光學）。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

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
  cloudAlt: num('cloudAlt', 2), cov: num('cov', 0.48), cfreq: num('cfreq', 0.017),
  bankAz: num('bankAz', -55), bankDist: num('bankDist', 160), bankH: num('bankH', 80), bankR: num('bankR', 65),
};
const P = PARAMS;
const FREEZE = q.has('freeze');
const IDS = q.has('ids'); // 分層遮罩模式：近景紅、雲綠、地球藍、天空黑

const R = 6371; // 地球半徑（km）
const RAIL_X = 1.2, SEG = 20; // 導軌間距（夾具滾輪位置）與一節長度（m）

const renderer = new THREE.WebGLRenderer({ antialias: !IDS, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1);
renderer.autoClear = false;
document.body.appendChild(renderer.domElement);

const COL = { near: 0xff0000, cloud: 0x00ff00, earth: 0x0000ff };
const flat = (layer, gray) => (IDS ? new THREE.MeshBasicMaterial({ color: COL[layer] }) : new THREE.MeshLambertMaterial({ color: gray }));

// ---------------- far 場景（km） ----------------
const far = new THREE.Scene();
far.background = new THREE.Color(IDS ? 0x000000 : 0x10182a);
const farCam = new THREE.PerspectiveCamera(P.ffov, 16 / 9, 0.05, 30000);
far.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(1, 1, -0.3); far.add(sun);

const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 256, 128), flat('earth', 0x4a6f9a));
earth.position.set(0, -R, 0);
far.add(earth);

// 雲殼：球面上的雜訊覆蓋率（灰模階段只看雲在哪裡）
const NOISE = `
float h3(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }`;
const cloudMat = new THREE.ShaderMaterial({
  transparent: !IDS, depthWrite: false,
  uniforms: { cov: { value: P.cov }, freq: { value: P.cfreq }, ids: { value: IDS ? 1 : 0 } },
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
  varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
#include <logdepthbuf_vertex>
  }`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
    uniform float cov, freq, ids; varying vec3 vW;
    void main(){
#include <logdepthbuf_fragment>
      float n=fbm(vW*freq); float a=smoothstep(1.0-cov, 1.0-cov+0.08, n);
      if(ids>0.5){ if(a<0.5) discard; gl_FragColor=vec4(0,1,0,1); return; }
      gl_FragColor=vec4(vec3(0.92),a); }`,
});
const cloudShell = new THREE.Mesh(new THREE.SphereGeometry(R + 8, 256, 128), cloudMat);
cloudShell.position.copy(earth.position);
far.add(cloudShell);

// 積雲堆：鏡頭左前方、跟電梯差不多高的一團（目標圖左側那片）
const bank = new THREE.Group();
{
  const g = new THREE.IcosahedronGeometry(1, 3), m = flat('cloud', 0xeeeeee);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const s = 0.35 + rnd() * 0.5, b = new THREE.Mesh(g, m);
    b.position.set((rnd() - 0.5) * 2.2, (rnd() - 0.3) * 0.7, (rnd() - 0.5) * 1.6);
    b.scale.setScalar(s); bank.add(b);
  }
}
far.add(bank);

// ---------------- near 場景（m） ----------------
const near = new THREE.Scene();
const nearCam = new THREE.PerspectiveCamera(P.fov, 16 / 9, 0.5, 60000);
near.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.4));
const nsun = new THREE.DirectionalLight(0xffffff, 1.2); nsun.position.set(1, 0.6, 1); near.add(nsun);

const railGeo = new THREE.CylinderGeometry(0.3, 0.3, 40000, 12, 1);
railGeo.translate(0, 20000 - 400, 0);
for (const x of [-RAIL_X, RAIL_X]) { const r = new THREE.Mesh(railGeo, flat('near', 0xb8b8b8)); r.position.x = x; near.add(r); }
const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 40000, 10, 1).translate(0, 19600, 0), flat('near', 0x9a9a9a));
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
    if (!q.has('tex')) grayify(g.scene, 'near', 0xdedede);
    capInner.add(g.scene); other.add(g.scene.clone());
  }),
  loader.loadAsync('models/clamp.glb').then((g) => {
    if (!q.has('tex')) grayify(g.scene, 'near', 0x8c8c8c);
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
  farCam.fov = P.ffov; farCam.updateProjectionMatrix();
  cloudShell.scale.setScalar((R + P.cloudAlt) / (R + 8));
  cloudMat.uniforms.cov.value = P.cov; cloudMat.uniforms.freq.value = P.cfreq;
  // 積雲堆擺在 far 相機的左前方（方位角相對鏡頭正前方 −Z）
  const ba = P.bankAz * D2R;
  bank.position.set(Math.sin(ba) * P.bankDist, P.bankH, -Math.cos(ba) * P.bankDist);
  bank.scale.setScalar(P.bankR);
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

window.theme = { PARAMS, ready, mask, set, draw };
window.wpPause = (on) => { paused = !!on; };

resize();
ready.then(() => { placeClamps(climb); draw(); window.theme.loaded = true; });
requestAnimationFrame(loop);
