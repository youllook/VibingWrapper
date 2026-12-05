// 植被填補工具 veg（2026-12-05）—— 把綠地補上可信的台灣雜草與地被
// 來源：themes/_lib/veg/。主題包只打包 themes/<id>/，所以各主題用的是複製到 themes/<id>/lib/veg/ 的一份
//（veg.js、plants.js、species.js 三個檔），改這裡要同步過去。計畫與設計理由：docs/veg/計畫.md；用法：skill veg-fill。
//
//   import { fillVegetation, masks, lightFrom } from './lib/veg/veg.js';
//   const veg = fillVegetation({ renderer, camera, bounds: [x0, z0, x1, z1], heightAt: groundY,
//     density: (x, z) => free(x, z) ? 1 : 0, edge: (x, z) => 離溪或路幾公尺, preset: '溪畔', month: 12, seed: 7 });
//   scene.add(veg.group);
//   每格：veg.update(t, { light: lightFrom(sun, hemi) });   // 風有預設；霧跟 scene.fog
//
// 0.2.0（2026-12-05，滑板下坡實戰退步後重修）新增，全部選配、不給就是原本的寫實行為：
//   style        'real'｜'toon'｜{…}：受光風格。toon＝兩段明暗（賽璐珞）＋根暗尖亮＋逆光亮邊；兩種都有「整叢的亮面／暗面」
//   glsl.frag    主題自己的受光／影子／霧：vec3 vegLit(...)、float vegShade(vec3 wp)、vec3 vegFog(vec3 c, vec3 wp)
//   glsl.vert    vec4 vegWarp(vec3 root)：捲動／彎路世界，把每株的根搬到場景裡（xyz＋縮放 w，0＝藏起來）
//   uniforms     主題自己的 uniform（照參照合併）；periodZ＝z 方向首尾相接；cull:false＝不做視錐剔除（代理鏡頭用）
//   lod          { near:[lo,hi], far:[lo,hi], minKeep }：分層的像素門檻；近層超過 budget 先抽稀（不夠近的換成卡片），不再把門檻往上推
//   grade        { green, amount, sat, dry }＋dryness、flowers、plumes、flowerSize：主題調色與「多枯」，不動物候資料
//   detail／bladeWidth／plantScale／clump：近層幾何的粗細、葉寬、整株大小、成叢起伏（少而大＝便宜又蓬）
//   heightCap(x,z)→公尺、masks.clearance()：設施旁限高（高草讓位給矮草）；lean(x,z)→[dx,dz]：往某個方向倒（垂過牆頭）
//   bias(x,z)→{ 物種: 倍率 }：同一塊地分區換配方
//   cards        'cross'｜'single'：中層每株 2 張交叉卡或 1 張朝鏡頭的卡（人眼高度的路邊用 single，省一半）
//   veg.ground   { map, uniforms }＋VEG_GROUND_GLSL 的 vegGround()：地面染色（叢下變深、蓋住裸土），不會起雜點
//   update(t, { wind: { amp } })：風的振幅倍率（暴風要看得出草在倒）
//
// 三層、單一來源：近＝真幾何（plants.js），中＝2 張交叉側視卡＋1 張俯視卡，遠＝1 張朝鏡頭的卡（抽稀放寬）。
// 中遠層的貼圖是啟動時把近層網格正交畫進替身貼圖集（只烘底色與輪廓），三層共用同一段打光，太陽移動不露餡。
// 交接用逐株的螢幕大小（像素）：每株有自己的門檻，重疊帶內一株一株錯開切換，兩層互補，不會有空洞或雙影。
//（計畫原本寫螢幕噪聲抖動；M1 第 1 輪 critic 說近看「網點、篩孔」，改成整株切換。）
import * as THREE from 'three';
import { SPECIES, PRESETS } from './species.js';
import { makeAtlas, loadLeafPhotos, buildVariant, VARIANTS, rng } from './plants.js';

export const VEG_VERSION = '0.2.0';
export { SPECIES, PRESETS, loadLeafPhotos };

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- 小幫手：產生密度函式 ----------
export const masks = {
  // 多邊形內 1、外 0；feather＝邊緣漸層寬度
  polygon(pts, feather = 0.5) {
    return (x, z) => {
      let inside = false, dmin = 1e9;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i], [xj, zj] = pts[j];
        if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
        const ex = xj - xi, ez = zj - zi, t = clamp(((x - xi) * ex + (z - zi) * ez) / (ex * ex + ez * ez || 1));
        dmin = Math.min(dmin, Math.hypot(x - xi - ex * t, z - zi - ez * t));
      }
      return inside ? clamp(dmin / Math.max(1e-4, feather)) : 0;
    };
  },
  // 遮罩圖（HTMLImageElement／canvas）：亮＝有植被；bounds＝[x0, z0, x1, z1]
  image(img, bounds) {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, [x0, z0, x1, z1] = bounds;
    return (x, z) => {
      const u = (x - x0) / (x1 - x0), v = (z - z0) / (z1 - z0); if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0;
      return d[((v * c.height | 0) * c.width + (u * c.width | 0)) * 4] / 255;
    };
  },
  // 坡度超過 maxDeg 的地方不長
  // 淨空：items＝[{ x, z, r }｜{ a:[x,z], b:[x,z], r }…]（固定鏡頭的位置、鏡頭走的路線）；回傳密度倍率 (x,z)→0–1，r 以內 0、往外 feather 公尺漸漸長回來
  keepOut(items, feather = 0.6) {
    return (x, z) => {
      let k = 1;
      for (const it of items) {
        let d;
        if (it.a) { const ex = it.b[0] - it.a[0], ez = it.b[1] - it.a[1], t = clamp(((x - it.a[0]) * ex + (z - it.a[1]) * ez) / (ex * ex + ez * ez || 1)); d = Math.hypot(x - it.a[0] - ex * t, z - it.a[1] - ez * t); }
        else d = Math.hypot(x - it.x, z - it.z);
        k = Math.min(k, sstep(it.r, it.r + feather, d));
      }
      return k;
    };
  },
  // 設施旁限高：items＝[{ x, z, r, h }（柱、箱子）｜{ a:[x,z], b:[x,z], r, h }（護欄、矮牆這種線段）…]
  // 回傳 heightCap(x, z)→公尺：離設施 r 以內植株最高 h，往外 fade 公尺內漸漸放開。直接丟給 fillVegetation({ heightCap })
  clearance(items, fade = 1.2) {
    return (x, z) => {
      let cap = Infinity;
      for (const it of items) {
        let d;
        if (it.a) { const ex = it.b[0] - it.a[0], ez = it.b[1] - it.a[1], t = clamp(((x - it.a[0]) * ex + (z - it.a[1]) * ez) / (ex * ex + ez * ez || 1)); d = Math.hypot(x - it.a[0] - ex * t, z - it.a[1] - ez * t); }
        else d = Math.hypot(x - it.x, z - it.z);
        const k = sstep(it.r, it.r + fade, d); if (k < 1) cap = Math.min(cap, it.h + (it.max ?? 3) * k * k);
      }
      return cap;
    };
  },
  slope(heightAt, maxDeg = 35, e = 0.25) {
    const k = Math.tan(maxDeg * Math.PI / 180);
    return (x, z) => { const gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); return 1 - sstep(k * 0.8, k, Math.hypot(gx, gz)); };
  },
};

// three 的燈 → update() 要的 light（線性值；shader 裡自己除 π，跟 MeshStandardMaterial 的亮度對得上）
export function lightFrom(sun, hemi) {
  return {
    dir: sun.position.clone().sub(sun.target ? sun.target.position : new THREE.Vector3()).normalize(),
    color: sun.color.clone().multiplyScalar(sun.intensity),
    sky: hemi ? hemi.color.clone().multiplyScalar(hemi.intensity) : new THREE.Color(0.5, 0.6, 0.8),
    ground: hemi ? hemi.groundColor.clone().multiplyScalar(hemi.intensity) : new THREE.Color(0.25, 0.22, 0.15),
  };
}

// ---------- 值噪聲 ----------
function noise2(seed) {
  const h = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  // per＝y 方向的週期（整數格）：格點編號照 per 繞，y 與 y＋per 完全同值（periodZ 用；不是把尾段跟開頭混在一起，所以整圈的成片對比一樣）
  const f = (x, y, per = 0) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const j0 = per ? ((j % per) + per) % per : j, j1 = per ? (j0 + 1) % per : j + 1;
    return lerp(lerp(h(i, j0), h(i + 1, j0), a), lerp(h(i, j1), h(i + 1, j1), a), b); };
  return (x, y, per = 0) => per ? f(x, y, per) * 0.62 + f(x * 2.13 + 7.1, y * 2 + 0.37, per * 2) * 0.38 : f(x, y) * 0.62 + f(x * 2.13 + 7.1, y * 2.13 - 3.3) * 0.38;
}

