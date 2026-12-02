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
renderer.shadowMap.type = THREE.PCFShadowMap;   // 用 radius 做柔邊（第 2 輪：影子「邊緣又硬又平，像挖了洞」）
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe8e2d0, 32, 78);   // 島的遠緣融進天色
const cam = new THREE.PerspectiveCamera(26, 16 / 9, 1, 200);

// 天光偏藍、地面回光偏暖：陰影才會是藍紫，不是灰（質感迴圈第 0 輪 critic）
const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x6a5a38, 1.0);
const sun = new THREE.DirectionalLight(0xffe0c0, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 12, bottom: -12, near: 1, far: 70 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5; sun.shadow.blurSamples = 12;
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
// 石塊：風化砂岩 —— 大塊色斑、地衣、裂紋、邊角缺損。圓角在幾何上做，這裡不畫黑邊（第 0 輪：「像畫格線的紙箱」）
const stonePaint = (g, w, h, bump) => {
  g.fillStyle = bump ? '#808080' : '#ece0c6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {          // 大色斑
    const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r);
    const c = bump ? [128 + (rnd() - 0.5) * 70] : [[150, 130, 100], [205, 190, 160], [120, 112, 98], [178, 150, 110]][rnd() * 4 | 0];
    const col = bump ? `${c[0] | 0},${c[0] | 0},${c[0] | 0}` : c.join(',');
    gr.addColorStop(0, `rgba(${col},${0.25 + rnd() * 0.3})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 2600; i++) {        // 砂粒
    const v = bump ? 90 + rnd() * 80 | 0 : 120 + rnd() * 110 | 0;
    g.fillStyle = bump ? `rgba(${v},${v},${v},.35)` : `rgba(${v},${v - 10},${v - 26},${0.08 + rnd() * 0.14})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  if (!bump) for (let i = 0; i < 26; i++) {   // 地衣：橄欖綠、赭黃
    const x = rnd() * w, y = rnd() * h;
    g.fillStyle = rnd() < 0.6 ? `rgba(110,118,70,${0.18 + rnd() * 0.25})` : `rgba(196,160,70,${0.15 + rnd() * 0.2})`;
    for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(x + (rnd() - 0.5) * 16, y + (rnd() - 0.5) * 16, 1 + rnd() * 3.5, 0, 7); g.fill(); }
  }
  g.strokeStyle = bump ? 'rgba(20,20,20,.9)' : 'rgba(60,50,38,.55)'; g.lineWidth = 1.2;
  for (let i = 0; i < 7; i++) {           // 裂紋
    let x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.3) * 22; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 18; i++) {          // 邊角缺損
    const e = rnd() * 4 | 0, t = rnd() * w, x = e === 0 ? t : e === 1 ? t : e === 2 ? 0 : w, y = e === 0 ? 0 : e === 1 ? h : t;
    g.fillStyle = bump ? 'rgba(30,30,30,.8)' : 'rgba(90,76,58,.35)';
    g.beginPath(); g.arc(x, y, 3 + rnd() * 9, 0, 7); g.fill();
  }
};
const stoneTex = canvasTex(256, 256, (g, w, h) => stonePaint(g, w, h, false));
const stoneBump = canvasTex(256, 256, (g, w, h) => stonePaint(g, w, h, true), false);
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
function groundY(x, z) {
  const d = Math.abs(x - CREEK_X(z));
  let y = 0.06 * Math.sin(x * 0.7 + z * 0.4) + 0.05 * Math.cos(z * 0.9 - x * 0.3);
  if (d < 1.4) y -= (1 - d / 1.4) ** 1.5 * 0.55;
  return y - Math.max(0, Math.hypot(x, z) - 14) * 0.08;
}
const M4tmp = new THREE.Matrix4();
{
  const p = groundGeo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = Math.abs(x - CREEK_X(z));
    let y = 0.06 * Math.sin(x * 0.7 + z * 0.4) + 0.05 * Math.cos(z * 0.9 - x * 0.3);
    if (d < 1.4) y -= (1 - d / 1.4) ** 1.5 * 0.55;           // 溪床
    y -= Math.max(0, Math.hypot(x, z) - 14) * 0.08;          // 遠處往下收，像一塊島
    p.setY(i, y);
    const bank = THREE.MathUtils.smoothstep(d, 0.7, 1.25);
    // 草地三種綠＋乾草斑（第 0 輪：「整片同一種黃綠」）
    const n1 = Math.sin(x * 0.45 + Math.sin(z * 0.6) * 1.7) * 0.5 + 0.5, n2 = Math.sin(z * 0.75 - x * 0.31 + Math.cos(x * 1.3) * 0.8) * 0.5 + 0.5;
    const grassC = new THREE.Color(1.02, 1.0, 0.62).lerp(new THREE.Color(0.62, 0.86, 0.55), n1).lerp(new THREE.Color(0.48, 0.62, 0.42), n2 * 0.6);
    // 第 0–2 輪溪都是「一條平塗的帶子、邊緣切得很硬」→ 水邊一圈濕的深色泥岸，草從岸上蓋過來
    c.setRGB(0.3, 0.27, 0.22).lerp(grassC, bank);
    col.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  groundGeo.computeVertexNormals();
}
// 第 2 輪：草地改實拍貼圖（ambientCG Grass004，CC0），程式的色斑疊在上面
const groundMat = new THREE.MeshStandardMaterial({
  map: (() => { const t = photo('grass004_color'); t.repeat.set(GX / 2.5, GZ / 2.5); return t; })(),
  normalMap: (() => { const t = photo('grass004_normal', 0, false); t.repeat.set(GX / 2.5, GZ / 2.5); return t; })(), normalScale: new THREE.Vector2(1.6, 1.6),
  vertexColors: true, roughness: 1 });
