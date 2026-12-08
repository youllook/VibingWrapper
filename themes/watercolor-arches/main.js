// 水彩拱門小徑 —— 穿門換季、無限走（2026-12-07 用戶定）
// 一段路＝一個季節，段尾一座石拱門；門洞裡是下一季，再下一座門裡是再下一季。
// 鏡頭沿小徑慢慢往前走，穿過拱門就換季：秋 → 冬 → 春 → 夏 → 秋 …
// 網址參數：?walk=0 停在 a2 構圖（招牌畫面）、?season=0..3 門洞裡那一季（0 秋 1 冬 2 春 3 夏）、
//           ?speed=0.24 公尺／秒、?t=秒 跳到第幾秒、?overlay=0.5 疊概念圖、?raw=1 不套水彩、?res=1 全解析度
// 舊版（單一秋天＋門洞冬天、a2 對位用）保留在 main-static.js
import * as THREE from 'three';
import { createWatercolor } from './watercolor.js';

const Q = new URLSearchParams(location.search);
const RES = +(Q.get('res') || 0.5);

// ── 擺景參數（公尺／度）：a2 對位解出來的構圖 ─────────────────────
const LAYOUT = {
  camH: 0.67, camX: 0.38, yaw: 13.4, pitch: 8.5, fov: 50,
  nearZ: -2.025,           // a2 構圖：鏡頭前 2.025 m 是正要穿過的拱門
  farZ: -11.6,             // 下一座拱門 → 一段路長 D = 9.575 m
  archWi: 2.7, archSpring: 1.42, archPier: 1.05, archDepth: 0.9,
  pathW: 2.2,
};
for (const k of Object.keys(LAYOUT)) if (Q.has(k)) LAYOUT[k] = +Q.get(k);
const D = LAYOUT.nearZ - LAYOUT.farZ;            // 段長
const HOLE = LAYOUT.archDepth / 2 + 0.07;         // 門洞遮罩在拱門背面
const WALK = Q.get('walk') !== '0';
const SPEED = +(Q.get('speed') || 0.24);          // 約 40 秒穿一座門

// a2 上量到的對位點（1280×720）—— 只在 walk=0 的招牌構圖有意義
const MARKS = [
  ['遠拱門開口左腳', () => [-LAYOUT.archWi / 2, 0, LAYOUT.farZ], [705, 520]],
  ['遠拱門開口右腳', () => [LAYOUT.archWi / 2, 0, LAYOUT.farZ], [885, 520]],
  ['遠拱門內拱頂', () => [0, LAYOUT.archSpring + LAYOUT.archWi / 2, LAYOUT.farZ], [795, 335]],
  ['路的消失點', () => [0, 0, -400], [800, 475]],
];

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = !Q.has('noshadow');
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(LAYOUT.fov, 16 / 9, 0.05, 600);

// ── 季節設定 ────────────────────────────────────────────────
// 每季一張表：天光、霧、地面／小徑、草、落物、樹、拱門藤、飄落粒子
const SEASONS = [
  { name: '秋', key: 'autumn',
    sun: ['#ffdca6', 2.6], hemi: ['#cfdcef', '#a8875c', 1.7], fog: ['#efe2c6', 18, 90],
    sky: '#ffffff', forest: '#f6efe4', ground: ['ground', '#ffffff'], path: '#fbf3ea', dapple: 1.35, wash: ['#c08a4e', 0.45], shade: [0.55, 0.5, 0.7],
    grass: ['grass', '#efe3cc'], litter: ['litter', 1], vine: 'litter', block: '#fffaf2', wood: '#b08e6c',
    fall: { colors: ['#e8742c', '#f2b13a', '#c8402a', '#f6d36a'], n: 70, size: 0.16, speed: 0.55, sway: 0.9 },
  },
  { name: '冬', key: 'winter',
    sun: ['#fff6ea', 2.3], hemi: ['#dfe9f7', '#8796ab', 1.25], fog: ['#d8e2ec', 22, 95],
    sky: '#dbe4ee', forest: '#ffffff', ground: ['snow', '#fbfcfe'], path: '#eef2f7', dapple: 0.95, wash: ['#c4cdea', 0.6], shade: [0.7, 0.76, 0.98],
    grass: ['grass_winter', '#f4f1ec'], litter: null, vine: null, block: '#eef2f6', wood: '#cfc6bb',
    fall: { colors: ['#ffffff', '#f4f8ff', '#e8eef8'], n: 160, size: 0.07, speed: 0.6, sway: 0.5 },
  },
  { name: '春', key: 'spring',
    sun: ['#fff0dc', 2.3], hemi: ['#d6e6f4', '#8fa66a', 1.6], fog: ['#eef0e0', 18, 95],
    sky: '#f6f8ff', forest: '#ffffff', ground: ['ground_spring', '#ffffff'], path: '#f3ead8', dapple: 1.2, wash: ['#e0d88c', 0.4], shade: [0.6, 0.6, 0.8],
    grass: ['grass_spring', '#f1f4e6'], litter: ['petals', 1.6], vine: null, block: '#fbf8f2', wood: '#ad9175',
    fall: { colors: ['#fbd9e3', '#f6c1d1', '#ffffff', '#f2a9bf'], n: 90, size: 0.09, speed: 0.35, sway: 1.2 },
  },
  { name: '夏', key: 'summer',
    sun: ['#fff4dc', 2.8], hemi: ['#c9def2', '#6f8f4a', 1.6], fog: ['#e3eedb', 20, 95],
    sky: '#ffffff', forest: '#ffffff', ground: ['ground_summer', '#ffffff'], path: '#efe2cf', dapple: 1.6, wash: ['#b59a6a', 0.55], shade: [0.48, 0.56, 0.66],
    grass: ['grass_summer', '#c6cab4'], litter: null, vine: null, block: '#f8f6ef', wood: '#a6896a',
    fall: { colors: ['#ffffff', '#fffbe8'], n: 30, size: 0.06, speed: 0.08, sway: 1.6 },   // 飄浮的蒲公英絨毛
  },
];
const TREES = {
  autumn: {
    birch: { leafLightColor: '#f8cf55', leafMidColor: '#eb9a34', leafShadowColor: '#b0582c', glowColor: '#ffe08a', barkColor: '#d3c9b8', barkWhiteColor: '#ddd3c1' },
    a: { leafLightColor: '#f8cf55', leafMidColor: '#eb9a34', leafShadowColor: '#b0582c', glowColor: '#ffe08a', mossColor: '#c9a23a', barkColor: '#6f6252', barkWhiteColor: '#8c7c68' },
    b: { leafLightColor: '#f5a552', leafMidColor: '#dc5f30', leafShadowColor: '#94352a', glowColor: '#ffc27a', mossColor: '#b8733a', barkColor: '#64584a', barkWhiteColor: '#85735f' },
    round: ['#e39a35', '#d06a2c', '#e8a636'], bush: ['#c98a3c', '#b5652e', '#d8a04a'],
  },
  winter: {
    birch: { leafDensity: 0, leafLightColor: '#f4f6fa', leafMidColor: '#dde4ee', leafShadowColor: '#9aa8bb', glowColor: '#ffffff', barkColor: '#d3c9b8', barkWhiteColor: '#ddd3c1' },
    a: { leafDensity: 0, leafLightColor: '#f2f5fa', leafMidColor: '#d5dde8', leafShadowColor: '#8e9cb0', glowColor: '#ffffff', mossColor: '#b9c3cc', barkColor: '#5f5a58', barkWhiteColor: '#77706a' },
    b: { leafDensity: 0, leafLightColor: '#f2f5fa', leafMidColor: '#d5dde8', leafShadowColor: '#8e9cb0', glowColor: '#ffffff', mossColor: '#b9c3cc', barkColor: '#585250', barkWhiteColor: '#706864' },
    round: null, pines: true, bare: true, bush: ['#e6edf4', '#d8e1ea', '#c9d3de'],
  },
  spring: {
    birch: { glowIntensity: 0.08, leafLightColor: '#fff6f8', leafMidColor: '#f4dde4', leafShadowColor: '#c39aaa', glowColor: '#fffafc', barkColor: '#d3c9b8', barkWhiteColor: '#ddd3c1' },
    a: { leafLightColor: '#fde8ef', leafMidColor: '#f4bccd', leafShadowColor: '#c97f9b', glowColor: '#fff2f6', mossColor: '#9ccc65', barkColor: '#5e5048', barkWhiteColor: '#76665a' },   // 櫻花
    b: { glowIntensity: 0.08, leafLightColor: '#fff3f6', leafMidColor: '#f2d2dc', leafShadowColor: '#c08fa2', glowColor: '#fff4f8', mossColor: '#9ccc65', barkColor: '#5a4a44', barkWhiteColor: '#715f55' },   // 櫻花（左上最大那棵）
    round: ['#f2bccb', '#f7d2dc', '#a6d06a'], bush: ['#9fca68', '#b7d77c', '#f0c4d0'],
  },
  summer: {
    birch: { leafLightColor: '#b8de78', leafMidColor: '#62a84f', leafShadowColor: '#2d5e3e', glowColor: '#e8ffb0', barkColor: '#d3c9b8', barkWhiteColor: '#ddd3c1' },
    a: { leafLightColor: '#a8d66a', leafMidColor: '#4f9a4a', leafShadowColor: '#24533c', glowColor: '#e0ffa0', mossColor: '#6fae4a', barkColor: '#5a4c3e', barkWhiteColor: '#706050' },
    b: { leafLightColor: '#c2e27a', leafMidColor: '#6aae4c', leafShadowColor: '#2f6040', glowColor: '#eaffb0', mossColor: '#7fbf55', barkColor: '#5e5040', barkWhiteColor: '#746452' },
    round: ['#5f9a48', '#7ab356', '#4f8f45'], bush: ['#5c9446', '#6fa852', '#4a8040'],
  },
};