// ---------- shader ----------
const GLSL_WIND = /* glsl */`
uniform vec4 uWind;      // 風向 x、風向 z、強度、時間
uniform vec4 uGust[4];   // 陣風前緣：中心 x、中心 z、強度、寬度
uniform float uScale;    // 世界單位／公尺
vec2 windAt(vec2 p) {
  float t = uWind.w; vec2 q = p / uScale;
  float a = 0.5 * sin(q.x * 0.045 + t * 0.11) + 0.4 * sin(q.y * 0.06 - t * 0.07 + 1.7);          // 緩轉的方向場
  vec2 d = mat2(cos(a), -sin(a), sin(a), cos(a)) * uWind.xy;
  float s = 0.45 + 0.3 * sin(dot(q, vec2(0.21, 0.17)) - t * 0.9) + 0.25 * sin(dot(q, vec2(-0.13, 0.31)) - t * 1.4 + 2.0);   // 強度場
  float g = 0.;
  for (int i = 0; i < 4; i++) {                                                                // 陣風：前緣陡、後面拖尾
    float u = dot(q - uGust[i].xy, uWind.xy), w = uGust[i].w;
    g += uGust[i].z * exp(-pow(max(u, 0.) / (0.22 * w), 2.)) * exp(-pow(min(u, 0.) / w, 2.));
  }
  return d * uWind.z * (s + g * 2.4);
}
// 把高度 h 的點水平推 dsp：沿弧線倒（長度不變），再大的風也不會被拉長或鑽到地下
vec3 bendBy(vec2 dsp, float h) {
  float d = length(dsp); if (d < 1e-6 || h < 1e-6) return vec3(0.);
  float k = min(d, 0.96 * h);
  return vec3(dsp.x / d * k, sqrt(h * h - k * k) - h, dsp.y / d * k);
}`;
const GLSL_LOD = /* glsl */`
uniform vec4 uLod;     // 近層淡入的像素範圍 lo、hi；遠層 lo、hi
uniform vec3 uForce;   // 除錯用：強制 a、b（<0＝不強制）、除錯模式
uniform vec2 uCamFade;   // 離鏡頭多近開始消失、多遠才完整（世界單位）
uniform float uKeep;   // 近層超過 budget 時只留這個比例的植株用真幾何，其餘照樣用卡片（門檻不動）
vec2 lodAB(float px) {
  float a = smoothstep(uLod.x, uLod.y, px), b = smoothstep(uLod.z, uLod.w, px);
  if (uForce.x >= 0.) a = uForce.x; if (uForce.y >= 0.) b = uForce.y;
  return vec2(a, b);
}`;
const GLSL_LIGHT = /* glsl */`
uniform vec3 uSunDir, uSunCol, uSky, uGround, uShadeCol;
uniform float uSat, uGain;
uniform vec4 uStyle;    // 賽璐珞程度 0–1、明暗交界（0–1，0.5＝n·l 為 0 的地方）、交界柔邊、叢體法線比重
uniform vec4 uStyle2;   // 根部壓暗、葉尖提亮、逆光亮邊、保留
#ifdef VEG_LIT
  vec3 vegLit(vec3 albedo, vec3 N, float shadow, float hgt, vec3 wp);   // 主題自己的受光（glsl.frag 裡定義）
#endif
// N＝葉面法線（卡片層給朝上）；Nc＝叢體法線（把整叢當一團：朝太陽那半邊亮、背面暗）；hgt＝這一點在株高的幾成（0 根、1 尖）
// nl＝葉面（朝向觀者那一面）對太陽的 n·l；卡片層沒有葉面法線，傳 2. 表示用平均值
vec3 vegLight(vec3 albedo, vec3 N, vec3 Nc, vec3 V, float trans, float shadow, float nl, float hgt, vec3 wp) {
  float l = dot(albedo, vec3(0.2126, 0.7152, 0.0722)); albedo = max(vec3(0.), mix(vec3(l), albedo, uSat)) * uGain;   // 別太鮮、別太亮
  albedo *= mix(1. - uStyle2.x, 1. + uStyle2.y, hgt * hgt);
  vec3 Nm = normalize(mix(N, Nc, uStyle.w));
  #ifdef VEG_LIT
    return vegLit(albedo, Nm, shadow, hgt, wp);
  #else
  float ndl = dot(Nm, uSunDir), wrap = clamp((ndl + 0.35) / 1.35, 0., 1.);
  float back = nl > 1.5 ? 0.3 * trans : clamp(-nl, 0., 1.) * trans;                // 太陽在葉片背面＝透光（黃綠、較飽和）
  if (nl < 1.5) wrap = mix(wrap, clamp(nl, 0., 1.), 0.55 * (1. - uStyle.w));
  vec3 hemi = mix(uGround, uSky, Nm.y * 0.5 + 0.5);
  vec3 real = uSunCol * shadow * (wrap + back * 0.75 * vec3(1.05, 1.2, 0.5)) + hemi;
  if (uStyle.x <= 0.) return albedo * real * 0.31831;
  // 賽璐珞：亮面／暗面兩段，暗面是有顏色的（uShadeCol），不是變灰；逆光時葉尖一圈亮
  float q = clamp((ndl * 0.5 + 0.5 - uStyle.y) / max(uStyle.z, 1e-3) + 0.5, 0., 1.);
  float rim = uStyle2.z * trans * pow(max(dot(-V, uSunDir), 0.), 3.) * hgt;
  vec3 toon = uSunCol * shadow * (mix(uShadeCol, vec3(1.), q) + rim * vec3(1.05, 1.2, 0.5)) + (uSky + uGround) * 0.5;
  return albedo * mix(real, toon, uStyle.x) * 0.31831;
  #endif
}`;
const FRAG_HEAD = /* glsl */`
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${GLSL_LOD}
${GLSL_LIGHT}`;
const FRAG_TAIL = /* glsl */`
  // 貼著鏡頭的植株：照距離用螢幕網點抽掉（不然鏡頭旁那一株的幾片葉子會橫過半個畫面，又大又平、邊緣鋸齒）
  { float cd = distance(cameraPosition, vWp);
    if (cd < uCamFade.y && uForce.z < 1.5) { float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ign >= smoothstep(uCamFade.x, uCamFade.y, cd)) discard; } }
  if (uForce.z > 1.5) c = vec3(1.); else if (uForce.z > 0.5) c = TIER_COL;
  gl_FragColor = vec4(c, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #if defined(VEG_FOG_V)
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vFog.rgb, vFog.a);
  #elif defined(VEG_FOG)
    gl_FragColor.rgb = vegFog(gl_FragColor.rgb, vWp);
  #else
    #include <fog_fragment>
  #endif
  if (uForce.z > 1.5) gl_FragColor = vec4(1.);`;
// floor：影子裡留多少太陽光。近層 0.3（株內自遮，葉片之間有散射）；卡片層幾乎不留（它接的是建物、樹的影子，要跟地面一樣暗）
const SHADOW = (floor) => /* glsl */`
  float shadow = 1.;
  #ifdef USE_SHADOWMAP
    shadow = mix(${floor}, 1., getShadowMask());
  #endif
  #ifdef VEG_SHADE_V
    shadow *= vSh;
  #endif
  #ifdef VEG_SHADE
    shadow *= vegShade(vWp);
  #endif`;