// 第 1、2 輪「草地底色平滑得像地墊」→ 第 3 輪：同一張草貼圖再疊一層細的（只取明暗），近看有一叢一叢的顆粒
groundMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  { vec3 d2 = texture2D(map, vMapUv * 5.3 + 0.37).rgb; float l2 = dot(d2, vec3(.3, .6, .1)) / .13; diffuseColor.rgb *= mix(1., clamp(l2, .3, 1.9), .55); }`); };
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.receiveShadow = true; scene.add(ground);

const WATER_Y = -0.24;
const reflRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
const reflCam = new THREE.PerspectiveCamera();
const waterU = { reflTex: { value: reflRT.texture }, reflMat: { value: new THREE.Matrix4() }, bedTex: { value: photo('gravel024_color') }, time: { value: 0 }, tint: { value: new THREE.Color(0x5f8f94) }, glint: { value: 1 }, sky: { value: new THREE.Color(0xf0d2b0) }, skyTop: { value: new THREE.Color(0x8fb8d6) }, sunC: { value: new THREE.Color(0xffd2a0) }, sunDir: { value: new THREE.Vector3(-1, 0.4, 0.1).normalize() } };
const waterGeo = new THREE.PlaneGeometry(2.2, GZ, 8, 120); waterGeo.rotateX(-Math.PI / 2);
{
  const p = waterGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) + CREEK_X(z)); p.setY(i, -0.24); }
}
const water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true, depthWrite: false,
  // 溪：中間深、兩邊看得到卵石河床；表面反天光；細碎流紋往下游走（第 0 輪：「平藍色＋卡通波浪」）
  vertexShader: 'varying vec3 vw;varying vec2 vu;void main(){vu=uv;vec4 w=modelMatrix*vec4(position,1.);vw=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  // 第 4 輪換做法：水面有被漣漪擾動的法線，反射方向去取天空漸層（低處是暖的地平線、高處是天頂色），
  // 所以斜看時大片亮、漣漪處亮暗交錯；正下方淺處看得到碎石河床；石頭附近有白色碎浪。
  fragmentShader: `uniform sampler2D bedTex,reflTex;uniform mat4 reflMat;uniform float time,glint;uniform vec3 tint,sky,skyTop,sunC,sunDir;varying vec3 vw;varying vec2 vu;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float wav(vec2 p){return n(p*vec2(3.,1.2)+vec2(0.,-time*.9))*.6+n(p*vec2(7.,3.)+vec2(0.,-time*1.6))*.4;}
    void main(){
      float across=abs(vu.x-.5)*2., depth=1.-smoothstep(.15,1.,across);
      vec2 p=vw.xz;
      float e=.04, w0=wav(p);
      vec3 N=normalize(vec3((wav(p+vec2(e,0.))-w0)/e*.18,1.,(wav(p+vec2(0.,e))-w0)/e*.18));
      vec3 V=normalize(cameraPosition-vw);
      vec3 R=reflect(-V,N);
      // 第 5 輪換做法：平面反射——用鏡像相機另外畫一次場景，水面照出岸、樹、塔和天空，漣漪把倒影扭動
      vec4 rp=reflMat*vec4(vw,1.);
      vec2 ruv=rp.xy/rp.w*.5+.5+N.xz*.035;
      vec3 refl=texture2D(reflTex,ruv).rgb;
      float fres=.08+.7*pow(1.-max(dot(N,V),0.),4.);
      vec3 bed=texture2D(bedTex,p*.6).rgb*(.5+.35*n(p*7.));
      vec3 c=mix(bed,tint*.3,smoothstep(.35,1.,depth)*.7);
      c=mix(c,refl,clamp(fres+.25,0.,.8));
      vec3 H=normalize(sunDir+V);
      c+=sunC*pow(max(dot(N,H),0.),180.)*2.5*glint;
      float riff=smoothstep(.6,.95,across)*smoothstep(.55,.85,n(vec2(p.x*9.,p.y*4.-time*1.2)))+smoothstep(.82,.95,wav(p*1.7))*.5;
      c=mix(c,vec3(.85,.83,.78),clamp(riff,0.,1.)*.45);
      gl_FragColor=vec4(c,.95);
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
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), new THREE.MeshStandardMaterial({ color: 0x8a6030, emissive: 0xff8a28, emissiveIntensity: 0 }));
  box.position.y = 1.15; lantern.add(pole, box); lantern.userData.box = box;
}
lantern.position.set(bridge.position.x + 1.5, 0, 3.4); scene.add(lantern);
const lanternL = new THREE.PointLight(0xff9440, 0, 7, 1.4); lanternL.position.set(lantern.position.x, 1.2, lantern.position.z); scene.add(lanternL);

