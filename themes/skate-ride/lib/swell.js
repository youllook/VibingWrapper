// 長浪的 CPU 端（sea3d 的一部分，抽出來是為了讓 node check.mjs 不必載 three）。
// 同一組 Gerstner 波：GPU 頂點著色器拿 phase[]，CPU 的 at() 也拿同一個 phase[] —— 船與海面永遠是同一道浪。
// 行進位移與時間都在這裡用 double 折進相位（mod 2π），GPU 只看到小數字，跑幾天也不掉精度。
export const G = 9.81, TAU = Math.PI * 2;
export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function makeSwell(W) {
  const r = seeded(W.seed), waves = [];
  for (let i = 0; i < W.count; i++) {
    const t = W.count > 1 ? i / (W.count - 1) : 0, lam = W.lamMax * Math.pow(W.lamMin / W.lamMax, t) * (0.85 + 0.3 * r());
    const ang = W.wind + (r() - 0.5) * W.spread, k = TAU / lam, steep = W.steepMin + (W.steepMax - W.steepMin) * t;
    waves.push({ dx: Math.cos(ang), dz: Math.sin(ang), k, a0: steep / k, a: steep / k, q: W.q, w: Math.sqrt(G * k), ph: r() * 6.283, t });
  }
  const S = { waves, phase: new Float64Array(waves.length), offX: 0, offZ: 0, t: 0 };
  // 海水座標 = 場景座標 + (offX, offZ)。船往 −Z 開了 d 公尺 → setTravel(0, −d)
  S.setTravel = (x, z) => { S.offX = x; S.offZ = z; };
  // 浪高倍率：最長的浪 × long、最短的 × short，中間線性
  S.setAmp = (long, short) => { for (const v of waves) v.a = v.a0 * (long + (short - long) * v.t); };
  S.advance = t => {
    S.t = t;
    for (let i = 0; i < waves.length; i++) {
      const v = waves[i], p = (v.ph + v.k * (v.dx * S.offX + v.dz * S.offZ) - v.w * t) % TAU;
      S.phase[i] = p < 0 ? p + TAU : p;
    }
  };
  // 場景座標 (x, z) 的浪高與坡度（∂y/∂x、∂y/∂z）
  S.at = (x, z, out = {}) => {
    let y = 0, sx = 0, sz = 0;
    for (let i = 0; i < waves.length; i++) {
      const v = waves[i], th = v.k * (v.dx * x + v.dz * z) + S.phase[i]; y += v.a * Math.sin(th);
      const c = v.k * v.a * Math.cos(th); sx += v.dx * c; sz += v.dz * c;
    }
    out.y = y; out.sx = sx; out.sz = sz; return out;
  };
  S.advance(0);
  return S;
}
