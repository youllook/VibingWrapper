// 水彩拱門小徑 —— 步驟 3：白模＋擺拍（對齊概念圖 a2「秋・穿門瞬間」）
// 網址參數：?overlay=0.5 疊概念圖、?white=1 白模（純色平光）、?res=1 全解析度
import * as THREE from 'three';
import { createWatercolor } from './watercolor.js';

const Q = new URLSearchParams(location.search);
const RES = +(Q.get('res') || 0.5);

// ── 擺景參數（對齊用；單位公尺／度） ─────────────────────────────
// 第 1 輪由 a2 量測反推（第 2 輪修：近拱門加高、冬天改成只從門洞看到）：地平線 y≈475/720、遠拱門開口 705–885px、近拱門開口 ≈1000px 寬
const LAYOUT = {
  camH: 0.67, camX: 0.38, yaw: 13.4, pitch: 8.5, fov: 50,   // 鏡頭：很低、站在路中線右邊一點、往左轉（路往右上延伸）
  nearZ: -2.025, nearX: -0.033, nearDepth: 0.14,   // 近拱門很薄：厚了會從下面看到拱底，a2 沒有   // 近拱門（正要穿過）；薄一點，才不會擋住兩側柵欄
  farZ: -11.6, farX: 0,   // 下一座拱門（門裡是冬天）
  archWi: 2.7, archSpring: 1.42, archPier: 1.05, archDepth: 0.9, farWing: 0.85,
  nearSpring: 1.6, nearRise: 0.53,   // 倒角會讓門洞內縮 6 cm，扁度多給一點拱頂才會出框   // 近拱門是扁弧（拱高／半寬≈0.32）：a2 的近拱只在畫面左上、右上角露出弧線
  nearYaw: 11.9,          // 近拱門大致正對鏡頭（第 4 輪用對位點搜尋解出）
  pathW: 2.2,
};
function nearPt(x, y) {   // 近拱門正面（靠鏡頭那面）上的點，跟著 nearYaw 轉
  const a = LAYOUT.nearYaw * Math.PI / 180, z = LAYOUT.nearDepth / 2;
  return [LAYOUT.nearX + x * Math.cos(a) + z * Math.sin(a), y, LAYOUT.nearZ - x * Math.sin(a) + z * Math.cos(a)];
}
function nearArc(side) {   // 近拱門內弧上、對應 a2 出框點的位置
  const ri = LAYOUT.archWi / 2, u = side < 0 ? -0.47 : 0.7;   // a2 畫得不對稱：左弧在 0.47 個半寬處出框、右弧在 0.7 處
  return nearPt(u * ri, LAYOUT.nearSpring + LAYOUT.nearRise * ri * Math.sqrt(1 - u * u));
}
// a2 上量到的對位點（1280×720 像素）—— landmarks() 回報渲染結果跟它們差多少
const MARKS = [
  ['遠拱門開口左腳', () => [-LAYOUT.archWi / 2, 0, LAYOUT.farZ], [705, 520]],
  ['遠拱門開口右腳', () => [LAYOUT.archWi / 2, 0, LAYOUT.farZ], [885, 520]],
  ['遠拱門內拱頂', () => [0, LAYOUT.archSpring + LAYOUT.archWi / 2, LAYOUT.farZ], [795, 335]],
  ['遠拱門外拱頂', () => [0, LAYOUT.archSpring + LAYOUT.archWi / 2 + LAYOUT.archPier, LAYOUT.farZ], [795, 262]],
  ['遠拱門右殘牆端', () => [LAYOUT.archWi / 2 + LAYOUT.archPier + LAYOUT.farWing, 1.95, LAYOUT.farZ], [1020, 390]],
  ['近拱門內側左', () => nearPt(-LAYOUT.archWi / 2, 1.0), [165, null]],
  ['近拱門內側右', () => nearPt(LAYOUT.archWi / 2, 1.0), [1175, null]],
  ['路的消失點', () => [0, 0, -400], [800, 475]],
  ['近拱門左起拱點', () => nearPt(-LAYOUT.archWi / 2, LAYOUT.nearSpring), [172, 138]],
  ['近拱門右起拱點', () => nearPt(LAYOUT.archWi / 2, LAYOUT.nearSpring), [1168, 128]],
  ['近拱門弧線左出框', () => nearArc(-1), [440, -35]],   // 目標比畫框高 35px：拱頂背面也要出框，才不會露一條拱底
  ['近拱門弧線右出框', () => nearArc(1), [1020, -35]],
];
for (const k of Object.keys(LAYOUT)) if (Q.has(k)) LAYOUT[k] = +Q.get(k);

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = !Q.has('noshadow');
renderer.shadowMap.type = THREE.PCFSoftShadowMap;


// 兩個場景：秋（主場景）與冬（只從遠拱門門洞看得到）
// 畫法：先畫冬天整張 → 清深度 → 畫秋天；秋天裡有一片「門洞」只寫深度不寫顏色，
// 門洞後面的秋天物件被深度擋掉，冬天的顏色就留在門洞裡。
const scene = new THREE.Scene();
const winter = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(LAYOUT.fov, 16 / 9, 0.05, 600);

