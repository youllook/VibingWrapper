// 吞噬者積木版（brick-devourer）
// 黃昏的積木海。海面下躺著一層層積木；Claude 工作時，積木一塊塊從海底浮上來、在海上蓋出海洋吞噬者 ——
// 兩條高高拱起的觸手＋一張可以穿過去的拱形巨口。蓋好之後，前景的積木小漁船被吸進嘴裡、穿過隧道、從背後繞出來；
// 然後吞噬者崩回海底，再蓋一次。低機位仰看，牠比天還高。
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
scene.fog = new THREE.Fog(0xf0a868, 32, 140);   // 海面遠處融進地平線
const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 400);

const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x1e4a78, 1.0);
const sun = new THREE.DirectionalLight(0xffe0c0, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 18, bottom: -18, near: 1, far: 100 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4; sun.shadow.blurSamples = 12;
const rim = new THREE.DirectionalLight(0xffb070, 0);   // 逆光：從天上那顆看得到的夕陽來，只勾邊不投影
scene.add(hemi, sun, sun.target, rim, rim.target);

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
  const body = roundBox(size * 0.97, size * 0.97, size * 0.97, size * 0.035);
  const stud = new THREE.CylinderGeometry(size * 0.3, size * 0.3, size * 0.18, 20); stud.translate(0, size * 0.485 + size * 0.09, 0);
  return merge([body, stud]);
}