// 樹：第 0、1 輪都被說「削面低模」→ 第 2 輪換做法：樹冠改成葉片卡（透明葉簇貼圖的面片），法線朝樹冠外，
// 打光像一團蓬鬆的葉子；中間塞一顆暗色實心擋住空洞。
var TL;   // 函式會被提升，地面、溪水比這段先建立，所以用 var 延後建立 loader
function photo(name, rep, srgb = true) {
  TL = TL || new THREE.TextureLoader();
  const t = TL.load('tex/' + name + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function foliageTex(needle) {
  return canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < (needle ? 2600 : 1300); i++) {
      const x = w / 2 + (rnd() - 0.5) * w * 0.9 * Math.sqrt(rnd()), y = h / 2 + (rnd() - 0.5) * h * 0.9 * Math.sqrt(rnd());
      const l = 28 + rnd() * 40;
      g.fillStyle = `hsl(${(needle ? 95 : 70) + rnd() * 35},${30 + rnd() * 30}%,${l}%)`;
      g.beginPath();
      if (needle) g.ellipse(x, y, 0.8, 5 + rnd() * 5, (rnd() - 0.5) * 0.9, 0, 7);
      else g.ellipse(x, y, 4 + rnd() * 5, 2.4 + rnd() * 2.8, rnd() * 3.14, 0, 7);
      g.fill();
    }
  });
}
const leafCardTex = foliageTex(false), needleCardTex = foliageTex(true);
const cardMat = (tex, c) => {
  const m = new THREE.MeshStandardMaterial({ color: c, map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.rgb += diffuseColor.rgb * 0.14;\n#include <dithering_fragment>'); };   // 葉子透光
  return m;
};
const leafMats = [0xb8d080, 0xd0dc90, 0xa8c478, 0xe0d890].map(c => cardMat(leafCardTex, c));
const pineMats = [0x90b080, 0xa0bc88, 0x88a878].map(c => cardMat(needleCardTex, c));
const coreMat = new THREE.MeshStandardMaterial({ color: 0x2c3a22, roughness: 1 });
const bark = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 1 });
function lumpy(geo, amt, f) {   // 讓球面起伏
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + amt * Math.sin(v.x * f + 1.3) * Math.sin(v.y * f * 1.3) * Math.sin(v.z * f + 2.1); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
}
// 一個樹冠＝很多張葉片卡合成一個幾何；place(i) 給第 i 張卡的位置、大小、樹冠中心（法線從中心往外）
function crownGeo(n, place) {
  const pos = [], nor = [], uv = [], idx = [], c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const { p, size, center } = place(i);
    a.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); b.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(a).normalize();
    const nrm = o.copy(p).sub(center).normalize();
    const base = pos.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      c.copy(p).addScaledVector(a, su * size).addScaledVector(b, sv * size);
      pos.push(c.x, c.y, c.z); nor.push(nrm.x, nrm.y, nrm.z); uv.push((su + 1) / 2, (sv + 1) / 2);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const trees = [];