// ── 貼圖 ────────────────────────────────────────────────────
const texLoader = new THREE.TextureLoader();
const NOTEX = Q.has('notex');
const texCache = new Map();
// 載入失敗就換成 fallback（第 3 批四季素材還沒到之前用秋天版）
function loadTex(name, fallback) {
  const key = name;
  if (texCache.has(key)) return texCache.get(key);
  const t = texLoader.load(`tex/${name}.webp`, undefined, undefined, () => {
    if (fallback) texLoader.load(`tex/${fallback}.webp`, (f) => { t.image = f.image; t.needsUpdate = true; });
  });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t); return t;
}
function tiled(name, meters) {
  const t = loadTex(name).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); t.needsUpdate = true;
  return t;
}
const TX = NOTEX ? {} : { stone: tiled('stone', 3.4), path: tiled('path', 2.2), ground: tiled('ground', 3.0), snow: tiled('snow', 3.0), moss: tiled('moss', 2.4),
  moss_winter: tiled('moss_winter', 2.4), ground_spring: tiled('ground_spring', 3.0), ground_summer: tiled('ground_summer', 3.0), path_bare: tiled('path_bare', 2.2), moss_spring: tiled('moss_spring', 2.4), moss_summer: tiled('moss_summer', 2.4) };   // 拱門上的藤：春夏綠、冬枯
const block = TX.stone ? TX.stone.clone() : null; if (block) { block.repeat.set(0.45, 0.45); block.needsUpdate = true; }
const skyTex = NOTEX ? null : (() => { const t = loadTex('sky').clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.needsUpdate = true; return t; })();
function forestTex(key) {
  if (NOTEX) return null;
  const t = loadTex(key === 'autumn' ? 'forest' : `forest_${key}`, 'forest').clone();
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -3; t.needsUpdate = true; return t;
}

