// 太空電梯 · 步驟 5 燈光特效＋狀態×高度（?gray=1 灰模、?ids=1 分層遮罩、?state=working 固定狀態、?alt=150 固定高度）
// 兩個場景疊著畫：far（公里單位：地球球面、雲殼、積雲堆）先畫，清深度後再畫 near（公尺單位：電梯艙、導軌、夾具）。
// 兩台相機各自對準目標圖（氛圍優先：導軌消失點與地平線分開調，不強求同一套光學）。
// 一輪 Claude 工作＝一趟上升：高度 h 只升不降；回低空不播下降，用雲牆（白雲吞沒畫面）遮住。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeFar, orientEarth, R, U } from './far.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d);

export const PARAMS = {
  // near 相機：用構圖約束解——導軌消失點落在 (vpx, vpy)、艙中心落在 (cx, cy)（螢幕 0–1，y 往下），
  // 剩下的自由度只有「從哪一側看」cAz 與距離 cDist（決定艙多大）、視角 fov
  vpx: num('vpx', 0.39), vpy: num('vpy', 0.01), cx: num('cx', 0.185), cy: num('cy', 0.7075),
  cAz: num('cAz', 165), cDist: num('cDist', 18.75), fov: num('fov', 46.5),
  capSpin: num('capSpin', 0), capTip: num('capTip', 0), // 艙繞導軌轉幾度、前窗朝下（0）或朝上（180）
  // far 相機（公里／度）；alt 由狀態驅動（?alt= 固定）
  alt: num('alt', 150), pitch: num('pitch', -13.375), froll: num('froll', 1.5), ffov: num('ffov', 80),
  // 雲：雲層在 6 km。平常（待命／不在）在雲層底下 3 km：藍天、地平線、頭上是雲；開始思考就往上穿雲，出了雲層天就黑（氛圍優先）
  cloudAlt: num('cloudAlt', 6), cov: num('cov', 0.46), cfreq: num('cfreq', 0.017),
  bankAz: num('bankAz', -55), bankDist: num('bankDist', 150), bankH: num('bankH', 75), bankR: num('bankR', 60),
  // 地球：鏡頭正下方的經緯度與鏡頭朝向（0＝北）；太陽相對 far 鏡頭的方位／仰角
  lat0: num('lat0', 24), lon0: num('lon0', 124.5), heading: num('heading', 255),
  sunAz: num('sunAz', 70), sunEl: num('sunEl', 22),
  res: num('res', 0.5), // 渲染解析度倍率（規格：半解析度）
  tscale: num('tscale', 1), // 高度變化快轉倍率（錄分鏡用：一輪 60 秒也看得到爬上太空）
};
const P = PARAMS;
const FREEZE = q.has('freeze');
const IDS = q.has('ids'); // 分層遮罩模式：近景紅、雲綠、地球藍、天空黑
const GRAY = q.has('gray'); // 灰模（步驟 3 的樣子）
const FIXALT = IDS || q.has('alt');

const RAIL_X = 1.2, SEG = 20; // 導軌間距（夾具滾輪位置）與一節長度（m）