function tree(x, z, s, kind) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.1 * s, 1.0 * s, 7), bark); trunk.position.y = 0.5 * s; g.add(trunk);
  if (kind) {   // 針葉：圓錐輪廓，下寬上窄
    const H = 2.2 * s, R = 0.78 * s;
    const core = new THREE.Mesh(new THREE.ConeGeometry(R * 0.55, H * 0.85, 8), coreMat); core.position.y = 0.55 * s + H * 0.45; g.add(core);
    g.add(new THREE.Mesh(crownGeo(150, () => {
      const t = rnd(), y = 0.55 * s + t * H, r = (1 - t) * R * (0.6 + 0.4 * rnd()), an = rnd() * 6.28;
      return { p: new THREE.Vector3(Math.cos(an) * r, y, Math.sin(an) * r), size: (0.2 + 0.18 * (1 - t)) * s, center: new THREE.Vector3(0, y + 0.3 * s, 0) };
    }), pineMats[rnd() * pineMats.length | 0]));
  } else {      // 闊葉：幾團蓬鬆的葉簇
    const lobes = 3 + (rnd() * 3 | 0), L = [];
    for (let i = 0; i < lobes; i++) L.push([new THREE.Vector3((rnd() - 0.5) * 0.6 * s, (1.25 + rnd() * 0.5) * s, (rnd() - 0.5) * 0.6 * s), (0.38 + rnd() * 0.18) * s]);
    for (const [c, r] of L) { const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.7, 1), coreMat); core.position.copy(c); g.add(core); }
    const mat = leafMats[rnd() * leafMats.length | 0];
    g.add(new THREE.Mesh(crownGeo(48 * lobes, (i) => {
      const [c, r] = L[i % lobes], d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.4, rnd() - 0.5).normalize().multiplyScalar(r * (0.55 + 0.45 * Math.sqrt(rnd())));
      return { p: c.clone().add(d), size: (0.26 + rnd() * 0.14) * s, center: c };
    }), mat));
  }
  const cast = x > -9;   // 第 3 輪：畫面左外的樹在斜陽下把長影投進畫面，像地上的洞
  g.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } });
  g.position.set(x, 0, z); g.rotation.y = rnd() * 6; scene.add(g); trees.push(g);
}
for (const [x, z, s, k] of [[-12.5, -5, 1.4, 1], [-10.8, -6.6, 1.1, 0], [-13.8, -2.6, 1.0, 0], [-2.6, -7.5, 1.3, 1], [1.6, -8.2, 1.5, 1], [-0.2, -6.8, 0.9, 0],
  [11.8, -5.6, 1.2, 0], [13.6, -3.2, 1.5, 1], [10.6, -7.4, 1.1, 1], [-11.8, 4.6, 1.0, 0], [2.4, 7.2, 0.8, 1], [12.6, 5.0, 1.0, 1], [-4.4, 6.6, 0.7, 1]]) tree(x, z, s, k);
// 溪岸卵石：大小差很多、半埋進土裡、顏色有深淺
const rockM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: photo('rock061_color', 0.5), normalMap: photo('rock061_normal', 0.5, false), roughness: 0.95 });
const rockGeo = lumpy(new THREE.IcosahedronGeometry(1, 2), 0.22, 3.1);
const NR = 150, rocks = new THREE.InstancedMesh(rockGeo, rockM, NR); rocks.castShadow = rocks.receiveShadow = true;
for (let i = 0; i < NR; i++) {
  const z = -10 + rnd() * 21, side = rnd() < 0.5 ? 1 : -1, x = CREEK_X(z) + side * (0.48 + rnd() ** 1.6 * 0.9);   // 第 3 輪：多數壓在水線上，把硬邊打斷
  const s = 0.05 + rnd() ** 2.5 * 0.28;
  M4tmp.compose(new THREE.Vector3(x, groundY(x, z) - s * 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 3, rnd() * 3, rnd() * 3)), new THREE.Vector3(s * (1 + rnd() * 0.6), s * (0.45 + rnd() * 0.3), s * (1 + rnd() * 0.5)));
  rocks.setMatrixAt(i, M4tmp); rocks.setColorAt(i, new THREE.Color().setHSL(0.09 + rnd() * 0.04, 0.08 + rnd() * 0.12, 0.42 + rnd() * 0.3));
}
scene.add(rocks);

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
// ---------- 草叢、野花（第 0 輪：「前景空」「近看只有雜點」） ----------
{
  const inRect = (x, z, hx, hz) => Math.abs(x - BX) < hx && Math.abs(z - BZ) < hz;
  // 第 1 輪：「禿圈」→ 塔和城底下也長草（被牆蓋住的看不到，空著時就是草地）
  const free = (x, z) => Math.abs(x - CREEK_X(z)) > 0.62   // 第 3 輪：草長到水線，蓋住水邊
    && !(Math.abs(x - CREEK_X(4.2)) < 1.9 && Math.abs(z - 4.2) < 1.1) && Math.hypot(x, z) < 17;
  // 一叢草＝7 片細長葉，往外微彎
  const pos = [];
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * 6.28 + 0.4, lean = 0.25 + (k % 3) * 0.12, h = 0.7 + (k % 4) * 0.12, w = 0.08;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
    pos.push(px, 0, pz, -px, 0, -pz, dx * lean, h, dz * lean);
  }
  const tuftGeo = new THREE.BufferGeometry(); tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tuftGeo.computeVertexNormals();
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.85 });
  // 草叢稍微往上照（像逆光透過草葉），不然葉背全黑
  tuftMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor.rgb += diffuseColor.rgb * 0.04;\n#include <dithering_fragment>'); };   // 第 3 輪自檢：草叢像淡色細桿 → 透光減弱
  const NT = 300, tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, NT);   // 第 4 輪：細草叢拿掉（連兩輪「白點」），只留少量大叢；第 5 輪主要靠下面的密草
  tufts.receiveShadow = true; tufts.castShadow = false;   // 第 1 輪：夜裡塔腳「黑色鋸齒」
  let n = 0;
  for (let tries = 0; n < NT && tries < NT * 4; tries++) {
    const x = (rnd() - 0.5) * 34, z = (rnd() - 0.5) * 22;
    if (!free(x, z)) continue;
    // 溪邊、樹下、前景多一點
    const near = Math.abs(x - CREEK_X(z)) < 1.3 ? 1 : z > 4 ? 0.8 : 0.45;
    if (rnd() > near) continue;
    const s = 0.22 + rnd() ** 2 * 0.3;
    M4tmp.compose(new THREE.Vector3(x, groundY(x, z) - 0.02, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3)), new THREE.Vector3(s, s * (0.8 + rnd() * 0.6), s));
    tufts.setMatrixAt(n, M4tmp);
    const dry = rnd();
    tufts.setColorAt(n, dry < 0.18 ? new THREE.Color().setHSL(0.12 + rnd() * 0.03, 0.35, 0.5 + rnd() * 0.12) : new THREE.Color().setHSL(0.21 + rnd() * 0.07, 0.4 + rnd() * 0.2, 0.2 + rnd() * 0.12));
    n++;
  }
  tufts.count = n; scene.add(tufts);
  // 野花：白、黃、淡紫的小點，成片出現
  const NF = 140, flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.024, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), NF);
  const fc = [0xcfcabb, 0xd4b24a, 0x9884b4, 0xc8b8a0];   // 第 2 輪「滿地白點像雜訊」→ 花少、小、不那麼白
  let m = 0;
  for (let c = 0; c < 14 && m < NF; c++) {
    const cx = (rnd() - 0.5) * 30, cz = (rnd() - 0.5) * 20, col = new THREE.Color(fc[rnd() * fc.length | 0]);
    for (let k = 0; k < 14 && m < NF; k++) {
      const x = cx + (rnd() - 0.5) * 2, z = cz + (rnd() - 0.5) * 1.4; if (!free(x, z)) continue;
      M4tmp.compose(new THREE.Vector3(x, groundY(x, z) + 0.08 + rnd() * 0.06, z), new THREE.Quaternion(), new THREE.Vector3(1, 0.7, 1).multiplyScalar(0.7 + rnd() * 0.7));
      flowers.setMatrixAt(m, M4tmp); flowers.setColorAt(m, col); m++;
    }
  }
  flowers.count = m; scene.add(flowers);
}

