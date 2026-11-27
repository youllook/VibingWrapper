// node check.mjs — 數值自檢（用本主題實際的常數）：路線是閉合的週期函式、跑步機式下坡的不變量、循環池折回不跳、
// 海水位移折進相位、三招食譜的不變量
import assert from 'node:assert/strict';
import { P, K, f, SEA, GRADE, LD, RW, WALL, RAIL, roadC, roadC1, roadC2, roadE, roadE1, roadY, tiltF, TERRAIN_GLSL } from './road.js';
import { makeSwell, TAU } from './lib/swell.js';

// 0 路線：一圈 P 公尺後回到原樣（值與斜率），所以 GPU 只拿「里程 mod P」就夠
for (const s of [0, 137.5, 480, 959.9]) for (const fn of [roadC, roadC1, roadC2, roadE, roadE1]) assert.ok(Math.abs(fn(s + P) - fn(s)) < 1e-9);
// 導數對得上（朝向、過彎側傾、板頭俯仰靠它們）
{ const e = 1e-4; for (const s of [3, 250, 777]) {
  assert.ok(Math.abs((roadC(s + e) - roadC(s - e)) / (2 * e) - roadC1(s)) < 1e-6);
  assert.ok(Math.abs((roadC1(s + e) - roadC1(s - e)) / (2 * e) - roadC2(s)) < 1e-6);
  assert.ok(Math.abs((roadE(s + e) - roadE(s - e)) / (2 * e) - roadE1(s)) < 1e-6);
} }
// 路是 x = C(s) 的函式圖形：偏航永遠小於 60°（橫斷面沿 X 切才不會摺疊），最急的彎半徑大於 25 公尺
let maxYaw = 0, minR = Infinity, maxSlope = -Infinity, minSlope = Infinity;
for (let s = 0; s < P; s += 0.25) {
  const c1 = roadC1(s), kap = Math.abs(roadC2(s)) / Math.pow(1 + c1 * c1, 1.5);
  maxYaw = Math.max(maxYaw, Math.abs(Math.atan(c1))); minR = Math.min(minR, 1 / kap);
  const slope = (GRADE - roadE1(s)) / Math.hypot(1, c1);          // 沿行進方向的下坡坡度
  maxSlope = Math.max(maxSlope, slope); minSlope = Math.min(minSlope, slope);
}
assert.ok(maxYaw < Math.PI / 3, 'heading stays under 60°'); assert.ok(minR > 25, 'tightest bend radius');
assert.ok(minSlope > 0.02 && maxSlope < 0.2, 'always downhill, never a wall');   // 永遠是下坡

// 1 跑步機式下坡：腳下高度是 0、坡度是 GRADE、前後接得起來；再遠也在海面之上（路不會插進海裡）
assert.equal(roadY(0, 123.4), 0);
{ const e = 1e-5; assert.ok(Math.abs((tiltF(e) - tiltF(-e)) / (2 * e) - GRADE) < 1e-4); assert.ok(Math.abs(tiltF(1e-9) - tiltF(-1e-9)) < 1e-8); }
assert.ok(GRADE * LD + 2 < SEA - 6, 'the road never reaches the sea');
assert.ok(RW < RAIL && RAIL < 4.7 && RW < WALL);
// JS 與 GLSL 是同一組數字（GLSL 字串是從同一批常數產生的）
assert.ok(TERRAIN_GLSL.includes(`KP = ${K}`) && TERRAIN_GLSL.includes(`SEA = ${SEA}.`) && TERRAIN_GLSL.includes(`${f(-GRADE * LD)}*(1. - exp(z/${f(LD)}))`));