const renderer = new THREE.WebGLRenderer({ antialias: !IDS, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(P.res);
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
const F = makeFar({ ids: IDS, sunDir, camPos, tex: {
  cloud: (() => { const t = texL.load('textures/clouds_4k.webp'); t.anisotropy = 8; return t; })(), dayG: ltex('earth_day_4k.webp'), dayD: ltex('eastasia_day.webp'), nightG: ltex('earth_night_4k.webp'), nightD: ltex('eastasia_night.webp') } });
const { earth, cloudShell, bank, sky } = F;
const cloudMat = F.cloudMat;
far.add(sky, earth, cloudShell, bank, F.moon, F.slab);
// 雲層附近的一朵朵積雲（跟原本左側那團同一個體積雲 shader）：方位（相對鏡頭正前方，度）、水平距離 km、半徑 km
const CU = []   // 2026-11-29 用戶：不要另外的積雲，改成雲層本身有厚度（F.slab）
  
  .map(([az, d, r], i) => { const m = F.makeCumulus(1.3 + i * 2.17); far.add(m); return { m, az: az * Math.PI / 180, d, r }; });

// ---------------- near 場景（m） ----------------
const near = new THREE.Scene();
const nearCam = new THREE.PerspectiveCamera(P.fov, 16 / 9, 0.5, 60000);
const hemi = new THREE.HemisphereLight(0x223355, 0x4a78b8, GRAY ? 1.4 : 0.35); near.add(hemi);   // 上：太空暗藍、下：地球反光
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
const camBase = new THREE.Vector3();
// 經過的導軌燈：兩盞琥珀點光跟著最近那一節燈往下掃過艙身（爬升的感覺）
const passL = [-1, 1].map((k) => { const l = new THREE.PointLight(0xffa040, 0, 8, 2); l.userData.k = k; return l; });
if (!IDS && !GRAY) near.add(...passL);
const capLamp = new THREE.PointLight(0xffb060, 0, 40, 1.6); capLamp.position.set(0, -2, 3.2); capsule.add(capLamp); // 艙燈（等你時閃一下）
const other = new THREE.Group();     // 對向下降艙：抱在左導軌外側、前窗朝下（頭先下），偶發從上方滑下來交會（藏在導軌後面看不到，所以不放 −Z）
const otherInner = new THREE.Group(); otherInner.rotation.z = -Math.PI / 2; other.add(otherInner);
other.rotation.set(0, -Math.PI / 2, 0);
other.position.set(-3.3, 1e5, 0); other.visible = false;
near.add(other);

// 速度線：空氣裡的冰晶／塵，執行衝刺時被拉成細光條往下掠過
const N_DUST = 70;
const dustMat = new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const dust = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05), dustMat, N_DUST); dust.frustumCulled = false;
const DUST = Array.from({ length: N_DUST }, () => {
  const a = Math.random() * Math.PI * 2, d = 10 + Math.pow(Math.random(), 1.3) * 70;
  return { x: Math.cos(a) * d, z: Math.sin(a) * d, y0: Math.random() * 400 };
});
if (!IDS && !GRAY) near.add(dust);

// 導軌燈：x04 的琥珀長光條，嵌在兩條導軌朝鏡頭那側；每節 2 條。速度快時再拉長（動態模糊）
// 光暈不用球（球跟導軌相交會切出圓圈邊），改成沿光條的柔光貼片：頂點在視空間沿線段展開，片段算到線段的距離
const N_CLAMP = 160, LAMP_PER = 2, N_LAMP = N_CLAMP * LAMP_PER * 2, LAMP_LEN = 1.8;
const lampCore = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.075, 1, 4, 10),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.12).multiplyScalar(1.6), toneMapped: false }), N_LAMP);
const haloMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { gain: { value: 1 }, w: { value: 0.42 } },
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float w; varying vec2 vSeg; varying float vLen;
void main(){
  vec4 c4=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  vec3 ax=(modelViewMatrix*instanceMatrix*vec4(0.,1.,0.,0.)).xyz; float len=length(ax); vec3 dir=ax/len;
  vec3 A=c4.xyz-ax*.5; vec3 side=normalize(cross(dir, normalize(c4.xyz)));
  float t=(position.y+.5)*(len+2.*w)-w, s=position.x*2.*w;  // 沿線（m）、橫向（m）
  vec3 p=A+dir*t+side*s; p-=normalize(p)*0.6;               // 往鏡頭拉一點：不跟導軌相交
  vSeg=vec2(t,s); vLen=len; gl_Position=projectionMatrix*vec4(p,1.);
#include <logdepthbuf_vertex>
}`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float gain, w; varying vec2 vSeg; varying float vLen;
void main(){
#include <logdepthbuf_fragment>
  float d=length(vec2(vSeg.y, max(0., max(-vSeg.x, vSeg.x-vLen))))/w;
  float f=exp(-d*d*3.5)+0.35*exp(-d*d*0.9)*(1.-d);
  gl_FragColor=vec4(vec3(1.,.55,.18)*max(f,0.)*gain,1.); }`,
});
const lampHalo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), haloMat, N_LAMP);
for (const m of [lampCore, lampHalo]) { m.frustumCulled = false; if (!IDS && !GRAY) near.add(m); }

// 穿雲：低空時一團團雲氣從艙旁往下掠過（公告板，程式雜訊）
const N_WISP = 14;
const wispMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { amt: { value: 0 }, night: U.night, sun: { value: new THREE.Vector3() } },
  vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float seed; varying vec2 vUv; varying float vSeed;
