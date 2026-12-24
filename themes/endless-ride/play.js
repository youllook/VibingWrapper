// 互動試做（2026-12-25）：「你管龍頭，AI 管油門」。
// 點騎士的左邊／右邊（或 ←／→）→ 換一條線、壓車；快慢仍然只由 Claude 的狀態決定，車停了就轉不動。
// 路上偶爾有水窪，壓過去會濺水、車身沉一下。沒有分數，也沒有任何要存的東西：隨時可以丟下。
// 按住拖曳＝繞著騎士轉鏡頭看風景（往哪拖，畫面就跟著往哪走），放開慢慢回正；Claude 在等你時鏡頭自己回正、拖不動。
// 騎士永遠在原點，所以「換線」是把整個世界往反方向橫移（scene.js 把 lat 加進 uCd）。
import * as THREE from './vendor/three.module.min.js';
import { P } from './common.js';

export const CELL = 30, CELLS = P / CELL;        // 每 30 m 一格、每格最多一灘水；P＝960 → 32 格，跟著里程循環
export const LANES = [-0.85, 0, 0.85];           // 柏油半寬約 1.35 m：左、中、右三條線
// 轉鏡頭的範圍：左右最多約 34°。執行中鏡頭左右各約 53°，轉到底視角會略超過 90°，所以地面往騎士背後多鋪到 204 m（terrain.js 的 NB）；
// 草葉與路邊物只鋪到背後 9–20 m，再轉大就會看到光禿的路
const YAW_MAX = 0.6, PITCH_MIN = -0.1, PITCH_MAX = 0.45;

// 水窪表：JS（壓到沒有）與地面 shader（畫出來）讀同一份。xyzw＝橫向位置、格內前後位置、半徑、有沒有
let seed = 20261225; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
export const PUDDLES = [];
for (let i = 0; i < CELLS; i++) {
  const lane = LANES[Math.floor(rnd() * 3)] + (rnd() - 0.5) * 0.2, off = 6 + rnd() * 18, r = 0.4 + rnd() * 0.22, on = rnd() < 0.6 ? 1 : 0;
  PUDDLES.push(new THREE.Vector4(lane, off, r, on));
}
export const puddleGrow = wet => 0.85 + 0.4 * wet;   // 下雨時水窪大一點（shader 用同一條式子）