// 2 endless-riding-parallax：釘在 station 上的循環池（wrapZ）——里程每多一圈 P 位置不變、物件永遠落在自己的 station 上
const mod = (v, m) => ((v % m) + m) % m;
const wrapZ = (dP, S, tail, L = P) => mod(dP - S + (L - tail), L) - (L - tail);
const day = 15 * 3600 * 24;                                     // 暴風速度跑一整天
for (const [S, tail] of [[0, 40], [236, 60], [928, 70]]) {
  const z = wrapZ(mod(day + 17.3, P), S, tail);
  assert.ok(z < tail && z >= -(P - tail));
  assert.ok(Math.abs(mod(mod(day + 17.3, P) - z - S, P)) < 1e-6 || Math.abs(mod(mod(day + 17.3, P) - z - S, P) - P) < 1e-6);   // station ≡ S (mod P)
  assert.ok(Math.abs(wrapZ(mod(day + 17.3 + P, P), S, tail) - z) < 1e-6);
}
// 用到的雜訊尺度與短循環都整除 P（折回時紋理、草、護欄柱、電線桿都不跳）
for (const L of [320, 60, 240, 480, 40, 120, 96, 48, 16, 12, 8, 4, 32, 3, 1.2]) assert.ok(Math.abs(P / L - Math.round(P / L)) < 1e-9, 'divides P: ' + L);
// 遠景閉環在接縫處位置與速度連續
const k = 6, period = 140;
const loop = tt => { const a = TAU * (tt % period) / period; return [k * 1.2 * (1 - Math.cos(a)), k * 12 * Math.sin(a)]; };
{ const dt = 0.01, L = loop(period - dt), M = loop(period), R = loop(period + dt); for (let i = 0; i < 2; i++) assert.ok(Math.abs((M[i] - L[i]) / dt - (R[i] - M[i]) / dt) < 0.01); }

// 3 海：海水座標 = 場景座標 + (橫向位置, −里程)，折過的相位＝原式（sea3d 的頂點著色器拿的就是這組相位）
const W = { count: 10, lamMax: 48, lamMin: 3, wind: 2.6, spread: 1.6, steepMin: 0.05, steepMax: 0.11, q: 0.55, seed: 11 };
const sw = makeSwell(W); sw.setAmp(2.2, 1.5);
const t = 86400.37, XA = roadC(day % P) + 1.2; sw.setTravel(XA, -day); sw.advance(t);
for (const [x, z] of [[0, 0], [60, -300], [-40, 60]]) {
  let y = 0; for (const v of sw.waves) y += v.a * Math.sin(v.k * (v.dx * (x + XA) + v.dz * (z - day)) - v.w * t + v.ph);
  assert.ok(Math.abs(sw.at(x, z).y - y) < 1e-6, 'folded phase = raw formula');
}
for (const p of sw.phase) assert.ok(p >= 0 && p < TAU);
assert.ok(sw.waves.reduce((s, v) => s + v.q * v.k * v.a, 0) < 1);   // Gerstner 不打結（暴風的振幅下）

// 4 ride-particles-and-clouds：走廊兩端看不見、中段全亮；穿透率與步數無關
const smooth = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const vis = depth => smooth(0.72, 2.15, depth) * (1 - smooth(15, 23, depth)), pos = travel => mod(travel, 34) - 24;
assert.equal(vis(-pos(33.999)), 0); assert.equal(vis(-pos(34.001)), 0); assert.equal(vis(-pos(16)), 1);
const transmit = (d, total, n) => Math.exp(-d * total / n) ** n;
assert.ok(Math.abs(transmit(0.2, 10, 8) - transmit(0.2, 10, 64)) < 1e-12);

// 5 scroll-fisheye-dolly-zoom：主體大小不變、光學中心不動、最遠角剛好取到畫面角
const tan0 = Math.tan(50 * Math.PI / 360), dist0 = 5.9;
for (const w of [0, 0.15, 0.3, 0.6, 1]) {
  const spread = 1 + 0.72 * w, curve = 0.30 * w * w;
  const h = 2 * (dist0 / spread) * (tan0 * spread * (1 + curve)) / (1 + curve);
  assert.ok(Math.abs(h - 2 * dist0 * tan0) < 1e-10);
  const sample = r => r * (1 + curve * r * r) / (1 + curve);
  assert.equal(sample(0), 0); assert.equal(sample(1), 1);
}
console.log(`skate-ride: road closes every ${P} m (max yaw ${(maxYaw * 180 / Math.PI).toFixed(1)}°, tightest radius ${minR.toFixed(1)} m, grade ${(minSlope * 100).toFixed(1)}–${(maxSlope * 100).toFixed(1)}%), pools fold cleanly, sea travel folds into phase, particle corridor and lens invariants verified.`);
