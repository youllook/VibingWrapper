// 狀態 → 參數（從 skate-ride 的 states.js 改；2026-12-09 第 4 步）。
// state.json 的 sessions 全空＝不在；否則看 state（sky）。每個數值都是目標值，場景那邊以秒級的指數趨近過去。
// speed 例外：只是目標速度，實際速度由 scene.js 管（蹬地加速、腳煞、坐下前要先停）。
// 遠景有正午與黃昏兩張圖（黃昏只給不在）；其他狀態只動光、雲影、風、花瓣、速度和整體調色。
export const STATES = ['absent', 'clear', 'overcast', 'storm', 'clearing', 'waiting'];
const SKY = { none: 'absent', clear: 'clear', overcast: 'overcast', storm: 'storm', clearing: 'clearing', waiting: 'waiting',
  idle: 'clear', thinking: 'overcast', executing: 'storm', finishing: 'clearing' };
const KEYS = { 0: 'absent', 1: 'clear', 2: 'overcast', 3: 'storm', 4: 'clearing', 5: 'waiting' };

// speed 公尺/秒；tuck 蹲低；carve 左右刻滑幅度（公尺）；wind 風（草、樹）；petal 花瓣量（1＝平常）；
// sun 太陽（近景的光與影子深淺）；cloud 雲影（遠景陸地與海面多蓋一層雲影、近景一陣一陣變暗）；
// exposure 曝光；sat 飽和；warm 亮部偏暖；cool 暗部偏冷；dusk 黃昏（遠景換黃昏版、太陽轉橘、近景乘粉紫；約 15 秒淡過去）
export const PARAMS = {
  absent:   { speed: 0,  tuck: 0, carve: 0.75, wind: 0.45, petal: 0.6, sun: 0.92, cloud: 0,    exposure: 1.0,  sat: 1.04, warm: 0.05, cool: 0.05, dusk: 1 },
  clear:    { speed: 8,  tuck: 0, carve: 0.75, wind: 1.0,  petal: 1.0, sun: 1.0,  cloud: 0,    exposure: 1.0,  sat: 1.0,  warm: 0,    cool: 0, dusk: 0 },
  overcast: { speed: 6,  tuck: 0, carve: 1.0,  wind: 1.15, petal: 0.7, sun: 0.38, cloud: 1,    exposure: 0.88, sat: 0.72, warm: 0,    cool: 0.28, dusk: 0 },
  storm:    { speed: 13, tuck: 1, carve: 0.35, wind: 2.2,  petal: 3.0, sun: 1.0,  cloud: 0.15, exposure: 1.02, sat: 1.06, warm: 0.05, cool: 0.05, dusk: 0 },
  clearing: { speed: 6,  tuck: 0, carve: 1.0,  wind: 0.7,  petal: 1.2, sun: 1.3,  cloud: 0,    exposure: 1.07, sat: 1.12, warm: 0.18, cool: 0, dusk: 0 },
  waiting:  { speed: 0,  tuck: 0, carve: 0.75, wind: 0.6,  petal: 0.6, sun: 1.0,  cloud: 0,    exposure: 1.0,  sat: 1.0,  warm: 0,    cool: 0, dusk: 0 },
};
const RATE = { dusk: 0.2, tuck: 1.1, carve: 0.5, wind: 0.5, petal: 0.6, sun: 0.35, cloud: 0.3, exposure: 0.4, sat: 0.4, warm: 0.3, cool: 0.3 };

export function createStates(q) {
  const fix = q.get('state'), start = SKY[fix] || (STATES.includes(fix) ? fix : null);
  const S = { state: start || 'clear', tState: 0, STATES, PARAMS, cur: {}, CONFIG: { polling: !start, clockHours: null } };
  Object.assign(S.cur, PARAMS[S.state]);
  S.set = name => { const n = SKY[name] || name; if (!STATES.includes(n) || n === S.state) return; S.state = n; S.tState = 0; };
  S.snap = () => Object.assign(S.cur, PARAMS[S.state]);
  S.update = dt => {
    S.tState += dt; const T = PARAMS[S.state];
    for (const k in RATE) S.cur[k] += (T[k] - S.cur[k]) * (1 - Math.exp(-RATE[k] * dt));
    S.cur.speed = T.speed;
  };
  let lastPolled = null, sess = null;
  async function poll() {
    if (S.CONFIG.polling === false) return;
    try {
      const r = await fetch('state.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(), sessions = Array.isArray(j.sessions) ? j.sessions : [];
      const sky = sessions.some(x => x) ? j.state : 'none';
      if (SKY[sky] && sky !== lastPolled) { lastPolled = sky; S.set(sky); }
    } catch (e) { /* 失敗就維持原狀 */ }
  }
  if (!start) { poll(); setInterval(poll, 1000); }
  addEventListener('keydown', e => { const k = KEYS[e.key]; if (k) { S.CONFIG.polling = false; S.set(k); } });
  S.applyState = sky => { lastPolled = sky; S.set(sess && !sess.some(x => x) ? 'absent' : sky); };
  S.setSessions = a => { sess = Array.isArray(a) ? a : null; if (sess && !sess.some(x => x)) S.set('absent'); };
  return S;
}