// ---------- 海：一格格半透明藍色水磚，各自上下浮 ----------
const seaU = { uTime: { value: 0 }, uAmp: { value: 1 }, uSunVis: { value: new THREE.Vector3(-0.386, 0.04, -0.92).normalize() }, uGlint: { value: new THREE.Color(0) } };
const WAVE_GLSL = 'float tw(vec2 p,float t){return (.15*sin(p.x*.42+p.y*.18+t*1.1)+.1*sin(p.y*.55-p.x*.2-t*.9)+.04*sin((p.x+p.y)*1.3+t*2.));}';
const tw = (x, z, t) => (0.15 * Math.sin(x * 0.42 + z * 0.18 + t * 1.1) + 0.1 * Math.sin(z * 0.55 - x * 0.2 - t * 0.9) + 0.04 * Math.sin((x + z) * 1.3 + t * 2)) * seaU.uAmp.value;
const waterU = {
  uTime: seaU.uTime, uAmp: seaU.uAmp, uSunVis: seaU.uSunVis, uGlint: seaU.uGlint,
  deep: { value: new THREE.Color(0x0a2c58) }, edge: { value: new THREE.Color(0x4fc8e8) }, skyTop: { value: new THREE.Color(0x3060a0) }, skyHor: { value: new THREE.Color(0xf0a060) },
  haze: { value: new THREE.Color(0xd0a080) }, uGold: { value: 0 }, lampP: { value: new THREE.Vector3() }, lampC: { value: new THREE.Color(0) }, fogNear: { value: 30 }, fogFar: { value: 130 }, alpha: { value: 0.88 },
};
const seaMat = new THREE.ShaderMaterial({
  uniforms: waterU, transparent: true,
  vertexShader: `uniform float uTime,uAmp;varying vec3 vW,vN,vC;varying vec2 vCen;varying float vH,vTopY;
    ${WAVE_GLSL}
    void main(){
      vec3 p = position; vec2 c = instanceMatrix[3].xz;
      vTopY = tw(c, uTime) * uAmp + (fract(sin(dot(c, vec2(7.13, 3.71))) * 9137.1) - .5) * .34;   // 沙盒第 4 項：每格高低差拉大，像積木疊出的階梯
      p.y += vTopY;
      vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
      vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vCen = c;
      vH = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5);
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #else
        vC = vec3(1.);
      #endif
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: `uniform float uTime,uAmp,alpha,fogNear,fogFar;uniform vec3 uSunVis,uGlint,deep,edge,skyTop,skyHor,haze,lampP,lampC;uniform float uGold;
    ${WAVE_GLSL}
    varying vec3 vW,vN,vC;varying vec2 vCen;varying float vH,vTopY;
    void main(){
      vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
      float top = step(.5, N.y);
      // 每格頂面微微歪一點、各自晃 → 反光碎成一格一格
      vec3 n2 = top > .5 ? normalize(vec3(sin(vH * 40. + uTime * (1.2 + vH)) * .05, 1., cos(vH * 31. + uTime * (1. + vH)) * .05)) : N;
      // 磚心深、磚邊透出青光（玻璃磚的厚邊）
      vec2 d = abs(vW.xz - vCen) / .5;
      float rim = smoothstep(.84, 1., max(d.x, d.y)) * (.35 + .65 * fract(vH * 7.3));
      vec3 body = deep * (.75 + .5 * vH) * vC;
      // 沙盒第 2 項：玻璃磚的厚邊會透光 —— 側面亮青色，朝太陽那側的邊染暖色；頂面邊緣也亮一圈
      float sunSide = max(dot(normalize(N.xz + 1e-4), normalize(uSunVis.xz)), 0.);
      // 第 2 輪（critic：側面像死白紙片）→ 側面是深藍半透明，只有靠磚頂那一條細邊亮
      float topY = vTopY;   // 第 3 輪：磚頂高度在頂點算好傳過來（片段裡重算有精度誤差 → 整面側面亮成雜斑）
      float edgeLine = 1. - smoothstep(.0, .07, topY - vW.y);
      body = top > .5 ? mix(body, edge * 1.1, rim * .55) : body * .85 + edge * (edgeLine * .8 + .22 * smoothstep(.15, .7, topY - vW.y)) * (1. - smoothstep(20., 50., length(vW - cameraPosition)));   // 3c：側面下半透出一點青光（磚裡有光）
      // 斜看反射天空
      vec3 R = reflect(-V, n2);
      float near = exp(-(1. - dot(normalize(R.xz), normalize(uSunVis.xz))) * 18.);
      vec3 sky = mix(skyTop * .8, skyHor, near * (1. - smoothstep(0., .3, R.y)));
      float fres = .03 + .97 * pow(1. - max(dot(n2, V), 0.), 5.);
      vec3 col = mix(body, sky, fres * .45);   // 沙盒第 5 項：頂面少反天光（原本 .85 → 磚頂發白發淡），磚身的深藍出來
      col *= .8 + .45 * smoothstep(-.25, .25, tw(vCen, uTime));
      // 太陽／月亮正下方的反光帶：方位角對上就亮，一格亮一格暗
      vec3 Sd = normalize(uSunVis);
      float az = 1. - dot(normalize(R.xz), normalize(Sd.xz));
      float band = exp(-az * 1300.) * pow(smoothstep(.3, 1., vH + .25 * sin(uTime * 2.3 + vH * 20.)), 3.);
      float g = max(dot(R, Sd), 0.);
      float sp = smoothstep(.75, .97, sin(vW.z * 24. + uTime * 2.5 + vH * 30.)) * smoothstep(.2, .9, sin(vW.x * 3.1 + uTime * 1.3 + vH * 12.));   // 第 3 輪：細的橫向碎光（原本是圓點，critic：像貼紙）
      vec3 gc = mix(uGlint, vec3(1., .55, .15) * length(uGlint) * .8, uGold);   // 第 3 輪：黃昏的光路是飽和金色（淡橘＋藍＝粉）
      col += gc * (band * (.25 + 2.6 * sp) + pow(g, 600.) * 5.) * top;
      { vec2 dl = vW.xz - lampP.xz; dl.y *= .55; col += lampC * exp(-dot(dl, dl) * 1.4) * (.6 + .8 * sp) * top; }
      // （第 3 項的暖點被 2b 取代，第 3 輪拿掉：側面條紋雜斑）
      // 第 2 輪 2b：朝夕陽方向的近處水磚，頂面的邊和側面那條細邊被逆光點成金橘（目標圖左前景）
      { float d = length(vW - cameraPosition), az2 = pow(max(dot(normalize(-V.xz), normalize(Sd.xz)), 0.), 6.);
        float wide = top > .5 ? smoothstep(.55, 1., max(abs(vW.x - vCen.x), abs(vW.z - vCen.y)) / .5) : 1. - smoothstep(.0, .18, topY - vW.y);
        float lit = (top > .5 ? wide * .25 : wide) * az2 * (1. - smoothstep(8., 28., d)) * smoothstep(.55, .85, vH);
        col += vec3(1., .3, .03) * 1.7 * lit * uGold; }   // 第 3 輪 3c：太亮被色調映射壓成米白 → 降亮度、更飽和   // 第一版太弱、第二版每塊都框白邊 → 只亮側面、少數磚、飽和橘
      // 海霧
      float fd = smoothstep(fogNear, fogFar, length(vW - cameraPosition));
      col = mix(col, haze, fd);
      gl_FragColor = vec4(col, mix(top > .5 ? alpha : .96, 1., fd));   // 第 3 輪：側面幾乎不透（水底光紋透過側面像刮痕雜斑）
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const TS = 1.0, SEA_X = 40, SEA_Z0 = -70, SEA_Z1 = 30;
const tileGeo = roundBox(TS * 0.992, 0.9, TS * 0.992, 0.06, 2); tileGeo.translate(0, -0.45, 0);   // 沙盒第 4 項：厚磚（側面才露得出來）
const NX = Math.round(2 * SEA_X / TS), NZ = Math.round((SEA_Z1 - SEA_Z0) / TS);
const tiles = new THREE.InstancedMesh(tileGeo, seaMat, NX * NZ);
tiles.receiveShadow = false; tiles.frustumCulled = false;
{
  let n = 0; const c = new THREE.Color();
  for (let a = 0; a < NX; a++) for (let b = 0; b < NZ; b++) {
    const x = -SEA_X + (a + 0.5) * TS, z = SEA_Z0 + (b + 0.5) * TS;
    M4tmp.makeTranslation(x, 0, z); tiles.setMatrixAt(n, M4tmp);
    const k = rnd();
    c.setRGB(1, 1, 1).multiplyScalar(0.8 + k * 0.4);
    tiles.setColorAt(n++, c);
  }
}
scene.add(tiles);
// 水底：深藍，讓透明水磚有深度；水下的積木也看得到
const floorU = { uTime: seaU.uTime, base: { value: new THREE.Color(0x06384e) }, caus: { value: new THREE.Color(0x40c0d8) }, haze: waterU.haze, fogNear: waterU.fogNear, fogFar: waterU.fogFar };
const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * SEA_X, SEA_Z1 - SEA_Z0), new THREE.ShaderMaterial({ uniforms: floorU,
  vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  // 水底的焦散：兩層扭動的網紋疊起來，亮的地方像陽光穿過水磚照到底
  fragmentShader: `uniform float uTime,fogNear,fogFar;uniform vec3 base,caus,haze;varying vec3 vW;
    float net(vec2 p){p+=vec2(sin(p.y*1.3+uTime*.6),cos(p.x*1.1-uTime*.5))*.35;vec2 q=abs(fract(p)-.5);return pow(1.-min(q.x,q.y)*2.,6.);}
    void main(){vec2 p=vW.xz*.7;float c=net(p)*.6+net(p*1.7+3.1)*.4;
      vec3 col=base+caus*c*.3;   // 沙盒第 6 項：水底光紋壓暗（透上來像一層白網，目標圖沒有）
      col=mix(col,haze,smoothstep(fogNear,fogFar,length(vW-cameraPosition)));
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, -2.4, (SEA_Z0 + SEA_Z1) / 2); scene.add(floor);
// 水磚以外的遠海：一整片同色反光面，霧把它融進地平線
const farSea = new THREE.Mesh(new THREE.PlaneGeometry(500, 200), new THREE.MeshStandardMaterial({ color: 0x2460a0, roughness: 0.1, envMapIntensity: 1.3 }));
farSea.rotation.x = -Math.PI / 2; farSea.position.set(0, -0.06, SEA_Z0 - 100); scene.add(farSea);
for (const s of [-1, 1]) {
  const side = farSea.clone(); side.scale.set(0.25, (SEA_Z1 - SEA_Z0) / 200, 1); side.position.set(s * (SEA_X + 62.5), -0.06, (SEA_Z0 + SEA_Z1) / 2); scene.add(side);
}

// ---------- 兩種布局 ----------
// A：海底的積木（兩層，水面下）；B：吞噬者。同一批積木在兩邊來回，數量剛好一樣（不再「差一塊」）。
const S = 0.6, BX = 0, BZ = 0;
// B 的磚位 [x, y, j, 明暗, 轉角]：x、y 是格點單位的中心，j 前後排（0 是嘴的最前排，往後是隧道），
// 轉角是繞 z 軸轉多少 —— 拱和觸手上的積木沿著曲線排、凸點朝外。
const B = [], Bvox = new Set();
const addV = (i, y, j, shade = 1) => { const k = i + ',' + y + ',' + j; if (y < 0 || Bvox.has(k)) return; Bvox.add(k); B.push([i, y + 0.5, j, shade, 0]); };
// 沿一條折線（密集取樣的點）每隔 1 格放一塊；nrm(x,y,tx,ty) 回傳凸點要朝的方向
function alongPath(pts, j, shade, nrm, out = B) {
  let acc = 0.5;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k], seg = Math.hypot(x1 - x0, y1 - y0);
    while (acc <= seg) {
      const u = acc / seg, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u, [nx, ny] = nrm(x, y, (x1 - x0) / seg, (y1 - y0) / seg);
      out.push([x, y, j, shade, Math.atan2(ny, nx) - Math.PI / 2]); acc += 1;
    }
    acc -= seg;
  }
}
const LEG = 4.5;   // 嘴的腿高（格）：裡面要開得過一艘船
function archPts(r, a0 = 0, a1 = Math.PI, legs = true) {
  const pts = legs ? [[-r, 0], [-r, LEG]] : [];
  for (let a = 0; a <= 64; a++) { const th = Math.PI - (a0 + (a1 - a0) * a / 64); pts.push([r * Math.cos(th), LEG + r * Math.sin(th)]); }
  if (legs) pts.push([r, 0]);
  return pts;
}
const outward = (x, y) => y > LEG ? [x, y - LEG] : [Math.sign(x), 0];
// 嘴的正面：三圈厚拱
for (let j = 0; j <= 2; j++) for (const [r, inner] of [[3.4, 1], [4.4, 0], [5.4, 0]]) alongPath(archPts(r), j, j === 0 ? 1 : inner ? 0.4 : 0.92, outward);
// 隧道：兩圈往後延伸，後面是開的（船從這裡出去）；裡面那圈越往裡越暗
for (let j = 3; j <= 9; j++) {
  alongPath(archPts(3.4), j, 0.32, outward);
  alongPath(archPts(4.4), j, 0.9, outward);
  if (j <= 8) alongPath(archPts(5.4, Math.PI * 0.2, Math.PI * 0.8, false), j, 0.88, outward);   // 背上隆起
}
// 觸手：從嘴的肩膀拱起、比嘴高很多，再插回海裡（二次貝茲曲線，截面兩圈×兩排，沿曲線排）
for (const s of [-1, 1]) {
  const p0 = [s * 3.6, 8.6], p1 = [s * 8.2, 23.5], p2 = [s * 16, -0.8];
  for (const d of [-0.5, 0.5]) {
    const pts = [];
    for (let t = 0; t <= 1.0001; t += 0.005) {
      const u = 1 - t, x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      const tx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), ty = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]), l = Math.hypot(tx, ty);
      let nx = -ty / l, ny = tx / l; if (nx * s < 0 && ny < 0.3 || ny < -0.3) { nx = -nx; ny = -ny; }
      pts.push([x + nx * d, y + ny * d]);
    }
    for (const j of [2, 3]) alongPath(pts.filter(p => p[1] > -0.3), j, 1, (x, y, tx, ty) => { let nx = -ty, ny = tx; if (ny < 0 || (Math.abs(ny) < 0.2 && nx * s < 0)) { nx = -nx; ny = -ny; } return [nx, ny]; });
  }
  // 觸手腳邊、嘴的肩膀：踏階
  for (const [i, y, j] of [[15, 0, 1], [15, 0, 4], [16, 0, 1], [17, 0, 2], [17, 0, 3], [14, 0, 4], [6, 0, 0], [7, 0, 0], [6, 1, 0], [6, 0, 1], [7, 0, 1], [8, 0, 0]]) addV(s * i, y, j, 1);
}
const toB = (p) => new THREE.Vector3(BX + p[0] * S, p[1] * S + 0.02, BZ - p[2] * S);
// A：海底兩層積木，以嘴前為中心鋪成一片圓
const A = [];
{
  const cand = [];
  for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) for (let l = 0; l < 3; l++) {
    const n = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, noise = n - Math.floor(n);
    cand.push([i, l, j, l * 100 + Math.hypot(i, j * 1.2) + noise * 1.5]);
  }
  cand.sort((a, b) => a[3] - b[3]);
  for (let k = 0; k < B.length; k++) A.push(cand[k]);
}
const toA = (p) => new THREE.Vector3(BX + p[0] * S, -1.7 - p[1] * S, BZ + 2.5 + p[2] * S);
const SLOTS = { A: A.map(toA), B: B.map(toB) };
const SHADE = { A: A.map(() => 1), B: B.map(p => p[3]) };
const ZA = new THREE.Vector3(0, 0, 1);
const SLOTQ = { A: A.map(() => new THREE.Quaternion()), B: B.map(p => new THREE.Quaternion().setFromAxisAngle(ZA, p[4])) };
const N = SLOTS.A.length;
// 蓋的順序：低的先，同層沿著繞圈掃；拆的順序反過來
function buildOrder(side) {
  const c = side === 'A' ? new THREE.Vector3(BX, 0, BZ + 2.5) : new THREE.Vector3(BX, 0, BZ);
  return SLOTS[side].map((p, s) => [s, Math.round(p.y / S) * 10 + (Math.atan2(p.z - c.z, p.x - c.x) + Math.PI) / (2 * Math.PI)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
}
const ORDER = { A: buildOrder('A'), B: buildOrder('B') };

// ---------- 積木 ----------
const BRICK_GEO = brickGeo(S);
const brickMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0, envMapIntensity: 1.1 });
const bricks = new THREE.InstancedMesh(BRICK_GEO, brickMat, N);
bricks.castShadow = bricks.receiveShadow = true; bricks.frustumCulled = false;
bricks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(bricks);
// 灰白為主，偏暖偏冷一點；約一成是苔綠
const baseC = [], tmpC = new THREE.Color(), warm = new THREE.Color(1.6, 1.0, 0.55), seaTint = new THREE.Color(0x0f4ea8);
for (let i = 0; i < N; i++) {
  const h = Math.sin(i * 91.7) * 43758.5, r = h - Math.floor(h);
  const h2 = Math.sin(i * 37.3 + 4) * 9137.1, r2 = h2 - Math.floor(h2);
  baseC.push(r2 < 0.11 ? new THREE.Color().setHSL(0.21 + r * 0.03, 0.6, 0.38) : new THREE.Color().setHSL(0.08 + r * 0.04, 0.06 + r2 * 0.06, 0.6 + r * 0.16));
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
  SLOTS[side].forEach((p, s) => { for (let i = 0; i < e.count; i++) { pos.push(e.getX(i) + p.x, e.getY(i) + p.y, e.getZ(i) + p.z); hy.push(p.y); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('hy', new THREE.Float32BufferAttribute(hy, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { reveal: { value: -1 }, alpha: { value: 0 }, time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float hy;varying float vh;void main(){vh=hy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float reveal,alpha,time;varying float vh;void main(){float a=smoothstep(reveal,reveal-.6,vh)*alpha*(.75+.25*sin(time*6.+vh*9.));if(a<.01)discard;gl_FragColor=vec4(.3,.9,1.,a*.5);}',
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; scene.add(l); return l;
}
const BP = blueprint('B');
const haloTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(160,250,255,.55)'); r.addColorStop(1, 'rgba(80,240,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
// ---------- 不會動的積木：遠方小島＋觸手腳邊散磚 ----------
{
  const P = [];
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 3; j++) for (let y = 0; y < 4; y++) if (Math.hypot(i, j * 1.3) + y * 1.3 < 4.4 + Math.sin(i * 3 + j) * 0.7) P.push([-26 + i * S, (y + 0.5) * S - 0.3, -42 + j * S]);
  for (let k = 0; k < 14; k++) { const sd = k % 2 ? 1 : -1, x = BX + sd * (8.3 + rnd() * 2.2), z = BZ - 3.2 + rnd() * 3.4; P.push([x, S * 0.5 - 0.22 + (rnd() < 0.3 ? S : 0), z]); }
  const deco = new THREE.InstancedMesh(BRICK_GEO, brickMat, P.length); deco.castShadow = deco.receiveShadow = true;
  P.forEach((p, n) => { M4tmp.compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 0.4, 0)), new THREE.Vector3(1, 1, 1)); deco.setMatrixAt(n, M4tmp); deco.setColorAt(n, rnd() < 0.3 ? new THREE.Color().setHSL(0.21, 0.6, 0.38) : new THREE.Color().setHSL(0.08, 0.06, 0.68)); });
  scene.add(deco);
}


// ---------- 小漁船 ----------
const boat = new THREE.Group();
{
  const hullM = new THREE.MeshStandardMaterial({ color: 0x5c321a, roughness: 0.5 });
  const deckM = new THREE.MeshStandardMaterial({ color: 0xb98652, roughness: 0.5 });
  const creamM = new THREE.MeshStandardMaterial({ color: 0xf0e2c4, roughness: 0.35 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0x1c242c, roughness: 0.1 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; boat.add(o); return o; };
  add(roundBox(0.9, 0.34, 0.5, 0.05), hullM, -0.05, 0.06, 0);
  const bow = add(roundBox(0.36, 0.34, 0.36, 0.05), hullM, 0.38, 0.1, 0); bow.rotation.set(0, Math.PI / 4, 0); bow.scale.set(1, 1.15, 1);
  add(roundBox(0.96, 0.07, 0.54, 0.02), deckM, 0.0, 0.24, 0);
  add(roundBox(0.98, 0.05, 0.56, 0.02), creamM, 0.0, 0.17, 0);   // 船舷一條米白線
  add(roundBox(0.4, 0.3, 0.38, 0.03), creamM, -0.12, 0.42, 0);
  for (const z of [-0.195, 0.195]) for (const x of [-0.24, -0.12, 0]) add(new THREE.BoxGeometry(0.08, 0.09, 0.012), glassM, x, 0.47, z);
  for (const x of [-0.325, 0.085]) add(new THREE.BoxGeometry(0.012, 0.09, 0.26), glassM, x, 0.47, 0);
  add(roundBox(0.48, 0.05, 0.44, 0.02), creamM, -0.12, 0.6, 0);
  for (const [x, z] of [[-0.25, -0.1], [-0.25, 0.1], [0.01, -0.1], [0.01, 0.1]]) add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), creamM, x, 0.645, z);
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 8), deckM, -0.2, 0.8, 0);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xff7a20, emissiveIntensity: 0 });
  boat.userData.lamp = add(new THREE.BoxGeometry(0.08, 0.09, 0.08), lampM, 0.1, 0.68, 0);
}
boat.scale.setScalar(1.7);
scene.add(boat);
const boatLight = new THREE.PointLight(0xff8a30, 0, 6, 2); scene.add(boatLight);
// 船燈映在水上的一攤暖光
const lampPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, color: 0xff8a30, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
lampPool.rotation.x = -Math.PI / 2; lampPool.scale.set(1.6, 3.6, 1); scene.add(lampPool);
const boatHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xff6a18, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
boatHalo.scale.setScalar(0.9); scene.add(boatHalo);
// 船尾的白色小方磚浪花
const WAKE = 16;
const wake = new THREE.InstancedMesh(BRICK_GEO, new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35 }), WAKE);
wake.castShadow = false; wake.receiveShadow = true; wake.frustumCulled = false; scene.add(wake);
const WAX = new THREE.Vector3(1, 1, 1).normalize();
const wakeSeed = [...Array(WAKE)].map(() => [rnd(), rnd(), rnd()]);
const BOAT = { prog: 0, x: 0, z: 0, yaw: 0, trip: -1, idle: 0, trips: 0 };
const TRIP = new THREE.CatmullRomCurve3([[-2.8, 10.5], [-0.8, 6.5], [0, 2.4], [0, -2], [0, -7.2], [2.4, -11], [9, -12.5], [16, -6.5], [15, 3.5], [8, 10.5], [1.5, 12.5]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
const TRIP_DUR = 26;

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
const S_ = { t: 0, side: 'A', want: 'A', acc: 0, hold: 0, think: 0, bp: 0, reveal: -1, zoom: 0, waitT: 0, evNext: 8, miss: -99, amp: 1 };
function count(side) { return occ[side].reduce((n, b) => n + (b >= 0 ? 1 : 0), 0); }
function settledOn(side) { return ORDER[side].filter(s => occ[side][s] >= 0 && !brick[occ[side][s]].fly && !brick[occ[side][s]].ev); }
function launch(from, to) {
  const src = settledOn(from); if (!src.length) return false;
  const dst = ORDER[to].find(s => occ[to][s] < 0); if (dst === undefined) return false;
  const fs = src[src.length - 1], bi = occ[from][fs];
  occ[from][fs] = -1; occ[to][dst] = bi;
  const b = brick[bi], p0 = b.pos.clone(), p1 = SLOTS[to][dst].clone();
  const dist = p0.distanceTo(p1);
  b.side = to; b.slot = dst;
  b.fly = { p0, p1, t0: S_.t + 0.22, dur: 0.85 + dist * 0.035, arc: 1.6 + dist * 0.2, w: takeWire(), axis: new THREE.Vector3(Math.sin(bi), 1, Math.cos(bi * 1.7)).normalize(), out: p0.y > 0.2, inn: p1.y > 0.2 };
  b.fly.w.position.copy(p1); b.fly.w.material.opacity = 0;
  return true;
}
// ---------- 待命事件卡：鬆磚落水／礁石人浪／海上閃過吞噬者的影子 ----------
const EVENTS = ['loose', 'miss'];
function event(name) {
  name = name || EVENTS[Math.floor(Math.random() * EVENTS.length)];
  if (name === 'miss') S_.miss = S_.t;
  else if (name === 'loose') {
    const src = settledOn('A'); if (!src.length) return;
    const bi = occ.A[src[src.length - 1 - Math.floor(Math.random() * 6)] ?? src[src.length - 1]], b = brick[bi];
    const out = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    b.ev = { t0: S_.t, from: b.pos.clone(), ground: new THREE.Vector3(b.pos.x + out.x * 1.2, S * 0.25, b.pos.z + out.z * 1.2), out, spin: Math.random() * 6, puffed: false };
  }
  return name;
}
const EVQ = new THREE.Quaternion(), EVA = new THREE.Vector3();
function looseBrick(b) {
  const e = b.ev, k = S_.t - e.t0;
  if (k < 0.2) { V.copy(e.from); return V; }
  if (k < 1.15) {
    const u = (k - 0.2) / 0.95;
    V.lerpVectors(e.from, e.ground, u); V.y = e.from.y + (e.ground.y - e.from.y) * u + Math.sin(u * Math.PI) * 2.2;
    if (!e.out1 && V.y > 0) { e.out1 = true; puff(SPL.set(V.x, 0.05, V.z), 12, 1); }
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
        Q.setFromAxisAngle(f.axis, (1 - e) ** 2 * Math.PI * 1.5).premultiply(SLOTQ[b.side][b.slot]);
        // 從水下飛出、或落進水下的那一刻：水面噴一團水花
        if (!f.splashOut && !f.out && V.y > 0) { f.splashOut = true; puff(SPL.set(V.x, 0.05, V.z), 9, 0.8); }
        if (!f.splashIn && !f.inn && e > 0.5 && V.y < 0) { f.splashIn = true; puff(SPL.set(V.x, 0.05, V.z), 9, 0.8); }
      } else {
        if (b.landed < f.t0) { b.landed = S_.t; b.pos.copy(SLOTS[b.side][b.slot]); if (f.inn) puff(SPL.copy(f.p1).setY(f.p1.y - S * 0.45), 3, 0.3); }
        p = b.pos;
        f.w.visible = false; b.fly = null;
      }
    } else if (S_.think > 0.01 && b.side === S_.side && b.pos.y > top[b.side] - S * 1.1) {
      // 思考：最上面那圈輪流被抬起來掂一掂
      V.copy(b.pos); V.y += S_.think * Math.max(0, Math.sin(S_.t * 3.1 + i * 2.39)) ** 6 * 0.35; p = V;
    }
    if (!f && !b.ev) {   // 落定的積木只微歪一點點（積木是卡上去的，比石頭整齊）
      Qj.setFromEuler(Ej.set(Math.sin(i * 3.7) * 0.012, Math.sin(i * 1.9 + b.slot) * 0.02, Math.sin(i * 5.3) * 0.012)); Q.copy(SLOTQ[b.side][b.slot]).multiply(Qj);
    }
    M4.compose(p, Q, ONE); bricks.setMatrixAt(i, M4);
    const glow = Math.max(0, 1 - (S_.t - b.landed) / 0.6);
    const shade = !f && !b.ev ? SHADE[b.side][b.slot] : 1;
    // 在水面下的積木帶海的藍（看起來是海的一部分），出水才變回灰白
    const under = 1 - THREE.MathUtils.smoothstep(p.y, -0.7, 0.25);
    bricks.setColorAt(i, tmpC.copy(baseC[i]).multiplyScalar(shade).lerp(seaTint, under * 0.9).lerp(warm, glow * 0.45));
  }
  bricks.instanceMatrix.needsUpdate = true; bricks.instanceColor.needsUpdate = true;
}

// ---------- 狀態 ----------
// absent 不在／clear 待命／overcast 思考／storm 執行／clearing 收尾／waiting 等你
const STATES = {
  absent:   { label: '不在', rate: 10, goal: 'A' },
  clear:    { label: '待命', rate: 10, goal: 'A' },
  overcast: { label: '思考', rate: 10, goal: 'A', think: 1, bp: 1 },
  storm:    { label: '執行', rate: 16, goal: 'loop', amp: 1.5 },
  clearing: { label: '收尾', rate: 10, goal: 'A' },
  waiting:  { label: '等你', rate: 45, goal: 'B' },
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
    // 執行中：蓋好 → 等小船被吃進去、從背後繞出來 → 崩回海底 → 再蓋
    if (count(S_.want) === N && !flying) {
      S_.hold += dt;
      const done = S_.want === 'B' ? (S_.hold > 3 && BOAT.trip < 0 && BOAT.trips > S_.tripsAtFull) : S_.hold > 1.5;
      if (S_.want === 'B' && S_.hold === dt) S_.tripsAtFull = BOAT.trips;
      if (done) { S_.want = S_.want === 'B' ? 'A' : 'B'; S_.hold = 0; }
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
  const mk = S_.t - S_.miss;   // 海上閃過吞噬者的輪廓：只亮最底一層
  if (mk < 2.2 && S_.bp < 0.05) { BP.material.uniforms.reveal.value = 0.8; BP.material.uniforms.alpha.value = mk < 0.6 ? mk / 0.6 : 1 - (mk - 0.6) / 1.6; }
  S_.waitT = cur === 'waiting' ? S_.waitT + dt : 0;
  BP.material.uniforms.time.value = S_.t;
  const bFull = count('B') === N && !flying;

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
  // 小船：平常在前景漂；吞噬者蓋好（執行中、等你）就被吸進嘴裡、穿過隧道、從背後繞回前景
  BOAT.prog += (count('B') / N - BOAT.prog) * (1 - Math.exp(-dt * 0.6));
  if (BOAT.trip < 0) {
    BOAT.idle += dt;
    if (bFull && (st.goal === 'loop' || cur === 'waiting') && BOAT.idle > 2.5) { BOAT.trip = 0; BOAT.idle = 0; }
  }
  let yawT;
  if (BOAT.trip >= 0) {
    BOAT.trip += dt / TRIP_DUR;
    const u = Math.min(BOAT.trip, 1), pt = TRIP.getPointAt(u), tg = TRIP.getTangentAt(u);
    BOAT.x = pt.x; BOAT.z = pt.z; yawT = Math.atan2(-tg.z, tg.x);
    if (BOAT.trip >= 1) { BOAT.trip = -1; BOAT.trips++; }
  } else {
    const p0 = TRIP.getPointAt(0), tg = TRIP.getTangentAt(0);
    BOAT.x += (p0.x + Math.sin(S_.t * 0.21) * 0.3 - BOAT.x) * (1 - Math.exp(-dt * 0.8));
    BOAT.z += (p0.z + Math.sin(S_.t * 0.17 + 1) * 0.25 - BOAT.z) * (1 - Math.exp(-dt * 0.8));
    yawT = Math.atan2(-tg.z, tg.x) + Math.sin(S_.t * 0.3) * 0.15;
  }
  let dy = yawT - BOAT.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  BOAT.yaw += dy * (1 - Math.exp(-dt * 3));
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
  const lp = boat.userData.lamp.getWorldPosition(SPL); boatLight.position.copy(lp).y += 0.1; boatHalo.position.copy(lp); lampPool.visible = false; waterU.lampP.value.set(lp.x, 0, lp.z + 0.35);

  skyUpdate();
  // 鏡頭：貼著海面仰看（吞噬者比天高）；等你時慢慢推向嘴
  const zt = cur === 'waiting' && bFull ? 1 : 0;
  S_.zoom += (zt - S_.zoom) * (1 - Math.exp(-dt * 0.35));
  const z = S_.zoom * S_.zoom * (3 - 2 * S_.zoom);
  CB.set(-1.4 + Math.sin(S_.t * 0.05) * 0.6, 1.7 + Math.sin(S_.t * 0.07) * 0.1, 21 + Math.cos(S_.t * 0.04) * 0.4);
  LB.set(0.3, 5.2, -2);
  CP.set(-0.8 + Math.sin(S_.t * 0.05) * 0.3, 1.4, 14);
  cam.position.lerpVectors(CB, CP, z * 0.85);
  cam.lookAt(V.lerpVectors(LB, CB.set(0, 3.6, -2), z * 0.85));
  // 太陽、月亮在畫面上的位置（給後製畫圓盤）
  for (const [dir, uv] of [[SUNVIS, postMat.uniforms.sunUV.value], [MOONVIS, postMat.uniforms.moonUV.value]]) {
    V.copy(dir).multiplyScalar(150).add(cam.position).project(cam);
    if (V.z < 1) uv.set(V.x * 0.5 + 0.5, V.y * 0.5 + 0.5); else uv.set(-9, -9);
  }
  sky.position.copy(cam.position);
  skyU.time.value = S_.t;
}

// ---------- 天色（跟真實時間或 ?day / ?night / ?hour=） ----------
const KEYS = [   // 時：天空頂、地平、太陽色、太陽強度、半球光、海色
  [0, 0x070d1e, 0x2a3a5c, 0xa8c0f0, 2.2, 0.35, 0x0c2a48],
  [5, 0x24345a, 0x8a7a90, 0xffb08a, 0.9, 0.5, 0x1a4870],
  [7, 0x6f9ad0, 0xf0c8a0, 0xffd2a0, 2.6, 0.9, 0x2a74b0],
  [11, 0x5f98d4, 0xd4e2ec, 0xfff0dc, 3.2, 1.0, 0x2a7cc0],
  [15, 0x3f78c0, 0xf0d0a8, 0xffdcb0, 3.2, 1.0, 0x1660b8],
  [17, 0x24508e, 0xf6a060, 0xffae60, 3.8, 0.85, 0x0f4ea8],
  [18.4, 0x26457e, 0xe88a70, 0xffa060, 3.0, 0.85, 0x0e3f8c],
  [20, 0x121c38, 0x3a4468, 0x9fb0e0, 0.9, 0.35, 0x10304e],
  [24, 0x070d1e, 0x2a3a5c, 0xa8c0f0, 2.2, 0.35, 0x0c2a48],
];
function hours() { if (CONFIG.clockHours != null) return CONFIG.clockHours; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
function keyAt(h) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
  const col = (j) => new THREE.Color(a[j]).lerp(new THREE.Color(b[j]), t);
  return { top: col(1), hor: col(2), sun: col(3), si: a[4] + (b[4] - a[4]) * t, hi: a[5] + (b[5] - a[5]) * t, water: col(6) };
}
// 天空球：天頂到地平線的漸層＋被夕陽勾邊的雲；跟著鏡頭走，所以地平線永遠對得上海
const SUNVIS = new THREE.Vector3(-0.6, 0.12, -0.8).normalize(), MOONVIS = new THREE.Vector3(0.3, 0.42, -0.86).normalize();
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, sunD: { value: SUNVIS }, gold: { value: 0 }, night: { value: 0 }, time: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 vd;void main(){vd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 top,hor,sunC,sunD;uniform float gold,night,time;varying vec3 vd;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
    void main(){
      vec3 d=normalize(vd);
      float y=max(d.y,0.);
      vec3 c=mix(hor,top,pow(smoothstep(0.,.55,y),.7));
      // 雲：貼著地平線的長條雲，越近地平線越扁
      vec2 uv=d.xz/(y+.1)*.9+vec2(time*.006,0.);
      float cl=smoothstep(.48,.78,fbm(uv*vec2(.55,1.5)))*smoothstep(.0,.06,y)*(1.-smoothstep(.45,.85,y));
      float toSun=pow(max(dot(normalize(d.xz),normalize(sunD.xz)),0.),3.);
      vec3 cc=mix(top*.55,hor*.75,.35)+sunC*toSun*gold*.9*(1.-night);
      c=mix(c,cc,cl*.85*(1.-night*.5));
      c+=sunC*pow(max(dot(d,sunD),0.),10.)*.35*gold*(1.-night);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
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
  sun.color.copy(K.sun); sun.intensity = K.si * 1.25; hemi.intensity = K.hi * 0.6;
  hemi.color.copy(K.top).lerp(new THREE.Color(0xdde6f0), 0.7);   // 積木陰面要灰白、不要粉紫
  hemi.groundColor.copy(K.water).multiplyScalar(0.6);
  farSea.material.color.copy(K.water).multiplyScalar(0.7);
  waterU.deep.value.copy(K.water).multiplyScalar(0.45 + (h >= 20.5 || h < 4.5 ? 0.35 : 0));   // 第 3 輪：夜裡磚頂要深藍、不是黑 waterU.edge.value.copy(K.water).lerp(new THREE.Color(0x8ae8ff), 0.45);
  waterU.skyTop.value.copy(K.top); waterU.skyHor.value.copy(K.hor);
  const night = h >= 20.5 || h < 4.5 ? 1 : h > 19.5 ? h - 19.5 : h < 5.5 ? 5.5 - h : 0;
  // 太陽：早上右後方、午後繞到左後方，低角度逆光；夜裡月光從右上
  const ang = THREE.MathUtils.clamp((h - 6) / 12, 0, 1) * Math.PI;
  seaU.uGlint.value.copy(K.sun).multiplyScalar(night > 0.5 ? 1.7 : 1.6);   // 第 2 輪 2c：月光路太弱（critic：月下沒有銀色碎光）
  // 夜裡：海霧不能比天暗（第 2 輪 night「地平線一條黑帶」）；水磚更透，看得到沉下去的礁石
  if (night > 0) scene.fog.color.lerp(K.hor, night);
  waterU.haze.value.copy(scene.fog.color); waterU.alpha.value = 0.72 - night * 0.12;
  floorU.base.value.copy(K.water).multiplyScalar(0.35); floorU.caus.value.copy(K.water).lerp(new THREE.Color(0x9af0ff), 0.5).multiplyScalar(1 - night * 0.7);
  waterU.edge.value.multiplyScalar(1 - night * 0.4);   // 第 3 輪：夜裡磚邊再淡（critic：像發亮的線框托盤）   // 第 2 輪 2d：夜裡每塊磚靠細細的青色邊勾出來（目標圖）
  // 跟後製畫的太陽／月亮同一個方向
  SUNVIS.set((h < 12 ? 1 : -1) * 0.62, 0.05 + 0.5 * Math.max(0, Math.sin(ang)) ** 3, -0.8).normalize();
  seaU.uSunVis.value.copy(night > 0.5 ? MOONVIS : SUNVIS);
  if (night > 0.5) sun.position.set(13, 14, -8);
  else sun.position.set(14 * Math.sign(Math.cos(ang) || 1), 6 + 10 * Math.max(0.15, Math.sin(ang)), 9);   // 主光從前側打（積木正面有亮暗）
  rim.position.copy(SUNVIS).multiplyScalar(30); rim.color.copy(K.sun); rim.intensity = night > 0.5 ? 0 : K.si * 0.9;
  const lampOn = Math.max(night, h > 17.4 ? THREE.MathUtils.smoothstep(h, 17.4, 18.3) : 0);
  boatLight.intensity = lampOn * 12; boat.userData.lamp.material.emissiveIntensity = lampOn * 4; lampPool.material.opacity = 0; waterU.lampC.value.setRGB(1, 0.42, 0.1).multiplyScalar(lampOn * 0.9);
  boatHalo.material.opacity = lampOn * 0.6;
  const gold = THREE.MathUtils.smoothstep(h, 14.5, 16.5) * (1 - THREE.MathUtils.smoothstep(h, 19.2, 20.2)) + 0.6 * THREE.MathUtils.smoothstep(h, 5.5, 6.5) * (1 - THREE.MathUtils.smoothstep(h, 8.5, 10));
  if (Math.abs(h - lastEnvH) > 0.08) {
    lastEnvH = h;
    envU.top.value.copy(K.top); envU.hor.value.copy(K.hor); envU.sunC.value.copy(K.sun).multiplyScalar(1 - night * 0.6); envU.sea.value.copy(K.water);
    envU.sunD.value.copy(night > 0.5 ? MOONVIS : SUNVIS);
    const rt2 = pmrem.fromScene(envScene, 0, 0.1, 100);
    if (envRT) envRT.dispose(); envRT = rt2; scene.environment = rt2.texture;
  }
  const U = postMat.uniforms;
  U.grade.value = 0.25 + 0.75 * gold; U.cool.value = night * 0.25; U.moonAmt.value = night;
  U.sunAmt.value = gold * (1 - night); waterU.uGold.value = gold * (1 - night);
  skyU.top.value.copy(K.top); skyU.hor.value.copy(K.hor); skyU.sunC.value.copy(K.sun); skyU.gold.value = Math.max(gold, 0.35); skyU.night.value = night;
  U.glowC.value.copy(K.sun).multiplyScalar(0.8 * gold);
  renderer.toneMappingExposure = 1.08 - night * 0.15;
}

// ---------- 移軸失焦（微縮模型感）＋調色＋太陽／月亮 ----------
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const postMat = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: rt.texture }, res: { value: new THREE.Vector2(1, 1) }, focus: { value: 0.55 }, amount: { value: 1 },
    grade: { value: 0 }, cool: { value: 0 }, sunUV: { value: new THREE.Vector2(0.06, 0.725) }, sunAmt: { value: 0 }, glowC: { value: new THREE.Color(0) }, moonUV: { value: new THREE.Vector2(0.72, 0.88) }, moonAmt: { value: 0 } },
  depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 res,sunUV,moonUV;uniform float focus,amount,grade,cool,moonAmt,sunAmt;uniform vec3 glowC;varying vec2 vUv;
    void main(){
      float r=smoothstep(.12,.5,abs(vUv.y-focus))*amount*res.y*.007*(vUv.y<focus?.3:1.);   // 沙盒第 1 項：下面（海）少糊一點，水磚的邊才看得到
      vec4 acc=texture2D(tDiffuse,vUv);
      for(int i=0;i<20;i++){float a=float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/20.)*r/res;acc+=texture2D(tDiffuse,vUv+o);}
      vec4 c=acc/21.;
      float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
      c.rgb=mix(c.rgb,c.rgb*vec3(.8,.88,1.15),(1.-smoothstep(.0,.3,lum))*grade);
      c.rgb*=mix(vec3(1.),vec3(1.14,1.02,.84),smoothstep(.15,.9,lum)*grade);
      c.rgb=mix(c.rgb,lum*vec3(.75,.88,1.2),cool);
      c.rgb+=vec3(.004,.008,.02)*(1.-smoothstep(.0,.1,lum));
      vec2 a=vec2(res.x/res.y,1.);
      float sd=length((vUv-sunUV)*a);
      c.rgb+=glowC*exp(-sd*3.2)+glowC*exp(-sd*14.)*1.5;
      c.rgb+=sunAmt*vec3(1.,.8,.5)*(smoothstep(.03,.022,sd)*3.+exp(-sd*30.)*.8);
      float md=length((vUv-moonUV)*a);
      c.rgb+=moonAmt*(vec3(1.,.98,.92)*smoothstep(.024,.019,md)*3.+vec3(.5,.6,.9)*exp(-md*14.)*.35);
      vec2 q=vUv-.5; c.rgb*=1.-dot(q*vec2(1.,1.3),q*vec2(1.,1.3))*.6;
      c.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*1.5;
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
  cam.fov = 40 * Math.max(1, (16 / 9) / cam.aspect) ** 0.8;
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
  if (debugMode) { renderer.setRenderTarget(null); renderer.render(scene, cam); return; }   // 診斷圖：不過後製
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
// ---------- 沙盒：只留「積木水磚海」＋天空＋光（taste-loop 元素沙盒）----------
const SEA_KEEP = new Set([tiles, floor, farSea, sky]);
scene.traverse(o => { if (o.material === farSea.material) SEA_KEEP.add(o); });
scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && !SEA_KEEP.has(o)) o.visible = false; });
boat.visible = false;
// 船藏起來了，水面上的船燈倒影也關掉
const _sky0 = skyUpdate; skyUpdate = function () { _sky0(); waterU.lampC.value.setRGB(0, 0, 0); };
// 診斷圖（taste-shoot --diag）：'id' 海＝藍、天＝紅；'nopost' 後製前；'water' 只畫水磚（沒有遠海、天空換黑）
let debugMode = null;
function debugView(mode) {
  debugMode = mode;
  if (mode === 'id') {
    for (const o of SEA_KEEP) o.material = new THREE.MeshBasicMaterial({ color: o === sky ? 0xff0000 : 0x0000ff, side: o === sky ? THREE.BackSide : THREE.FrontSide, fog: false });
    scene.fog.near = 1e5; scene.fog.far = 2e5; renderer.toneMapping = THREE.NoToneMapping;   // 不能設 null：天色更新會改霧色
  } else if (mode === "water") { sky.visible = false; scene.traverse(o => { if (o.material === farSea.material) o.visible = false; }); }
}
window.theme = { debugView, PARAMS: P, STATES, CONFIG, S: S_, AR, N, BOAT, applyState, requestState, step, draw, jump, renderer, scene, cam, count, event };