// ── 光：午後暖光從左上；冬天是冷白天光 ──────────────────────────
// 秋：午後斜陽從左後方照進來，樹影橫過小徑（a2 路面上的光斑與樹影）；天光偏冷，陰影才有顏色
function addLights(sc, sky, groundC, sunC, sunI, hemiI, shadow) {
  const hemi = new THREE.HemisphereLight(sky, groundC, hemiI);
  const sun = new THREE.DirectionalLight(sunC, sunI);
  sun.position.set(-13, 10, -4);   // 左側斜陽：樹影橫過小徑
  if (shadow) {
    sun.castShadow = true;
    const c = sun.shadow.camera; c.left = -16; c.right = 16; c.top = 16; c.bottom = -16; c.near = 1; c.far = 60;
    sun.target.position.set(0, 0, -7); sc.add(sun.target);
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  }
  sc.add(hemi, sun);
  return sun;
}
const sunA = addLights(scene, '#cfdcef', '#a8875c', '#ffdca6', 2.6, 1.7, true);
addLights(winter, '#dfe9f7', '#8796ab', '#fff6ea', 1.5, 1.2, false);

// ── 天空 ────────────────────────────────────────────────
function gradientTexture(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([t, col]) => gr.addColorStop(t, col));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const SKY = [[0, '#9fc3dd'], [0.42, '#d9e4e6'], [0.5, '#f4ead6'], [1, '#f4ead6']];
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16),
  new THREE.MeshBasicMaterial({ map: gradientTexture(SKY), side: THREE.BackSide, fog: false }));
scene.add(skyDome);   // 秋天的天空是一顆球（才會被門洞的深度擋住）
winter.background = gradientTexture([[0, '#a9c0d6'], [0.5, '#d6e1ea'], [1, '#e4ebf1']]);
const FOG = () => new THREE.Fog('#efe2c6', 18, 90);
const WFOG = () => new THREE.Fog('#d8e2ec', 22, 95);
scene.fog = FOG(); winter.fog = WFOG();

// ── 分類（白模／區域識別色） ─────────────────────────────────
const CLASS = {
  ground: '#b9a77c', path: '#d8c39a', archNear: '#6d6a66', archFar: '#9b978f', rock: '#8d8a80',
  tree: '#c7792f', fence: '#7a5a3a', winter: '#e8eef4', pine: '#9fb3c4', sky: '#9fc3dd',
};
const tagged = [];   // [mesh, class]
const CASTS = new Set(['archNear', 'archFar', 'fence', 'rock']), RECV = new Set(['ground', 'path', 'archNear', 'archFar', 'fence', 'rock', 'tree']);
function tag(obj, cls) { obj.traverse(o => { if (o.isMesh || o.isInstancedMesh) { tagged.push([o, cls]); if (CASTS.has(cls)) o.castShadow = true; if (RECV.has(cls)) o.receiveShadow = true; } }); return obj; }

// ── 貼圖：Codex 生的水彩無縫貼圖（tex/），UV 用公尺，repeat＝1／每張代表幾公尺 ──────
const texLoader = new THREE.TextureLoader();
function tex(name, meters) {
  const t = texLoader.load(`tex/${name}.webp`, undefined, undefined, () => console.warn('缺貼圖', name));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / meters, 1 / meters); t.anisotropy = 4; return t;
}
const NOTEX = Q.has('notex');
const TX = NOTEX ? {} : { stone: tex('stone', 3.4), path: tex('path', 2.2), ground: tex('ground', 3.0), snow: tex('snow', 3.0), moss: tex('moss', 2.4) };
const stoneMat = new THREE.MeshLambertMaterial({ color: NOTEX ? '#b6b0a2' : '#ffffff', map: TX.stone || null, emissive: '#40382c' });   // 分層比對 L1：遠拱門比 a2 暗 10
const groundMat = dapple(new THREE.MeshLambertMaterial({ color: NOTEX ? '#c49a55' : '#ffffff', map: TX.ground || null }));
const pathMat = dapple(new THREE.MeshLambertMaterial({ color: NOTEX ? '#dcc095' : '#f2e6da', map: TX.path || null }));   // 貼圖偏橘，乘一點灰米色
const snowMat = new THREE.MeshLambertMaterial({ color: NOTEX ? '#f2f5f8' : '#e3eaf2', map: TX.snow || null });
const snowPathMat = new THREE.MeshLambertMaterial({ color: NOTEX ? '#e4ebf2' : '#c9d5e4', map: TX.snow || null });
const nearStoneMat = new THREE.MeshLambertMaterial({ color: NOTEX ? '#c9c3b6' : '#fff0dc', map: TX.stone || null, emissive: '#5a4a36' });   // 近拱門：a2 的近柱是亮的（逆光散射），不是黑框
const winterStoneMat = new THREE.MeshLambertMaterial({ color: NOTEX ? '#c8ccd2' : '#eef2f6', map: TX.stone || null, emissive: '#3c434c' });   // 第13輪：門洞裡第二拱門太暗
const mossMat = new THREE.MeshLambertMaterial({ map: TX.moss || null, transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
// 第 2 批：天空、遠林帶、草卡、落葉堆（整張貼，不重複）
function card(name, flip = false) {
  if (NOTEX) return null;
  const t = texLoader.load(`tex/${name}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (flip) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; }
  return t;
}
const TX2 = { sky: card('sky', true), forest: card('forest'), grass: card('grass'), litter: card('litter') };
if (TX2.forest) { TX2.forest.wrapS = THREE.RepeatWrapping; TX2.forest.repeat.x = -3; }   // 左右可接：一圈貼三次（負號＝從圓柱內側看不鏡像）
// 草卡：十字交叉兩片，頂端隨風擺（uv.y 越高擺越多，各叢相位用世界座標錯開）
const WIND = { time: { value: 0 } };
const grassMat = new THREE.MeshBasicMaterial({ map: TX2.grass, color: '#efe3cc', alphaTest: 0.42, side: THREE.DoubleSide });
grassMat.onBeforeCompile = (sh) => {
  sh.uniforms.wTime = WIND.time;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float wTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 0.9;
      float bend = uv.y * uv.y;
      transformed.x += (sin(wTime * 1.4 + ph) * .07 + sin(wTime * 3.1 + ph * 2.3) * .025 + .04) * bend;`);
};
const litterMat = new THREE.MeshLambertMaterial({ map: TX2.litter, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -1 });
// 樹影光斑：樹葉是透空貼片，真陰影會變一整塊黑；改在地面材質裡畫「葉隙光」——
// 世界座標上的柔邊雲斑，陰影偏藍紫（水彩的有色陰影），左側樹多所以影子多，隨時間緩緩飄
const DAPPLE = { time: { value: 0 } };
function dapple(mat, amount = 1) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.dTime = DAPPLE.time; sh.uniforms.dAmt = { value: amount };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform float dTime, dAmt;
      float dh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y); }
      float dfbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * dn(p); p = p * 2.1 + 5.3; a *= .5; } return s; }`)
      .replace('#include <opaque_fragment>', `
      vec2 q = vWP.xz * vec2(.42, .3) + vec2(dTime * .03, dTime * .012);
      float leaf = dfbm(q) + .25 * dfbm(q * 3.1 + 7.);
      float side = smoothstep(2.5, -4.5, vWP.x);                      // 左邊樹多 → 影子多
      float sh = smoothstep(.56, .74, leaf + side * .22) * dAmt;     // 1＝陰影
      outgoingLight = mix(outgoingLight, outgoingLight * vec3(.52, .53, .7), sh);
      outgoingLight *= 1. + (1. - sh) * .06;                          // 光斑略亮
      #include <opaque_fragment>`);
  };
  return mat;
}
function meterUV(geo) {   // 平面幾何：UV＝本地座標（公尺）
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
  uv.needsUpdate = true; return geo;
}

