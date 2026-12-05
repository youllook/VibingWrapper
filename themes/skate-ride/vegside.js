// 路邊植被：用 veg（lib/veg/，植被填補工具 0.2.0）取代原本的手刻草葉池（2026-12-05）。
// veg 在「路的座標系」裡撒一次：x＝a（到路中線的垂直距離，＋海側、−山側）、z＝−S（S＝station mod VEG_L），地面當平的；
// 每格由頂點著色器的 vegWarp() 把每株的根搬到場景裡：z＝wrap(里程 − S)、位置＝mapPos(a, z)（跟條帶、護欄同一套），整株跟著平移。
// veg 的分層（近＝真幾何、中遠＝替身卡）照「代理鏡頭」算：把真鏡頭換算回路的座標系；VEG_L 整除 P，所以草釘在 station 上不會跳。
// 0.2.0 用到的：賽璐珞受光（vegLit 掛主題的 celBand）、夏季調色（grade／dryness）、少而大的植株（detail／bladeWidth／plantScale）、
//               護欄邊限高（heightCap）、牆頂的草垂過牆緣（lean）、分區配方（bias）、地面染色（vegGround）。
import * as THREE from 'three';
import { U, P, RAIL, WALL, SEA, TERRAIN_GLSL, roadC, roadY, f } from './common.js';
import { fillVegetation, loadLeafPhotos } from './lib/veg/veg.js';

export const VEG_L = 120, VEG_TAIL = 12;                  // 一圈 120 公尺（整除 960）；鏡頭後面留 12 公尺
export const VEG_A = [-(WALL + 12), 11];                  // 山側：牆頂往上 12 公尺（再上去是樹冠）；海側：崖頂到 11 公尺
const STOPS = [236, 700];                                 // 小站（牆腳）：那兩段的牆腳不長草
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 哪裡長：牆腳一窄條、牆頂坡、護欄外崖頂；路、路肩、牆面、護欄柱腳不長
function density(a, z) {
  const S = -z;
  if (a < 0) {
    const b = -a;
    if (b < WALL - 0.8) return 0;                                            // 路與路肩
    if (b < WALL - 0.04) return 1;                                           // 牆腳
    if (b < WALL + 0.1) return 0;                                            // 牆面
    return (b < WALL + 3 ? 1 : 0.5) * (1 - sst(WALL + 6, WALL + 11.5, b));    // 牆頂坡：靠牆緣 3 公尺最密；往上交給樹冠
  }
  if (a < 3.74) return 0;                                                    // 路肩的水泥緣石不長
  const post = Math.abs(a - RAIL) < 0.13 && Math.abs(((S % 4) + 4) % 4 - 2) > 1.83;   // 護欄柱（每 4 公尺）
  if (post) return 0;
  return (a < 6.5 ? 1 : 0.7) * (1 - sst(7.5, 10.5, a));                      // 崖頂：護欄邊最密；往外露岩
}
// 離「邊」多遠：只有護欄腳下貼著路肩那一側算邊（會被踩）；牆腳、坡上不算
const edge = (a) => (a < 0 ? 0.9 : a - 3.55);
// 靜態的相對高度（只給分層算距離用；真正的高度在 GPU 的 landY）
function relY(a) {
  if (a >= 0) return 0;
  const t = Math.max(-a - (WALL + 0.12), 0);
  return -a > WALL ? 2.45 + t * 0.9 / (1 + t / 45) + t * 0.26 : 0;
}
// 設施旁限高（公尺）：牆腳的草不擋牆、護欄內側矮、橫樑（0.5–0.8 m）底下不超過橫樑，護欄外才放開長
function heightCap(a) {
  if (a < 0) return -a < WALL ? 0.7 : -a < WALL + 3 ? 1.25 : 1.8;                // 牆緣的長草不要大到擋鏡頭
  if (a < 3.75) return 0.34;
  if (a < 4.35) return 0.58;
  return a < 5.6 ? 0.58 + (a - 4.35) * 0.5 : 1.2;
}
// 往哪倒：牆緣的長草垂過牆頭（往路那邊倒），越往坡上越直；牆腳的草略往路面探
function lean(a) {
  if (a >= 0) return null;
  const b = -a;
  if (b < WALL) return [0.25, 0];
  const k = 0.85 * (1 - sst(0.1, 1.9, b - WALL));
  return k > 0.02 ? [k, 0] : null;
}
// 分區配方：牆腳＝矮草＋小花；牆頂坡＝白茅、芒草成片夾白花；護欄邊＝矮草與開花草本，往外才有長草
function bias(a) {
  if (a < 0) return -a < WALL
    ? { miscanthus: 0, imperata: 1.6, cynodon: 0.8, eleusine: 2.2, ageratum: 3.2, bidens: 2, oxalis: 2.5 }
    : { imperata: 3, miscanthus: 1.3, cynodon: 0.6, eleusine: 0.4, bidens: 1.3, ageratum: 0.6, oxalis: 0.15 };
  return a < 4.5 ? { miscanthus: 0, imperata: 2, eleusine: 2, cynodon: 0.6, ageratum: 1.8, bidens: 1.8, oxalis: 1.2 } : { miscanthus: 0, imperata: 2, bidens: 1.8, ageratum: 1.3 };
}

