// 狀態 → 滑行參數。對應規則照其他主題：state.json 的 sessions 全空 → 不在；否則看 state（sky）。
// 每個數值都是目標值，場景那邊以秒級的指數趨近過去（鏡頭寬度 w 也是：桌布不接滾輪）。
// speed 例外：只是目標速度，實際速度由 scene.js 管（蹬地加速、腳煞、坐下前要先停）。
export const STATES = ['absent', 'clear', 'overcast', 'storm', 'clearing', 'waiting'];
const SKY = { none: 'absent', clear: 'clear', overcast: 'overcast', storm: 'storm', clearing: 'clearing', waiting: 'waiting',
  idle: 'clear', thinking: 'overcast', executing: 'storm', finishing: 'clearing' };
const KEYS = { 0: 'absent', 1: 'clear', 2: 'overcast', 3: 'storm', 4: 'clearing', 5: 'waiting' };

// speed 公尺/秒；w 鏡頭寬度；tuck 蹲低；carve 左右刻滑的幅度（公尺）；carveLen 一個 S 的長度（公尺）；
// swell／chop 長浪／短浪振幅倍率；white 白頭浪；cover 雲量；dark 雲變暗；mist 海霧；wind 風；part 粒子比例；streak 殘影倍率；
// sun 主光倍率；dusk 往黃昏色偏；exposure 曝光；sat 飽和度；wet 路面反光
export const PARAMS = {
  absent:   { speed: 0,    w: 0,    tuck: 0, carve: 0.6, carveLen: 30, swell: 0.6,  chop: 0.6, white: 0.02, cover: 0.42, dark: 0.03, mist: 0.30, wind: 0.25, part: 0.3,  streak: 1.0, sun: 0.95, dusk: 1, exposure: 1.0,  sat: 1.12, wet: 0 },
  clear:    { speed: 8.5,  w: 0.15, tuck: 0, carve: 1.15, carveLen: 30, swell: 0.9, chop: 1.0, white: 0.06, cover: 0.48, dark: 0,    mist: 0.12, wind: 0.5,  part: 0.5,  streak: 1.2, sun: 1.0,  dusk: 0, exposure: 1.0,  sat: 1.12, wet: 0 },
  overcast: { speed: 6.5,  w: 0.30, tuck: 0, carve: 1.5,  carveLen: 44, swell: 1.2, chop: 1.3, white: 0.25, cover: 0.76, dark: 0.35, mist: 1.0,  wind: 0.65, part: 0.6,  streak: 1.2, sun: 0.45, dusk: 0, exposure: 1.0,  sat: 0.95, wet: 0.1 },
  storm:    { speed: 15,   w: 0.60, tuck: 1, carve: 0.45, carveLen: 60, swell: 2.2, chop: 1.5, white: 1,    cover: 0.95, dark: 0.85, mist: 0.6,  wind: 1.7,  part: 1.0,  streak: 2.6, sun: 0.26, dusk: 0, exposure: 0.95, sat: 0.82, wet: 0.5 },
  clearing: { speed: 6,    w: 0.20, tuck: 0, carve: 1.6,  carveLen: 46, swell: 1.3, chop: 1.0, white: 0.2,  cover: 0.5,  dark: 0.1,  mist: 0.3,  wind: 0.5,  part: 0.6,  streak: 1.2, sun: 1.35, dusk: 0, exposure: 1.05, sat: 1.15, wet: 0.35 },
  waiting:  { speed: 0,    w: 0,    tuck: 0, carve: 0.6,  carveLen: 30, swell: 0.8, chop: 0.8, white: 0.04, cover: 0.48, dark: 0,    mist: 0.12, wind: 0.35, part: 0.4,  streak: 1.0, sun: 1.0,  dusk: 0, exposure: 1.0,  sat: 1.12, wet: 0 },
};
// 趨近速率（1/秒）：天氣與浪慢慢變，鏡頭寬度約 6–7 秒到位
const RATE = { w: 0.35, tuck: 1.1, carve: 0.5, carveLen: 0.5, swell: 0.25, chop: 0.3, white: 0.3, cover: 0.3, dark: 0.3, mist: 0.3, wind: 0.5, part: 0.6, streak: 0.8, sun: 0.35, dusk: 0.25, exposure: 0.4, sat: 0.4, wet: 0.2 };

export function createStates(q) {
  const fix = q.get('state'), start = SKY[fix] || (STATES.includes(fix) ? fix : null);
  const S = { state: start || 'clear', tState: 0, STATES, PARAMS, cur: {}, CONFIG: { polling: !start, clockHours: null } };
  Object.assign(S.cur, PARAMS[S.state]);
  S.set = name => { const n = SKY[name] || name; if (!STATES.includes(n) || n === S.state) return; S.state = n; S.tState = 0; };
  S.snap = () => Object.assign(S.cur, PARAMS[S.state]);   // 直接跳到目標值（截圖用）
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
  // 錄影／demo 測試介面（themes/README.md）
  S.applyState = sky => { lastPolled = sky; S.set(sess && !sess.some(x => x) ? 'absent' : sky); };
  S.setSessions = a => { sess = Array.isArray(a) ? a : null; if (sess && !sess.some(x => x)) S.set('absent'); };
  return S;
}