void main(){ vUv=uv; vSeed=seed; vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
  float s=length(instanceMatrix[0].xyz); c.xy+=position.xy*s; gl_Position=projectionMatrix*c;
#include <logdepthbuf_vertex>
}`,
  fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float amt, night; varying vec2 vUv; varying float vSeed;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.07; a*=.5; } return s; }
void main(){
#include <logdepthbuf_fragment>
  vec2 p=vUv-.5; float r=length(p*vec2(1.,.8));
  float n=fb(vUv*3.+vSeed*17.); float d=smoothstep(.45,.1,r+(.5-n)*.35)*smoothstep(.5,.3,r);
  if(d<.003) discard;
  vec3 c=mix(vec3(.62,.72,.9), vec3(1.,.98,.95), smoothstep(.3,.8,n+p.y*.4))*(1.-night*.85);
  gl_FragColor=vec4(c, d*amt*.6);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
});
const wispGeo = new THREE.PlaneGeometry(1, 1);
const wseed = new Float32Array(N_WISP); for (let i = 0; i < N_WISP; i++) wseed[i] = Math.random();
wispGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(wseed, 1));
const wisps = new THREE.InstancedMesh(wispGeo, wispMat, N_WISP); wisps.frustumCulled = false; wisps.renderOrder = 5;
const WISP = Array.from({ length: N_WISP }, (_, i) => {
  const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 120;
  return { x: Math.cos(a) * d, z: Math.sin(a) * d, y0: Math.random() * 1600, s: 18 + Math.random() * 45 };
});
if (!IDS && !GRAY) near.add(wisps);

// 雲牆：全螢幕白雲（回低空時遮住重置）
const wallMat = new THREE.ShaderMaterial({
  transparent: true, depthTest: false, depthWrite: false,
  uniforms: { amt: { value: 0 }, t: { value: 0 }, night: U.night },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform float amt, t, night; varying vec2 vUv;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=.5; } return s; }
void main(){ vec2 p=vUv*vec2(3.2,1.8); p.y-=t*1.6;           // 雲往下掠過＝往上衝
  float n=fb(p+fb(p*1.7)*0.8);
  float a=clamp(amt*1.6-0.6+n*0.8*(1.-amt)+ (amt>0.99?1.:0.),0.,1.);
  vec3 c=mix(vec3(.72,.8,.93), vec3(1.,.99,.97), n)*(1.-night*.82);
  gl_FragColor=vec4(c,a); }`,
});
const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), wallMat); wall.frustumCulled = false;
const wallScene = new THREE.Scene(); wallScene.add(wall);
const wallCam = new THREE.Camera();