// 頂點：vegWarp 把根搬到場景；影子（樹影印章的簡化版＋雲影）與霧都在這裡逐頂點算（整株一個影子值）——
// 原本的手刻草也是全部在頂點著色器算光；放到片段著色器，近景的大葉片每格會多 2 毫秒
const VERT = /* glsl */`
uniform vec3 uSun, uFogCol, uFogSun; uniform float uFogDen, uMist, uCover, uKomo; uniform vec2 uCloudSh; uniform sampler2D uNoise, uTreeGate;
${TERRAIN_GLSL}
vec4 vegWarp(vec3 r){
  float S = -r.z, z = mod(uD - S + ${f(VEG_L - VEG_TAIL)}, ${f(VEG_L)}) - ${f(VEG_L - VEG_TAIL)};
  vec3 p = mapPos(r.x, z);
  float s = uD - z, w = smoothstep(0., 10., z + ${f(VEG_L - VEG_TAIL)});      // 最遠端長出來，不要突然冒出
  ${STOPS.map(S0 => `w *= 1. - step(abs(mod(s - ${f(S0)} + ${f(P / 2)}, ${f(P)}) - ${f(P / 2)}), 2.6)*step(-${f(WALL + 0.1)}, r.x)*step(r.x, 0.);`).join('\n  ')}
  return vec4(p, w);
}
float vegShadeV(vec3 wp){
  float s = uD - wp.z, lat = wp.x + uXA - roadC(s), a = lat > 0. ? lat*roadK(s) : lat;
  vec2 w = wp.xz + uSun.xz/max(uSun.y, 0.25)*(650. - wp.y) + uCloudSh;
  float cov = texture2D(uNoise, w/7200.).r*0.62 + texture2D(uNoise, w/2600. + .31).g*0.38, th = mix(0.74, 0.30, uCover);
  float cloud = 1. - 0.6*smoothstep(th - 0.01, th + 0.11, cov*0.58 + 0.21);
  float kshade = mix(komorebi(a, s, 0.4), 1., max(smoothstep(-WALL - 2., -WALL - 8., a), 0.45));
  return cloud*kshade;
}
vec4 vegFogV(vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 dir = v/d;
  float hm = exp(-max(wp.y + ${f(SEA)}, 0.)*0.012);
  float fo = 1. - exp(-d*(uFogDen + uMist*0.0011*hm));
  return vec4(mix(uFogCol, uFogSun, pow(max(dot(dir,uSun),0.),6.)), fo);
}`;
// 片段：受光＝主題的賽璐珞兩段（同 common.js 的 celBand，疊在 veg 的叢體法線上）。
// 這裡的 uSunCol／uSky 是 veg 自己的（update() 餵的 light，已乘 π），不是主題那兩個同名 uniform
const FRAG = /* glsl */`
uniform vec3 uSun;
vec3 vegLit(vec3 alb, vec3 N, float sh, float hgt, vec3 wp){
  float ndl = dot(N, uSun), band = smoothstep(-0.02, 0.10, ndl)*0.72 + smoothstep(0.5, 0.64, ndl)*0.28;
  vec3 V = normalize(cameraPosition - wp);
  float rim = pow(max(dot(-V, uSun), 0.), 3.)*0.7*hgt;                         // 逆光：葉尖一圈亮（黃昏坡上的芒草）
  return alb*(uSunCol*(0.34 + 0.66*band + rim)*sh + uSky*(0.62 + 0.38*N.y))*0.31831;
}`;