// ---------- 密草（第 5 輪換做法）：約 9 萬根草葉，一次畫完；每根在頂點 shader 裡轉向、彎曲、隨風擺 ----------
const grassU = { gTime: { value: 0 } };
const grass = (() => {
  const seg = 3, pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, w = 0.5 * (1 - t) ** 0.8; pos.push(-w, t, 0, w, t, 0); uv.push(0, t, 1, t); }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
  const NG = 90000, off = new Float32Array(NG * 4), rot = new Float32Array(NG * 4);
  let n = 0;
  for (let tries = 0; n < NG && tries < NG * 3; tries++) {
    const x = (rnd() - 0.5) * 32, z = -10 + rnd() * 22;
    const d = Math.abs(x - CREEK_X(z)); if (d < 0.6 || Math.hypot(x, z) > 16.5) continue;
    if (rnd() > 0.35 + 0.65 * THREE.MathUtils.smoothstep(z, -10, 8)) continue;   // 近處密、遠處疏（遠處反正看不到單根）
    const patch = Math.sin(x * 0.9 + Math.cos(z * 1.3) * 2) * 0.5 + 0.5;
    off.set([x, groundY(x, z) - 0.01, z, (0.07 + rnd() * 0.09) * (0.7 + 0.6 * patch)], n * 4);
    rot.set([rnd() * 6.28, (rnd() - 0.5) * 0.5, rnd(), patch], n * 4);
    n++;
  }
  g.setAttribute('offset', new THREE.InstancedBufferAttribute(off, 4)); g.setAttribute('rot', new THREE.InstancedBufferAttribute(rot, 4));
  g.instanceCount = n;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.gTime = grassU.gTime;
    sh.vertexShader = 'attribute vec4 offset;attribute vec4 rot;uniform float gTime;varying float vT;varying vec2 vG;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')   // 草葉用朝上的法線打光，跟地面一致
      .replace('#include <begin_vertex>', `vec3 transformed = position * vec3(0.022, offset.w, 0.022);
        float c = cos(rot.x), s = sin(rot.x); transformed.xz = mat2(c, -s, s, c) * transformed.xz;
        float t = position.y; vT = t; vG = rot.zw;
        float sway = sin(gTime * 1.6 + offset.x * 0.8 + offset.z * 0.6) * 0.5 + sin(gTime * 3.1 + offset.x * 2.3) * 0.2;
        transformed.x += (rot.y + sway * 0.35) * t * t * offset.w;
        transformed += offset.xyz;`);
    sh.fragmentShader = 'varying float vT;varying vec2 vG;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dry = vec3(.62, .55, .28), lush = vec3(.25, .42, .14), deep = vec3(.12, .22, .08);
        vec3 gc = mix(mix(deep, lush, vG.x), dry, smoothstep(.75, 1., vG.x) * .8 * (1. - vG.y * .5));
        diffuseColor.rgb = gc * mix(.45, 1.15, vT);`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);
  return mesh;
})();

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
// 圓角＋表面起伏的石塊（第 0 輪：「像畫格線的紙箱」）
function stoneGeo(size, r) {
  const g = new THREE.BoxGeometry(size, size, size, 6, 6, 6), p = g.attributes.position, v = new THREE.Vector3(), inner = size / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -inner, inner), THREE.MathUtils.clamp(v.y, -inner, inner), THREE.MathUtils.clamp(v.z, -inner, inner));
    const d = v.clone().sub(c); if (d.lengthSq() > 0) v.copy(c.add(d.normalize().multiplyScalar(r)));
    v.multiplyScalar(1 + 0.025 * Math.sin(v.x * 23 + 1) * Math.sin(v.y * 19) * Math.sin(v.z * 21 + 2));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
// 第 0、1 輪「像軟木／紙箱」→ 第 2 輪換做法：實拍砂岩貼圖（ambientCG Rock061，CC0）
const brickMat = new THREE.MeshStandardMaterial({ map: photo('rock061_color', 0.5), normalMap: photo('rock061_normal', 0.5, false), normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.9 });
// 第 2 輪：「每塊花紋一模一樣，像同一張圖印幾百次」→ 每塊用 instance 編號錯開貼圖位置
brickMat.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
  #ifdef USE_INSTANCING
    vec2 io = fract(vec2(float(gl_InstanceID) * 0.6180339, float(gl_InstanceID) * 0.3819660) * 7.0);
    #ifdef USE_MAP
      vMapUv += io;
    #endif
    #ifdef USE_NORMALMAP
      vNormalMapUv += io;
    #endif
  #endif`);
};
const bricks = new THREE.InstancedMesh(stoneGeo(S * 0.96, S * 0.09), brickMat, N);
bricks.castShadow = bricks.receiveShadow = true; bricks.frustumCulled = false;
bricks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(bricks);
const baseC = [], tmpC = new THREE.Color(), warm = new THREE.Color(1.6, 1.0, 0.55);
for (let i = 0; i < N; i++) {
  const h = Math.sin(i * 91.7) * 43758.5, r = h - Math.floor(h);
  const h2 = Math.sin(i * 37.3 + 4) * 9137.1, r2 = h2 - Math.floor(h2);
  baseC.push(new THREE.Color().setHSL(0.07 + r * 0.06, 0.06 + r2 * 0.3, 0.7 + r * 0.26 - (r2 < 0.2 ? 0.14 : 0)));   // 第 2 輪「每塊色澤一樣」→ 色差拉大：有偏灰、偏暖、偏暗的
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
halo.scale.setScalar(1.1); halo.position.copy(keyPos); scene.add(halo);   // 第 2 輪「青光是一大團，蓋住城牆」→ 縮小
const lanternHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffa050, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
lanternHalo.scale.setScalar(1.3); lanternHalo.position.set(lantern.position.x, 1.15, lantern.position.z); scene.add(lanternHalo);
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
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), Qj = new THREE.Quaternion(), Ej = new THREE.Euler();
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
      // 第 0 輪：一整圈白線框「像沒關掉的除錯框」→ 只在落地前一下、淡淡的暖色
      f.w.material.color.setRGB(1, 0.78 + 0.1 * wu, 0.45);
      f.w.material.opacity = 0;   // 第 0、1 輪都說線框「像除錯框／穿模」→ 第 2 輪拿掉，落定只留暖光一閃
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
    if (!f || S_.t - f.t0 >= f.dur) {   // 落定的石塊各自微歪一點，牆才不像方格
      Qj.setFromEuler(Ej.set(Math.sin(i * 3.7) * 0.03, Math.sin(i * 1.9 + b.slot) * 0.03, Math.sin(i * 5.3) * 0.03)); Q.multiply(Qj);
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
  keyLight.intensity = S_.keyGlow * (0.6 + 1.2 * pulse) * 0.8;   // 第 3 輪：青光照進城牆縫「像格子在發光」
  halo.material.opacity = S_.keyGlow * (0.2 + 0.3 * pulse); halo.position.y = ghost.position.y; halo.visible = ghost.visible;

  updateBricks();
  for (let i = 0; i < DUST; i++) {
    if (dustLife[i] <= 0) { dustA[i] = 0; continue; }
    dustLife[i] -= dt * 1.3; dustV[i].multiplyScalar(1 - dt * 2.5);
    dustPos[i * 3] += dustV[i].x * dt; dustPos[i * 3 + 1] += dustV[i].y * dt; dustPos[i * 3 + 2] += dustV[i].z * dt;
    dustA[i] = Math.max(0, dustLife[i]);
  }
  dustGeo.attributes.position.needsUpdate = true; dustGeo.attributes.a.needsUpdate = true;

  waterU.time.value = S_.t; grassU.gTime.value = S_.t;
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
  // 半球光比原本低：第 0 輪「影子灰黑、地面泥灰」——陰影要靠偏藍的天光撐，不是靠整體提亮
  [0, 0x0c1426, 0x1c2840, 0xa8c0f0, 2.6, 0.3, 0x1c2c3a],
  [5, 0x2c3c5a, 0x8a7a80, 0xffb08a, 0.9, 0.5, 0x4c6670],
  [7, 0x8fb4d0, 0xf0d2b0, 0xffd2a0, 2.6, 0.9, 0x4f7f88],
  [11, 0x8fb8d6, 0xe8e2d0, 0xfff0dc, 3.4, 1.05, 0x4f7f88],
  [15, 0x92b4cc, 0xf0d8b4, 0xffdcb0, 3.2, 1.4, 0x4f7f88],
  [17, 0x7d9cc0, 0xf4be8c, 0xffbc74, 4.0, 1.4, 0x4a6c7a],
  [18.4, 0x6a789c, 0xf0a884, 0xffb070, 3.4, 1.45, 0x4a5e70],
  [20, 0x1e2a44, 0x3e4260, 0x9fb0e0, 0.9, 0.3, 0x24384a],
  [24, 0x0c1426, 0x1c2840, 0xa8c0f0, 2.6, 0.3, 0x1c2c3a],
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
  gr.addColorStop(0, '#' + K.top.getHexString()); gr.addColorStop(0.55, '#' + K.top.clone().lerp(K.hor, 0.45).getHexString());
  gr.addColorStop(0.85, '#' + K.hor.getHexString()); gr.addColorStop(1, '#' + K.hor.getHexString());
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256); bgTex.needsUpdate = true;
  scene.fog.color.copy(K.hor);
  sun.color.copy(K.sun); sun.intensity = K.si; hemi.intensity = K.hi;
  hemi.color.copy(K.top).lerp(new THREE.Color(0x9fb4d8), 0.25);   // 第 4 輪：黃昏「罩一層紫灰紗」→ 天光少偏紫 hemi.groundColor.copy(K.hor).multiplyScalar(0.45);
  waterU.tint.value.copy(K.water); waterU.sky.value.copy(K.hor); waterU.skyTop.value.copy(K.top); waterU.sunC.value.copy(K.sun);
  // 用時刻判斷夜晚（月光強度調高後，不能再用太陽強度推）
  const night = h >= 20.5 || h < 4.5 ? 1 : h > 19.5 ? h - 19.5 : h < 5.5 ? 5.5 - h : 0;
  waterU.glint.value = 1 - night * 0.7;
  // 太陽：早上從右後方、午後繞到左後方，低角度逆光拉長影子；夜裡月光從右後方勾邊（第 0 輪：「沒有夕陽」「看不出月亮在哪」）
  const ang = THREE.MathUtils.clamp((h - 6) / 12, 0, 1) * Math.PI;
  if (night > 0.5) sun.position.set(13, 14, -3);   // 第 4 輪：「樹影方向跟月亮對不起來」→ 月光從畫面右側來
  // 第 3 輪：低角度太陽把畫面外的樹影拉成「找不到來源的長條影」→ 太陽抬高一點
  else sun.position.set(16 * Math.cos(ang), 5 + 14 * Math.max(0.2, Math.sin(ang)), 2);
  waterU.sunDir.value.copy(sun.position).normalize();
  // 第 2 輪：「燈籠是白色方塊、沒有暖光」「黃昏該亮了」→ 琥珀色、從傍晚就亮、加一圈暖光暈
  const lampOn = Math.max(night, h > 17.4 ? THREE.MathUtils.smoothstep(h, 17.4, 18.3) : 0);
  lanternL.intensity = lampOn * 14; lantern.userData.box.material.emissiveIntensity = lampOn * 1.4;
  lanternHalo.material.opacity = lampOn * 0.55;
  // 後製調色：午後到黃昏最濃；夜裡偏冷、加月亮
  const gold = THREE.MathUtils.smoothstep(h, 14.5, 16.5) * (1 - THREE.MathUtils.smoothstep(h, 19.2, 20.2)) + 0.6 * THREE.MathUtils.smoothstep(h, 5.5, 6.5) * (1 - THREE.MathUtils.smoothstep(h, 8.5, 10));
  const U = postMat.uniforms;
  U.grade.value = 0.25 + 0.75 * gold; U.cool.value = night * 0.5; U.moonAmt.value = night;
  U.sunUV.value.set(h < 12 ? 1.1 : -0.1, 0.74);
  U.glowC.value.copy(K.sun).multiplyScalar(0.32 * gold);   // 第 3 輪 metrics：暗部被暖光洗灰 → 減
  renderer.toneMappingExposure = 1.12 - night * 0.2;
}