let clampMeshes = [];
const loader = new GLTFLoader();
const grayify = (root, layer, gray) => root.traverse((o) => { if (o.isMesh) o.material = flat(layer, gray); });
const ready = Promise.all([
  loader.loadAsync('models/capsule.glb').then((g) => {
    if (IDS || GRAY) grayify(g.scene, 'near', 0xdedede);
    capInner.add(g.scene); otherInner.add(g.scene.clone());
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

// 夾具＋導軌燈沿導軌一節一節往下捲（無限：取 mod SEG）；streak＝光條長度（m）
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4().makeRotationX(Math.PI / 2), _s = new THREE.Matrix4();
const clampY = (i, off) => off + (i - 8) * SEG * (1 + Math.max(0, i - 40) * 0.08); // 遠處拉開（看不出來，省數量）
let lastStreak = 0;
function placeClamps(climb, streak = lastStreak) {
  const off = -(climb % SEG);
  for (const im of clampMeshes) {
    for (let i = 0; i < N_CLAMP; i++) {
      _m.makeTranslation(0, clampY(i, off), 0).multiply(_r).multiply(im.userData.base);
      im.setMatrixAt(i, _m);
    }
    im.instanceMatrix.needsUpdate = true;
  }
  lastStreak = streak; const len = LAMP_LEN + Math.min(streak, 4.5); // 間距 10 m：拉長也要留縫，才看得出一條條
  for (let i = 0; i < N_CLAMP; i++) {
    for (let j = 0; j < LAMP_PER; j++) {
      // 兩節夾具之間等距（避開夾具）；光條往上拖（看起來往下流）
      const y = clampY(i, off) + (j + 0.5) * (clampY(i + 1, off) - clampY(i, off)) / LAMP_PER + (len - LAMP_LEN) * 0.5;
      for (let k = 0; k < 2; k++) {
        const n = (i * LAMP_PER + j) * 2 + k;
        _m.makeTranslation((k ? 1 : -1) * RAIL_X, y, 0.31).multiply(_s.makeScale(1, len, 1));
        lampCore.setMatrixAt(n, _m); lampHalo.setMatrixAt(n, _m);
      }
    }
  }
  lampCore.instanceMatrix.needsUpdate = lampHalo.instanceMatrix.needsUpdate = true;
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
  capsule.position.y = typeof S === 'undefined' ? 0 : S.capOff;   // 交棒時艙沿導軌滑（相機不跟）
  camBase.copy(nearCam.position);
  applyFar();
}
// 大氣量：雲層以下＝1；穿出雲層後很快掉到 0（天轉黑）
const airAt = (h) => Math.exp(-Math.max(0, h - P.cloudAlt) / 2);
function applyFar() {
  farCam.position.set(0, P.alt, 0);
  const lowA = FIXALT && IDS ? 0 : airAt(P.alt);   // 雲層底下抬頭看：天空多、海少
  farCam.rotation.set((P.pitch + (4 - P.pitch) * lowA) * D2R, 0, P.froll * D2R, 'YXZ');
  farCam.fov = P.ffov; farCam.updateProjectionMatrix(); farCam.updateMatrixWorld();
  cloudShell.scale.setScalar((R + P.cloudAlt) / (R + 8));
  cloudMat.uniforms.cov.value = P.cov + 0.08 * (FIXALT && IDS ? 0 : airAt(P.alt));
  cloudMat.uniforms.freq.value = P.cfreq;
  F.earthMat.uniforms.cAlt.value = P.cloudAlt;
  orientEarth(earth, P.lat0, P.lon0 - S.lon, P.heading);   // S.lon：越高轉越快（往西轉：台灣→中國→印度，看得到陸地）
  F.CL.ref.value.set(P.lon0 * D2R, P.lat0 * D2R);
  earth.updateMatrix(); F.CL.eInv.value.setFromMatrix4(earth.matrix).transpose();   // 只有旋轉：轉置＝反矩陣
  camPos.copy(farCam.position); sky.position.copy(camPos);
  F.skyMat.uniforms.dip.value = Math.acos(R / (R + P.alt));
  U.air.value = FIXALT && IDS ? 0 : airAt(P.alt);
  // 太陽：相對 far 鏡頭的方位（右為正）／仰角 → far 世界；near 用同一個「鏡頭空間方向」，兩邊打光一致
  const sa = P.sunAz * D2R, se = P.sunEl * D2R;
  const sView = new THREE.Vector3(Math.sin(sa) * Math.cos(se), Math.sin(se), -Math.cos(sa) * Math.cos(se));
  sunDir.copy(sView).applyQuaternion(farCam.quaternion).normalize();
  nearCam.updateMatrixWorld();
  nsun.position.copy(sView).applyQuaternion(nearCam.quaternion).multiplyScalar(100);
  // 積雲堆擺在 far 相機的左前方（方位角相對鏡頭正前方 −Z）；低空時縮成一座真實尺寸的積雨雲、在頭頂聳立，越爬越沉到下面
  const k = Math.pow(Math.min(1, P.alt / 150), 0.7);
  const ba = P.bankAz * D2R, bd = P.bankDist * k, br = P.bankR * k;
  bank.position.set(Math.sin(ba) * bd, P.cloudAlt + (P.bankH - P.cloudAlt) * k, -Math.cos(ba) * bd);
  bank.scale.setScalar(br);
  F.bankMat.uniforms.camObj.value.copy(camPos).sub(bank.position).divideScalar(br);
  F.bankMat.uniforms.sunObj.value.copy(sunDir);
  // 體積雲層：雲層附近才開（25 km 以上關掉，交給平的雲殼）
  F.slab.position.copy(camPos); F.slabMat.uniforms.on.value = IDS ? 0 : 1 - THREE.MathUtils.smoothstep(P.alt, P.cloudAlt + 12, P.cloudAlt + 25);
  F.slab.visible = F.slabMat.uniforms.on.value > 0.002;
  const cuFade = 1 - THREE.MathUtils.smoothstep(P.alt, 20, 45);
  for (const c of CU) {
    c.m.visible = cuFade > 0.01 && !IDS;
    if (!c.m.visible) continue;
    const drift = ((S.t * 0.006 + c.az * 9) % 8) - 4;   // km
    c.m.position.set(Math.sin(c.az) * c.d + drift, P.cloudAlt + c.r * 0.6, -Math.cos(c.az) * c.d);
    c.m.scale.setScalar(c.r);
    c.m.material.uniforms.camObj.value.copy(camPos).sub(c.m.position).divideScalar(c.r);
    c.m.material.uniforms.sunObj.value.copy(sunDir);
    c.m.material.uniforms.fade.value = cuFade;
  }
  // 月球＝目標：在導軌消失點附近（電梯盡頭），出了大氣才浮現，越靠近越大
  const show = THREE.MathUtils.smoothstep(P.alt, 25, 90);
  F.moonMat.uniforms.show.value = IDS ? 0 : show;
  const md = new THREE.Vector3(2 * 0.385 - 1, 1 - 2 * 0.085, 0.5).unproject(farCam).sub(farCam.position).normalize();
  F.moon.position.copy(camPos).addScaledVector(md, 15000);
  F.moon.scale.setScalar(15000 * Math.tan(4.2 * D2R) * (1 + 0.25 * THREE.MathUtils.smoothstep(P.alt, 100, 150)));
}

function resize(w = innerWidth, h = innerHeight) {
  renderer.setSize(w, h, false);
  nearCam.aspect = farCam.aspect = w / h;
  applyCams();
}
addEventListener('resize', () => resize());

// 交棒轉場：換高度那一刻先把舊的遠景拍下來，再淡出（新的遠景在底下）
let snapRT = null;
const snapMat = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, opacity: 0 });
const snapScene = new THREE.Scene(); snapScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), snapMat));
const snapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function takeSnap() {
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  if (!snapRT || snapRT.width !== v.x || snapRT.height !== v.y) {
    snapRT?.dispose(); snapRT = new THREE.WebGLRenderTarget(v.x, v.y, { type: THREE.HalfFloatType }); snapMat.map = snapRT.texture; snapMat.needsUpdate = true;
  }
  renderer.setRenderTarget(snapRT); renderer.clear(); renderer.render(far, farCam); renderer.setRenderTarget(null);
}
function draw() {
  renderer.clear();
  renderer.render(far, farCam);
  if (snapMat.opacity > 0.001 && snapRT) renderer.render(snapScene, snapCam);
  renderer.clearDepth();
  renderer.render(near, nearCam);
  if (wallMat.uniforms.amt.value > 0.001) renderer.render(wallScene, wallCam);
}