// renderer＝主題的 renderer；small＝小螢幕減量。回傳 { ready(promise), update(t, cam, pxHeight), veg }
export function makeVeg(renderer, small) {
  const proxy = new THREE.PerspectiveCamera(50, 1, 0.3, 9000);
  const out = { veg: null, proxy };
  const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
  // 這個主題的季節是固定的「夏天午後」（brief），不跟著今天的月份走；?month= 可以蓋掉
  const month = num('month', 7);
  out.ready = loadLeafPhotos(new URL('./lib/veg/leaves.png', import.meta.url)).catch(() => 0).then(() => {
    const veg = fillVegetation({
      renderer, camera: proxy,
      bounds: [VEG_A[0], -VEG_L, VEG_A[1], 0], periodZ: VEG_L, cull: false,
      heightAt: (a) => relY(a), density, edge: (a) => edge(a), heightCap: (a) => heightCap(a), lean: (a) => lean(a), bias: (a) => bias(a),
      mix: { cynodon: 4.5, eleusine: 2, imperata: 3, miscanthus: 0.8, bidens: 3, ageratum: 2, oxalis: 1 },
      month, lushness: 1, wear: 0.15, seed: 7, bare: 0.02, edgeBoost: 1.4, mown: 0,
      // 少而大：每平方公尺十來株、每株放大、葉片少而寬 —— 輪廓蓬、三角形少（原本的手刻草是 5.6 萬片 3 個三角形的葉）
      perM2: num('vper', 30), plantScale: num('vscale', 1.6), detail: num('vdetail', 0.3), bladeWidth: num('vblade', 2.0), clump: 0.9, groundMapSize: 512, cardCut: 0.3,
      maxPlants: small ? 16000 : num('vmax', 28000), budget: small ? 90000 : num('vbudget', 120000), lod: { near: [num('vnear', 58), num('vnear', 58) + 16], far: [20, 26], cull: [num('vcull', 4), num('vcull', 4) * 2], minKeep: 0.25 },
      cards: 'single', shadows: false, castShadow: false, a2c: false,
      style: { clump: 0.8, rootDark: 0.55, tipLight: 0.35 }, sat: 1.0, gain: 1.12,
      grade: { green: '#7a9c36', amount: 0.8, keep: 0.6, sat: 1.15 }, dryness: 0.3, flowers: 1.5, plumes: 2, flowerSize: 1.6,
      glsl: { vert: VERT, frag: FRAG },
      uniforms: { uD: U.uD, uXA: U.uXA, uEd: U.uEd, uNoise: U.uNoise, uTreeGate: U.uTreeGate, uKomo: U.uKomo, uSun: U.uSun,
        uFogCol: U.uFogCol, uFogSun: U.uFogSun, uFogDen: U.uFogDen, uMist: U.uMist, uCover: U.uCover, uCloudSh: U.uCloudSh },
    });
    veg.group.traverse(o => { o.frustumCulled = false; });
    out.veg = veg;
    // 地面染色：terrain.js 用 VEG_GROUND_GLSL 的 vegGround()，uniform 接 veg.ground.uniforms
    const g = veg.ground.uniforms;
    U.uVegMap.value = g.uVegMap.value; U.uVegRect.value.copy(g.uVegRect.value); U.uVegGround.value.set(0.95, 0.5, 1);
    return veg;
  }).catch(e => { console.error('veg failed', e); });
  const sky = new THREE.Color(), ground = new THREE.Color(), sun = new THREE.Color(), dir = new THREE.Vector3();
  out.update = (t, cam, pxHeight) => {
    const veg = out.veg; if (!veg) return;
    // 代理鏡頭：真鏡頭換算回路的座標系（a, 離路面高, −S）
    const d = U.uD.value, cz = cam.position.z, s = d - cz;
    proxy.position.set(cam.position.x + U.uXA.value - roadC(s), cam.position.y - roadY(cz, d), cz - d);
    proxy.quaternion.copy(cam.quaternion); proxy.fov = cam.fov; proxy.zoom = cam.zoom; proxy.aspect = cam.aspect;
    proxy.updateProjectionMatrix(); proxy.updateMatrixWorld(true);
    const Su = U.uSunCol.value, A = U.uAmbCol.value;
    sun.setRGB(Su.x, Su.y, Su.z).multiplyScalar(Math.PI); sky.setRGB(A.x, A.y, A.z).multiplyScalar(Math.PI); ground.setRGB(A.x * 0.45, A.y * 0.5, A.z * 0.35).multiplyScalar(Math.PI);
    // 風從海往山吹（跟原本的草同向）；暴風（uWind 1.7）要整片倒向同一邊
    const w = U.uWind.value;
    veg.update(t, { wind: { dir: [-0.8, 0.5], sway: 0.1 + 0.62 * w, gusts: 0.5 }, light: { dir: dir.copy(U.uSun.value), color: sun, sky, ground }, pxHeight });
  };
  return out;
}