// ── 拱門：方柱＋半圓拱，擠出成厚石牆；wing＝兩側殘牆 ─────────────
function archShape(L, spring, wing = 0, rise = 1) {   // rise：拱高／半寬（1＝半圓，小於 1＝扁弧）
  const ri = L.archWi / 2, ro = ri + L.archPier, s = spring;
  const sh = new THREE.Shape();
  sh.moveTo(-ro - wing, 0); sh.lineTo(-ri, 0); sh.lineTo(-ri, s);
  sh.absellipse(0, s, ri, ri * rise, Math.PI, 0, true);
  sh.lineTo(ri, 0); sh.lineTo(ro + wing, 0);
  if (wing) { sh.lineTo(ro + wing, 1.95); sh.lineTo(ro, 2.25); }
  sh.lineTo(ro, s);
  sh.absellipse(0, s, ro, ri * rise + L.archPier, 0, Math.PI, false);
  if (wing) { sh.lineTo(-ro, 2.1); sh.lineTo(-ro - wing, 1.7); }
  sh.lineTo(-ro - wing, 0);
  return sh;
}
function archGeometry(L, spring, wing = 0, depth = L.archDepth, rise = 1) {
  const g = new THREE.ExtrudeGeometry(archShape(L, spring, wing, rise), { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
}
// ── 遠拱門（石塊砌）：輪廓＝a2 黑框（用戶 2026-12-07 標）
//   拱圈 13 塊楔石；柱與拱肩頂在柱外緣 3.0 m、拱頂 3.8 m；左坍牆 3 m 長從 3.1 斜到 1.4；右矮牆 2.9 m 長、頂 1.95、末端塌到 1.2
function ruinTop(L, x) {
  const ri = L.archWi / 2, po = ri + 0.7, crown = L.archSpring + ri + 1.05;
  if (Math.abs(x) <= po) return 3.0 + (crown - 3.0) * (1 - (x / po) ** 2);
  if (x < 0) { const t = Math.min(1, (-x - po) / 3.0); return 3.1 - 1.7 * t ** 0.8; }
  const t = x - po; return t > 2.55 ? 1.2 : 1.95;
}
function ruinShape(L, inset = 0) {   // 牆芯（灰縫色）＋苔蘚貼片用的外形：沿 ruinTop 走一圈、挖門洞
  const ri = L.archWi / 2, s = L.archSpring, x0 = -(ri + 0.7 + 3.0), x1 = ri + 0.7 + 2.9, sh = new THREE.Shape();
  sh.moveTo(x0 + inset, 0);
  for (let i = 0; i <= 60; i++) { const x = x0 + inset + (x1 - x0 - 2 * inset) * i / 60; sh.lineTo(x, ruinTop(L, x) - inset); }
  sh.lineTo(x1 - inset, 0); sh.lineTo(ri, 0); sh.lineTo(ri, s); sh.absarc(0, s, ri, 0, Math.PI, false); sh.lineTo(-ri, 0); sh.lineTo(x0 + inset, 0);
  return sh;
}
const mortarMat = new THREE.MeshLambertMaterial({ color: '#9d907d', emissive: '#2c261e' });
const blockTex = TX.stone ? TX.stone.clone() : null; if (blockTex) { blockTex.repeat.set(0.45, 0.45); blockTex.needsUpdate = true; }
const blockMat = new THREE.MeshLambertMaterial({ color: '#fffaf2', map: blockTex, emissive: '#5c5446' });   // a2：淺灰米石塊
function ruinArch(L) {
  const g = new THREE.Group(), ri = L.archWi / 2, s = L.archSpring, ring = 0.55, dep = L.archDepth;
  let seed = 4242; const R = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  // 牆芯：比石塊內縮，填住石縫
  const core = new THREE.Mesh(new THREE.ExtrudeGeometry(ruinShape(L, 0.06), { depth: dep - 0.16, bevelEnabled: false, curveSegments: 24 }), mortarMat);
  core.position.z = -(dep - 0.16) / 2; g.add(core);
  const mats = [], cols = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const tint = () => { const k = R(); c.set(k < 0.12 ? '#c7cba6' : k < 0.2 ? '#e9d2b8' : '#ffffff').lerp(new THREE.Color('#d6ccbd'), R() * 0.6); return c.clone(); };
  const put = (x, y, w, h, d, rz, dz = 0) => {
    e.set((R() - 0.5) * 0.04, (R() - 0.5) * 0.05, rz + (R() - 0.5) * 0.05); q.setFromEuler(e);
    mats.push(m.clone().compose(new THREE.Vector3(x, y, dz + (R() - 0.5) * 0.06), q, new THREE.Vector3(w, h, d))); cols.push(tint());
  };
  // 拱圈楔石：比牆面凸出一點、略亮
  const n = 13, rc = ri + ring / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n;
    put(Math.cos(a) * rc, s + Math.sin(a) * rc, rc * Math.PI / n * 0.9, ring * (0.92 + R() * 0.12), dep + 0.08, a - Math.PI / 2, 0);
  }
  // 柱、拱肩、兩側殘牆：一列一列砌，錯縫；最上排缺塊＝坍塌感
  const x0 = -(ri + 0.7 + 3.0), x1 = ri + 0.7 + 2.9;
  const inRing = (x, y) => y > s && Math.hypot(x, y - s) < ri + ring + 0.03;
  const inOpen = (x, y) => Math.abs(x) < ri + 0.02 && y <= s;
  for (let y = 0, row = 0; y < 3.9; row++) {
    const h = 0.3 + R() * 0.16; let x = x0 - R() * 0.4;
    while (x < x1) {
      const w = 0.42 + R() * 0.42, cx = x + w / 2, cy = y + h / 2, top = ruinTop(L, cx);
      x += w;
      if (cy > top) continue;
      const corners = [[cx - w / 2, y], [cx + w / 2, y], [cx - w / 2, y + h], [cx + w / 2, y + h]];
      if (corners.some(([px, py]) => inRing(px, py) || inOpen(px, py))) continue;
      if (y + h > top - 0.05 && R() < 0.3) continue;   // 頂排缺塊
      const hh = Math.min(h, top - y + 0.08);
      put(Math.max(x0 + w / 2, Math.min(x1 - w / 2, cx)), y + hh / 2, w * 0.96, hh * 0.95, dep * (0.94 + R() * 0.1), 0);
    }
    y += h;
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const im = new THREE.InstancedMesh(box, blockMat, mats.length);
  mats.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cols[i]); });
  g.add(im);
  // 紅黃藤葉：拱頂、拱圈左上、右側垂下、左牆一點
  if (TX2.litter) {
    const leafMat = litterMat.clone(); leafMat.side = THREE.DoubleSide; leafMat.color = new THREE.Color('#fff1e0');
    // 藤：沿拱頂與右肩往下垂的細長葉串（不是一團一團），左坍牆零星幾條
    const drape = (x, yTop, len, sz) => {
      for (let k = 0; k < len; k++) {
        const lm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), leafMat);
        lm.position.set(x + (R() - 0.5) * 0.18, yTop - k * sz * 0.55, dep / 2 + 0.1 + R() * 0.04);
        lm.rotation.z = R() * 6; const sc = sz * (1 - k / (len + 2)) * (0.75 + R() * 0.4); lm.scale.set(sc * 0.8, sc, 1); g.add(lm);
      }
    };
    for (let x = -1.2; x <= 1.4; x += 0.32 + R() * 0.2) drape(x, ruinTop(L, x) - 0.05, 1 + Math.floor(R() * 2), 0.42);   // 拱頂一排
    for (const x of [1.55, 1.85, 2.05]) drape(x, ruinTop(L, x) - 0.1, 4 + Math.floor(R() * 3), 0.4);                     // 右肩垂下（a2 紅藤）
    for (const x of [-1.7, -2.4, -3.6]) drape(x, ruinTop(L, x) - 0.05, 2 + Math.floor(R() * 2), 0.36);
    for (const x of [2.8, 3.7]) drape(x, ruinTop(L, x) - 0.05, 2, 0.34);
  }
  return g;
}
function openingGeometry(L, spring) {   // 門洞形狀（給傳送門遮罩用）
  const ri = L.archWi / 2 - 0.02, sh = new THREE.Shape();
  sh.moveTo(-ri, -0.05); sh.lineTo(ri, -0.05); sh.lineTo(ri, spring); sh.absarc(0, spring, ri, 0, Math.PI, false); sh.lineTo(-ri, -0.05);
  return new THREE.ShapeGeometry(sh, 24);
}

