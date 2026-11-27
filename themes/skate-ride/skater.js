// 滑板少年：three.js 基本形狀拼的（之後換成 Tripo 的 GLB），動作全部程序化。
// 座標（root 內）：板頭朝 −Z、右手邊 +X、地面 y＝0。一般站姿（regular）：左腳在前、胸口朝 +X（海那一側）。
// 做法：每個姿勢是一組數字（骨盆位置與朝向、上身前彎與扭轉、頭、兩腳落點、兩手落點），幾個姿勢按權重混合；
// 腿與手臂是兩節骨的 IK（給髖／肩與落點，膝／肘往指定方向彎）。
//   cruise 巡航（隨刻滑擺動）／push 蹬地（後腳下板、踩地往後撥、收回）／tuck 蹲低衝／brake 腳煞拖地／
//   stand 停下單腳撐地（可回頭、偶爾揮手）／sit 坐在護欄上（板子立在旁邊）
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), HALF = Math.PI / 2;
export const DECK = 0.095;                       // 板面離地
const ANKLE = 0.075, THIGH = 0.39, SHIN = 0.39, UARM = 0.25, FARM = 0.23;
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// 姿勢：hip 骨盆位置；yaw 胸口朝向（0＝朝前 −Z、−π/2＝朝 +X）；bend 上身前彎；twist 上身相對骨盆的扭轉；roll 側傾；
// hYaw／hPitch 頭；fF／fB 前腳（左）／後腳（右）的鞋底中心 [x, y, z, 腳尖朝向, 腳尖下壓]；hL／hR 手相對肩膀的位置（上身座標）
const POSE = {
  cruise: { hip: [0.03, DECK + ANKLE + 0.63, 0.01], yaw: -HALF + 0.42, bend: 0.22, twist: 0.30, roll: 0, hYaw: 0.72, hPitch: 0.05,
    fF: [0, DECK, -0.20, -HALF + 0.55, 0], fB: [0, DECK, 0.22, -HALF + 0.05, 0], hL: [-0.12, -0.40, -0.16], hR: [0.13, -0.38, 0.03] },
  tuck: { hip: [0.03, DECK + ANKLE + 0.37, 0.05], yaw: -HALF + 0.72, bend: 1.12, twist: 0.22, roll: 0, hYaw: 0.5, hPitch: 0.85,
    fF: [0, DECK, -0.22, -HALF + 0.6, 0], fB: [0, DECK, 0.24, -HALF + 0.1, 0], hL: [0.10, -0.27, 0.22], hR: [-0.10, -0.27, 0.22] },
  push: { hip: [-0.01, DECK + ANKLE + 0.65, -0.07], yaw: -0.35, bend: 0.34, twist: 0.1, roll: 0, hYaw: 0.25, hPitch: 0.1,
    fF: [0, DECK, -0.17, -0.15, 0], fB: [0.21, 0, 0.1, -0.1, 0], hL: [-0.10, -0.40, -0.08], hR: [0.10, -0.40, 0.02] },
  brake: { hip: [0.05, DECK + ANKLE + 0.67, 0.02], yaw: -0.42, bend: 0.04, twist: -0.1, roll: 0, hYaw: 0.3, hPitch: 0,
    fF: [0, DECK, -0.17, -0.15, 0], fB: [0.22, 0, 0.13, -0.2, 0], hL: [-0.30, -0.22, -0.05], hR: [0.30, -0.24, 0.10] },
  stand: { hip: [0.08, DECK + ANKLE + 0.70, 0.03], yaw: -0.5, bend: 0.03, twist: 0, roll: 0, hYaw: 0.35, hPitch: 0,
    fF: [0, DECK, -0.15, -0.25, 0], fB: [0.25, 0, 0.14, -0.6, 0], hL: [-0.08, -0.45, -0.02], hR: [0.09, -0.45, 0.03] },
  sit: { hip: [0, 0.87, 0], yaw: -HALF, bend: 0.2, twist: 0, roll: 0, hYaw: 0, hPitch: 0,
    fF: [0.37, 0.40, -0.11, -HALF, 0.45], fB: [0.37, 0.40, 0.11, -HALF, 0.45], hL: [-0.12, -0.42, 0.06], hR: [0.12, -0.42, 0.06] },
};
function mixPose(out, a, b, t) {
  for (const k in a) { const x = a[k], y = b[k]; if (typeof x === 'number') out[k] = x + (y - x) * t; else { const o = out[k] || (out[k] = []); for (let i = 0; i < x.length; i++) o[i] = x[i] + (y[i] - x[i]) * t; } }
  return out;
}