export function makePlay() {
  const st = { lane: 1, lat: 0, vel: 0, acc: 0, roll: 0, cam: 0, y: 0, vy: 0, speed: 0, riderPx: innerWidth / 2, lastHit: -1, hits: 0, steers: 0,
    yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, dragging: false, locked: false, drags: 0 };

  // ── 水花：一小池點，騎士座標 ──
  const N = 480, pos = new Float32Array(N * 3).fill(-99), vel = new Float32Array(N * 3), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uCol: { value: new THREE.Vector3(1, 1, 1) }, uPx: { value: 800 } },
    vertexShader: /* glsl */`
      attribute float aLife; uniform float uPx; varying float vA;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv;
        vA = clamp(aLife*2.4, 0., 1.); gl_PointSize = uPx*(0.012 + 0.022*aLife)/max(-mv.z, 0.5); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uCol; varying float vA;
      void main(){ float a = smoothstep(.5, .12, length(gl_PointCoord - .5))*vA*0.5; if (a < 0.01) discard; gl_FragColor = vec4(uCol, a); }`,
  }));
  points.frustumCulled = false;
  let next = 0;
  function splash(speed) {
    for (let n = 0; n < 160; n++) {
      const i = next = (next + 1) % N, k = i * 3, side = Math.random() < 0.5 ? -1 : 1;
      pos[k] = (Math.random() - 0.5) * 0.2; pos[k + 1] = 0.04; pos[k + 2] = Math.random() < 0.5 ? -0.68 : 0.62;
      const up = Math.random(); vel[k] = side * (0.5 + Math.random() * 3.0) * (0.4 + up); vel[k + 1] = (0.6 + up * up * 3.4) * (0.6 + speed / 40); vel[k + 2] = speed * (0.12 + Math.random() * 0.4);
      life[i] = 0.4 + Math.random() * 0.5;
    }
  }

  // dir：-1 往左一條線、+1 往右。已經在最邊邊就只晃一下（每次點都有回應）。車停著（Claude 沒在跑）就不動。
  function steer(dir) {
    if (st.speed < 1.5) return false;
    const n = Math.max(0, Math.min(LANES.length - 1, st.lane + dir));
    if (n === st.lane) st.vel += dir * 0.9; else st.lane = n;
    st.steers++; return true;
  }

  function update(dt, o) {   // o: { speed, dP 里程 mod P, lap 第幾圈, wet }
    const k = r => 1 - Math.exp(-r * dt);
    st.speed = o.speed;
    // 換線：臨界阻尼彈簧。越快越俐落（執行中是高速壓車，思考時慢慢晃），停車時抓不到地 → 不動
    const grip = Math.min(1, o.speed / 4), w = (1.6 + 0.08 * o.speed) * grip;
    st.acc = w * w * (LANES[st.lane] - st.lat) - 2 * w * st.vel;
    st.vel += st.acc * dt; st.vel *= Math.exp(-dt * (1 - grip) * 6); st.lat += st.vel * dt;
    st.roll += (Math.max(-0.5, Math.min(0.5, -Math.atan(st.acc / 9.8))) - st.roll) * k(7);   // 壓車角：最多約 29°
    st.cam += (st.lat - st.cam) * k(0.9);          // 鏡頭慢半拍跟上，才看得出他切過去了
    // 轉鏡頭：拖曳中緊跟手，放開後慢慢回正；等你（locked）時不給拖、直接回正
    st.locked = !!o.locked; if (st.locked) st.dragging = false;
    if (!st.dragging) { const back = Math.exp(-dt * (st.locked ? 2.4 : 1.3)); st.tYaw *= back; st.tPitch *= back; }
    st.yaw += (st.tYaw - st.yaw) * k(12); st.pitch += (st.tPitch - st.pitch) * k(12);
    // 水窪
    const cell = Math.floor(o.dP / CELL), pd = PUDDLES[cell % CELLS];
    if (pd.w && o.speed > 3) {
      const r = pd.z * puddleGrow(o.wet), ds = o.dP - (cell * CELL + pd.y), key = cell + o.lap * CELLS;
      if (ds > -r * 1.7 - o.speed * dt && ds < r * 1.7 && Math.abs(st.lat - pd.x) < r + 0.12 && key !== st.lastHit) {
        st.lastHit = key; st.hits++; splash(o.speed); st.vy -= 0.4 + o.speed * 0.012;
      }
    }
    st.vy += (-120 * st.y - 14 * st.vy) * dt; st.y += st.vy * dt;   // 壓過去車身沉一下再彈回來
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      const j = i * 3; vel[j + 1] -= 9.8 * dt;
      pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; life[i] -= dt;
      if (life[i] <= 0 || pos[j + 1] < 0) { life[i] = 0; pos[j + 1] = -99; }
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aLife.needsUpdate = true;
    return st;
  }

  // 輸入：核心（themes/wp-input.js，主程式注入）只給通用的 wp:click／wp:drag，這裡決定它們在這個場景的意思。
  // 點擊＝往點的那一邊換一條線；拖曳＝繞著騎士轉鏡頭，放開回正（update 裡）；等你時鏡頭鎖住，拖不動
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pointer = px => steer(px < st.riderPx ? -1 : 1);
  let grab = null;   // 這次拖曳開始時的鏡頭角度
  function drag(d) {
    if (d.phase === 'end') { grab = null; st.dragging = false; return; }
    if (st.locked) { grab = null; return; }
    // 位移從按下的位置算起；只有拖到一半才解鎖（等你結束）時，改從當下的位置算，鏡頭才不會跳
    if (d.phase === 'start' || !grab) { const s0 = d.phase === 'start'; grab = { yaw: st.yaw, pitch: st.pitch, dx: s0 ? 0 : d.dx, dy: s0 ? 0 : d.dy }; st.drags++; }
    st.dragging = true;
    st.tYaw = clamp(grab.yaw - (d.dx - grab.dx) / innerWidth * 2.4, -YAW_MAX, YAW_MAX);          // 往右拖 → 鏡頭繞到左邊，畫面跟著手往右走
    st.tPitch = clamp(grab.pitch + (d.dy - grab.dy) / innerHeight * 1.2, PITCH_MIN, PITCH_MAX);   // 往下拖 → 鏡頭升高
  }
  addEventListener('wp:click', e => pointer(e.detail.x));
  addEventListener('wp:drag', e => drag(e.detail));
  addEventListener('keydown', e => { if (e.key === 'ArrowLeft') steer(-1); else if (e.key === 'ArrowRight') steer(1); });

  return { st, points, steer, pointer, drag, update, splash };
}