// ── 00GameDevs 物件（MIT，授權文字在 vendor/00gd 各檔檔頭） ───────
const MODS = {};
async function loadMods() {
  for (const id of ['watercolor-tree-v4', 'watercolor-tree', 'watercolor-bush', 'round-tree', 'pine-tree', 'grass-clump', 'flower-clump', 'wooden-fence'])
    MODS[id] = await import(`./vendor/00gd/${id}.js`);
}
const BIRCH = { barkColor: '#e2d9c8', barkWhiteColor: '#efe7d8' };   // 白樺：兩個樹皮色都用淺色（預設樹皮是深灰綠）
const AUTUMN = { leafLightColor: '#f8cf55', leafMidColor: '#eb9a34', leafShadowColor: '#b0582c', glowColor: '#ffe08a', mossColor: '#c9a23a', barkColor: '#6f6252', barkWhiteColor: '#8c7c68' };
const AUTUMN_RED = { leafLightColor: '#f5a552', leafMidColor: '#dc5f30', leafShadowColor: '#94352a', glowColor: '#ffc27a', mossColor: '#b8733a', barkColor: '#64584a', barkWhiteColor: '#85735f' };
const live = [];   // 有 update() 的物件（風吹）
const world = new THREE.Group(); scene.add(world);
const wworld = new THREE.Group(); winter.add(wworld);
let target = world;
function obj(id, opts, x, z, s = 1, ry = 0, cls = 'tree', y = 0) {
  if (!MODS[id]) return null;
  const o = MODS[id].createGameObject(opts || {});
  o.group.position.set(x, y, z); o.group.scale.setScalar(s); o.group.rotation.y = ry;
  target.add(tag(o.group, cls)); if (o.update) live.push(o);
  return o;
}
// 橫木柵欄（a2 是兩根橫木＋粗木樁，不是 00gd 的直板柵欄）：同一場景的樁和橫木各用一個 InstancedMesh
const fenceParts = new Map();   // group → { posts: [], rails: [] }
const woodMat = new THREE.MeshLambertMaterial({ color: '#b08e6c', emissive: '#2a2016' });   // a2：風化褐木，不是灰板
const winterWoodMat = new THREE.MeshLambertMaterial({ color: '#dcd4ca', emissive: '#2e3036' });
function fenceLine(a, b, opts, cls) {
  const parts = fenceParts.get(target) || { posts: [], rails: [], cls, mat: target === wworld ? winterWoodMat : woodMat };
  fenceParts.set(target, parts);
  const H = opts.h || 1.15, RY = opts.rails || [0.5, 0.92], PW = opts.post || 0.15, RT = opts.rail || 0.1, SP = opts.span || 2.3;
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / SP));
  const ang = -Math.atan2(dz, dx), R = (k) => (Math.sin(k * 91.7 + a[0] * 13.1 + a[1] * 7.3) * 43758.5) % 1;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i <= n; i++) {   // 木樁：略歪、高低不一
    const t = i / n, h = H + R(i) * 0.12;
    e.set(R(i + 7) * 0.05, ang, R(i + 3) * 0.06); q.setFromEuler(e);
    parts.posts.push(m.clone().compose(new THREE.Vector3(a[0] + dx * t, h / 2, a[1] + dz * t), q, new THREE.Vector3(PW * (0.9 + Math.abs(R(i + 5)) * 0.3), h, PW)));
  }
  const seg = len / n;
  for (let i = 0; i < n; i++) for (const y of RY) {   // 兩根橫木：微微下垂、各自歪一點
    const t = (i + 0.5) / n;
    e.set(0, ang, R(i * 2 + y) * 0.04); q.setFromEuler(e);
    parts.rails.push(m.clone().compose(new THREE.Vector3(a[0] + dx * t, y + R(i + y) * 0.04, a[1] + dz * t), q, new THREE.Vector3(seg + 0.25, RT, RT * 0.8)));
  }
}
function flushFences() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [grp, p] of fenceParts) for (const list of [p.posts, p.rails]) {
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(box, p.mat, list.length);
    list.forEach((mm, i) => im.setMatrixAt(i, mm)); grp.add(tag(im, p.cls));
  }
  fenceParts.clear();
}
function strip(z0, z1, w, mat, cls, grp) {   // 一段路面
  const m = new THREE.Mesh(meterUV(new THREE.PlaneGeometry(w, z0 - z1)), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(LAYOUT.farX, 0.008, (z0 + z1) / 2); grp.add(tag(m, cls));
}
function pathX() { return LAYOUT.farX; }   // 小徑中線：直的（路往右上是鏡頭左轉造成的）
const UNIT = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
function grassCard(x, z, h, r) {   // 十字草卡：一片大致朝鏡頭、一片斜 70°
  for (const a of [(r - 0.5) * 0.5, (r - 0.5) * 0.5 + 1.2]) {
    const m = new THREE.Mesh(UNIT, grassMat);
    m.position.set(x, -0.04, z); m.rotation.y = a; m.scale.set(h * (0.9 + r * 0.3), h, 1);
    if (r > 0.5) m.scale.x *= -1;   // 一半左右翻，風向還是往右（翻了的那片擺動也翻，看不出來）
    target.add(tag(m, 'tree'));
  }
}
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let litterN = 0;
function litter(x, z, s, ry) {
  const m = new THREE.Mesh(FLAT, litterMat);
  m.position.set(x, 0.012 + (litterN++ % 40) * 0.0006, z);   // 疊在一起的葉堆各差一點高度，不打架 m.rotation.y = ry; m.scale.set(s, 1, s * (0.7 + (ry % 1) * 0.3));
  target.add(tag(m, 'path'));
}
// 天空與遠林：從鏡頭看出去的一段圓柱內壁（天空 r=300、遠林 r=55 帶霧）
function backdrop(r, y0, h, arc, mat) {
  const yaw = LAYOUT.yaw * Math.PI / 180, A = arc * Math.PI / 180;
  const g = new THREE.CylinderGeometry(r, r, h, 48, 1, true, Math.PI + yaw - A / 2, A);
  const m = new THREE.Mesh(g, mat); m.position.set(LAYOUT.camX, y0 + h / 2, 0); return m;
}
const skyMat = new THREE.MeshBasicMaterial({ map: TX2.sky, side: THREE.BackSide, fog: false });
const forestMat = new THREE.MeshBasicMaterial({ map: TX2.forest, color: '#f6efe4', side: THREE.BackSide, transparent: true, alphaTest: 0.05, depthWrite: false, fog: false });   // 圖本身就有霧，不再疊霧

function build() {
  for (const o of live) o.dispose?.();
  world.clear(); wworld.clear(); tagged.length = 0; live.length = 0;
  tag(skyDome, 'sky');
  const L = LAYOUT, R0 = (s) => () => ((s = s * 16807 % 2147483647) / 2147483647);
  const ro = L.archWi / 2 + L.archPier;

  // ━━ 秋 ━━
  target = world;
  const g1 = new THREE.Mesh(meterUV(new THREE.PlaneGeometry(400, 400)), groundMat);
  g1.rotation.x = -Math.PI / 2; g1.position.set(0, -0.01, -150); world.add(tag(g1, 'ground'));
  strip(4, L.farZ - 0.6, L.pathW, pathMat, 'path', world);
  // 拱門
  const nearArch = new THREE.Mesh(archGeometry(L, L.nearSpring, 0, L.nearDepth, L.nearRise), nearStoneMat);
  nearArch.position.set(pathX() + L.nearX, 0, L.nearZ); nearArch.rotation.y = L.nearYaw * Math.PI / 180; world.add(tag(nearArch, 'archNear'));
  const farArch = ruinArch(L); farArch.position.set(L.farX, 0, L.farZ); world.add(tag(farArch, 'archFar'));
  // 爬藤苔蘚：貼在兩座拱門正面的一層（moss 貼圖有透明）
  if (TX.moss) {
    const m1 = new THREE.Mesh(new THREE.ShapeGeometry(ruinShape(L), 24), mossMat);
    m1.position.set(L.farX, 0, L.farZ + L.archDepth / 2 + 0.07); world.add(tag(m1, 'archFar'));
    const m2 = new THREE.Mesh(new THREE.ShapeGeometry(archShape(L, L.nearSpring, 0, L.nearRise), 24), mossMat);
    m2.position.copy(nearArch.position); m2.rotation.copy(nearArch.rotation); m2.translateZ(L.nearDepth / 2 + 0.07); world.add(tag(m2, 'archNear'));
    // 分層比對 L4：a2 的近拱門爬滿紅黃落葉藤、整體偏暖亮 → 柱面與拱頂貼幾團葉叢
    if (TX2.litter) {
      const leafMat = litterMat.clone(); leafMat.side = THREE.DoubleSide; leafMat.color = new THREE.Color('#fff4e6');
      const xo = L.archWi / 2 + L.archPier / 2, RL = R0(5);
      const spots = [[-xo - 0.2, 0.5, 1.1], [-xo + 0.1, 1.3, 0.9], [-xo - 0.1, 2.1, 1.0], [-xo + 0.3, 2.7, 0.8],
                     [xo + 0.15, 0.7, 0.9], [xo - 0.1, 1.8, 1.0], [xo + 0.2, 2.6, 0.8], [-0.9, 3.15, 0.9], [0.6, 3.2, 0.8]];
      for (const [x, y, s] of spots) {
        const lm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), leafMat);
        lm.position.copy(nearArch.position); lm.rotation.copy(nearArch.rotation);
        lm.translateX(x); lm.translateY(y); lm.translateZ(L.nearDepth / 2 + 0.09 + RL() * 0.02);
        lm.rotateZ(RL() * 6); lm.scale.setScalar(s * (0.8 + RL() * 0.4)); world.add(tag(lm, 'archNear'));
      }
    }
  }
  // 門洞：只寫深度、最先畫（在拱門背面那一面）
  const hole = new THREE.Mesh(openingGeometry(L, L.archSpring), new THREE.MeshBasicMaterial({ colorWrite: false }));
  hole.position.set(L.farX, 0, L.farZ - L.archDepth / 2 - 0.07); hole.renderOrder = -10; world.add(hole);
  if (TX2.sky) world.add(tag(backdrop(300, -30, 260, 120, skyMat), 'sky'));
  if (TX2.forest) { const f = backdrop(55, -2, 24, 150, forestMat); f.renderOrder = -1; world.add(tag(f, 'pine')); }
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), stoneMat);
  rock.scale.set(1.5, 0.8, 1.1); rock.position.set(-2.45, 0.28, -4.4);   // a2：石頭靠在左柵欄近端樁腳 world.add(tag(rock, 'rock'));

  if (!MODS['wooden-fence']) return;
  // 柵欄：兩側從近處寬開、往遠拱門收攏成漏斗（a2）
  const FENCE = { primary: '#cdb898', secondary: '#a99377', accent: '#7d8a86' };   // a2：風化灰米色木頭
  // a2 紅線（用戶 2026-12-07 標）：左柵欄從近處左邊斜進遠拱門左柱、右柵欄從右柱斜出到畫面右緣；粗樁、兩根粗橫木
  const BIGF = { ...FENCE, h: 1.45, rails: [0.5, 1.2], post: 0.17, rail: 0.12, span: 1.35 };
  fenceLine([-2.75, -3.1], [-1.65, -10.95], BIGF, 'fence');
  fenceLine([1.65, -10.95], [4.4, -5.6], BIGF, 'fence');

  // 秋林：照 a2 擺 —— 左半邊大片紅黃樹冠（壓到畫面上緣）＋白樺，右邊只有中遠景
  let R = R0(7);
  obj('watercolor-tree', { ...AUTUMN, ...BIRCH }, -4.3, -6.8, 1.15, 0.4);            // 白樺：a2 x≈290–380 的白幹
  obj('watercolor-tree', { ...AUTUMN, ...BIRCH }, -3.7, -10.2, 0.9, 2.4);             // 第二棵白樺（較細、較遠）
  obj('watercolor-tree-v4', AUTUMN_RED, -6.2, -3.6, 1.25, 1.2);     // 左最近：紅葉壓到左上角
  obj('watercolor-tree-v4', AUTUMN, -5.6, -11.0, 1.2, 2.1);
  obj('round-tree', {}, -4.2, -14.5, 1.8, 0.7);
  obj('watercolor-tree', AUTUMN_RED, -8.5, -15, 1.2, 2.6);
  obj('round-tree', { primary: '#e8a636' }, 9.5, -14, 1.3, 0.3);     // 右邊只留一棵小的、靠畫面邊（a2 右側是遠林帶）
  // 分層比對 L0：右邊原本兩棵大樹＋一整片 3D 遠林擋住 a2 那條遠林帶 → 拿掉，交給 forest 背景（亂數照樣耗掉，左邊的樹位置不變）
  for (let i = 0; i < 12 * 4 + 10 * 5; i++) R();
  for (let i = 0; i < 10; i++) obj('round-tree', { primary: R() < 0.5 ? '#e39a35' : '#d06a2c' }, -8 - R() * 10, -9 - R() * 18, 1.6 + R() * 0.6, R() * 6);
  // 路邊：枯黃草（柵欄與路之間）＋近景高草（畫面左下、右下）
  if (TX2.grass) {
    for (let z = -3; z > L.farZ + 1; z -= 0.8) {
      const k = (z + 3) / (L.farZ + 4);   // 0 近 → 1 遠：兩側空地跟著柵欄收窄
      grassCard(-L.pathW / 2 - 0.1 - (1 - k) * 2.2 * R(), z, 0.6 + R() * 0.4, R());
      grassCard(L.pathW / 2 + 0.1 + (1 - k) * 1.4 * R(), z, 0.6 + R() * 0.4, R());
    }
    grassCard(-1.75, -1.25, 2.2, 0.2); grassCard(-2.3, -1.6, 1.8, 0.7);   // 左下近景高草（a2 那叢）
    grassCard(2.0, -1.45, 1.7, 0.5);
  } else {
    const GRASS = { primary: '#c9a65a', secondary: '#8f7a3e', accent: '#e6cf8a' };
    for (let z = -3; z > L.farZ + 1; z -= 1.0) {
      obj('grass-clump', GRASS, -L.pathW / 2 - 0.4, z, 0.6, R() * 6); obj('grass-clump', GRASS, L.pathW / 2 + 0.4, z, 0.6, R() * 6);
    }
  }
  // 落葉：第13輪 critic 連兩輪「路像地毯」→ 換做法：整條路鋪滿重疊葉堆（路緣最厚、越出路緣吃掉直邊，中間稀一點露土）＋扁石
  if (TX2.litter) {
    for (let z = 0.5; z > L.farZ + 0.4; z -= 0.22 + R() * 0.2) {
      const near = Math.max(0, Math.min(1, (z + 6) / 6));   // 近處葉子大
      for (const s of [-1, 1]) litter(L.farX + s * (L.pathW / 2 - 0.15 + R() * 0.45), z, (0.6 + R() * 0.6) * (0.7 + near * 0.6), R() * 6);
      if (R() < 0.75) litter(L.farX + (R() - 0.5) * L.pathW * 0.85, z, (0.45 + R() * 0.55) * (0.7 + near * 0.6), R() * 6);
    }
    for (let i = 0; i < 10; i++) litter(-2.2 - R() * 3, -2 - R() * 8, 0.9 + R() * 0.8, R() * 6);
    for (let i = 0; i < 6; i++) litter(2.0 + R() * 1.5, -2 - R() * 6, 0.9 + R() * 0.7, R() * 6);
  }
  for (let i = 0; i < 7; i++) {   // 路面扁石：半埋、大小不一
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), stoneMat);
    const sc = 0.12 + R() * 0.2;
    st.scale.set(sc * 1.5, sc * 0.35, sc); st.rotation.y = R() * 6;
    st.position.set(L.farX + (R() - 0.5) * L.pathW * 0.9, 0.0, -0.8 - R() * 8); world.add(tag(st, 'rock'));
  }


  // ━━ 冬（只在門洞裡） ━━
  target = wworld; R = R0(11);
  const g2 = new THREE.Mesh(meterUV(new THREE.PlaneGeometry(200, 200)), snowMat);
  g2.rotation.x = -Math.PI / 2; g2.position.set(0, -0.01, L.farZ - 100); wworld.add(tag(g2, 'winter'));
  strip(L.farZ, L.farZ - 80, L.pathW * 0.9, snowPathMat, 'winter', wworld);
  const WF = { primary: '#cbbfb2', secondary: '#ad9f92' };
  fenceLine([-1.6, L.farZ - 1], [-1.6, L.farZ - 13], WF, 'winter');
  fenceLine([1.6, L.farZ - 1], [1.6, L.farZ - 13], WF, 'winter');
  const third = new THREE.Mesh(archGeometry(L, L.archSpring), winterStoneMat);
  third.position.set(L.farX, 0, L.farZ - 14); wworld.add(tag(third, 'winter'));   // 門裡的下一座門（a2 有）
  const SNOW = { primary: '#5b7f8f', secondary: '#6f655b', accent: '#ffffff' };   // 藍綠針葉＋白雪（太白會被霧吃掉）
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    obj('pine-tree', SNOW, L.farX + side * (2.3 + R() * 5), L.farZ - 2 - R() * 26, 1.6 + R() * 0.9, R() * 6, 'pine');
  }
  flushFences();
}