// ---------- 移軸失焦（微縮模型感）：上下兩帶糊開、中間清楚，外加淡暗角 ----------
// 第 0 輪：「沒有前後景失焦，讀不出微縮模型的感覺」「遠處山坡邊緣和近處石塊一樣銳利」
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const postMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2(1, 1) }, focus: { value: 0.5 }, amount: { value: 1 },
    grade: { value: 0 }, cool: { value: 0 }, sunUV: { value: new THREE.Vector2(-0.1, 0.75) }, glowC: { value: new THREE.Color(0) }, moonUV: { value: new THREE.Vector2(0.84, 0.9) }, moonAmt: { value: 0 } },
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res,sunUV,moonUV;uniform float focus,amount,grade,cool,moonAmt;uniform vec3 glowC;varying vec2 vUv;
    void main(){
      float r=smoothstep(.1,.5,abs(vUv.y-focus))*amount*res.y*.0075;
      vec4 acc=texture2D(tDiffuse,vUv);
      for(int i=0;i<20;i++){float a=float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/20.)*r/res;acc+=texture2D(tDiffuse,vUv+o);}
      vec4 c=acc/21.;
      // 第 0、1 輪都說「沒有黃金時刻」→ 第 2 輪換做法：不再只調燈，在後製調色（氛圍優先於光學）
      // 暗部推向藍紫、亮部推向金色，地平線上太陽那側一團暖光
      float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
      c.rgb=mix(c.rgb,c.rgb*vec3(.78,.84,1.18),(1.-smoothstep(.0,.3,lum))*grade);
      c.rgb*=mix(vec3(1.),vec3(1.16,1.02,.8),smoothstep(.12,.9,lum)*grade);
      c.rgb=mix(c.rgb,lum*vec3(.75,.88,1.2),cool);   // 夜：月光下顏色變淡、偏藍（不是加飽和）
      c.rgb+=vec3(.012,.02,.045)*(1.-smoothstep(.0,.1,lum))*(.4+grade);   // 第 2 輪「陰影純黑」→ 最暗處抬一點藍
      vec2 a=vec2(res.x/res.y,1.);
      c.rgb+=glowC*exp(-length((vUv-sunUV)*a)*2.6);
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
  cam.fov = 26 * Math.max(1, (16 / 9) / cam.aspect) ** 0.8;   // 直的螢幕也裝得下兩岸
  cam.updateProjectionMatrix();
  dust.material.uniforms.scale.value = h * renderer.getPixelRatio();
  const pr = renderer.getPixelRatio(); rt.setSize(Math.round(w * pr), Math.round(h * pr)); postMat.uniforms.res.value.set(w * pr, h * pr);
  reflRT.setSize(Math.round(w * pr / 2), Math.round(h * pr / 2));   // 倒影用半解析度，反正會被漣漪扭開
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
const clipAbove = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y)];
const _tgt = new THREE.Vector3(), _dir = new THREE.Vector3();
function draw() {
  // 鏡像相機：位置、看的點都對水面翻轉；只畫水面以上的東西
  cam.getWorldDirection(_dir); _tgt.copy(cam.position).add(_dir);
  reflCam.copy(cam); reflCam.position.y = 2 * WATER_Y - cam.position.y; reflCam.up.set(0, 1, 0);
  reflCam.lookAt(_tgt.x, 2 * WATER_Y - _tgt.y, _tgt.z); reflCam.updateMatrixWorld(); reflCam.projectionMatrix.copy(cam.projectionMatrix);
  waterU.reflMat.value.multiplyMatrices(reflCam.projectionMatrix, reflCam.matrixWorldInverse);
  water.visible = false; grass.visible = false; renderer.clippingPlanes = clipAbove;
  renderer.setRenderTarget(reflRT); renderer.render(scene, reflCam);
  renderer.clippingPlanes = []; water.visible = true; grass.visible = true;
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
window.theme = { PARAMS: P, STATES, CONFIG, S: S_, AR, applyState, requestState, step, draw, jump, renderer, scene, cam, count, event };