// ── 共用材質工具 ─────────────────────────────────────────────
const SHARED = { time: { value: 0 } };
// 樹影光斑：地面材質裡畫「葉隙光」，陰影偏藍紫，左邊樹多影子多，隨時間緩緩飄
function dapple(mat, amount = 1, edge = 0, wash = ['#ffffff', 0], shade = [0.52, 0.53, 0.7]) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.dTime = SHARED.time; sh.uniforms.dAmt = { value: amount }; sh.uniforms.dEdge = { value: edge }; sh.uniforms.dWash = { value: new THREE.Color(wash[0]) }; sh.uniforms.dWashA = { value: wash[1] }; sh.uniforms.dShade = { value: new THREE.Vector3(...shade) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform float dTime, dAmt, dEdge, dWashA; uniform vec3 dWash, dShade;
      float dh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(dh(i), dh(i + vec2(1, 0)), f.x), mix(dh(i + vec2(0, 1)), dh(i + vec2(1, 1)), f.x), f.y); }
      float dfbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * dn(p); p = p * 2.1 + 5.3; a *= .5; } return s; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float wv = dfbm(vWP.xz * .32 + 1.7), wv2 = dfbm(vWP.xz * 1.4 + 8.), wv3 = dfbm(vWP.xz * 4.5 + 2.);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * dWash * 1.2, dWashA * smoothstep(.42, .68, wv));   // 大片色漬
      diffuseColor.rgb *= .86 + .26 * wv2;                                                                         // 中頻深淺
      diffuseColor.rgb *= 1. - .14 * smoothstep(.6, .66, wv3) * smoothstep(.72, .66, wv3);                          // 水漬邊線`)
      .replace('#include <opaque_fragment>', `
      vec2 q = vWP.xz * vec2(.85, .6) + vec2(dTime * .05, dTime * .02);
      float leaf = dfbm(q) + .25 * dfbm(q * 3.1 + 7.);
      float side = smoothstep(2.5, -4.5, vWP.x);
      float sh = clamp(smoothstep(.46, .6, leaf + side * .18) * dAmt, 0., .92);
      outgoingLight = mix(outgoingLight, outgoingLight * dShade, sh);
      outgoingLight *= 1. + (1. - sh) * .06;
      if (dEdge > 0.) {
        float en = dfbm(vWP.xz * vec2(2.4, .8) + 3.) - .5;
        diffuseColor.a *= 1. - smoothstep(dEdge - .25 + en * .5, dEdge + .2 + en * .5, abs(vWP.x));
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'dapple' + (edge > 0 ? 'E' : '') + 'W';
  return mat;
}
function paint(mat, amt = 1, grain = 0) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.pAmt = { value: amt }; sh.uniforms.pGrain = { value: grain };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW; varying vec3 vLP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        pw = instanceMatrix * pw;
        #endif
        vPW = (modelMatrix * pw).xyz; vLP = position;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; varying vec3 vLP; uniform float pAmt, pGrain;
      float ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
      float pf(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * pn(p); p = p * 2.07 + 3.1; a *= .5; } return s; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 pq = vPW.xy * 1.6 + vPW.z * vec2(.9, 1.3);
      float w1 = pf(pq), w2 = pf(pq * 2.4 + 11.), w3 = pf(pq * .45 + 5.);
      diffuseColor.rgb *= mix(1. - pAmt * .3, 1. + pAmt * .12, smoothstep(.25, .75, w1));      // 顏料深淺
      diffuseColor.rgb *= mix(vec3(1.), vec3(1.07, .97, .88), pAmt * smoothstep(.5, .78, w2));   // 暖色漬
      diffuseColor.rgb *= mix(vec3(1.), vec3(.86, .93, 1.06), pAmt * smoothstep(.52, .8, w3));   // 冷色漬
      diffuseColor.rgb *= 1. - pAmt * .22 * smoothstep(.62, .7, pf(pq * 5.3 + 2.)) * smoothstep(.75, .62, pf(pq * 5.3 + 2.));   // 水漬邊
      if (pGrain > 0.) {   // 木紋：沿長邊拉長的條紋＋幾道深色裂縫＋頂端灰白
        vec2 gq = pGrain < 1.5 ? vec2(atan(vLP.z, vLP.x) * 2.2 + vPW.x * 3., vLP.y * .35) : vec2(atan(vLP.z, vLP.y) * 2.2 + vPW.z * 3., vLP.x * .35);
        float gr = pf(gq * vec2(4., 1.) + vPW.xz);
        diffuseColor.rgb *= .82 + .3 * gr;
        diffuseColor.rgb *= 1. - .45 * smoothstep(.035, 0., abs(pn(gq * vec2(6., .8) + 9.) - .5));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .6, .56), .25 * smoothstep(.55, .8, pf(gq * 1.3 + 4.)));
      }`);
  };
  mat.customProgramCacheKey = () => 'paint' + grain;
  return mat;
}
function windy(mat) {   // 草卡頂端隨風擺（uv.y 越高擺越多，各叢相位用世界座標錯開）
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.wTime = SHARED.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float wTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9 + modelMatrix[3].z;
        #else
        float ph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 0.9;
        #endif
        float bend = uv.y * uv.y;
        transformed.x += (sin(wTime * 1.4 + ph) * .07 + sin(wTime * 3.1 + ph * 2.3) * .025 + .04) * bend;`);
  };
  mat.customProgramCacheKey = () => 'windy';
  return mat;
}
function meterUV(geo) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
  uv.needsUpdate = true; return geo;
}
function gradientTexture(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([t, col]) => gr.addColorStop(t, col));
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ── 石拱門（石塊砌）：輪廓＝a2 黑框（用戶 2026-12-07 標）────────────
//   拱圈 13 塊楔石；柱與拱肩頂在柱外緣 3.0 m、拱頂 3.8 m；左坍牆 3 m 長從 3.1 斜到 1.4；右矮牆 2.9 m 長、頂 1.95、末端塌到 1.2
function ruinTop(L, x) {
  const ri = L.archWi / 2, po = ri + 0.7, crown = L.archSpring + ri + 1.05;
  if (Math.abs(x) <= po) return 3.0 + (crown - 3.0) * (1 - (x / po) ** 2);
  if (x < 0) { const t = Math.min(1, (-x - po) / 3.0); return 2.45 - 1.55 * t ** 0.8; }
  const t = x - po; return t > 2.55 ? 0.85 : 1.45;
}
function ruinShape(L, inset = 0) {
  const ri = L.archWi / 2, s = L.archSpring, x0 = -(ri + 0.7 + 3.0), x1 = ri + 0.7 + 2.9, sh = new THREE.Shape();
  sh.moveTo(x0 + inset, 0);
  for (let i = 0; i <= 60; i++) { const x = x0 + inset + (x1 - x0 - 2 * inset) * i / 60; sh.lineTo(x, ruinTop(L, x) - inset); }
  sh.lineTo(x1 - inset, 0); sh.lineTo(ri, 0); sh.lineTo(ri, s); sh.absarc(0, s, ri, 0, Math.PI, false); sh.lineTo(-ri, 0); sh.lineTo(x0 + inset, 0);
  return sh;
}
function openingGeometry(L) {
  const ri = L.archWi / 2 + 0.08, s = L.archSpring, sh = new THREE.Shape();   // 比門洞大一圈（藏在內襯後面），邊緣才不會漏出這一季的後景
  sh.moveTo(-ri, -0.05); sh.lineTo(ri, -0.05); sh.lineTo(ri, s); sh.absarc(0, s, ri, 0, Math.PI, false); sh.lineTo(-ri, -0.05);
  return new THREE.ShapeGeometry(sh, 24);
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const BLOB = new THREE.SphereGeometry(0.5, 12, 8);                                   // 雪帽／雪堆
const LOG = new THREE.CylinderGeometry(0.5, 0.58, 1, 5, 3);                             // 柵欄樁：七角圓木
const RAIL = new THREE.CylinderGeometry(0.45, 0.55, 1, 5, 4).rotateZ(Math.PI / 2);        // 橫木：沿 x 的圓木
const SNOWMAT = paint(new THREE.MeshLambertMaterial({ color: '#f7f9fc', emissive: '#56607a' }), 0.35);
function ruinArch(L, S, seed) {
  const g = new THREE.Group(), ri = L.archWi / 2, s = L.archSpring, ring = 0.55, dep = L.archDepth;
  const R = rng(seed);
  const mortar = paint(new THREE.MeshLambertMaterial({ color: '#b3a58f', map: block, emissive: '#2c261e' }), 1.4);
  const core = new THREE.Mesh(new THREE.ExtrudeGeometry(ruinShape(L, 0.06), { depth: dep - 0.16, bevelEnabled: false, curveSegments: 24 }), mortar);
  core.position.z = -(dep - 0.16) / 2; g.add(core);
  const blockMat = paint(new THREE.MeshLambertMaterial({ color: S.block, map: block, emissive: '#5c5446' }), 1.1);
  const mats = [], cols = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const tint = () => { const k = R(); c.set(k < 0.12 ? '#c7cba6' : k < 0.2 ? '#e9d2b8' : '#ffffff').lerp(new THREE.Color('#d6ccbd'), R() * 0.6); return c.clone(); };
  const put = (x, y, w, h, d, rz) => {
    e.set((R() - 0.5) * 0.04, (R() - 0.5) * 0.05, rz + (R() - 0.5) * 0.05); q.setFromEuler(e);
    mats.push(m.clone().compose(new THREE.Vector3(x, y, (R() - 0.5) * 0.06), q, new THREE.Vector3(w, h, d))); cols.push(tint());
  };
  const n = 13, rc = ri + ring / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n;
    put(Math.cos(a) * rc, s + Math.sin(a) * rc, rc * Math.PI / n * 0.9, ring * (0.92 + R() * 0.12), dep + 0.08, a - Math.PI / 2);
  }
  const x0 = -(ri + 0.7 + 3.0), x1 = ri + 0.7 + 2.9;
  const inRing = (x, y) => y > s && Math.hypot(x, y - s) < ri + ring + 0.03;
  const inOpen = (x, y) => Math.abs(x) < ri - 0.01 && y < s - 0.01;
  for (let y = 0; y < 3.9;) {
    const h = 0.3 + R() * 0.16; let x = x0 - R() * 0.4;
    while (x < x1) {
      let w = 0.42 + R() * 0.42, cx = x + w / 2;
      x += w;
      if (y < s) {   // 柱子貼門洞那一排：裁齊門洞邊，不留空（不然門洞側面露出灰縫芯）
        let a = cx - w / 2, b = cx + w / 2;
        if (a < ri && b > ri) a = ri; if (b > -ri && a < -ri) b = -ri;
        if (a > -ri && b < ri) continue;
        w = b - a; cx = (a + b) / 2; if (w < 0.18) continue;
      }
      const top = ruinTop(L, cx);
      if (y + h / 2 > top) continue;
      const corners = [[cx - w / 2, y], [cx + w / 2, y], [cx - w / 2, y + h], [cx + w / 2, y + h]];
      if (corners.some(([px, py]) => inRing(px, py) || inOpen(px, py))) continue;
      if (y + h > top - 0.05 && R() < 0.3) continue;   // 頂排缺塊＝坍塌感
      const hh = Math.min(h, top - y + 0.08);
      put(Math.max(x0 + w / 2, Math.min(x1 - w / 2, cx)), y + hh / 2, w * 0.96, hh * 0.95, dep * (0.94 + R() * 0.1), 0);
    }
    y += h;
  }
  const im = new THREE.InstancedMesh(BOX, blockMat, mats.length);
  mats.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cols[i]); });
  im.castShadow = im.receiveShadow = true; g.add(im);
  {
    const linerMat = paint(new THREE.MeshLambertMaterial({ color: S.block, map: block, emissive: '#5c5446' }), 1.1);   // 跟石塊同色，不要暗芯
    const lo = new THREE.Shape(), li = new THREE.Path(), ro = ri + 0.12, rr = ri - 0.005;
    lo.moveTo(-ro, -0.04); lo.lineTo(ro, -0.04); lo.lineTo(ro, s); lo.absarc(0, s, ro, 0, Math.PI, false); lo.closePath();
    li.moveTo(-rr, -0.02); li.lineTo(-rr, s); li.absarc(0, s, rr, Math.PI, 0, true); li.lineTo(rr, -0.02); li.closePath();   // 洞要整個在外框裡、反方向繞
    lo.holes.push(li);
    const liner = new THREE.Mesh(new THREE.ExtrudeGeometry(lo, { depth: dep - 0.02, bevelEnabled: false, curveSegments: 32 }), linerMat);
    liner.position.z = -(dep - 0.02) / 2; liner.receiveShadow = true; g.add(liner);
    const sill = new THREE.Mesh(BOX, blockMat); sill.scale.set(L.archWi + 0.4, 0.04, dep + 0.06); sill.position.set(0, -0.008, 0);   // 跟地面齊平的門檻石 sill.receiveShadow = true;
    g.add(sill);
  }
  if (TX.moss) {   // 苔蘚
    const mossMat = new THREE.MeshLambertMaterial({ map: TX[S.key === 'autumn' ? 'moss' : 'moss_' + S.key], transparent: true, alphaTest: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const mo = new THREE.Mesh(new THREE.ShapeGeometry(ruinShape(L), 24), mossMat); mo.position.z = dep / 2 + 0.07; g.add(mo);
  }
  if (S.vine && !NOTEX) {   // 藤：沿拱頂與右肩往下垂的細長葉串
    const leafMat = new THREE.MeshLambertMaterial({ map: loadTex(S.vine, 'litter'), alphaTest: 0.4, side: THREE.DoubleSide, color: '#fff1e0' });
    const drape = (x, yTop, len, sz) => {
      for (let k = 0; k < len; k++) {
        const lm = new THREE.Mesh(PLANE, leafMat);
        lm.position.set(x + (R() - 0.5) * 0.18, yTop - k * sz * 0.55, dep / 2 + 0.1 + R() * 0.04);
        lm.rotation.z = R() * 6; const sc = sz * (1 - k / (len + 2)) * (0.75 + R() * 0.4); lm.scale.set(sc * 0.8, sc, 1); g.add(lm);
      }
    };
    for (let x = -1.2; x <= 1.4; x += 0.32 + R() * 0.2) drape(x, ruinTop(L, x) - 0.05, 1 + Math.floor(R() * 2), 0.42);
    for (const x of [1.55, 1.85, 2.05]) drape(x, ruinTop(L, x) - 0.1, 4 + Math.floor(R() * 3), 0.4);
    for (const x of [-1.7, -2.4, -3.6]) drape(x, ruinTop(L, x) - 0.05, 2 + Math.floor(R() * 2), 0.36);
    for (const x of [2.8, 3.7]) drape(x, ruinTop(L, x) - 0.05, 2, 0.34);
  }
  if (S.key === 'winter') {   // 冬：牆頂一層積雪
    for (let x = x0 + 0.1; x < x1; x += 0.26 + R() * 0.1) {
      const t = ruinTop(L, x);
      const cap = new THREE.Mesh(BLOB, SNOWMAT); cap.scale.set(0.55 + R() * 0.25, 0.2 + R() * 0.1, dep * (1.05 + R() * 0.15)); cap.position.set(x, t - 0.02, (R() - 0.5) * 0.08); g.add(cap);
    }
  }
  return g;
}

// ── 小工具 ──────────────────────────────────────────────────
function rng(s) { return () => ((s = s * 16807 % 2147483647) / 2147483647); }
const PLANE = new THREE.PlaneGeometry(1, 1);
const UNIT = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const FLAT = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const MODS = {};
async function loadMods() {
  for (const id of ['watercolor-tree-v4', 'watercolor-tree', 'round-tree', 'pine-tree'])
    MODS[id] = await import(`./vendor/00gd/${id}.js`);
}

// ── 一季＝一個場景：段內的地面、小徑、柵欄、樹、草、落物＋段尾拱門＋門洞 ─────────
// 段內座標沿用 a2 擺景的座標（近拱門 z=-2.025、遠拱門 z=-11.6）；
// 段原點放在「進來那座門」，所以 inner.position.z = +2.025。
// 「近拱門前面」的東西（a2 鏡頭旁的高草、腳邊落葉）屬於上一段的段尾 → z 減一個段長
function buildSeason(si) {
  const S = SEASONS[si], T = TREES[S.key], L = LAYOUT;
  const sc = new THREE.Scene();
  const zone = new THREE.Group(); sc.add(zone);
  const inner = new THREE.Group(); inner.position.z = -L.nearZ; zone.add(inner);
  const live = [];
  const R = rng(101 + si * 977);
  const wrapZ = (z) => z > -2.4 ? z - D : z;

  // 光：太陽跟著鏡頭走（影子範圍才一直蓋得到）
  const hemi = new THREE.HemisphereLight(S.hemi[0], S.hemi[1], S.hemi[2]);
  const sun = new THREE.DirectionalLight(S.sun[0], S.sun[1]);
  sun.castShadow = renderer.shadowMap.enabled;
  const scam = sun.shadow.camera; scam.left = -14; scam.right = 14; scam.top = 14; scam.bottom = -14; scam.near = 1; scam.far = 60;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4; sun.shadow.intensity = 0.62;
  sc.add(hemi, sun, sun.target);
  sc.fog = new THREE.Fog(S.fog[0], S.fog[1], S.fog[2]);

  // 天空＋遠林：跟著鏡頭的一段圓柱內壁；最外層一顆漸層球補滿
  const follow = new THREE.Group(); sc.add(follow);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16),
    new THREE.MeshBasicMaterial({ map: gradientTexture([[0, '#9fc3dd'], [0.42, '#d9e4e6'], [0.5, S.fog[0]], [1, S.fog[0]]]), side: THREE.BackSide, fog: false }));
  follow.add(dome);
  const yaw = L.yaw * Math.PI / 180;
  const cyl = (r, y0, h, arc, mat) => {
    const A = arc * Math.PI / 180, m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true, Math.PI + yaw - A / 2, A), mat);
    m.position.y = y0 + h / 2; return m;
  };
  if (skyTex) follow.add(cyl(300, -30, 260, 120, new THREE.MeshBasicMaterial({ map: skyTex, color: S.sky, side: THREE.BackSide, fog: false })));
  const ft = forestTex(S.key);
  if (ft) { const f = cyl(55, -2, 24, 150, new THREE.MeshBasicMaterial({ map: ft, color: S.forest, side: THREE.BackSide, transparent: true, alphaTest: 0.05, depthWrite: false, fog: false })); f.renderOrder = -1; follow.add(f); }

  // 地面＋小徑（很長：段外的部分只會出現在門洞外圍，門洞裡會被遮罩擋掉）
  const groundMat = dapple(new THREE.MeshLambertMaterial({ color: NOTEX ? '#c49a55' : S.ground[1], map: TX[S.ground[0]] || null }), S.dapple, 0, S.wash, S.shade);
  const g1 = new THREE.Mesh(meterUV(new THREE.PlaneGeometry(400, 400)), groundMat);
  g1.rotation.x = -Math.PI / 2; g1.position.set(0, -0.01, -150); g1.receiveShadow = true; inner.add(g1);
  const pathMat = dapple(new THREE.MeshLambertMaterial({ color: NOTEX ? '#dcc095' : S.path, transparent: true, map: (S.key === 'winter' ? TX.snow : S.key === 'autumn' ? TX.path : TX.path_bare) || null }), S.dapple, L.pathW / 2, [S.wash[0], S.wash[1] * 0.6], S.shade);
  const pth = new THREE.Mesh(meterUV(new THREE.PlaneGeometry(L.pathW + 1.2, 60)), pathMat);
  pth.rotation.x = -Math.PI / 2; pth.position.set(0, 0.008, -20); pth.receiveShadow = true; inner.add(pth);

  // 段尾拱門＋門洞遮罩（只寫深度、最先畫）
  const arch = ruinArch(L, S, 4242 + si * 31); arch.position.z = L.farZ; inner.add(arch);
  const hole = new THREE.Mesh(openingGeometry(L), new THREE.MeshBasicMaterial({ colorWrite: false }));
  hole.position.z = L.farZ - HOLE; hole.renderOrder = -10; inner.add(hole);

  // 柵欄（a2 紅線）：左邊從近處斜進拱門左柱、右邊從右柱斜出畫面右緣
  const woodMat = paint(new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#2a2016' }), 1.3, 1), railMat = paint(new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#2a2016' }), 1.3, 2);
  const posts = [], rails = [];
  const fenceLine = (a, b) => {
    const H = 1.45, RY = [0.5, 1.2], PW = 0.17, RT = 0.12, SP = 1.35;
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / SP));
    const ang = -Math.atan2(dz, dx), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i <= n; i++) {
      const t = i / n, h = H + (R() - 0.5) * 0.2;
      e.set((R() - 0.5) * 0.16, ang + (R() - 0.5) * 0.3, (R() - 0.5) * 0.18); q.setFromEuler(e);
      posts.push(m.clone().compose(new THREE.Vector3(a[0] + dx * t, h / 2, a[1] + dz * t), q, new THREE.Vector3(PW * (0.9 + R() * 0.3), h, PW)));
    }
    const seg = len / n;
    for (let i = 0; i < n; i++) for (const y of RY) {
      const t = (i + 0.5) / n; e.set((R() - 0.5) * 0.3, ang + (R() - 0.5) * 0.05, (R() - 0.5) * 0.12); q.setFromEuler(e);
      rails.push(m.clone().compose(new THREE.Vector3(a[0] + dx * t, y + (R() - 0.5) * 0.06, a[1] + dz * t), q, new THREE.Vector3(seg + 0.25, RT, RT * 0.8)));
    }
  };
  fenceLine([-2.75, -3.1], [-1.65, -10.95]);
  fenceLine([1.65, -10.95], [4.4, -5.6]);
  for (const list of [posts, rails]) {
    const im = new THREE.InstancedMesh(list === posts ? LOG : RAIL, list === posts ? woodMat : railMat, list.length), wc0 = new THREE.Color(S.wood), wcc = new THREE.Color();
    const woodTints = ['#6f6a5a', '#8a7358', '#c9b89a', '#5d5547', '#7d7a62'];   // 灰朽、深褐、曬白、潮黑、帶苔
    list.forEach((mm, i) => { im.setMatrixAt(i, mm); im.setColorAt(i, wcc.copy(wc0).lerp(new THREE.Color(woodTints[Math.floor(R() * 5)]), 0.15 + R() * 0.4)); });
    im.castShadow = im.receiveShadow = true; inner.add(im);
  }
  if (S.key === 'winter') {   // 冬：樁頂、橫木上一點雪
    const im = new THREE.InstancedMesh(BLOB, SNOWMAT, posts.length + rails.length);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), m = new THREE.Matrix4();
    posts.forEach((mm, i) => { mm.decompose(p, q, s); p.y += s.y / 2 + 0.01; s.set(s.x * 1.5, 0.14, s.z * 1.5); im.setMatrixAt(i, m.compose(p, q, s)); });
    rails.forEach((mm, i) => { mm.decompose(p, q, s); p.y += s.y / 2 + 0.005; s.set(s.x * 0.95, 0.09, s.z * 1.4); im.setMatrixAt(posts.length + i, m.compose(p, q, s)); });
    inner.add(im);
    // 雪堆：柵欄腳、路緣、樹下，半埋在地裡
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, b = new THREE.Mesh(BLOB, SNOWMAT), w = 0.9 + R() * 1.8;
      b.scale.set(w, 0.1 + R() * 0.16, w * (0.5 + R() * 0.4)); b.rotation.y = R() * 6;
      b.position.set(side * (L.pathW / 2 + 0.3 + R() * 3.5), -0.03, wrapZ(-0.5 - R() * 9.5)); b.receiveShadow = true; inner.add(b);
    }
    {   // 腳印：沿路左右交錯的淡藍凹痕
      const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g2 = c.getContext('2d');
      const gr = g2.createRadialGradient(16, 32, 2, 16, 32, 15); gr.addColorStop(0, 'rgba(120,140,190,0.55)'); gr.addColorStop(1, 'rgba(120,140,190,0)');
      g2.fillStyle = gr; g2.save(); g2.scale(1, 2); g2.beginPath(); g2.arc(16, 16, 15, 0, 7); g2.fill(); g2.restore();
      const ft = new THREE.CanvasTexture(c);
      const fm = new THREE.MeshLambertMaterial({ map: ft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      for (let z = -0.4, k = 0; z > -9.8; z -= 0.36, k++) {
        const f = new THREE.Mesh(FLAT, fm); f.scale.set(0.13, 1, 0.28); f.rotation.y = 0.08 * Math.sin(z);
        f.position.set(0.25 + Math.sin(z * 0.35) * 0.15 + (k % 2 ? 0.12 : -0.12), 0.016, wrapZ(z)); inner.add(f);
      }
    }
  }

  // 石頭：a2 左柵欄近端樁腳＋路面幾顆半埋扁石
  const rockMat = paint(new THREE.MeshLambertMaterial({ color: '#ffffff', map: TX.stone || null, emissive: '#40382c' }), 1.2);
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), rockMat);
  rock.scale.set(1.5, 0.8, 1.1); rock.position.set(-2.45, 0.28, -4.4); rock.castShadow = rock.receiveShadow = true; inner.add(rock);
  for (let i = 0; i < (S.key === 'winter' ? 0 : 7); i++) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 1), rockMat), s = 0.12 + R() * 0.2;
    st.scale.set(s * 1.5, s * 0.35, s); st.rotation.y = R() * 6; st.position.set((R() - 0.5) * L.pathW * 0.9, 0, wrapZ(-0.8 - R() * 8)); inner.add(st);
  }

  // 樹
  const obj = (id, opts, x, z, s = 1, ry = 0) => {
    if (!MODS[id]) return null;
    const o = MODS[id].createGameObject(opts || {});
    o.group.position.set(x, 0, z); o.group.scale.setScalar(s); o.group.rotation.y = ry;
    if (T.bare && id.startsWith('watercolor-tree')) o.group.traverse((m) => {   // 冬：只留樹幹＋枝條，拿掉樹冠與飄葉
      if (/^(Layer(0[3-9]|1\d)|Batch(0[2-9]|1\d))_/.test(m.name)) m.visible = false;
    });
    inner.add(o.group); if (o.update) live.push(o); return o;
  };
  obj('watercolor-tree', T.birch, -4.3, -6.8, 1.15, 0.4 + si);         // 白樺
  obj('watercolor-tree', T.birch, -3.7, -10.2, 0.9, 2.4 + si);
  obj('watercolor-tree-v4', T.b, -6.2, -3.6, 1.25, 1.2 + si * 0.7);   // 左最近：壓到左上角
  obj('watercolor-tree-v4', T.a, -5.6, -11.0, 1.2, 2.1 + si);
  obj('watercolor-tree', T.b, -8.5, -15, 1.2, 2.6);
  if (T.round) {
    obj('round-tree', { primary: T.round[2] }, 9.5, -14, 1.3, 0.3 + si);
    for (let i = 0; i < 9; i++) obj('round-tree', { primary: T.round[i % 2] }, -8 - R() * 10, -9 - R() * 18, 1.6 + R() * 0.6, R() * 6);
  }
  // 茂密一點（用戶 2026-12-08）：右側也有樹、樹冠從右上壓進畫面，後面一層圓樹林
  obj('watercolor-tree-v4', T.a, 6.4, -3.4, 1.2, 0.7 + si);           // 右最近：壓到右上角
  obj('watercolor-tree', T.b, 5.0, -8.2, 1.0, 1.9 + si);
  obj('watercolor-tree', T.birch, 4.2, -12.4, 0.85, 3.1 + si);
  if (T.round) for (let i = 0; i < 8; i++) obj('round-tree', { primary: T.round[(i + 1) % 3] }, 7 + R() * 10, -5 - R() * 16, 1.5 + R() * 0.7, R() * 6);
  // 灌木：柵欄外側、牆腳一叢叢（小圓樹當灌木）
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0, t = R();
    const x = left ? -2.9 - t * 1.2 - R() * 1.6 : 2.1 + t * 2.6 + R() * 1.4, z = left ? -3.2 - t * 7.5 : -10.6 + t * 5.2 + (R() - 0.5);
    obj('round-tree', { primary: T.bush[i % 3] }, x, z, 0.38 + R() * 0.3, R() * 6);
  }
  if (T.pines) {   // 冬：兩側雪松（不擋路中間）
    const SNOW = { primary: '#5b7f8f', secondary: '#6f655b', accent: '#ffffff' };
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      obj('pine-tree', SNOW, side * (6.8 + R() * 6), -6 - R() * 12, 1.3 + R() * 0.8, R() * 6);   // 離路 6.8 m 以上，近鏡頭不會整片擋住
    }
  }

  // 草卡（十字兩片、隨風）＋落物
  if (!NOTEX) {
    const grassMat = windy(new THREE.MeshBasicMaterial({ map: loadTex(S.grass[0], 'grass'), color: S.grass[1], alphaTest: 0.42, side: THREE.DoubleSide }));
    const grassCard = (x, z, h, r) => {
      for (const a of [(r - 0.5) * 0.5, (r - 0.5) * 0.5 + 1.2]) {
        const m = new THREE.Mesh(UNIT, grassMat);
        m.position.set(x, -0.04, z); m.rotation.y = a; m.scale.set(h * (0.9 + r * 0.3) * (r > 0.5 ? -1 : 1), h, 1);
        inner.add(m);
      }
    };
    for (let z = -3; z > L.farZ + 1; z -= 0.8) {
      const k = (z + 3) / (L.farZ + 4);
      grassCard(-L.pathW / 2 - 0.1 - (1 - k) * 2.2 * R(), z, 0.6 + R() * 0.4, R());
      grassCard(L.pathW / 2 + 0.1 + (1 - k) * 1.4 * R(), z, 0.6 + R() * 0.4, R());
    }
    {   // 地被：低矮小草叢散滿兩側地面，路緣最密、偶爾長進路面
      const gm = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
      const nTuft = S.key === 'winter' ? 120 : 480;
      for (let i = 0; i < nTuft; i++) {
        const side = R() < 0.5 ? -1 : 1, d = Math.pow(R(), 1.6) * 5.5;
        const x = side * (L.pathW / 2 - 0.25 + d), z = wrapZ(-0.3 - R() * 9.4), h = (0.18 + R() * 0.3) * (1 - Math.min(d, 4) * 0.08);
        const a = R() * 3;
        for (const r of [a, a + 1.4]) { E.set(0, r, 0); Q.setFromEuler(E); gm.push(M.compose(V.set(x, -0.03, z), Q, SC.set(h * (R() < 0.5 ? -1.2 : 1.2), h, 1)).clone()); }
      }
      for (let i = 0; i < (S.key === 'winter' ? 20 : 90); i++) {   // 門後 2.5–5.5 m，石頭旁那塊
        const side = R() < 0.6 ? -1 : 1, d = Math.pow(R(), 1.3) * 3, h = 0.2 + R() * 0.3, a = R() * 3;
        for (const r of [a, a + 1.4]) { E.set(0, r, 0); Q.setFromEuler(E); gm.push(M.compose(V.set(side * (L.pathW / 2 - 0.3 + d), -0.03, -2.5 - R() * 3), Q, SC.set(h * 1.2, h, 1)).clone()); }
      }
      const gi = new THREE.InstancedMesh(UNIT, grassMat, gm.length); gm.forEach((mm, i) => gi.setMatrixAt(i, mm)); inner.add(gi);
      const pm = [];   // 小石子
      for (let i = 0; i < (S.key === 'winter' ? 0 : 40); i++) {
        const sz = 0.03 + R() * 0.07; E.set(0, R() * 6, 0); Q.setFromEuler(E);
        pm.push(M.compose(V.set((R() - 0.5) * L.pathW * 1.05, 0, wrapZ(-0.3 - R() * 9.4)), Q, SC.set(sz * 1.4, sz * 0.5, sz)).clone());
      }
      const pi = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), rockMat, pm.length); pm.forEach((mm, i) => pi.setMatrixAt(i, mm)); pi.receiveShadow = true; inner.add(pi);
    }
    for (let k = 0; k < 18; k++) {   // 柵欄腳下的高草
      const t = R(); grassCard(-2.75 + 1.1 * t + (R() - 0.5) * 0.5, -3.1 - 7.85 * t, 0.8 + R() * 0.6, R());
      const u = R(); grassCard(1.65 + 2.75 * u + (R() - 0.5) * 0.5, -10.95 + 5.35 * u, 0.8 + R() * 0.6, R());
    }
    grassCard(-1.75, wrapZ(-1.25), 2.2, 0.2); grassCard(-2.3, wrapZ(-1.6), 1.8, 0.7);   // a2 鏡頭旁高草
    grassCard(2.0, wrapZ(-1.45), 1.7, 0.5);
    if (S.litter) {   // 落葉／花瓣：整條路鋪滿重疊葉堆（路緣最厚、越出路緣），中間稀一點露土
      const litMat = new THREE.MeshLambertMaterial({ map: loadTex(S.litter[0], 'litter'), alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -1 });
      const lm = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
      const litter = (x, z, s) => {
        E.set(0, R() * 6.3, 0); Q.setFromEuler(E);
        lm.push(M.compose(V.set(x, 0.012 + (lm.length % 50) * 0.0005, wrapZ(z)), Q, SC.set(s, 1, s * (0.6 + R() * 0.4))).clone());
      };
      const dens = S.litter[1], z0 = -0.2, z1 = L.farZ + 2.6;
      // 風吹成的帶狀疏密：沿路方向的雜訊決定這一段多不多
      const band = (z) => 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(z * 1.3 + Math.sin(z * 0.47) * 2.0));
      for (let i = 0; i < 520 * dens; i++) {
        const z = z0 + (z1 - z0) * R(), u = R() * 2 - 1;
        const x = Math.sign(u) * Math.pow(Math.abs(u), 0.55) * (L.pathW / 2 + 0.35);   // 路緣較密、越過路緣
        if (R() > band(z) * (0.45 + 0.55 * Math.abs(u))) continue;
        litter(x, z, 0.16 + R() * 0.3);
      }
      for (let i = 0; i < 60 * dens; i++) litter((R() < 0.6 ? -1 : 1) * (1.4 + R() * 3.2), -0.5 - R() * 9, 0.2 + R() * 0.35);   // 草地上零星
      const li = new THREE.InstancedMesh(FLAT, litMat, lm.length), lc = new THREE.Color(), LT = S.key === 'autumn' ? ['#ffffff', '#ffe08a', '#ff9a8a', '#c9a0ff', '#fff4c0'] : ['#ffffff', '#fff0f4', '#ffe4ec'];
      lm.forEach((mm, i) => { li.setMatrixAt(i, mm); li.setColorAt(i, lc.set(LT[Math.floor(R() * LT.length)])); }); li.receiveShadow = true; inner.add(li);
    }
  }

  // 飄落粒子：秋葉／雪／花瓣／絨毛，在鏡頭前方一個盒子裡循環
  const F = S.fall, N = F.n, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), ph = new Float32Array(N);
  const cc = new THREE.Color();
  for (let i = 0; i < N; i++) {
    pos.set([(R() - 0.5) * 12, R() * 5, -2.6 - R() * 11.4], i * 3);   // 離鏡頭至少 2.6 m，太近會變成巨大色塊
    cc.set(F.colors[i % F.colors.length]); col.set([cc.r, cc.g, cc.b], i * 3); ph[i] = R() * 100;
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: F.size, vertexColors: true, map: dotTex(S.key), transparent: true, alphaTest: 0.3, depthWrite: false, sizeAttenuation: true }));
  pts.frustumCulled = false; follow.add(pts);
  const fall = (dt, t) => {
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      pos[k + 1] -= F.speed * dt * (0.7 + (ph[i] % 1) * 0.6);
      pos[k] += Math.sin(t * 0.9 + ph[i]) * F.sway * dt * 0.4 + 0.12 * dt;
      if (S.key === 'summer') pos[k + 1] += Math.sin(t * 0.5 + ph[i]) * 0.05 * dt;   // 絨毛：幾乎懸浮
      if (pos[k + 1] < 0) pos[k + 1] += 5;
      if (pos[k] > 6) pos[k] -= 12;
    }
    pg.attributes.position.needsUpdate = true;
  };

  return {
    si, S, scene: sc, zone, hole, arch, follow, sun, live,
    place(n) { zone.position.z = -n * D; },   // 第 n 段：進來那座門在 z = -n·D
    update(dt, t, camZ) {
      follow.position.z = camZ;
      sun.position.set(-7, 17, camZ - 3); sun.target.position.set(0, 0, camZ - 8);   // 太陽高一點：影子短，地面才有亮處讓葉影看得出來
      fall(dt, t);
      for (const o of live) o.update(dt);
    },
  };
}
function dotTex(key) {   // 粒子貼圖：葉形／圓點／花瓣
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  if (key === 'autumn' || key === 'spring') { g.beginPath(); g.ellipse(16, 16, 13, 7, 0.6, 0, Math.PI * 2); g.fill(); }
  else { const gr = g.createRadialGradient(16, 16, 2, 16, 16, 14); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ── 鏡頭與行走 ──────────────────────────────────────────────
// 鏡頭世界 z：a2 構圖＝第 0 段裡、離段尾拱門 2.025 m
// 段 n 的範圍：(門洞 n+1, 門洞 n]，門洞 n 在 z = -n·D - HOLE；換段提前 8 cm（免得近裁切面切到門洞）
const START = -D - LAYOUT.nearZ;   // = -7.55
const T0 = +(Q.get('t') || 0);
let camZ = START - SPEED * T0;
let firstSeason = ((+(Q.get('season') ?? 0) - 1) % 4 + 4) % 4;   // 鏡頭所在段的季節；預設門洞裡是秋
function placeCamera() {
  const L = LAYOUT, d = Math.PI / 180;
  cam.fov = L.fov; cam.position.set(L.camX, L.camH, camZ);
  cam.rotation.order = 'YXZ'; cam.rotation.set(L.pitch * d, L.yaw * d, 0);
  cam.updateProjectionMatrix();
}
const zoneOf = (z) => Math.floor((-z - HOLE + 0.08) / D);
const seasonOf = (n) => ((firstSeason + n) % 4 + 4) % 4;

// ── 尺寸、迴圈、暫停 ─────────────────────────────────────────
renderer.autoClear = false;
const RAW = Q.has('raw');
const wc = createWatercolor(renderer, { exposure: +(Q.get('exp') || 1.18) });
function resize() {
  renderer.setPixelRatio(RES); renderer.setSize(innerWidth, innerHeight, false);
  cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
  wc.setSize(Math.round(innerWidth * RES), Math.round(innerHeight * RES));
}
addEventListener('resize', resize);
let ZONES = [];   // 依季節索引
let paused = false, last = performance.now(), clock = T0;
window.wpPause = on => { paused = !!on; };
function draw(t) {
  const c = zoneOf(camZ);
  renderer.setRenderTarget(RAW ? null : wc.target);
  renderer.clear();
  for (let k = 2; k >= 0; k--) {   // 由遠到近：最遠那段不挖洞（後面沒東西了）
    const z = ZONES[seasonOf(c + k)];
    z.place(c + k); z.hole.visible = k < 2; z.arch.visible = k < 2;
    renderer.render(z.scene, cam);
    renderer.clearDepth();
  }
  if (!RAW) wc.render(t);
}
function step(dt) {
  clock += dt;
  if (WALK) camZ -= SPEED * dt;
  placeCamera();
  const c = zoneOf(camZ);
  for (let k = 0; k < 3; k++) ZONES[seasonOf(c + k)].update(dt, clock, camZ);
  SHARED.time.value = clock;
}
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (paused || document.hidden) return;
  step(dt); draw(clock);
}

// ── 疊概念圖 ───────────────────────────────────────────────
const ov = document.getElementById('ov');
function overlay(a) { ov.src = '_concept-a2.png'; ov.style.opacity = a; ov.style.display = a > 0 ? 'block' : 'none'; }

const STATES = ['clear', 'overcast', 'storm', 'clearing', 'waiting'];
window.theme = {
  cam, renderer, wc, LAYOUT, SEASONS, STATES, PARAMS: LAYOUT, CONFIG: { clockHours: 15, polling: false },
  get zones() { return ZONES; },
  get camZ() { return camZ; }, set camZ(v) { camZ = v; placeCamera(); },
  season() { return SEASONS[seasonOf(zoneOf(camZ) + 1)].name; },   // 前方門洞裡（正要走進去）的季節
  goto(sec) { camZ = START - SPEED * sec; clock = sec; placeCamera(); },
  rebuild() {}, placeCamera, overlay, step, draw: () => draw(clock),
  debugView() {},
  landmarks() {
    cam.updateMatrixWorld();
    const rows = MARKS.map(([name, p, [ax, ay]]) => {
      const v = new THREE.Vector3(...p()); v.z += START; v.project(cam);
      const x = (v.x + 1) / 2 * 1280, y = (1 - v.y) / 2 * 720;
      return { name, x: Math.round(x), y: Math.round(y), dx: Math.round(x - ax), dy: Math.round(y - ay) };
    });
    return rows;
  },
  requestState() {}, applyState() {},
};

await loadMods().catch(e => console.error('00gd 物件載入失敗', e));
ZONES = SEASONS.map((_, i) => buildSeason(i));
placeCamera(); resize();
if (Q.get('overlay')) overlay(+Q.get('overlay'));
requestAnimationFrame(frame);