// ── 鏡頭 ──────────────────────────────────────────────────
function placeCamera() {
  const L = LAYOUT, d = Math.PI / 180;
  cam.fov = L.fov; cam.position.set(L.camX, L.camH, 0);
  cam.rotation.order = 'YXZ'; cam.rotation.set(L.pitch * d, L.yaw * d, 0);
  cam.updateProjectionMatrix();
}

// ── 白模／區域識別（taste-shoot --diag 用 debugView） ───────────
const saved = new Map();
let debugMode = null;
function debugView(mode) {
  debugMode = mode === 'id' || mode === 'white' ? mode : null;
  for (const [m, cls] of tagged) {
    if (!saved.has(m)) saved.set(m, m.material);
    if (mode === 'id') m.material = new THREE.MeshBasicMaterial({ color: CLASS[cls], side: m === skyDome ? THREE.BackSide : THREE.DoubleSide, fog: false });
    else if (mode === 'white') m.material = cls === 'sky' ? saved.get(m) : new THREE.MeshLambertMaterial({ color: CLASS[cls], side: THREE.DoubleSide });
    else m.material = saved.get(m);
  }
  scene.fog = mode === 'id' ? null : FOG();
  winter.fog = mode === 'id' ? null : WFOG();
  winter.background = mode === 'id' ? new THREE.Color(CLASS.winter) : winter.background;
}