export function makeSkater() {
  const root = new THREE.Group(), board = new THREE.Group(), body = new THREE.Group(); root.add(board, body);
  const grad = new THREE.DataTexture(new Uint8Array([120, 120, 200, 255]), 4, 1, THREE.RedFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  const M = (color, o = {}) => new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: grad }, o));
  const mat = { tee: M('#dedbd3'), shorts: M('#26345e'), skin: M('#e8ac84'), sock: M('#d8d6d0'), shoe: M('#d2ccbc'), sole: M('#b78a54'), hair: M('#2a1c15'), cap: M('#4a8f8c'),
    grip: M('#1d1d20'), deck: M('#e2711d', { side: THREE.DoubleSide }), wood: M('#d9b77c'), truck: M('#a9aeb3'), wheel: M('#efe6cc'), eye: M('#20140f') };
  const add = (geo, m, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const cylG = new THREE.CylinderGeometry(1, 1, 1, 10), sphG = new THREE.SphereGeometry(1, 12, 8);
  const q = new THREE.Quaternion(), d = V();
  function setLimb(o, a, b) { d.subVectors(b, a); const l = Math.max(d.length(), 1e-4); o.position.addVectors(a, b).multiplyScalar(0.5); o.scale.set(o.userData.r, l, o.userData.r); o.quaternion.copy(q.setFromUnitVectors(UP, d.divideScalar(l))); }
  const limb = (m, r) => { const o = new THREE.Mesh(cylG, m); o.userData.r = r; body.add(o); return o; };
  const ball = (m, r) => { const o = new THREE.Mesh(sphG, m); o.scale.setScalar(r); body.add(o); return o; };

  // ── 滑板：板身（兩端上翹的圓頭板）、兩組輪架、四顆輪 ──
  const deck = new THREE.Group(); deck.position.y = 0.06; board.add(deck);
  {
    const NJ = 16, NI = 4, L = 0.40, top = [], idx = [];
    const prof = z => { const e = Math.max(0, Math.abs(z) - 0.27); return [0.1 * Math.sqrt(Math.max(0, 1 - Math.pow(e / 0.135, 2))), DECK - 0.06 + e * 0.42]; };
    for (let j = 0; j <= NJ; j++) { const z = -L + 2 * L * j / NJ, [w, y] = prof(z); for (let i = 0; i <= NI; i++) top.push((i / NI * 2 - 1) * w, y, z); }
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { const a = j * (NI + 1) + i, b = a + 1, c = a + NI + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
    const mk = (dy, flip) => { const g = new THREE.BufferGeometry(), p = new Float32Array(top); for (let i = 1; i < p.length; i += 3) p[i] += dy; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(flip ? idx.slice().reverse() : idx); g.computeVertexNormals(); return g; };
    add(mk(0, false), mat.grip, deck); add(mk(-0.013, true), mat.deck, deck);
    // 板邊：一圈木色
    const rim = [], ri = []; const ring = [];
    for (let j = 0; j <= NJ; j++) ring.push(j * (NI + 1)); for (let j = NJ; j >= 0; j--) ring.push(j * (NI + 1) + NI);
    ring.forEach(k => { rim.push(top[k * 3], top[k * 3 + 1], top[k * 3 + 2], top[k * 3], top[k * 3 + 1] - 0.013, top[k * 3 + 2]); });
    for (let i = 0; i < ring.length; i++) { const a = i * 2, b = ((i + 1) % ring.length) * 2; ri.push(a, a + 1, b, b, a + 1, b + 1); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rim), 3)); rg.setIndex(ri); rg.computeVertexNormals();
    add(rg, new THREE.MeshToonMaterial({ color: '#d9b77c', gradientMap: grad, side: THREE.DoubleSide }), deck);
  }
  const wheels = [];
  for (const z of [-0.24, 0.24]) {
    add(new THREE.BoxGeometry(0.06, 0.03, 0.07), mat.truck, board, 0, 0.055, z); add(new THREE.BoxGeometry(0.2, 0.022, 0.03), mat.truck, board, 0, 0.03, z);
    for (const x of [-0.105, 0.105]) { const w = add(new THREE.CylinderGeometry(0.029, 0.029, 0.036, 14).rotateZ(HALF), mat.wheel, board, x, 0.029, z); add(new THREE.BoxGeometry(0.038, 0.012, 0.012), mat.truck, w); wheels.push(w); }
  }

  // ── 身體 ──
  const pelvis = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(); body.add(pelvis); pelvis.add(torso); torso.add(head);
  torso.position.set(0, 0.09, 0); head.position.set(0, 0.43, 0);
  add(new THREE.BoxGeometry(0.31, 0.2, 0.2), mat.shorts, pelvis, 0, 0, 0);
  const tee = add(new THREE.CylinderGeometry(0.165, 0.2, 0.5, 12), mat.tee, torso, 0, 0.16, 0); tee.scale.set(1.08, 1, 0.74);       // 寬鬆的白 T，下襬蓋過褲頭
  const sh = add(new THREE.SphereGeometry(0.17, 12, 8), mat.tee, torso, 0, 0.385, 0); sh.scale.set(1.22, 0.42, 0.72);               // 肩
  add(new THREE.CylinderGeometry(0.042, 0.048, 0.08, 8), mat.skin, head, 0, 0.0, 0);
  add(new THREE.SphereGeometry(0.106, 16, 12), mat.skin, head, 0, 0.115, 0);
  const hair = add(new THREE.SphereGeometry(0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), mat.hair, head, 0, 0.122, 0.012); hair.rotation.x = 0.5;
  for (let i = 0; i < 7; i++) { const a = -1.9 + i * 0.63, t = add(new THREE.ConeGeometry(0.03, 0.075, 5), mat.hair, head, Math.sin(a) * 0.1, 0.075 + (i % 2) * 0.015, Math.cos(a) * 0.1 + 0.01); t.rotation.set(Math.cos(a) * 2.0, 0, -Math.sin(a) * 2.0); }
  const cap = add(new THREE.SphereGeometry(0.119, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), mat.cap, head, 0, 0.13, 0.008); cap.rotation.x = 0.28;   // 反戴的帽子：帽舌在後
  const brim = add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 12), mat.cap, head, 0, 0.125, 0.145); brim.scale.set(1, 1, 1.05); brim.rotation.x = 0.35;
  for (const s of [-1, 1]) { const e = add(sphG, mat.eye, head, s * 0.04, 0.118, -0.096); e.scale.set(0.013, 0.02, 0.008); }
  const arms = [-1, 1].map(s => ({ s, sleeve: limb(mat.tee, 0.064), up: limb(mat.skin, 0.036), lo: limb(mat.skin, 0.031), elbow: ball(mat.skin, 0.035), hand: ball(mat.skin, 0.043) }));
  const legs = [-1, 1].map(s => {
    const shoe = new THREE.Group(); body.add(shoe); shoe.rotation.order = 'YXZ';
    add(new THREE.BoxGeometry(0.1, 0.07, 0.25), mat.shoe, shoe, 0, 0.052, -0.035); add(new THREE.BoxGeometry(0.106, 0.022, 0.262), mat.sole, shoe, 0, 0.011, -0.035);
    return { s, thigh: limb(mat.shorts, 0.083), knee: ball(mat.skin, 0.05), shin: limb(mat.skin, 0.046), sock: limb(mat.sock, 0.05), shoe };
  });

  const P0 = {}, P1 = {}, a = V(), b = V(), c = V(), e = V(), pole = V(), m4 = new THREE.Matrix4(), inv = new THREE.Matrix4(), bq = new THREE.Quaternion(), bq2 = new THREE.Quaternion(), eul = new THREE.Euler();
  // 兩節骨 IK：a＝根、c＝落點（太遠會被拉回來），回傳關節位置在 b
  function ik(a, c, l1, l2, pole, b) {
    d.subVectors(c, a); let L = d.length(); const max = (l1 + l2) * 0.995;
    if (L > max) { c.copy(a).addScaledVector(d, max / L); L = max; }
    d.divideScalar(Math.max(L, 1e-4));
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0));
    e.copy(pole).addScaledVector(d, -pole.dot(d)); if (e.lengthSq() < 1e-6) e.set(0, 0, 1); e.normalize();
    b.copy(a).addScaledVector(d, x).addScaledVector(e, h);
  }
  const st = { brake: 0, stand: 0, look: 0, sit: 0, sitE: 0, pushW: 0, pushing: false, phase: 0, left: 0, drive: 0, wave: 0, nextWave: 5, spin: 0, height: 1.5, flap: 0 };
  const chest = V(0, 1.1, 0);

  // 開始蹬地 n 下（已經在蹬就不重來）
  function startPush(n = 3) { if (!st.pushing) { st.pushing = true; st.phase = 0; st.left = n; } }

  function update(dt, t, o) {   // o: { speed, spin(輪子轉角增量), yaw, pitch, lean, carve(−1..1), tuck, braking, stopped, look, sit(0/1), dRail }
    const k = x => 1 - Math.exp(-x * dt);
    st.brake += ((o.braking ? 1 : 0) - st.brake) * k(5);
    st.stand += ((o.stopped ? 1 : 0) - st.stand) * k(3);
    st.look += ((o.look && o.stopped ? 1 : 0) - st.look) * k(1.8);
    st.sit = Math.min(1, Math.max(0, st.sit + (o.sit ? dt : -dt) / 1.8)); st.sitE = smooth(st.sit);
    // 蹬地：一下 0.82 秒，前 48% 腳在地上往後撥
    const T = 0.82;
    if (st.pushing) { st.phase += dt / T; if (st.phase >= 1) { st.phase -= 1; if (--st.left <= 0) st.pushing = false; } }
    st.pushW += ((st.pushing ? 1 : 0) - st.pushW) * k(st.pushing ? 7 : 5);
    const ph = st.phase, contact = ph < 0.48, u = contact ? ph / 0.48 : (ph - 0.48) / 0.52;
    st.drive = st.pushing && contact ? Math.sin(Math.PI * u) : 0;

    // ── 姿勢混合 ──
    const cv = o.carve || 0, run = Math.min(1, o.speed / 6);
    mixPose(P0, POSE.cruise, POSE.tuck, o.tuck);
    // 巡航的活動：隨刻滑一起一伏、手臂反向擺
    const live = (1 - o.tuck * 0.7) * run;
    P0.hip[1] -= 0.045 * Math.abs(cv) * live; P0.hip[0] += 0.03 * cv * live; P0.bend += 0.08 * cv * live; P0.twist += 0.12 * cv * live;
    P0.hL[0] -= 0.10 * live * (0.5 + 0.5 * cv); P0.hL[1] += 0.10 * live * (0.5 + 0.5 * cv); P0.hL[2] -= 0.06 * cv * live;
    P0.hR[0] += 0.10 * live * (0.5 - 0.5 * cv); P0.hR[1] += 0.10 * live * (0.5 - 0.5 * cv); P0.hR[2] += 0.06 * cv * live;
    P0.hip[1] += Math.sin(t * 1.9) * 0.006;
    if (st.pushW > 0.002) {
      mixPose(P1, POSE.push, POSE.push, 0);
      const sw = Math.cos(ph * Math.PI * 2);
      if (contact) { P1.fB[2] = -0.2 + 0.72 * u; P1.fB[1] = 0; P1.fB[4] = 0.5 * smooth((u - 0.6) / 0.4); }
      else { P1.fB[2] = 0.52 - 0.72 * smooth(u); P1.fB[1] = 0.03 + 0.15 * Math.sin(Math.PI * u); P1.fB[4] = 0.5 * (1 - u); }
      P1.hip[1] -= 0.075 * (contact ? Math.sin(Math.PI * u) : 0); P1.hip[2] += 0.04 * sw; P1.bend += 0.08 * (contact ? Math.sin(Math.PI * u) : 0);
      P1.hL[2] += 0.16 * sw; P1.hR[2] -= 0.2 * sw; P1.hR[1] += 0.05; P1.twist += 0.15 * sw;
      mixPose(P0, P0, P1, st.pushW);
    }
    if (st.brake > 0.002) { mixPose(P1, POSE.brake, POSE.brake, 0); P1.fB[2] += Math.sin(t * 31) * 0.006; P1.hL[1] += Math.sin(t * 5) * 0.03; P1.hR[1] -= Math.sin(t * 5) * 0.03; mixPose(P0, P0, P1, st.brake); }
    if (st.stand > 0.002) {
      mixPose(P1, POSE.stand, POSE.stand, 0);
      P1.hip[0] += Math.sin(t * 0.6) * 0.012; P1.hip[1] += Math.sin(t * 1.4) * 0.004; P1.hYaw += Math.sin(t * 0.37) * 0.15 * (1 - st.look);
      // 回頭：上身扭過去、頭再轉，越過右肩看鏡頭；偶爾舉手揮一下
      P1.twist -= 0.85 * st.look; P1.hYaw += (-1.45 - P1.hYaw) * st.look; P1.hPitch += 0.08 * st.look; P1.roll = 0.04 * st.look;
      st.nextWave -= dt * (st.look > 0.8 ? 1 : 0); if (st.nextWave <= 0) { st.wave = 1; st.nextWave = 7 + (Math.sin(t * 12.9) * 0.5 + 0.5) * 6; }
      const wv = smooth(Math.min(st.wave * 4, (1 - st.wave) * 4, 1)); st.wave = Math.max(0, st.wave - dt / 2.4);
      P1.hR[0] += (0.30 - P1.hR[0] + Math.sin(t * 9) * 0.07) * wv; P1.hR[1] += (0.22 - P1.hR[1]) * wv; P1.hR[2] += (0.10 - P1.hR[2]) * wv;
      mixPose(P0, P0, P1, st.stand);
    }
    if (st.sitE > 0.002) {
      mixPose(P1, POSE.sit, POSE.sit, 0);
      const x0 = o.dRail;
      P1.hip[0] = x0 - 0.02; P1.fF[0] += x0; P1.fB[0] += x0;
      P1.fF[1] += Math.sin(t * 1.3) * 0.05; P1.fB[1] += Math.sin(t * 1.3 + 2.2) * 0.05; P1.fF[0] += Math.sin(t * 1.3) * 0.03; P1.fB[0] += Math.sin(t * 1.3 + 2.2) * 0.03;   // 晃腳
      P1.hYaw = Math.sin(t * 0.23) * 0.5 + Math.sin(t * 0.11 + 1) * 0.25; P1.hPitch = 0.06 + Math.sin(t * 0.17) * 0.05; P1.bend += Math.sin(t * 0.9) * 0.012;
      mixPose(P0, P0, P1, st.sitE);
      P0.hip[1] += Math.sin(Math.PI * st.sitE) * 0.2;                              // 換位置時小跳一下
    }
    const p = P0, sit = st.sitE;

    // ── root／板／身體側傾 ──
    root.rotation.set(o.pitch * (1 - sit), o.yaw, 0, 'YXZ');
    const lean = o.lean * (1 - st.pushW * 0.6) * (1 - sit), g = -lean, hpv = 0.085;
    body.rotation.z = g; body.position.set(hpv * Math.sin(g), hpv - hpv * Math.cos(g), 0);
    deck.rotation.z = THREE.MathUtils.clamp(g, -0.22, 0.22);
    st.spin = (st.spin + o.spin) % (Math.PI * 2); for (const w of wheels) w.rotation.x = -st.spin;
    // 坐下時板子立在護欄邊（板尾著地、板面朝路）
    board.position.set((o.dRail - 0.2) * sit, 0.395 * sit + Math.sin(Math.PI * sit) * 0.15, 0.72 * sit);
    bq.setFromEuler(eul.set(0, 0, 0, 'YXZ')); bq2.setFromEuler(eul.set(HALF - 0.2, -HALF, 0, 'YXZ')); board.quaternion.copy(bq).slerp(bq2, sit);

    // ── 骨盆、上身、頭 ──
    body.updateMatrix(); inv.copy(body.matrix).invert();
    const toBody = v => v.applyMatrix4(inv);                                     // root 座標 → 身體座標（踩地的腳、坐著的位置不跟著側傾）
    pelvis.position.set(p.hip[0], p.hip[1], p.hip[2]); pelvis.rotation.set(0, p.yaw, p.roll, 'YXZ');
    torso.rotation.set(-p.bend, p.twist, p.roll, 'YXZ'); head.rotation.set(p.hPitch + p.bend * 0.15, p.hYaw, 0, 'YXZ');
    pelvis.updateMatrix(); torso.updateMatrix(); m4.multiplyMatrices(pelvis.matrix, torso.matrix);
    chest.set(0, 0.25, 0).applyMatrix4(m4).applyMatrix4(body.matrix);
    // 腿
    for (const Lg of legs) {
      const f = Lg.s < 0 ? p.fF : p.fB, ground = f[1] < DECK - 0.03 || sit > 0.5;
      a.set(Lg.s * 0.09, -0.04, 0).applyMatrix4(pelvis.matrix);
      const cy = Math.cos(f[3]), sy = Math.sin(f[3]);                              // 腳尖方向 (−sin, 0, −cos)
      c.set(f[0], f[1], f[2]); if (ground) toBody(c);
      Lg.shoe.position.copy(c); Lg.shoe.rotation.set(-f[4], f[3], ground ? -g : 0, 'YXZ');
      c.set(f[0] + sy * 0.05, f[1] + ANKLE + f[4] * 0.05, f[2] + cy * 0.05); if (ground) toBody(c);   // 腳踝在鞋底中心後上方
      pole.set(-Math.sin(p.yaw), 0.15, -Math.cos(p.yaw)).addScaledVector(e.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), Lg.s * 0.35);   // 膝蓋朝胸口方向、略往外
      ik(a, c, THIGH, SHIN, pole, b);
      setLimb(Lg.thigh, a, b); Lg.knee.position.copy(b); setLimb(Lg.shin, b, c);
      e.lerpVectors(b, c, 0.62); setLimb(Lg.sock, e, c);
    }
    // 手臂
    for (const A of arms) {
      const hnd = A.s < 0 ? p.hL : p.hR;
      a.set(A.s * 0.205, 0.37, 0).applyMatrix4(m4);
      c.set(A.s * 0.205 + hnd[0], 0.37 + hnd[1], hnd[2]).applyMatrix4(m4);
      if (sit > 0.01) { e.set(o.dRail - 0.03, 0.80, A.s * 0.27); c.lerp(e, sit); }  // 坐著：手撐在護欄上（A.s<0 是左手，身體朝 +X 時左手在 −Z）
      pole.set(A.s * 0.5, -0.35, 1).transformDirection(m4);
      ik(a, c, UARM, FARM, pole, b);
      e.lerpVectors(a, b, 0.72); setLimb(A.sleeve, a, e); setLimb(A.up, a, b); A.elbow.position.copy(b); setLimb(A.lo, b, c); A.hand.position.copy(c);
    }
    st.height = 0.5 + p.hip[1] * (1 - 0.35 * o.tuck);
  }
  update(0, 0, { speed: 0, spin: 0, yaw: 0, pitch: 0, lean: 0, carve: 0, tuck: 0, braking: false, stopped: false, look: false, sit: 0, dRail: 3 });
  return { root, board, body, update, st, chest, startPush, mat };
}