// ---------------- 狀態 × 高度 ----------------
// h0–h1：這個狀態的高度區段（km）；tc：在區段內逼近上限的時間常數（s）；speed：導軌捲動速度（m/s，畫面感用，不是真實爬升率）
const STATES = {
  absent:    { h0: 3,   h1: 3,   tc: 8,   speed: 0,   lamp: 0.35, stars: 0 },
  idle:      { h0: 2.5, h1: 3.5, tc: 40,  speed: 35,  lamp: 1.0,  stars: 0 },
  thinking:  { h0: 3.5, h1: 35,  tc: 80,  speed: 90,  lamp: 1.1,  stars: 0 },
  working:   { h0: 35,  h1: 120, tc: 110, speed: 420, lamp: 1.5,  stars: 0.25 },
  finishing: { h0: 120, h1: 150, tc: 14,  speed: 80,  lamp: 1.1,  stars: 0.8 },
  waiting:   { h0: 150, h1: 150, tc: 6,   speed: 0,   lamp: 0.9,  stars: 1 },
};
const SKY2STATE = { clear: 'idle', overcast: 'thinking', storm: 'working', clearing: 'finishing', waiting: 'waiting' };
const CONFIG = { polling: !q.has('state'), clockHours: q.has('day') ? 10.5 : q.has('night') ? 22 : null };
const clockHours = () => (CONFIG.clockHours != null ? CONFIG.clockHours : new Date().getHours() + new Date().getMinutes() / 60);
let stateName = q.get('state') || 'idle', sessions = [null];
function applyState(skyState, sess) {
  if (sess !== undefined) sessions = sess || [];
  const any = (sessions || []).some((x) => x);
  stateName = !any || skyState === 'none' ? 'absent' : SKY2STATE[skyState] || 'idle';
}
async function poll() {
  if (!CONFIG.polling) return;
  try { const j = await (await fetch('state.json', { cache: 'no-store' })).json(); applyState(j.state, j.sessions); } catch { /* 開發時沒有 bridge */ }
}
setInterval(poll, 1000); poll();