// ── 疊概念圖 ───────────────────────────────────────────────
const ov = document.getElementById('ov');
function overlay(a) { ov.src = '_concept-a2.png'; ov.style.opacity = a; ov.style.display = a > 0 ? 'block' : 'none'; }

// ── 尺寸、迴圈、暫停 ─────────────────────────────────────────
renderer.autoClear = false;
const RAW = Q.has('raw');   // ?raw=1 不套水彩後製
const wc = createWatercolor(renderer, { exposure: +(Q.get('exp') || 1.18) });   // 分層比對：五層都比 a2 暗 7–15 亮度
function resize() {
  renderer.setPixelRatio(RES); renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  wc.setSize(Math.round(innerWidth * RES), Math.round(innerHeight * RES));
}
addEventListener('resize', resize);
let paused = false, last = performance.now();
window.wpPause = on => { paused = !!on; };
function draw(t = 0) {
  renderer.setRenderTarget(RAW || debugMode ? null : wc.target);
  renderer.clear();
  renderer.render(winter, cam);
  renderer.clearDepth();
  renderer.render(scene, cam);
  if (!RAW && !debugMode) wc.render(t);
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (paused || document.hidden) return;
  for (const o of live) o.update(dt);
  DAPPLE.time.value = WIND.time.value = t / 1000;
  draw(t / 1000);
}