const NEAR_VS = /* glsl */`
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec3 aCol, aC2; attribute vec4 aW, aInst; attribute vec3 aTint; attribute vec2 aLean;
uniform float uPx;
${GLSL_WIND}
${GLSL_LOD}
varying vec2 vUv; varying vec3 vCol, vC2, vN, vWp; varying vec3 vK;   // vK＝螢幕高度（像素）、AO、透光
varying vec4 vS;   // 叢體法線 xyz、株高的幾成
varying float vSh; varying vec4 vFog;
void main() {
  mat4 im = instanceMatrix;
  vec3 root = (modelMatrix * im[3]).xyz; float sy = length(im[1].xyz);
  vec4 wp = modelMatrix * im * vec4(position, 1.); float wk = 1.;
  #ifdef VEG_WARP
    { vec4 wr = vegWarp(root); wp.xyz = wr.xyz + (wp.xyz - root) * wr.w; root = wr.xyz; sy *= wr.w; wk = wr.w; }
  #endif
  vec3 wn = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vSh = 1.; vFog = vec4(0.);
  #ifdef VEG_SHADE_V
    vSh = vegShadeV(root);
  #endif
  vec3 rel = wp.xyz - root; float Hw = max(aInst.y * wk, 1e-4), hv = max(rel.y, 0.);
  vS = vec4(normalize(vec3(rel.x * 2., rel.y - 0.15 * Hw, rel.z * 2.) + 1e-5), clamp(hv / Hw, 0., 1.));
  float bend = aW.x * sy, ph = aInst.x * 6.2832;
  vec2 dsp = windAt(root.xz) * bend + uWind.xy * uWind.z * bend * 0.22 * sin(uWind.w * 2.7 + ph) + aLean * (hv * hv / Hw);
  wp.xyz += bendBy(dsp, hv);
  wp.xyz += wn * sin(uWind.w * 5.3 + aW.y * 6.2832 + ph) * 0.005 * aW.w * (0.3 + uWind.z) * uScale * smoothstep(0., 0.04, position.y);   // 葉片小幅翻動
  vUv = uv; vCol = aCol * aTint; vC2 = aC2; vN = wn; vWp = wp.xyz;
  vK = vec3(uPx * aInst.z / max(1e-3, distance(root + vec3(0., aInst.y * 0.5, 0.), cameraPosition)), aW.z, aW.w);
  #ifdef VEG_FOG_V
    vFog = vegFogV(wp.xyz);
  #endif
  vec4 worldPosition = wp; vec3 transformedNormal = normalize((viewMatrix * vec4(wn, 0.)).xyz);
  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
  #include <fog_vertex>
  if (aInst.x >= lodAB(vK.x).x || aInst.w >= uKeep) gl_Position = vec4(2., 2., 2., 1.);   // 交接是整株切換、每株門檻不同（不用螢幕網點，近看才不會有篩孔）
}`;
const NEAR_FS = /* glsl */`
${FRAG_HEAD}
#define TIER_COL vec3(.9, .15, .1)
uniform sampler2D uAtlas; uniform float uScale;
varying vec2 vUv; varying vec3 vCol, vC2, vN, vWp; varying vec3 vK; varying vec4 vS; varying float vSh; varying vec4 vFog;
void main() {
  vec4 tx = texture2D(uAtlas, vUv);
  #ifdef VEG_A2C
    float alpha = clamp((tx.a - 0.5) / max(fwidth(tx.a), 1e-4) + 0.5, 0., 1.); if (alpha < 0.04) discard;
  #else
    float alpha = 1.; if (tx.a < 0.5) discard;
  #endif
  vec3 V = normalize(cameraPosition - vWp), n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec3 N = normalize(mix(vec3(0., 1., 0.), n, 0.6));
  ${SHADOW('0.3')}
  vec3 albedo = mix(vCol, vC2, tx.g) * min(1.5, pow(tx.r / 0.75, 1.5)) * mix(0.5, 1., vK.y);
  vec3 c = vegLight(albedo, N, normalize(vS.xyz), V, vK.z, shadow, dot(n, uSunDir), vS.w, vWp);
  c += uSunCol * shadow * pow(max(dot(reflect(-uSunDir, n), V), 0.), 14.) * 0.07 * vK.z * smoothstep(0.5, 0.9, tx.r);   // 葉面一點蠟質反光
  ${FRAG_TAIL}
}`;
// 烘替身用：不打光、不吹風，只輸出底色（開根號存，省 8 位元的暗部精度）與輪廓
const BAKE_VS = /* glsl */`
attribute vec3 aCol, aC2; attribute vec4 aW; varying vec2 vUv; varying vec3 vCol, vC2; varying float vAo;
void main() { vUv = uv; vCol = aCol; vC2 = aC2; vAo = aW.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const BAKE_FS = /* glsl */`
uniform sampler2D uAtlas; varying vec2 vUv; varying vec3 vCol, vC2; varying float vAo;
void main() { vec4 tx = texture2D(uAtlas, vUv); if (tx.a < 0.5) discard;
  gl_FragColor = vec4(sqrt(mix(vCol, vC2, tx.g) * min(1.5, pow(tx.r / 0.75, 1.5)) * mix(0.5, 1., vAo)), 1.); }`;

// 中、遠層共用：aRoot＝根 xyz＋轉角；aDim＝半徑、高、貼圖格、俯視卡高度比；aExt＝柔軟度、亂數；position.z＝卡片編號（0、1 側視，2 俯視）
const CARD_VS = /* glsl */`
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
attribute vec4 aRoot, aDim; attribute vec3 aExt; attribute vec3 aTint; attribute vec3 aLean;   // aLean＝倒向 xz、抽稀用的亂數
uniform float uPx; uniform vec4 uGrid; uniform vec2 uCull;   // 遠層：螢幕上小於這個像素範圍的株逐漸不畫   // 格數 x、y；每格邊界留白（uv）
${GLSL_WIND}
${GLSL_LOD}
varying vec2 vUv; varying vec3 vTint, vWp; varying vec4 vK;   // vK＝螢幕高度、卡片編號、俯視權重、亂數
varying vec4 vS; varying float vSh; varying vec4 vFog;
void main() {
  vec3 root = (modelMatrix * vec4(aRoot.xyz, 1.)).xyz; float R = aDim.x, H = aDim.y, card = position.z;
  #ifdef VEG_WARP
    { vec4 wr = vegWarp(root); root = wr.xyz; R *= wr.w; H *= wr.w; }
  #endif
  vec3 toCam = cameraPosition - (root + vec3(0., H * 0.5, 0.)); float dist = max(1e-3, length(toCam));
  vec3 fwd = normalize(vec3(toCam.x, 0., toCam.z) + 1e-5); float sinE = toCam.y / dist;
  float c = cos(aRoot.w), s = -sin(aRoot.w);   // 跟近層 three 的 Y 軸旋轉同向
  vec3 p; vec2 cell = vec2(mod(aDim.z, uGrid.x), floor(aDim.z / uGrid.x)); float u = position.x * 0.5 + 0.5, v = position.y;
  #ifdef VEG_FAR
    R *= VEG_FAR_WIDEN * (1. + 0.9 * clamp(sinE, 0., 0.5));
    vec3 side = vec3(fwd.z, 0., -fwd.x); float tilt = 0.75 * asin(clamp(sinE, 0., 1.));   // 高機位時卡片往後倒，還是面向鏡頭
    vec3 up = vec3(0., cos(tilt), 0.) - fwd * sin(tilt);
    if (fract(aExt.y * 5.17 + 0.43) < smoothstep(0.3, 0.75, sinE)) {   // 仰角高：一部分改用俯視圖平放（真的佔地面積）
      p = root + (side * position.x - fwd * (v * 2. - 1.)) * R * 0.54 + vec3(0., aDim.w * H, 0.); cell.x += 1.; card = 2.;
    } else p = root + side * position.x * R + up * v * H;
  #else
    if (card > 1.5) { p = root + vec3(c * position.x - s * position.y, 0., s * position.x + c * position.y) * R + vec3(0., aDim.w * H, 0.); u = position.x * 0.5 + 0.5; v = 0.5 - position.y * 0.5; cell.x += 1.; }
    else {
      #ifdef VEG_MID1
        vec3 ax = vec3(fwd.z, 0., -fwd.x);   // 單卡：朝鏡頭（只繞 Y 軸）
      #else
        vec3 ax = card < 0.5 ? vec3(c, 0., s) : vec3(-s, 0., c);
      #endif
      p = root + ax * position.x * R + vec3(0., v * H, 0.); }
  #endif
  float hh = card > 1.5 ? aDim.w : v, bend = hh * hh * H * aExt.x;   // （遠層平放的那種 card 也是 2）
  { vec3 rel = p - root + fwd * R * 0.7 * (card > 1.5 ? 0. : 1. - position.x * position.x);   // 卡片是平的：中間往鏡頭鼓出去，才有亮暗面
    vS = vec4(normalize(vec3(rel.x * 2., rel.y - 0.15 * H, rel.z * 2.) + 1e-5), hh); }
  vec2 dsp = windAt(root.xz) * bend + uWind.xy * uWind.z * bend * 0.22 * sin(uWind.w * 2.7 + aExt.y * 6.2832) + aLean.xy * (hh * hh * H);
  p += bendBy(dsp, hh * H);
  vUv = (cell + uGrid.zw + vec2(u, v) * (1. - 2. * uGrid.zw)) / uGrid.xy; vTint = aTint; vWp = p;
  vK = vec4(uPx * aExt.z / dist, card, smoothstep(0.35, 0.8, sinE), aExt.y);
  vSh = 1.; vFog = vec4(0.);
  #ifdef VEG_SHADE_V
    vSh = vegShadeV(root);
  #endif
  #ifdef VEG_FOG_V
    vFog = vegFogV(p);
  #endif
  vec4 worldPosition = vec4(p, 1.); vec3 transformedNormal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  vec4 mvPosition = viewMatrix * worldPosition; gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
  #include <fog_vertex>
  vec2 ab = lodAB(vK.x); float rnd = aExt.y, r2 = fract(rnd * 7.31 + 0.137);
  #ifdef VEG_FAR
    float rf = fract(rnd * 13.7 + 0.31);
    if (rf < ab.y || rf >= smoothstep(uCull.x, uCull.y, vK.x) * 1.001) gl_Position = vec4(2., 2., 2., 1.);
  #else
    bool hide = (rnd < ab.x && aLean.z < uKeep) || rnd >= ab.y;   // 近層沒收的（抽稀掉的）留給卡片
    if (card > 1.5) hide = hide || r2 >= vK.z; else hide = hide || r2 < vK.z * 0.55;   // 仰角高＝俯視卡出來、側視卡抽掉一部分
    if (hide) gl_Position = vec4(2., 2., 2., 1.);
  #endif
}`;
const CARD_FS = /* glsl */`
${FRAG_HEAD}
uniform sampler2D uImp; uniform float uCut, uCardK;
varying vec2 vUv; varying vec3 vTint, vWp; varying vec4 vK; varying vec4 vS; varying float vSh; varying vec4 vFog;
void main() {
  vec4 tx = texture2D(uImp, vUv);
  #ifdef VEG_A2C
    float alpha = clamp((tx.a - uCut) / max(fwidth(tx.a), 1e-4) + 0.5, 0., 1.); if (alpha < 0.04) discard;
  #else
    float alpha = 1.; if (tx.a < uCut) discard;
  #endif
  #ifdef VEG_FAR
    #define TIER_COL vec3(.15, .3, .95)
  #else
    #define TIER_COL vec3(.15, .8, .2)
  #endif
  vec3 V = normalize(cameraPosition - vWp);
  ${SHADOW('0.06')}
  vec3 c = vegLight(tx.rgb * tx.rgb * vTint * uCardK * vec3(0.97, 1., 1.24), vec3(0., 1., 0.), normalize(vS.xyz), V, 0.8, shadow, 2., vS.w, vWp);   // uCardK：卡片沒有逐葉受光與株內自遮，用量出來的係數對齊近層（check.py --lod）
  ${FRAG_TAIL}
}`;

const IMP_COLS = 8, IMP_CELL = 256, IMP_GUT = 5;

// 受光風格。主題也可以直接給物件蓋掉其中幾項：style: { ...STYLES.toon, shade: [0.3, 0.5, 0.6] }
//   toon 賽璐珞程度｜edge 明暗交界｜soft 交界柔邊｜clump 叢體法線比重（整叢的亮面／暗面）｜shade 暗面留多少太陽色（有顏色的影子）
//   rootDark 根部壓暗｜tipLight 葉尖提亮｜rim 逆光亮邊
export const STYLES = {
  real: { toon: 0, edge: 0.5, soft: 0.25, clump: 0.3, shade: [0.3, 0.36, 0.45], rootDark: 0, tipLight: 0, rim: 0 },
  toon: { toon: 1, edge: 0.52, soft: 0.07, clump: 0.85, shade: [0.34, 0.5, 0.62], rootDark: 0.5, tipLight: 0.3, rim: 0.6 },
};

// 地面染色（建議做法）：貼進主題地面材質的片段著色器，uniform 用 veg.ground.uniforms。
//   alb = vegGround(alb, 這一點在 bounds 座標系的 xz);
// 叢下＝植被平均色壓暗（像葉子底下的陰影層），不拿地面原本的亮度去乘 —— 舊公式（底色亮度 × 植被色 × 3.4）會把地面貼圖的亮點放大成黃綠雜點。
// uVegGround＝(強度 0–1, 叢下亮度, z 方向週期 1／0)
export const VEG_GROUND_GLSL = /* glsl */`
uniform sampler2D uVegMap; uniform vec4 uVegRect; uniform vec3 uVegGround;
vec4 vegGroundAt(vec2 xz) {
  vec2 uv = (xz - uVegRect.xy) * uVegRect.zw;
  float inside = step(0., uv.x) * step(uv.x, 1.) * max(uVegGround.z, step(0., uv.y) * step(uv.y, 1.));
  vec4 gm = texture2D(uVegMap, uv); gm.a = smoothstep(0.06, 0.6, gm.a) * inside; return gm;
}
vec3 vegGround(vec3 alb, vec2 xz) {
  vec4 gm = vegGroundAt(xz);
  return mix(alb, gm.rgb * vec3(0.6, 0.9, 0.62) * uVegGround.y, gm.a * uVegGround.x);   // 葉子底下的影子偏冷綠，不是葉色直接壓暗（那樣是橄欖黃）
}`;

/**
 * 把一塊地填上雜草與地被。
 * @param {object} o
 *   renderer, camera        必填
 *   bounds [x0,z0,x1,z1]    必填；世界座標
 *   heightAt (x,z)→y        必填
 *   density (x,z)→0–1       選配；哪裡要長（預設全長）。也可用 masks.polygon／image／slope 產生
 *   edge (x,z)→公尺         選配；離「邊」（路、溪、牆腳）多遠：邊上又高又密，0 附近被踩禿
 *   heightScale (x,z)→0–1   選配；這裡的植株高度倍率（例：建物會蓋上去的地方只留矮草）
 *   preset '田埂'｜'路邊'｜'溪畔'，或 mix { bidens: 3, imperata: 1 }
 *   month 1–12；lushness 0–1 茂密度；wear 0–1 髒舊度（枯葉、禿塊、枯物）
 *   scale  世界單位／公尺（微縮場景用，例 0.35）；seed；budget 近層三角形上限
 *   shadows 接 three 的陰影（要 renderer.shadowMap.enabled）；castShadow 近層投影；a2c 用 alpha-to-coverage（畫進 MSAA 目標時開；沒有 MSAA 就關，省填色）
 *   —— 0.2.0 ——
 *   style 'real'｜'toon'｜{ toon, edge, soft, clump, shade, rootDark, tipLight, rim }   受光風格（見 STYLES）
 *   glsl { vert, frag }     vert：vec4 vegWarp(vec3 root)、float vegShadeV(vec3 root)（整株一個影子值，逐頂點算，便宜）、vec4 vegFogV(vec3 wp)（霧色 rgb＋濃度 a，逐頂點）；
 *                           frag（逐像素，貴，大片近景葉片時每格多 1–2 ms）：vec3 vegLit(vec3 albedo, vec3 N, float shadow, float hgt, vec3 wp)（整段受光換成主題的）、
 *                           float vegShade(vec3 wp)（乘進影子：樹影、雲影）、vec3 vegFog(vec3 c, vec3 wp)（取代 scene.fog）；uniforms＝主題的 uniform
 *   periodZ                 z 方向週期（＝bounds 的 z 長度）：撒點、噪聲、地面圖首尾相接，分層距離照週期繞；cull:false 不做視錐剔除
 *   lod { near:[lo,hi], far:[lo,hi], cull:[lo,hi], minKeep }   cull＝遠層小於幾像素就不畫（預設 [1.2,2.6]；遠處一大片交給地面染色的主題可以給 [4,8]，省填色）；   近／遠層交接的螢幕大小（像素）。預設 near [64,80]：1080p 下 3 公尺外 25 公分高的草還是真幾何
 *   budget                  近層三角形上限：超過先抽稀（剩下的株用卡片補），抽到 minKeep 還不夠才把門檻往上推
 *   grade { green:'#hex', amount, sat, dry:'#hex' }   主題調色：盛期葉色往 green 靠（保留物種間的明暗差）、飽和度倍率、枯色
 *   dryness 0–2             枯的程度倍率（1＝照物候資料；0＝常綠；12 月想要一片枯黃給 1.5）；flowers／plumes 花與穗的數量倍率；flowerSize 花的大小倍率
 *   detail 0.2–1            近層幾何的葉片數倍率（葉寬自動補回覆蓋）；bladeWidth 葉寬倍率；plantScale 整株大小倍率；clump 0–1 成叢起伏
 *   heightCap (x,z)→公尺    這裡植株最高多高（設施旁；masks.clearance() 可產生）：高草的機率跟著降，不是把芒草壓成侏儒
 *   lean (x,z)→[dx,dz]      往哪邊倒、倒幾成（1＝葉尖橫移一個株高）：牆頂的草垂過牆緣
 *   camFade [近, 遠]         離鏡頭「近」公尺以內的葉片完全不畫、「遠」公尺外才完整，中間用螢幕網點淡出（預設 [0.4, 1.2]，會乘 scale；false＝關）
 *   keepOut [{x,z,r}｜{a,b,r}…]  淨空區（固定鏡頭的位置或鏡頭路線）：r 以內不長，外圍 2 公尺內的植株限高，長葉不會伸進鏡頭前
 *   verge 公尺               路緣矮草帶的寬度（要給 edge）：邊上 0–verge 是又矮又密的短草夾乾黃斑、邊線不規則；外側的高草往路這邊倒。preset 可以自帶
 *   bias (x,z)→{物種:倍率}   分區換配方（同一次 fillVegetation 裡坡面多芒草、護欄邊多矮草）
 *   cards 'cross'｜'single'  中層每株幾張側視卡；groundMapSize 地面圖解析度（長邊，預設 256）
 */
export function fillVegetation(o) {
  const { renderer, camera, bounds, heightAt } = o;
  if (!renderer || !camera || !bounds || !heightAt) throw new Error('veg: renderer、camera、bounds、heightAt 必填');
  const preset = typeof o.preset === 'string' ? PRESETS[o.preset] : (o.preset || {});
  if (typeof o.preset === 'string' && !preset) throw new Error('veg: 沒有這個 preset「' + o.preset + '」，有：' + Object.keys(PRESETS).join('、'));
  const cfg = { density: () => 1, edge: null, lushness: 0.7, wear: 0.5, seed: 1, budget: 600000, scale: 1, cell: 4,   /* cell＝分桶格子邊長（公尺） */ shadows: false, castShadow: false, a2c: true,
    maxPlants: 160000, farKeep: 0.34, perM2: preset.perM2 ?? 22, bare: preset.bare ?? 0.15, edgeBoost: preset.edgeBoost ?? 1.6, mown: preset.mown ?? 0.3,
    sat: null, gain: 1.0, dryness: preset.dryness ?? 1, grade: preset.grade, verge: preset.verge ?? 0, detail: 1, bladeWidth: 1, plantScale: 1, clump: 0, cards: 'cross', groundMapSize: 256, ...o, mix: o.mix || preset.mix };
  const ST = { ...STYLES.real, ...(typeof o.style === 'string' ? STYLES[o.style] : o.style || {}) };
  if (typeof o.style === 'string' && !STYLES[o.style]) throw new Error('veg: 沒有這個 style「' + o.style + '」，有：' + Object.keys(STYLES).join('、'));
  const LOD = { near: [64, 80], far: [20, 26], cull: [1.2, 2.6], minKeep: 0.1, ...(o.lod || {}) };
  if (cfg.keepOut) {
    const ko = masks.keepOut(cfg.keepOut), kc = masks.clearance(cfg.keepOut.map((it) => ({ ...it, h: it.h ?? 0.25 * cfg.scale, max: it.max ?? 1.2 * cfg.scale })), 2 * cfg.scale), d0 = cfg.density, c0 = cfg.heightCap;
    cfg.density = (x, z) => d0(x, z) * ko(x, z); cfg.heightCap = (x, z) => Math.min(c0 ? c0(x, z) : Infinity, kc(x, z));
  }
  if (cfg.periodZ && Math.abs(cfg.periodZ - (bounds[3] - bounds[1])) > 1e-6) throw new Error('veg: periodZ 要等於 bounds 的 z 長度');
  if (!cfg.mix) throw new Error('veg: 要給 preset 或 mix');
  let month = clamp(Math.round(o.month ?? (new Date().getMonth() + 1)), 1, 12);
  const names = Object.keys(cfg.mix).filter((k) => cfg.mix[k] > 0);
  for (const k of names) if (!SPECIES[k]) throw new Error('veg: 沒有這個物種 ' + k + '，有：' + Object.keys(SPECIES).join('、'));
  const atlas = makeAtlas(), group = new THREE.Group(); group.name = 'veg';
  const [x0, z0, x1, z1] = bounds, SC = cfg.scale, CELL = cfg.cell * SC;
  const NX = Math.max(1, Math.ceil((x1 - x0) / CELL)), NZ = Math.max(1, Math.ceil((z1 - z0) / CELL)), NC = NX * NZ, NSV = names.length * VARIANTS;

  // ---- 共用 uniform ----
  const U = {
    uAtlas: { value: atlas.texture }, uImp: { value: null }, uCut: { value: o.cardCut ?? 0.405 }, uCardK: { value: 0.6 },
    uWind: { value: new THREE.Vector4(1, 0, 0.25, 0) }, uGust: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 6)) }, uScale: { value: SC },
    uPx: { value: 1000 }, uLod: { value: new THREE.Vector4(LOD.near[0], LOD.near[1], LOD.far[0], LOD.far[1]) }, uForce: { value: new THREE.Vector3(-1, -1, 0) }, uKeep: { value: 1 }, uCull: { value: new THREE.Vector2(LOD.cull[0], LOD.cull[1]) }, uCamFade: { value: new THREE.Vector2(...(o.camFade === false ? [-2, -1] : (o.camFade || [0.4, 1.2]).map((v) => v * (o.scale || 1)))) },
    uStyle: { value: new THREE.Vector4(ST.toon, ST.edge, ST.soft, ST.clump) }, uStyle2: { value: new THREE.Vector4(ST.rootDark, ST.tipLight, ST.rim, 0) }, uShadeCol: { value: new THREE.Color(...ST.shade) },
    uGrid: { value: new THREE.Vector4(IMP_COLS, 1, IMP_GUT / IMP_CELL, IMP_GUT / IMP_CELL) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(3, 2.8, 2.5) },
    uSky: { value: new THREE.Color(0.6, 0.7, 0.9) }, uGround: { value: new THREE.Color(0.3, 0.26, 0.18) }, uSat: { value: cfg.sat ?? 0.72 + 0.34 * cfg.lushness }, uGain: { value: cfg.gain },
  };
  const G = cfg.glsl || {}, hook = (src, code) => code ? src.replace('void main() {', code + '\nvoid main() {') : src;
  const hookDefs = { ...(G.vert && /vegWarp/.test(G.vert) ? { VEG_WARP: 1 } : {}), ...(G.frag && /vegShade\(/.test(G.frag) ? { VEG_SHADE: 1 } : {}), ...(G.frag && /vegFog\(/.test(G.frag) ? { VEG_FOG: 1 } : {}), ...(G.frag && /vegLit/.test(G.frag) ? { VEG_LIT: 1 } : {}),
    ...(G.vert && /vegShadeV/.test(G.vert) ? { VEG_SHADE_V: 1 } : {}), ...(G.vert && /vegFogV/.test(G.vert) ? { VEG_FOG_V: 1 } : {}) };
  const mk = (vs, fs, defines = {}) => {
    const m = new THREE.ShaderMaterial({ vertexShader: hook(vs, G.vert), fragmentShader: hook(fs, G.frag), side: THREE.DoubleSide, fog: true, lights: true,
      defines: { ...(cfg.a2c ? { VEG_A2C: 1 } : {}), ...hookDefs, ...defines }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights])), ...U, ...(cfg.uniforms || {}) } });
    m.alphaToCoverage = !!cfg.a2c; return m;
  };
  const farWiden = (1 / Math.sqrt(cfg.farKeep) * 1.3).toFixed(3);
  U.uCardK.value = cfg.cardGain ?? (cfg.castShadow ? 0.532 : 0.602);
  const SINGLE = cfg.cards === 'single';
  const matNear = mk(NEAR_VS, NEAR_FS), matMid = mk(CARD_VS, CARD_FS, SINGLE ? { VEG_MID1: 1 } : {}), matFar = mk(CARD_VS, CARD_FS, { VEG_FAR: 1, VEG_FAR_WIDEN: farWiden });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide });
  // 穗（plants.js 把相位 +2 當記號）不投影：它是一張寬寬的鏤空貼圖，影子會變成一塊塊長方形
  depthMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aW; varying float vHead;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHead = aW.y;');
    sh.fragmentShader = 'varying float vHead;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vHead > 1.5) discard;\n  #include <clipping_planes_fragment>');
  };

  // ---- 撒點（只做一次；換月份不重撒，植株位置才不會跳） ----
  const P = scatter();
  function scatter() {
    const r = rng(cfg.seed * 7919 + 13), nBare = noise2(cfg.seed + 11), nDry = noise2(cfg.seed + 23), nDrift = names.map((_, i) => noise2(cfg.seed * 31 + i * 101 + 5));
    const lushK = 0.1 + 1.3 * cfg.lushness;   // 0.1.0 是 0.45＋0.8×：lushness 0.05 還有一半的株數，看起來一樣密
    let step = SC / Math.sqrt(cfg.perM2 * lushK);
    // 株數上限照「真的會長的面積」估（0.1.0 用整個 bounds：長條形、中間是路的地塊，密度會被白白砍半）
    let vegFrac = 0; for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) vegFrac += clamp(cfg.density(x0 + (i + 0.5) / 24 * (x1 - x0), z0 + (j + 0.5) / 24 * (z1 - z0))) > 0.02 ? 1 / 576 : 0;
    const area = (x1 - x0) * (z1 - z0) * Math.max(0.05, vegFrac * 1.15); if (area / (step * step) > cfg.maxPlants * 1.6) step = Math.sqrt(area / (cfg.maxPlants * 1.6));
    const PZ = cfg.periodZ ? cfg.periodZ / SC : 0;   // 週期（公尺）：格子剛好整除，噪聲格點照週期繞
    if (PZ) step = (z1 - z0) / Math.max(1, Math.round((z1 - z0) / step));
    const thr = cfg.bare * (0.55 + 0.9 * cfg.wear) * clamp((1 - cfg.lushness) / 0.3, 0, 1.6);   // lushness 1＝沒有禿塊   // 噪聲低於這個值的地方禿
    const out = [], wts = new Float32Array(names.length);
    for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) {
      const px = x + r() * step, pz = z + r() * step; if (px >= x1 || pz >= z1) continue;   // 整格抖動：不留格線
      let acc = clamp(cfg.density(px, pz)); if (acc <= 0) { r(); continue; }
      const mx = px / SC, mz = pz / SC;
      // 週期：噪聲在 z 方向取整數個格、格點照週期繞（整圈對比一致；0.1.0 是把最後三成跟開頭混在一起，那段的成片感會變淡）
      const nz = (fn, ax, k, oz) => { if (!PZ) return fn(ax, mz * k + oz); const per = Math.max(1, Math.round(PZ * k)); return fn(ax, (pz - z0) / (z1 - z0) * per + oz, per); };
      let cap = cfg.heightCap ? cfg.heightCap(px, pz) / SC : Infinity; const bias = cfg.bias ? cfg.bias(px, pz) : null;
      // 邊緣不是一條線：加低頻噪聲，雜草一坨一坨往路上長
      const e = cfg.edge ? Math.max(0, cfg.edge(px, pz) / SC + (nz(nBare, mx * 1.1 + 40, 1.1, 0) - 0.5) * 0.5) : 9;
      let tramp = 1 - sstep(0.0, 0.32, e); const band = sstep(0.12, 0.5, e) * (1 - sstep(1.0, 2.6, e));
      // 路緣的矮草帶（verge，公尺）：邊上不是禿土，是一條被踩／被割矮的短草，寬度不規則、夾乾黃斑；過了這條才是高草，高草往路這邊倒
      let inV = 0, vg = 0;
      if (cfg.verge && cfg.edge) { vg = cfg.verge * (0.5 + 1.0 * nz(nBare, mx * 0.6 + 71, 0.6, 3)); inV = 1 - sstep(vg * 0.8, vg * 1.15 + 0.03, e); tramp = 1 - sstep(0.0, 0.05, e); if (inV > 0.3) cap = Math.min(cap, 0.15 + 0.14 * (1 - inV)); }
      acc *= sstep(thr - 0.07, thr + 0.07, nz(nBare, mx * 0.16, 0.16, 0) * 0.75 + nz(nBare, mx * 0.9 + 9, 0.9, 0) * 0.25) * (1 - 0.8 * tramp) * (0.75 + 0.25 * band * cfg.edgeBoost);
      if (r() > acc) continue;
      let sum = 0;
      for (let i = 0; i < names.length; i++) {
        const sp = SPECIES[names[i]], hb = sp.habitat, n = nz(nDrift[i], mx * 0.13 + i * 3.7, 0.13, -i * 1.9) * 0.7 + nz(nDrift[i], mx * 0.5, 0.5, i) * 0.3;
        let w = cfg.mix[names[i]] * lerp(1, sstep(0.5, 0.66, n) * 3.2 + 0.02, sp.drift);                     // 成片：各物種自己的低頻噪聲
        w *= lerp(1, hb.trample * hb.trample * 2.2 + 0.03, tramp) * (1 + hb.edge * band * (cfg.edgeBoost - 1) * 1.2);
        if (sp.arch === 'litter') w *= (0.4 + 1.2 * cfg.wear) * Math.min(1, cfg.dryness);
        else if (cap < 100) { const q = clamp(cap / (sp.h[1] * 0.6), 0.03, 1); w *= q * q; }   // 設施旁：長不到這麼高的地方，高草讓位給矮草
        if (bias && bias[names[i]] != null) w *= bias[names[i]];
        if (sp.h[1] > 1) w *= clamp(cfg.lushness * 2.2, 0.08, 1);   // 稀疏的地（lushness 低）長不出大叢芒草
        wts[i] = w; sum += w;
      }
      let pick = r() * sum, si = 0; for (; si < names.length - 1; si++) { pick -= wts[si]; if (pick <= 0) break; }
      const sp = SPECIES[names[si]], tall = sp.arch === 'tuft' || sp.arch === 'herb';
      let s = lerp(sp.h[0] / sp.h[1], 1, Math.pow(r(), 0.8));
      s *= (0.4 + 0.95 * sstep(0.25, 0.75, nz(nDry, mx * 0.09 - 7, 0.09, 2))) * (1 - 0.72 * tramp)   /* 低頻的長勢：一段高、一段矮 */ * (1 + 0.3 * band * (cfg.edgeBoost - 1)) * (tall ? 1 - cfg.mown * 0.4 * (0.5 + r() * 0.5) : 1) * (0.55 + 0.64 * cfg.lushness) * SC * (cfg.heightScale ? clamp(cfg.heightScale(px, pz), 0.05, 1) : 1) * cfg.plantScale;
      let capK = 1;
      if (cfg.clump) s *= 1 + cfg.clump * 1.4 * (nz(nBare, mx * 0.75 + 17, 0.75, 5) - 0.5);                  // 成叢：鄰近的植株一起高、一起矮，輪廓才有起伏
      if (cap < 100) { const hEst = sp.h[1] * sp.height[month - 1] * s / SC, lim = cap * (0.65 + 0.35 * r()); if (hEst > lim) { capK = lim / hEst; s *= Math.sqrt(capK); } }   // 限高＝壓矮，不是整株縮小：寬度只縮一半（被割過、被踩過的草是矮而寬的）
      const dryP = sstep(0.45, 0.8, nz(nDry, mx * 0.2 + 3, 0.2, 0)) * (0.3 + cfg.wear) * Math.min(1.5, cfg.dryness) + inV * 1.1 * sstep(0.42, 0.7, nz(nDry, mx * 0.55 + 9, 0.55, 4)), br = 0.8 + 0.3 * r();   // 枯黃斑塊（低頻）
      let ln = cfg.lean ? cfg.lean(px, pz) : null;
      if (!ln && vg && tall && e < vg + 1.8) { const h = 0.25 * SC, gx = cfg.edge(px + h, pz) - cfg.edge(px - h, pz), gz = cfg.edge(px, pz + h) - cfg.edge(px, pz - h), gl = Math.hypot(gx, gz), k = 0.3 * (1 - sstep(vg, vg + 1.8, e)) * (1 - inV); if (gl > 1e-6) ln = [-gx / gl * k, -gz / gl * k]; }
      out.push({ x: px, y: heightAt(px, pz), z: pz, yaw: r() * 6.2832, s, sy: s * Math.sqrt(capK) * (0.85 + 0.3 * r()), sv: si * VARIANTS + (r() * VARIANTS | 0),
        tr: br * (1 + 0.42 * dryP), tg: br * (1 + 0.12 * dryP), tb: br * (1 - 0.35 * dryP), rnd: r(), lx: ln ? ln[0] : 0, lz: ln ? ln[1] : 0 });
    }
    if (out.length > cfg.maxPlants) { for (let i = out.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0;[out[i], out[j]] = [out[j], out[i]]; } out.length = cfg.maxPlants; }
    for (const p of out) p.cell = clamp(Math.floor((p.z - z0) / CELL), 0, NZ - 1) * NX + clamp(Math.floor((p.x - x0) / CELL), 0, NX - 1);
    out.sort((a, b) => (a.sv - b.sv) || (a.cell - b.cell));
    return out;
  }
  const N = P.length;
  // (sv, cell) → 連續的一段
  const rStart = new Int32Array(NSV * NC + 1), svStart = new Int32Array(NSV + 1);
  { let k = 0; for (let key = 0; key <= NSV * NC; key++) { while (k < N && P[k].sv * NC + P[k].cell < key) k++; rStart[key] = k; } for (let s = 0; s <= NSV; s++) svStart[s] = rStart[s * NC]; }
  const farIdx = [], fStart = new Int32Array(NSV * NC + 1);
  { let key = 0; for (let k = 0; k < N; k++) { const kk = P[k].sv * NC + P[k].cell; while (key <= kk) fStart[key++] = farIdx.length; if (P[k].rnd < cfg.farKeep) farIdx.push(k); } while (key <= NSV * NC) fStart[key++] = farIdx.length; }
  const cellC = new Float32Array(NC * 3);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const cx = x0 + (i + 0.5) * CELL, cz = z0 + (j + 0.5) * CELL; cellC.set([cx, heightAt(cx, cz), cz], (j * NX + i) * 3); }

  // ---- 依月份建的東西：變體幾何、替身貼圖集、各層網格 ----
  let V = [], imp = null, near = [], mid = null, far = null, groundMap = null, bakeMs = 0, src = null;
  const groundU = { uVegMap: { value: null }, uVegRect: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) }, uVegGround: { value: new THREE.Vector3(1, 0.5, cfg.periodZ ? 1 : 0) } };
  const quad = (cards) => {
    const pos = [], idx = [];
    cards.forEach((c, k) => { const b = k * 4; if (c === 2) pos.push(-1, -1, 2, 1, -1, 2, 1, 1, 2, -1, 1, 2); else pos.push(-1, 0, c, 1, 0, c, 1, 1, c, -1, 1, c); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
  };
  function build() {
    const t0 = performance.now();
    V = []; for (const nm of names) for (let v = 0; v < VARIANTS; v++) V.push({ sp: SPECIES[nm], ...buildVariant(SPECIES[nm], v, { month, lushness: cfg.lushness, wear: cfg.wear, seed: cfg.seed, dryness: cfg.dryness, grade: cfg.grade, detail: cfg.detail, bladeWidth: cfg.bladeWidth, flowers: cfg.flowers, plumes: cfg.plumes, flowerSize: cfg.flowerSize }) });
    // 替身貼圖集：每個變體兩格（側視、俯視）
    const rows = Math.ceil(NSV * 2 / IMP_COLS), W = IMP_COLS * IMP_CELL, Hh = rows * IMP_CELL;
    imp = new THREE.WebGLRenderTarget(W, Hh, { samples: 4, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    imp.texture.anisotropy = 4; U.uImp.value = imp.texture; U.uGrid.value.y = rows;
    const bakeMat = new THREE.ShaderMaterial({ vertexShader: BAKE_VS, fragmentShader: BAKE_FS, uniforms: { uAtlas: U.uAtlas }, side: THREE.DoubleSide });
    const bs = new THREE.Scene(), bm = new THREE.Mesh(V[0].geometry, bakeMat), oc = new THREE.OrthographicCamera(); bm.frustumCulled = false; bs.add(bm);
    const save = { rt: renderer.getRenderTarget(), ac: renderer.autoClear, cc: renderer.getClearColor(new THREE.Color()), ca: renderer.getClearAlpha(), tm: renderer.toneMapping, sm: renderer.shadowMap.autoUpdate };
    renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false; imp.scissorTest = true; renderer.setRenderTarget(imp);
    V.forEach((v, i) => {
      bm.geometry = v.geometry;
      for (let view = 0; view < 2; view++) {
        const c = i * 2 + view, cx = c % IMP_COLS, cy = Math.floor(c / IMP_COLS), g = IMP_GUT, R = v.R, H = v.H;
        imp.viewport.set(cx * IMP_CELL, cy * IMP_CELL, IMP_CELL, IMP_CELL); imp.scissor.set(cx * IMP_CELL, cy * IMP_CELL, IMP_CELL, IMP_CELL);
        renderer.setRenderTarget(imp);
        // 透明處填平均色（alpha 0），縮小時邊緣才不滲黑。不能用 renderer.setClearColor：它會把顏色乘上 alpha 變成黑的
        renderer.state.buffers.color.setClear(Math.sqrt(v.mean[0]), Math.sqrt(v.mean[1]), Math.sqrt(v.mean[2]), 0, false); renderer.clear();
        imp.viewport.set(cx * IMP_CELL + g, cy * IMP_CELL + g, IMP_CELL - 2 * g, IMP_CELL - 2 * g); renderer.setRenderTarget(imp);
        if (view === 0) { oc.left = -R; oc.right = R; oc.bottom = 0; oc.top = H; oc.near = 0.01; oc.far = R * 4 + 1; oc.position.set(0, 0, R * 2 + 0.5); oc.rotation.set(0, 0, 0); }
        else { oc.left = -R; oc.right = R; oc.bottom = -R; oc.top = R; oc.near = 0.01; oc.far = H * 2 + 2; oc.position.set(0, H + 1, 0); oc.up.set(0, 0, -1); oc.lookAt(0, 0, 0); }
        oc.updateProjectionMatrix(); oc.updateMatrixWorld(true);
        renderer.render(bs, oc);
      }
    });
    imp.scissorTest = false; imp.viewport.set(0, 0, W, Hh); imp.scissor.set(0, 0, W, Hh);
    renderer.setRenderTarget(save.rt); renderer.autoClear = save.ac; renderer.setClearColor(save.cc, save.ca); renderer.toneMapping = save.tm; renderer.shadowMap.autoUpdate = save.sm;
    bakeMat.dispose();

    // 每株的實例資料（照 (sv, cell) 排好，分層時整段複製）
    src = { mat: new Float32Array(N * 16), inst: new Float32Array(N * 4), tint: new Float32Array(N * 3), root: new Float32Array(N * 4), dim: new Float32Array(N * 4), ext: new Float32Array(N * 3), lean: new Float32Array(N * 2), lean3: new Float32Array(N * 3) };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const hmin = new Float32Array(NSV).fill(1e9), hmax = new Float32Array(NSV), hmean = new Float32Array(NSV), hcnt = new Float32Array(NSV);
    for (let k = 0; k < N; k++) {
      const p = P[k], v = V[p.sv], lean = v.sp.arch === 'herb' ? 0.3 : 0.07;
      e.set((p.rnd - 0.5) * lean * 2, p.yaw, ((p.rnd * 7.13) % 1 - 0.5) * lean * 2); q.setFromEuler(e);
      m4.compose(v3.set(p.x, p.y, p.z), q, s3.set(p.s, p.sy, p.s)); m4.toArray(src.mat, k * 16);
      const Hw = v.H * p.sy, size = Math.max(Hw, v.R * p.s * 1.7);   // 分層看的是整株的大小（貼地的草很矮但很寬，不能只看高度）
      hmin[p.sv] = Math.min(hmin[p.sv], size); hmax[p.sv] = Math.max(hmax[p.sv], size); hmean[p.sv] += size; hcnt[p.sv]++;
      const kr = (p.rnd * 91.7 + 0.71) % 1; src.inst.set([p.rnd, Hw, size, kr], k * 4); src.lean3.set([p.lx, p.lz, kr], k * 3); src.tint.set([p.tr, p.tg, p.tb], k * 3);
      src.root.set([p.x, p.y, p.z, p.yaw], k * 4); src.dim.set([v.R * p.s, Hw, p.sv * 2, v.topY], k * 4); src.ext.set([1 - v.sp.stiff * 0.8, p.rnd, size], k * 3); src.lean.set([p.lx, p.lz], k * 2);
    }
    src.hmin = hmin; src.hmax = hmax; src.hmean = hmean.map((v, i) => v / Math.max(1, hcnt[i]));
    // 近層：每個變體一個 InstancedMesh
    near = V.map((v, sv) => {
      const cap = svStart[sv + 1] - svStart[sv]; if (!cap) return null;
      const g = v.geometry; g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)); g.setAttribute('aLean', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2));
      const m = new THREE.InstancedMesh(g, matNear, cap); m.count = 0; m.frustumCulled = false; m.receiveShadow = cfg.shadows; m.castShadow = cfg.castShadow; m.customDepthMaterial = depthMat; group.add(m); return m;
    });
    const cardMesh = (geo, mat, cap) => {
      for (const [nm, n] of [['aRoot', 4], ['aDim', 4], ['aExt', 3], ['aTint', 3], ['aLean', 3]]) geo.setAttribute(nm, new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * n), n));
      geo.instanceCount = 0; const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = cfg.shadows; group.add(m); return m;
    };
    mid = cardMesh(quad(SINGLE ? [0, 2] : [0, 1, 2]), matMid, N); far = cardMesh(quad([0]), matFar, farIdx.length);
    buildGroundMap();
    bakeMs = performance.now() - t0; last.px = -1; up.fl.fill(0); up.dirty[2] = up.dirty[4] = true;
  }
  // 俯視的植被密度（A）＋平均色（RGB，sRGB 編碼）；主題乘進自己的地面材質：叢下變深、遠處交給草毯色
  function buildGroundMap() {
    // 解析度照 bounds 的長寬比分（長條形的路邊帶不會糊成一坨）；z 方向週期時邊界繞回去
    const GS = cfg.groundMapSize, asp = (x1 - x0) / (z1 - z0), SX = Math.max(16, Math.round(asp >= 1 ? GS : GS * Math.max(asp, 0.125))), SZ = Math.max(16, Math.round(asp >= 1 ? GS / Math.min(asp, 8) : GS));
    const acc = new Float32Array(SX * SZ * 4), data = new Uint8Array(SX * SZ * 4), PERZ = !!cfg.periodZ, tot = [0, 0, 0, 0];
    for (let k = 0; k < N; k++) {
      const p = P[k], v = V[p.sv], rad = Math.max(v.R * p.s * 0.6, (x1 - x0) / SX * 0.6, (z1 - z0) / SZ * 0.6), wgt = v.sp.arch === 'litter' ? 0.35 : v.sp.arch === 'herb' ? 0.7 : 1;
      const u = (p.x - x0) / (x1 - x0) * SX, w = (p.z - z0) / (z1 - z0) * SZ, ru = rad / (x1 - x0) * SX, rw = rad / (z1 - z0) * SZ;
      for (let jj = Math.floor(w - rw); jj <= Math.ceil(w + rw); jj++) {
        const j = PERZ ? ((jj % SZ) + SZ) % SZ : jj; if (j < 0 || j >= SZ) continue;
        for (let i = Math.max(0, Math.floor(u - ru)); i <= Math.min(SX - 1, Math.ceil(u + ru)); i++) {
          const d = Math.hypot((i + 0.5 - u) / ru, (jj + 0.5 - w) / rw), f = (1 - sstep(0.3, 1, d)) * wgt; if (f <= 0) continue;
          const a = (j * SX + i) * 4; acc[a] += v.mean[0] * p.tr * f; acc[a + 1] += v.mean[1] * p.tg * f; acc[a + 2] += v.mean[2] * p.tb * f; acc[a + 3] += f;
        }
      }
    }
    for (let a = 0; a < acc.length; a += 4) for (let c = 0; c < 4; c++) tot[c] += acc[a + c];
    // 糊兩次（3×3）：一株一個圓點的顆粒感抹掉，剩下「這一帶有多密、平均什麼色」
    const tmp = new Float32Array(acc.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < SZ; j++) for (let i = 0; i < SX; i++) for (let c = 0; c < 4; c++) {
        let s = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++) { let jj = j + dj; if (PERZ) jj = (jj + SZ) % SZ; else if (jj < 0 || jj >= SZ) continue;
          for (let di = -1; di <= 1; di++) { const ii = i + di; if (ii < 0 || ii >= SX) continue; s += acc[(jj * SX + ii) * 4 + c]; n++; } }
        tmp[(j * SX + i) * 4 + c] = s / n;
      }
      acc.set(tmp);
    }
    const enc = (c) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055), mean = tot[3] > 0 ? [tot[0] / tot[3], tot[1] / tot[3], tot[2] / tot[3]] : [0.05, 0.08, 0.03];
    for (let a = 0; a < acc.length; a += 4) {
      // 沒有植被的格子填整體平均色（不是黑的）：線性取樣在邊緣才不會滲出一圈暗邊
      const w = acc[a + 3], k = clamp(w * 4), c = [0, 1, 2].map((i) => lerp(mean[i], w > 1e-6 ? acc[a + i] / w : mean[i], k));
      // 不長的地方（density＝0：路、牆面、設施）不染：糊開的邊不會爬到路肩上
      const ti = (a / 4) % SX, tj = Math.floor(a / 4 / SX), dn = clamp(cfg.density(x0 + (ti + 0.5) / SX * (x1 - x0), z0 + (tj + 0.5) / SZ * (z1 - z0)) * 3);
      data[a] = enc(c[0]); data[a + 1] = enc(c[1]); data[a + 2] = enc(c[2]); data[a + 3] = 255 * clamp(w * 0.8) * dn;
    }
    if (groundMap) { groundMap.image.data.set(data); groundMap.needsUpdate = true; return; }
    groundMap = new THREE.DataTexture(data, SX, SZ, THREE.RGBAFormat); groundMap.colorSpace = THREE.SRGBColorSpace; groundMap.magFilter = groundMap.minFilter = THREE.LinearFilter;
    groundMap.wrapS = THREE.ClampToEdgeWrapping; groundMap.wrapT = PERZ ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; groundMap.needsUpdate = true;
    groundU.uVegMap.value = groundMap;
  }

  // ---- 分桶：4 m 格子依螢幕高度歸層；鏡頭移動超過半格才重排，判定留餘裕（遲滯），真正的淡入淡出在 shader 逐株做 ----
  const last = { px: -1, pos: new THREE.Vector3(1e9, 0, 0), dir: new THREE.Vector3(), force: null, k: 1 }, frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(), cdir = new THREE.Vector3(), counts = { near: 0, mid: 0, far: 0, nearTris: 0 }, cp = new THREE.Vector3();
  let force = null;
  const up = { fl: new Uint8Array(NSV * NC), dirty: { 2: true, 4: true } };   // 中遠層目前上傳了哪些格子
  function retier(px) {
    camera.getWorldPosition(cp); last.pos.copy(cp); last.px = px; last.force = force; camera.getWorldDirection(last.dir); counts.retiers = (counts.retiers || 0) + 1;
    // 視錐外的格子不送（留一圈餘裕：鏡頭小轉不必重排，畫面外緣的草也還能把影子投進來）
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const inView = new Uint8Array(NC); let hAll = 0; for (let i = 0; i < NSV; i++) hAll = Math.max(hAll, src.hmax[i]);
    const PER = cfg.periodZ || 0, wz = (c) => { let d = cp.z - cellC[c * 3 + 2]; if (PER) d -= PER * Math.round(d / PER); return d; };   // 週期：格子挪到離鏡頭最近的那一圈
    for (let c = 0; c < NC; c++) { sph.center.set(cellC[c * 3], cellC[c * 3 + 1], cp.z - wz(c)); sph.radius = CELL * 0.71 + hAll + 2.5 * SC; inView[c] = force || cfg.cull === false || frustum.intersectsSphere(sph) ? 1 : 0; }
    const slack = CELL * 0.5 + 0.5 * SC, half = CELL * 0.5, fl = new Uint8Array(NSV * NC);
    const dmin = new Float32Array(NC), dmax = new Float32Array(NC);
    for (let c = 0; c < NC; c++) {
      const dx = Math.abs(cp.x - cellC[c * 3]), dy = cp.y - cellC[c * 3 + 1], dz = Math.abs(wz(c));
      dmin[c] = Math.max(0.05, Math.hypot(Math.max(0, dx - half), dy * 0.8, Math.max(0, dz - half)) - slack); dmax[c] = Math.hypot(dx + half, Math.abs(dy) + 1, dz + half) + slack;
    }
    let k = 1, tris = 0, keep = 1;
    for (let iter = 0; iter < 24; iter++) {   // 近層三角形超過 budget：先抽稀（keep），抽到 minKeep 還超過才把近層門檻往上推
      const L = U.uLod.value.set(LOD.near[0] * k, LOD.near[1] * k, LOD.far[0], LOD.far[1]); tris = 0;
      for (let sv = 0; sv < NSV; sv++) for (let c = 0; c < NC; c++) {
        const key = sv * NC + c; if (rStart[key + 1] === rStart[key] || !inView[c]) { fl[key] = 0; continue; }
        const pmax = px * src.hmax[sv] / dmin[c], pmin = px * src.hmin[sv] / dmax[c];
        let f = force === 'near' ? 1 : force === 'mid' ? 2 : force === 'far' ? 4 : (pmax > L.x ? 1 : 0) | (pmin < L.y && pmax > L.z ? 2 : 0) | (pmin < L.w ? 4 : 0);
        fl[key] = f; if (f & 1) tris += (rStart[key + 1] - rStart[key]) * V[sv].tris * clamp((px * src.hmean[sv] / L.x - dmin[c]) / (dmax[c] - dmin[c]), 0.03, 1);   // 格子裡只有夠近的那幾株真的會畫（用平均大小估；0.1.0 用最大那株、下限兩成，估出來是實際的三倍）
      }
      keep = force ? 1 : clamp(cfg.budget / Math.max(1, tris), LOD.minKeep, 1);
      if (force || tris * keep <= cfg.budget * 1.02) break; k *= 1.35;
    }
    U.uKeep.value = keep; if (keep < 1) for (let key = 0; key < NSV * NC; key++) if (fl[key] & 1) fl[key] |= 2;   // 抽稀掉的株要有卡片接手
    last.k = k; last.keep = keep; counts.nearTris = 0; const nearLo = U.uLod.value.x; counts.near = 0;
    // 近
    for (let sv = 0; sv < NSV; sv++) {
      const m = near[sv]; if (!m) continue; let n = 0; const g = m.geometry, ai = g.attributes.aInst, at = g.attributes.aTint, al = g.attributes.aLean, n0 = m.count;
      for (let c = 0; c < NC; c++) { const key = sv * NC + c; if (!(fl[key] & 1)) continue; const a = rStart[key], b = rStart[key + 1];
        for (let q = a; q < b; q++) {   // 逐株挑：抽稀掉的、離鏡頭還不夠近的不送（留 slack 的餘裕，下次重排前鏡頭最多走半格）
          if (!force) {
            if (src.inst[q * 4 + 3] >= keep) continue;
            let dz = cp.z - src.root[q * 4 + 2]; if (PER) dz -= PER * Math.round(dz / PER);
            const d = Math.hypot(cp.x - src.root[q * 4], cp.y - src.root[q * 4 + 1], dz) - slack;
            if (d > 0.05 && px * src.inst[q * 4 + 2] / d <= nearLo) continue;
          }
          m.instanceMatrix.array.set(src.mat.subarray(q * 16, q * 16 + 16), n * 16); ai.array.set(src.inst.subarray(q * 4, q * 4 + 4), n * 4); at.array.set(src.tint.subarray(q * 3, q * 3 + 3), n * 3); al.array.set(src.lean.subarray(q * 2, q * 2 + 2), n * 2); n++; } }
      m.count = n; m.visible = n > 0; if (n || n0) for (const at2 of [m.instanceMatrix, ai, at, al]) { at2.clearUpdateRanges(); at2.addUpdateRange(0, Math.max(1, n) * at2.itemSize); at2.needsUpdate = true; } counts.near += n; counts.nearTris += n * V[sv].tris;
    }
    // 中、遠：卡片層在 shader 裡逐株照螢幕大小顯示／隱藏，分桶只是少送一點頂點。所以「已上傳的格子」還蓋得住這次要的、又沒有多太多，就不重傳
    //（0.1.0 每次重排整批重傳幾 MB，捲動的主題每格平均多 0.5 毫秒、每隔幾格頓一下）；要的超過六成就乾脆全部傳一次，之後都不必再傳
    const needUpload = (bit, total) => {
      let want = 0, have = 0, covered = true;
      for (let key = 0; key < NSV * NC; key++) { const n = bit === 2 ? rStart[key + 1] - rStart[key] : fStart[key + 1] - fStart[key]; if (fl[key] & bit) { want += n; if (!(up.fl[key] & bit)) covered = false; } if (up.fl[key] & bit) have += n; }
      if (!up.dirty[bit] && covered && have <= want * 1.4 + 64) return false;
      const all = want >= total * 0.6;
      for (let key = 0; key < NSV * NC; key++) up.fl[key] = (up.fl[key] & ~bit) | (all || (fl[key] & bit) ? bit : 0);
      up.dirty[bit] = false; return true;
    };
    const touch = (A, n) => { for (const k2 in A) { if (k2 === 'position') continue; const at2 = A[k2]; at2.clearUpdateRanges(); at2.addUpdateRange(0, Math.max(1, n) * at2.itemSize); at2.needsUpdate = true; } };
    // 中
    if (needUpload(2, N)) { let n = 0; const A = mid.geometry.attributes;
      for (let key = 0; key < NSV * NC; key++) { if (!(up.fl[key] & 2)) continue; const a = rStart[key], b = rStart[key + 1];
        A.aRoot.array.set(src.root.subarray(a * 4, b * 4), n * 4); A.aDim.array.set(src.dim.subarray(a * 4, b * 4), n * 4); A.aExt.array.set(src.ext.subarray(a * 3, b * 3), n * 3); A.aTint.array.set(src.tint.subarray(a * 3, b * 3), n * 3); A.aLean.array.set(src.lean3.subarray(a * 3, b * 3), n * 3); n += b - a; }
      mid.geometry.instanceCount = n; mid.visible = n > 0; touch(A, n); counts.mid = n; }
    // 遠（抽稀過的子集）
    if (needUpload(4, farIdx.length)) { let n = 0; const A = far.geometry.attributes;
      for (let key = 0; key < NSV * NC; key++) { if (!(up.fl[key] & 4)) continue;
        for (let i = fStart[key]; i < fStart[key + 1]; i++, n++) { const k3 = farIdx[i];
          A.aRoot.array.set(src.root.subarray(k3 * 4, k3 * 4 + 4), n * 4); A.aDim.array.set(src.dim.subarray(k3 * 4, k3 * 4 + 4), n * 4); A.aExt.array.set(src.ext.subarray(k3 * 3, k3 * 3 + 3), n * 3); A.aTint.array.set(src.tint.subarray(k3 * 3, k3 * 3 + 3), n * 3); A.aLean.array.set(src.lean3.subarray(k3 * 3, k3 * 3 + 3), n * 3); } }
      far.geometry.instanceCount = n; far.visible = n > 0; touch(A, n); counts.far = n; }
  }

  build();
  const size = new THREE.Vector2(), gustSeed = rng(cfg.seed + 99), gustP = [0, 1, 2, 3].map((i) => ({ period: 9 + gustSeed() * 9, phase: gustSeed(), lat: gustSeed(), str: 0.5 + gustSeed() * 0.5, w: 4 + gustSeed() * 5 }));
  const wd = new THREE.Vector2(1, 0);
  const api = {
    group, version: VEG_VERSION,
    get groundMap() { return groundMap; },
    /** 地面染色用：{ map, uniforms:{ uVegMap, uVegRect, uVegGround } }，配 VEG_GROUND_GLSL 的 vegGround()。uVegGround.value＝(強度, 叢下亮度, 週期) 可以自己調 */
    get ground() { return { map: groundMap, uniforms: groundU }; },
    uniforms: U,
    /** 每格呼叫。t＝秒；wind { dir:[x,z]｜角度, sway 0–1（暴風可以給到 1 以上）, amp 振幅倍率, gusts 0–1｜[Vector4…] }；light＝lightFrom(sun, hemi) 或 { dir, color, sky, ground }；pxHeight＝畫面高度（像素，預設用 renderer 的） */
    update(t, { wind = {}, light, pxHeight } = {}) {
      const sway = (wind.sway ?? 0.25) * (wind.amp ?? cfg.windAmp ?? 1); let d = wind.dir ?? 0.5;
      if (typeof d === 'number') wd.set(Math.cos(d), Math.sin(d)); else wd.set(d[0] ?? d.x, d[1] ?? d.y ?? d.z).normalize();
      U.uWind.value.set(wd.x, wd.y, sway, t);
      if (Array.isArray(wind.gusts)) wind.gusts.forEach((g, i) => i < 4 && U.uGust.value[i].copy(g));
      else {   // 自己排陣風：每道前緣順風掃過整塊地，時間決定位置（同一個 t 畫面一樣，截圖可重現）
        const gk = wind.gusts ?? 0.6, span = Math.hypot(x1 - x0, z1 - z0) / SC + 30, cx = (x0 + x1) / 2 / SC, cz = (z0 + z1) / 2 / SC;
        gustP.forEach((g, i) => { const u = ((t / g.period + g.phase) % 1) * span - span / 2, l = (g.lat - 0.5) * span * 0.6; U.uGust.value[i].set(cx + wd.x * u - wd.y * l, cz + wd.y * u + wd.x * l, g.str * gk, g.w); });
      }
      if (light) { U.uSunDir.value.copy(light.dir).normalize(); U.uSunCol.value.copy(light.color); U.uSky.value.copy(light.sky); U.uGround.value.copy(light.ground); }
      const h = pxHeight ?? renderer.getDrawingBufferSize(size).y, px = h / (2 * Math.tan((camera.fov ?? 40) * Math.PI / 360)) * (camera.zoom || 1);
      U.uPx.value = px;
      camera.getWorldPosition(cp);
      if (last.force !== force || Math.abs(px - last.px) > last.px * 0.06 || cp.distanceTo(last.pos) > CELL * 0.5 || camera.getWorldDirection(cdir).dot(last.dir) < 0.995) { const t0 = performance.now(); retier(px); counts.retierMs = (counts.retierMs || 0) + performance.now() - t0; }
    },
    /** { plants, tris:{near,mid,far}, draws, bakeMs, nearKeep, nearScale } —— nearKeep<1＝近層超過 budget、抽稀到這個比例（其餘用卡片）；nearScale>1＝抽到底還超過、門檻被往上推 */
    stats() { return { plants: N, counts: { near: counts.near, mid: counts.mid, far: counts.far }, tris: { near: counts.nearTris, mid: counts.mid * (SINGLE ? 4 : 6), far: counts.far * 2 }, draws: near.filter((m) => m && m.visible).length + (mid.visible ? 1 : 0) + (far.visible ? 1 : 0), bakeMs: Math.round(bakeMs), nearScale: last.k, nearKeep: last.keep ?? 1, retiers: counts.retiers || 0, retierMs: +(counts.retierMs || 0).toFixed(1), species: names }; },
    /** tier：強制整片用某一層（'near'｜'mid'｜'far'｜null）；cells：依層上色（近紅、中綠、遠藍）；mask：植被畫成純白（量覆蓋率用） */
    debug({ tier = null, cells = false, mask = false } = {}) { force = tier; U.uForce.value.set(tier === 'near' ? 1 : tier ? 0 : -1, tier === 'mid' ? 1 : tier === 'far' ? 0 : tier === 'near' ? 1 : -1, mask ? 2 : cells ? 1 : 0); },
    setMonth(m) { m = clamp(Math.round(m), 1, 12); if (m === month) return; month = m; disposeBuilt(); build(); },
    get month() { return month; },
    dispose() { disposeBuilt(); matNear.dispose(); matMid.dispose(); matFar.dispose(); depthMat.dispose(); if (groundMap) groundMap.dispose(); },
  };
  function disposeBuilt() {
    for (const m of near) if (m) { group.remove(m); m.geometry.dispose(); m.dispose(); }
    for (const m of [mid, far]) if (m) { group.remove(m); m.geometry.dispose(); }
    for (const v of V) v.geometry.dispose(); if (imp) imp.dispose(); near = []; mid = far = null;
  }
  return api;
}