const S = {   // 動態值（平滑後）
  h: (STATES[stateName] || STATES.idle).h0, speed: 0, lamp: 1, stars: 0, gold: 0, night: 0,
  wall: -1, wallTo: 0, prev: '', flash: 0, otherY: 1e5, otherCool: 20, t: 0,
  swap: -1, swapTo: 0, capOff: 0, snap: 0, lon: 0,
};
// 交棒（回低空）：現在這台艙沿導軌往上開走（0–3 s）→ 換高度、舊遠景淡出（3–4.2 s）→ 新的一台從下面滑進來接（3–5 s）
// （原本是雲牆；2026-11-29 用戶改成換車比較順）
function startWall(to) { if (S.swap < 0) { S.swap = 0; S.swapTo = to; } }
function step(dt) {
  const st = STATES[stateName] || STATES.idle;
  if (stateName !== S.prev) {
    const fromHigh = S.h > 20;
    if ((stateName === 'idle' || stateName === 'absent') && fromHigh) startWall(st.h0);
    else if ((stateName === 'thinking' || stateName === 'working') && S.prev === 'waiting' && fromHigh) startWall(3);
    if (stateName === 'waiting') S.flash = 0; // 到站後閃
    S.prev = stateName;
  }
  const ss = THREE.MathUtils.smoothstep;
  if (S.swap >= 0) {
    S.swap += dt;
    if (S.swap >= 3.0 && S.swapTo) {
      if (!IDS) takeSnap();
      S.h = S.swapTo; S.swapTo = 0; S.lon = 0; S.speed = Math.max(S.speed, 60); S.otherY = 1e5; S.otherCool = 30;
    }
    const a = S.swap;
    // 舊艙 0–3 s 沿導軌加速往上開走（看得到它越縮越小、朝月球方向去）；3 s 換高度；3–4.2 s 舊遠景淡出；3–5 s 新艙從下面滑進來
    S.capOff = a < 3.0 ? 600 * Math.pow(a / 3.0, 2.6) : -70 * Math.pow(1 - ss(a, 3.0, 5.0), 2);
    S.snap = a < 3.0 ? 0 : 1 - ss(a, 3.0, 4.2);
    if (a >= 5.0) { S.swap = -1; S.capOff = 0; S.snap = 0; }
  }
  const w = 0;
  const pass = Math.exp(-Math.pow((S.h - P.cloudAlt - 0.9) / 0.6, 2)) * 0.3;   // 穿過雲層那一下白茫茫（不跳高度）
  wallMat.uniforms.amt.value = Math.max(w, IDS ? 0 : pass); wallMat.uniforms.t.value = S.t;
  // 高度：只升不降（雲牆才會回低空）。低於區段下限→快追；區段內→慢慢逼近上限；待命在 10–14 km 間緩慢起伏
  if (S.swap < 0 || S.swap > 3.0) {
    let tgt = st.h1, tc = st.tc / P.tscale;
    if (S.h < st.h0 - 0.5) { tgt = st.h0; tc = Math.max(4 / P.tscale, (st.h0 - S.h) / 12 / P.tscale); }
    if (stateName === 'idle') tgt = 3 + 0.5 * Math.sin(S.t / 45);
    const nh = S.h + (tgt - S.h) * (1 - Math.exp(-dt / tc));
    S.h = stateName === 'idle' || stateName === 'absent' ? (S.h > 20 ? S.h : nh) : Math.max(S.h, nh);
  }
  // 平滑其他值；時鐘夜間（19–6 點，18–19、6–7 點漸變）
  const hr = clockHours(), clockNight = (hr >= 19 || hr < 6) ? 1 : hr >= 18 ? hr - 18 : hr < 7 ? 7 - hr : 0;
  const k = 1 - Math.exp(-dt / 2.5);
  S.speed += (st.speed - S.speed) * (1 - Math.exp(-dt / (st.speed > S.speed ? 3 : 2)));
  S.lamp += (st.lamp - S.lamp) * k;
  const high = THREE.MathUtils.smoothstep(S.h, 12, 80);
  S.stars += (Math.max(st.stars, high * 0.5) * (S.h > 10 ? 1 : 0) + clockNight * 0.6 * high - S.stars) * k;
  S.gold += ((stateName === 'finishing' || stateName === 'waiting' ? 1 : 0.25) * high - S.gold) * (1 - Math.exp(-dt / 5));
  S.night += (clockNight - S.night) * k;
  // 等你：到站（速度掉下來）後艙燈閃一下
  if (stateName === 'waiting' && S.speed < 3 && S.flash < 1.2) S.flash += dt;
  // 對向下降艙：等你時必來（停在上方）；30 km 以上偶發交會
  S.otherCool -= dt;
  if (S.otherY > 9e4 && S.otherCool <= 0 && S.h > 20 && S.swap < 0 && (stateName === 'waiting' ? S.speed < 3 : Math.random() < dt / 70)) S.otherY = 2600;
  if (S.otherY < 9e4) {
    // 等你：對向艙滑下來、停在上方 70 m（x04 的構圖）；離開等你後繼續往下開走
    const park = stateName === 'waiting';
    const v = park ? Math.min(180, 15 + (S.otherY - 70) * 0.9) : 180 + S.speed;
    S.otherY = park ? Math.max(70, S.otherY - dt * v) : S.otherY - dt * v;
    if (S.otherY < -900) { S.otherY = 1e5; S.otherCool = stateName === 'waiting' ? 1e9 : 60; }
  }
  if (stateName !== 'waiting' && S.otherCool > 1e8) S.otherCool = 30;
  S.lon += dt * 0.4 * ss(S.h, 15, 150);   // 度／秒：越高地球轉越快
  S.t += dt;
}
function applyLook() {
  if (!FIXALT) P.alt = S.h;
  U.night.value = S.night; U.stars.value = S.stars; U.gold.value = S.gold; U.time.value = S.t;
  applyFar();
  const air = U.air.value, nt = S.night;
  // 近景光：低空天光多（hemi 亮、偏白藍），夜裡太陽／天光壓暗、導軌燈相對變亮
  hemi.intensity = (0.35 + 0.5 * air) * (1 - 0.75 * nt);
  hemi.color.setRGB(0.13 + 0.35 * air, 0.2 + 0.4 * air, 0.33 + 0.5 * air);
  nsun.intensity = 3.2 * (1 - 0.85 * nt);
  if (near.environment) near.environmentIntensity = 0.9 * (1 - 0.7 * nt);
  const lamp = S.lamp * (1 + 0.6 * nt);
  lampCore.material.color.setRGB(1, 0.5, 0.12).multiplyScalar(1.6 * Math.min(lamp, 1.3));
  haloMat.uniforms.gain.value = 0.65 * Math.min(lamp, 1.15);
  const fl = S.flash > 0 && S.flash < 1.2 ? Math.max(0, Math.sin(S.flash / 1.2 * Math.PI * 3)) : 0;
  capLamp.intensity = (S.lamp * 6 + fl * 120) * (0.4 + 0.6 * nt);
  // 穿雲：12 km 附近最多（雲頂），18 km 以上沒了
  const ca = P.cloudAlt, wa = THREE.MathUtils.smoothstep(S.h, ca - 2.5, ca - 0.8) * (1 - THREE.MathUtils.smoothstep(S.h, ca + 1, ca + 3));
  wispMat.uniforms.amt.value = wa;
  wisps.visible = wa > 0.01;
  if (wisps.visible) {
    for (let i = 0; i < N_WISP; i++) {
      const o = WISP[i]; const y = ((o.y0 - climb) % 1600 + 1600) % 1600 - 300;
      _m.makeTranslation(o.x, y, o.z).multiply(_s.makeScale(o.s, o.s, o.s)); wisps.setMatrixAt(i, _m);
    }
    wisps.instanceMatrix.needsUpdate = true;
  }
  other.visible = S.otherY < 9e4; other.position.y = S.otherY;
  snapMat.opacity = S.snap;
  // 艙不要死死定住：慢晃＋高速時細震；近景相機也慢慢飄（跟背景有視差）
  const t = S.t, vib = THREE.MathUtils.smoothstep(S.speed, 60, 420), sp = P.capSpin * D2R;
  capsule.rotation.set(0.006 * Math.sin(t * 0.71 + 1) + vib * 0.0025 * Math.sin(t * 31),
    sp + 0.012 * Math.sin(t * 0.53) + 0.006 * Math.sin(t * 1.37) + vib * 0.003 * Math.sin(t * 23), 0.004 * Math.sin(t * 0.61 + 2));
  capsule.position.set(Math.sin(sp) * 2.45 + 0.04 * Math.sin(t * 0.9), S.capOff + vib * 0.012 * Math.sin(t * 19), Math.cos(sp) * 2.45);
  nearCam.position.copy(camBase).add(_v.set(0.10 * Math.sin(t * 0.31), 0.08 * Math.sin(t * 0.43 + 2) + vib * 0.01 * Math.sin(t * 17), 0.06 * Math.sin(t * 0.27 + 4)));
  // 經過的導軌燈：最近一盞燈在艙旁的高度（每 10 m 一盞，往下流）
  const ly = ((((-(climb % SEG)) + 5) % 10) + 15) % 10 - 5, lw = Math.pow(Math.cos(Math.PI * ly / 10), 2);
  for (const l of passL) { l.position.set(l.userData.k * 1.9, ly, 3.0); l.intensity = 40 * lw * S.lamp * (0.6 + 0.8 * nt) * (S.speed > 1 ? 1 : 0.5); }
  // 雲層底下：雲影一陣一陣掃過（太陽忽明忽暗）
  const under = 1 - THREE.MathUtils.smoothstep(S.h, P.cloudAlt - 0.5, P.cloudAlt + 0.5);
  const cs = 0.5 + 0.5 * Math.sin(t * 0.11) * Math.sin(t * 0.047 + 1.3);
  nsun.intensity *= 1 - under * 0.45 * THREE.MathUtils.smoothstep(cs, 0.35, 0.75);
  // 速度線
  const dv = THREE.MathUtils.smoothstep(S.speed, 120, 400);
  dust.visible = dv > 0.01; dustMat.opacity = 0.22 * dv;
  if (dust.visible) {
    const len = 2 + streakOf(S.speed) * 1.5;
    for (let i = 0; i < N_DUST; i++) {
      const o = DUST[i]; const y = ((o.y0 - climb * 1.0) % 400 + 400) % 400 - 60;
      const nearCamDust = Math.hypot(o.x - nearCam.position.x, o.z - nearCam.position.z) < 8;   // 貼著鏡頭的會變成一條粗白棒
      _m.makeTranslation(o.x, y, o.z).multiply(_s.makeScale(1, nearCamDust ? 0 : len, 1)); dust.setMatrixAt(i, _m);
    }
    dust.instanceMatrix.needsUpdate = true;
  }
}