const STATES = ['clear', 'overcast', 'storm', 'clearing', 'waiting'];
window.theme = {
  cam, scene, winter, renderer, wc, LAYOUT, STATES, PARAMS: LAYOUT, CONFIG: { clockHours: 15, polling: false },
  rebuild() { build(); placeCamera(); if (Q.get('white')) debugView('white'); },
  placeCamera, debugView, overlay,
  landmarks() {   // 對位誤差：每個點渲染位置 vs a2 量到的位置（換算成 1280×720 像素）
    cam.updateMatrixWorld();
    const rows = MARKS.map(([name, p, [ax, ay]]) => {
      const v = new THREE.Vector3(...p()).project(cam), x = (v.x + 1) / 2 * 1280, y = (1 - v.y) / 2 * 720;
      return { name, x: Math.round(x), y: Math.round(y), dx: Math.round(x - ax), dy: ay == null ? 0 : Math.round(y - ay) };
    });
    const rms = Math.sqrt(rows.reduce((s, r) => s + r.dx * r.dx + r.dy * r.dy, 0) / rows.length);
    return { rms: +rms.toFixed(1), rows };
  },
  requestState() {}, applyState() {},
};

await loadMods().catch(e => console.error('00gd 物件載入失敗', e));
build(); placeCamera(); resize();
if (Q.get('white')) debugView('white');
if (Q.get('id')) debugView('id');
if (Q.get('overlay')) overlay(+Q.get('overlay'));
requestAnimationFrame(frame);