const streakOf = (v) => Math.max(0, v - 60) / 30 * 1.6;   // 一格（1/30 s）走的距離×拉長倍率（氛圍：比真實快門長）
let climb = 0, last = performance.now(), paused = false, lastDraw = 0;
// 自動解析度：顯卡跟不上（例如內顯）就一階一階降渲染解析度，順了再慢慢升回來。?res= 指定時關閉。
// 2026-11-29 實測：RTX 2060S 半解析度 2–7 ms、Apple M4 內顯 4–7 ms；模擬 UHD 630 級內顯（2060S 畫 16 倍像素）25–80 ms。
const AUTO = !q.has('res') && !IDS, RES_MIN = 0.3;
const AR = { res: P.res, cap: P.res, ema: 33, slow: 0, good: 0, upAt: -1e9, t: 0 };
function autoRes(iv) {
  if (!AUTO || iv > 500) return;                    // 暫停／切回來的那一格不算
  AR.t += iv; AR.ema += (iv - AR.ema) * 0.1;
  AR.slow = AR.ema > 40 ? AR.slow + iv : 0;          // 持續低於約 25 fps
  AR.good = AR.ema < 35 ? AR.good + iv : 0;
  let r = AR.res;
  if (AR.slow > 2000 && AR.res > RES_MIN) {
    if (AR.t - AR.upAt < 30000) AR.cap = AR.res * 0.99;   // 剛升上來就又卡：這一階以上不再試（不來回跳）
    r = Math.max(RES_MIN, AR.res * 0.85);
  } else if (AR.good > 20000 && AR.res / 0.85 <= AR.cap + 1e-6) { r = Math.min(P.res, AR.res / 0.85); AR.upAt = AR.t; }
  if (r !== AR.res) { AR.res = r; AR.slow = AR.good = 0; AR.ema = 33; renderer.setPixelRatio(r); resize(); }
}
function loop(now) {
  requestAnimationFrame(loop);
  if (paused || document.hidden) { last = now; return; }
  if (now - lastDraw < 1000 / 30 - 2) return;   // 規格：30 fps 上限
  autoRes(now - lastDraw);
  lastDraw = now;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!IDS && !FREEZE) step(dt);
  if (!FREEZE) climb += dt * (IDS ? 60 : S.speed);
  if (!IDS) applyLook();
  placeClamps(climb, IDS ? 0 : streakOf(S.speed));
  draw();
}

// 給驗收工具：在指定尺寸下畫一張（遮罩模式時就是分層色塊），回傳 dataURL
function mask(w = 480, h = 270) {
  const cw = innerWidth, ch = innerHeight;
  renderer.setPixelRatio(1); resize(w, h); placeClamps(climb); draw();
  const url = renderer.domElement.toDataURL('image/png');
  renderer.setPixelRatio(AR.res); resize(cw, ch); return url;
}
function set(o) { Object.assign(P, o); applyCams(); if (!IDS) applyLook(); placeClamps(climb); draw(); }
// 錄影／除錯：直接跳到某個狀態並快轉 sec 秒（不播雲牆時可用 noWall）
function jump(name, sec = 0, h) {
  stateName = name; if (h != null) S.h = h;
  for (let t = 0; t < sec; t += 0.1) { step(0.1); climb += 0.1 * S.speed; }
  applyLook(); placeClamps(climb, streakOf(S.speed)); draw();
}

window.theme = { AR, autoRes, PARAMS, STATES, CONFIG, S, ready, mask, set, draw, jump, F, far, near, renderer, resize,
  applyState, setSessions: (a) => { sessions = a || []; }, requestState: () => stateName, setState: (n) => { stateName = n; } };
window.wpPause = (on) => { paused = !!on; };
document.addEventListener('visibilitychange', () => { last = performance.now(); });

resize();
ready.then(() => { if (!IDS) applyLook(); placeClamps(climb); draw(); window.theme.loaded = true; });
requestAnimationFrame(loop);
