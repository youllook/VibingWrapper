// 滑板手：動作全部程序化。預設載入真模型（models/skater_girl.glb，Mixamo 骨架，見下面 attachModel／poseRig），
// 姿勢來源仍是基本形狀拼的積木人（?skater=box 時直接顯示它）。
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
    fF: [0, DECK, -0.22, -HALF + 0.6, 0], fB: [0, DECK, 0.24, -HALF + 0.1, 0], hL: [0.05, -0.40, 0.07], hR: [-0.05, -0.40, 0.07] },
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

  // ── 真模型（Tripo 生成 → 重拓撲 → Mixamo 骨架，models/skater_girl.glb）──
  // 姿勢還是上面那一套數字：骨盆／上身／頭的轉動直接套到 Hips／Spine×3／Neck／Head（相對綁定姿勢的差），
  // 腿與手臂用同一支兩節骨 IK 算出膝／肘的位置，再把 UpLeg／Leg、Arm／ForeArm 轉過去指著它；腳掌的朝向＝鞋底的朝向。
  // 模型座標：臉朝 +Z、左手邊 +X、腳底 y＝0；掛進來時轉 180° 並放大到身高 1.65 公尺。
  let rig = null;
  const R = { W: {}, P: {} }, LIFT = 0.07;      // 她的腿＋腳踝比積木人長：骨盆抬高一點
  const PARENT = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' };
  for (const sd of ['Left', 'Right']) Object.assign(PARENT, { [sd + 'UpLeg']: 'Hips', [sd + 'Leg']: sd + 'UpLeg', [sd + 'Foot']: sd + 'Leg', [sd + 'Shoulder']: 'Spine2', [sd + 'Arm']: sd + 'Shoulder', [sd + 'ForeArm']: sd + 'Arm', [sd + 'Hand']: sd + 'ForeArm' });
  const Qn = () => new THREE.Quaternion(), qT = Qn(), qA = Qn(), qB = Qn(), qF = Qn(), qTw = Qn(), D0 = Qn(), D1 = Qn(), D2 = Qn(), qI = Qn();
  const ra = V(), rb = V(), rc = V(), rd = V(), re = V(), rf = V(), rp = V(), rdir = V();
  function attachModel(model, height = 1.65) {
    model.updateMatrixWorld(true);
    const bones = {}, bindQ = {}, bindP = {};
    model.traverse(o => {
      if (o.isBone) { const n = o.name.replace(/^mixamorig:?/, ''); bones[n] = o; bindQ[n] = o.getWorldQuaternion(Qn()); bindP[n] = o.getWorldPosition(V()); }
      if (o.isSkinnedMesh) {   // Tripo 的材質是半透明混合：換成不透明的 toon 材質（跟場景同一套兩段明暗），只留底色貼圖
        o.frustumCulled = false; const m = o.material;
        const ramp = new Uint8Array(32); for (let i = 0; i < 32; i++) ramp[i] = 150 + 105 * smooth((i / 31 - 0.46) / 0.2);
        const soft = new THREE.DataTexture(ramp, 32, 1, THREE.RedFormat); soft.minFilter = soft.magFilter = THREE.LinearFilter; soft.needsUpdate = true;
        if (m.map) m.map.anisotropy = 4;
        o.material = new THREE.MeshToonMaterial({ map: m.map, gradientMap: soft, side: THREE.DoubleSide, transparent: false, depthWrite: true }); m.dispose();
        { const P = o.geometry.attributes.position, w = new Float32Array(P.count), v = V(), hd = bones.Head ? bones.Head.getWorldPosition(V()) : V(0, 0.84, 0); let nP = 0;
          for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix); const back = hd.z - v.z, up = v.y - hd.y;
            w[i] = smooth((back - 0.055) / 0.07) * smooth((up + 0.06) / 0.05) * smooth((0.11 - Math.abs(v.x - hd.x)) / 0.04); if (w[i] > 0.01) nP++; }
          o.geometry.setAttribute('aPony', new THREE.BufferAttribute(w, 1)); R.ponyN = nP;
          R.ponyU = { value: V() }; R.ponyInv = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(o.bindMatrix).invert());
          o.material.onBeforeCompile = sh => { sh.uniforms.uPony = R.ponyU; sh.vertexShader = 'attribute float aPony; uniform vec3 uPony;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed += uPony*aPony*aPony;'); }; }
      }
    });
    for (const n in PARENT) if (!bones[n] || !bones[PARENT[n]]) { console.warn('skater model: missing bone', n); return false; }
    { let hw = 0, back = 0, th = 0; const hp = bindP.Hips, ux = Math.abs(bindP.LeftUpLeg.x - hp.x), v = V();
      model.traverse(o => { if (!o.isSkinnedMesh) return; const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.bindMatrix); const dx = Math.abs(v.x - hp.x);
          if (Math.abs(v.y - hp.y) < 0.035 && dx < 0.15) { hw = Math.max(hw, dx); back = Math.max(back, hp.z - v.z); }
          if (Math.abs(v.y - (hp.y - 0.10)) < 0.02 && dx < 0.16) th = Math.max(th, dx); } });
      R.hipR = THREE.MathUtils.clamp(hw - ux, 0.045, 0.11); R.buttR = 0.08; R.buttZ = Math.max(0.015, back - 0.08); R.thighR = THREE.MathUtils.clamp(th - ux, 0.045, 0.075); }
    const top = bindP.HeadTop_End ? bindP.HeadTop_End.y * 1.083 : 0.978;         // 頭頂骨再加頭髮
    for (const sd of ['Left', 'Right']) {
      const H = bindP[sd + 'Hand'], M1 = bindP[sd + 'HandMiddle1'], I1 = bindP[sd + 'HandIndex1'], P1b = bindP[sd + 'HandPinky1']; if (!H || !M1 || !I1 || !P1b) continue;
      const nrm = V().subVectors(I1, P1b).cross(V().subVectors(M1, H)).normalize(); if (nrm.z < 0) nrm.negate();   // 掌心朝前（A-pose 的手掌面向正面）
      (R.palm || (R.palm = {}))[sd] = nrm.clone(); (R.hdir || (R.hdir = {}))[sd] = V().subVectors(M1, H).normalize();
      ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].forEach((f, fi) => { for (let j = 1; j <= 3; j++) {
        const n = sd + 'Hand' + f + j, b = bones[n], c = bindP[sd + 'Hand' + f + (j + 1)]; if (!b || !c) continue;
        const dir = V().subVectors(c, bindP[n]).normalize(), ax = V().crossVectors(dir, nrm).normalize(), ang = (f === 'Thumb' ? 0.15 : 0.27 + 0.04 * fi) * (j === 1 ? 0.75 : 1);
        const Wb = bindQ[n], dq = Wb.clone().invert().multiply(Qn().setFromAxisAngle(ax, ang)).multiply(Wb); b.quaternion.multiply(dq); } });
    }
    R.S = height / top; R.bones = bones; R.bindQ = bindQ; R.bindP = bindP; R.bindL = {}; for (const n in bones) R.bindL[n] = bones[n].quaternion.clone();
    const len = (a, b) => bindP[a].distanceTo(bindP[b]);
    R.thigh = len('LeftUpLeg', 'LeftLeg'); R.shin = len('LeftLeg', 'LeftFoot'); R.uarm = len('LeftArm', 'LeftForeArm'); R.farm = len('LeftForeArm', 'LeftHand');
    R.ankle = bindP.LeftFoot.y * R.S; R.reach = (R.uarm + R.farm) * R.S;
    for (const c of body.children) c.visible = false;                             // 積木人藏起來（姿勢照算，當骨架的來源）
    for (const n of ['LeftHand', 'RightHand']) if (bones[n]) bones[n].scale.setScalar(HAND_SCALE);   // Tripo 的手掌偏大，縮小（手指跟著縮）
    rig = new THREE.Group(); rig.scale.setScalar(R.S); rig.rotation.y = Math.PI; rig.add(model); body.add(rig);
    return true;
  }
  const HAND_SCALE = +(new URLSearchParams(location.search).get('hand') || 0.82);
  const conj = (out, q) => out.set(-q.x, q.y, -q.z, q.w);                         // 身體座標的轉動 → 模型座標（繞 Y 轉 180° 的共軛）
  const toM = v => v.set(-v.x / R.S, v.y / R.S, -v.z / R.S), dirM = v => v.set(-v.x, v.y, -v.z);
  function setW(n, qw) {                                                          // 給骨頭的「模型座標朝向」，換算成相對父骨的轉動
    const w = R.W[n] || (R.W[n] = Qn()); w.copy(qw); const pq = R.W[PARENT[n]];
    if (pq) R.bones[n].quaternion.copy(qT.copy(pq).invert()).multiply(w); else R.bones[n].quaternion.copy(w);
  }
  const keepW = n => (R.W[n] || (R.W[n] = Qn())).copy(R.W[PARENT[n]]).multiply(R.bones[n].quaternion);   // 不驅動的骨頭：跟著父骨
  const fk = n => (R.P[n] || (R.P[n] = V())).copy(R.bones[n].position).applyQuaternion(R.W[PARENT[n]]).add(R.P[PARENT[n]]);
  const delta = (out, n) => out.copy(R.bindQ[n]).invert().premultiply(R.W[n]);    // 這根骨頭相對綁定姿勢轉了多少
  // 把骨頭 n 轉到指向 dir：先繼承上一節的轉動 Dp，再補最小旋轉；給 bend 的話再繞骨軸扭到彎曲面（膝蓋／手肘才是鉸鏈）
  function aim(n, child, Dp, dir, bend, Dout) {
    rd.subVectors(R.bindP[child], R.bindP[n]).normalize().applyQuaternion(Dp);
    Dout.copy(qB.setFromUnitVectors(rd, dir)).multiply(Dp);
    if (bend) {
      re.set(0, 0, 1).applyQuaternion(Dout); re.addScaledVector(dir, -re.dot(dir));
      rf.copy(bend).addScaledVector(dir, -bend.dot(dir));
      if (re.lengthSq() > 1e-6 && rf.lengthSq() > 1e-6) Dout.premultiply(qB.setFromUnitVectors(re.normalize(), rf.normalize()));
    }
    setW(n, qA.copy(Dout).multiply(R.bindQ[n]));
  }
  function poseRig(p, o, g, sit) {
    const B = R.bones;
    // 軀幹：骨盆、三節脊椎分攤上身的前彎與扭轉、脖子與頭
    qTw.copy(pelvis.quaternion).multiply(torso.quaternion);
    setW('Hips', conj(qA, pelvis.quaternion).multiply(R.bindQ.Hips));
    B.Hips.position.copy(toM(ra.copy(pelvis.position))); R.P.Hips = B.Hips.position;
    for (const [n, w] of [['Spine', 0.34], ['Spine1', 0.67], ['Spine2', 1]]) { qF.copy(pelvis.quaternion).multiply(qB.copy(qI).slerp(torso.quaternion, w)); fk(n); setW(n, conj(qA, qF).multiply(R.bindQ[n])); }
    fk('Neck'); qF.copy(qTw).multiply(qB.copy(qI).slerp(head.quaternion, 0.4)); setW('Neck', conj(qA, qF).multiply(R.bindQ.Neck));
    fk('Head'); qF.copy(qTw).multiply(head.quaternion); setW('Head', conj(qA, qF).multiply(R.bindQ.Head));
    for (const Lg of legs) {
      const sd = Lg.s < 0 ? 'Left' : 'Right';
      fk(sd + 'UpLeg'); ra.copy(R.P[sd + 'UpLeg']);
      // 腳踝＝鞋底中心往上、往腳跟一點（跟著腳掌的朝向）
      rc.set(0, R.ankle, 0.07).applyQuaternion(Lg.shoe.quaternion).add(Lg.shoe.position); toM(rc);
      rp.set(-Math.sin(p.yaw), 0.15, -Math.cos(p.yaw)).addScaledVector(rf.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), Lg.s * 0.35); dirM(rp);
      ik(ra, rc, R.thigh, R.shin, rp, rb); rp.copy(e);                            // e＝膝蓋彎出去的方向
      delta(D0, 'Hips');
      aim(sd + 'UpLeg', sd + 'Leg', D0, rdir.subVectors(rb, ra).normalize(), rp, D1);
      aim(sd + 'Leg', sd + 'Foot', D1, rdir.subVectors(rc, rb).normalize(), null, D2);
      setW(sd + 'Foot', conj(qA, Lg.shoe.quaternion).multiply(R.bindQ[sd + 'Foot']));
    }
    for (const A of arms) {
      const sd = A.s < 0 ? 'Left' : 'Right', hnd = A.s < 0 ? p.hL : p.hR;
      keepW(sd + 'Shoulder'); fk(sd + 'Shoulder'); fk(sd + 'Arm');
      // 鎖骨：往手的方向帶三成，手舉高／往後伸時肩膀才不會擠成一團
      rc.set(hnd[0], hnd[1], hnd[2]).applyQuaternion(qTw); dirM(rc).normalize();
      delta(D0, 'Spine2'); rd.subVectors(R.bindP[sd + 'Arm'], R.bindP[sd + 'Shoulder']).normalize().applyQuaternion(D0);
      qF.copy(qI).slerp(qB.setFromUnitVectors(rd, rc), 0.3 * (1 - sit)).multiply(D0);
      setW(sd + 'Shoulder', qA.copy(qF).multiply(R.bindQ[sd + 'Shoulder'])); fk(sd + 'Arm'); ra.copy(R.P[sd + 'Arm']);
      // 手的落點：姿勢裡是「相對肩膀」的位移，照她的臂長縮放
      rc.set(hnd[0], hnd[1], hnd[2]).multiplyScalar(R.reach / 0.48).applyQuaternion(qTw); dirM(rc).multiplyScalar(1 / R.S).add(ra);
      if (sit > 0.01) rc.lerp(toM(rf.set(o.dRail - 0.02, 0.83, A.s * 0.25)), sit);
      rp.set(A.s * 0.5, -0.35, 1).applyQuaternion(qTw); dirM(rp);
      ik(ra, rc, R.uarm, R.farm, rp, rb); rp.copy(e).negate();                    // 手肘往後，前臂往前彎
      delta(D0, sd + 'Shoulder');
      aim(sd + 'Arm', sd + 'ForeArm', D0, rdir.subVectors(rb, ra).normalize(), rp, D1);
      aim(sd + 'ForeArm', sd + 'Hand', D1, rdir.subVectors(rc, rb).normalize(), null, D2);
    }
    for (const n of ['LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase']) { B[n].quaternion.copy(R.bindL[n]); (R.W[n] || (R.W[n] = Qn())).copy(R.W[n.includes('Hand') ? n.replace('Hand', 'ForeArm') : n.replace('ToeBase', 'Foot')]).multiply(R.bindL[n]); }
  }

  // ── 走路／坐下／坐著／站起：models/walk-clips.json（從健力健身房 2 的 MotionBricks 動作烘出來的）──
  // 資料是「每根骨頭相對靜止姿勢的世界轉動」＋髖部位置（除以站立髖高），跟骨架比例無關：
  // 她的骨頭朝向 = 繞 Y 的走向 · 片段的轉動 · C · 綁定朝向，C 把她的骨頭靜止方向對到原骨架的（兩副 Mixamo 骨架的 A-pose 不一樣）。
  // 片段都是原地播；地面位移另外算：Walk 用片段原速（不滑步），SitDown／StandUp 用 mb-root 的每格 [x, z, 轉向]（錨點＝座位）。
  // 順序：停在板旁 → 拎起板子走到護欄 → 轉身坐下（板子靠在護欄）→ 坐著 → 站起 → 走回去 → 放下板子、踩上去。
  let CL = null;
  const SQ = { cw: 0, carry: 0, rail: 0, x: 0, z: 0, phi: 0, cur: null, prev: null, xf: 1, fade: 0.3, dist: 0, len: 1, dx: 1, dz: 0, x0: 0, z0: 0, seatX: 3, seatZ: 0, phiW: 0, phiE: 0, ex: 0, ez: 0, hop: 0 };
  const SEAT_Y = 0.9, WALK_TS = 0.85, BY = -HALF, PHI_BOARD = Math.atan2(0.48, -0.88);   // 護欄上的髖高；走路放慢一點；坐著面向路；板上站姿的朝向
  let bufA, bufB, procW; const hA = V(), hB = V(), qY = Qn(), qC = Qn(), hand = V();
  const qAddL = Qn().setFromAxisAngle(V(0, 0, 1), -0.3), qAddR = Qn().setFromAxisAngle(V(0, 0, 1), 0.3);
  function attachClips(data) {
    if (!rig) return false;
    const idx = {}; data.bones.forEach((b, i) => { idx[b] = i; });
    for (const b of data.bones) if (!R.bones[b]) { console.warn('walk clips: missing bone', b); return false; }
    PARENT.LeftToeBase = 'LeftFoot'; PARENT.RightToeBase = 'RightFoot';
    const CHILD = {}; for (const n in PARENT) if (!/Shoulder$|UpLeg$/.test(n) || true) CHILD[PARENT[n]] = CHILD[PARENT[n]] || n;
    Object.assign(CHILD, { Hips: 'Spine', Spine2: 'Neck' });
    // CB＝C·綁定朝向（軀幹不修，四肢把她的靜止方向對到原骨架的）
    data.CB = data.bones.map(b => {
      const q = Qn(), ld = data.restDir[b], ch = CHILD[b];
      if (ld && ch && !/^(Hips|Spine|Spine1|Spine2|Neck)$/.test(b)) q.setFromUnitVectors(ra.subVectors(R.bindP[ch], R.bindP[b]).normalize(), rb.set(ld[0], ld[1], ld[2]));
      return q.multiply(R.bindQ[b]);
    });
    data.hipM = R.bindP.Hips.y; data.k = R.bindP.Hips.y * R.S / data.hipH;       // 髖高（模型單位）；位移照髖高比例縮放
    data.walkV = data.walkSpeed * data.k * WALK_TS;
    const hst = 0.953 * data.hipM * R.S, sitY = data.clips.Sit.hips[1] * data.hipM * R.S; data.hst = hst; data.ky = (hst - SEAT_Y) / (hst - sitY);   // 護欄比凳子高：把下沉量壓小
    for (const c of Object.values(data.clips)) { c.q = Float32Array.from(c.q); c.hips = Float32Array.from(c.hips); }
    bufA = new Float32Array(data.bones.length * 4); bufB = new Float32Array(data.bones.length * 4); procW = data.bones.map(() => Qn());
    CL = data; return true;
  }
  function play(name, loop, fade, speed = 1) { SQ.prev = SQ.cur; SQ.cur = { name, t: 0, loop, speed }; SQ.xf = fade > 0 && SQ.prev ? 0 : 1; SQ.fade = fade || 1; }
  function evalClip(c, out, h) {
    const cl = CL.clips[c.name], tt = c.loop ? c.t % cl.dur : Math.min(c.t, cl.dur), f = tt * CL.fps, i = Math.min(Math.floor(f), cl.frames - 2), u = f - i, n = out.length, q = cl.q, a0 = i * n, b0 = a0 + n;
    for (let j = 0; j < n; j += 4) {
      const ax = q[a0 + j], ay = q[a0 + j + 1], az = q[a0 + j + 2], aw = q[a0 + j + 3]; let bx = q[b0 + j], by = q[b0 + j + 1], bz = q[b0 + j + 2], bw = q[b0 + j + 3];
      if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
      out[j] = ax + (bx - ax) * u; out[j + 1] = ay + (by - ay) * u; out[j + 2] = az + (bz - az) * u; out[j + 3] = aw + (bw - aw) * u;
    }
    const H = cl.hips; h.set(H[i * 3] + (H[i * 3 + 3] - H[i * 3]) * u, H[i * 3 + 1] + (H[i * 3 + 4] - H[i * 3 + 1]) * u, H[i * 3 + 2] + (H[i * 3 + 5] - H[i * 3 + 2]) * u).multiplyScalar(CL.hipM);
    if (c.name !== 'Walk') h.y = (CL.hst - (CL.hst - h.y * R.S) * CL.ky) / R.S;
  }
  function seatRoot(root, tt) {                                                    // mb-root 的 [x, z, 轉向]（座位座標）→ root 座標
    const f = THREE.MathUtils.clamp(tt * CL.fps, 0, root.length - 1), i = Math.min(Math.floor(f), root.length - 2), u = f - i, A = root[i], B = root[i + 1], k = CL.k;
    SQ.x = SQ.seatX - (A[1] + (B[1] - A[1]) * u) * k; SQ.z = SQ.seatZ + (A[0] + (B[0] - A[0]) * u) * k; SQ.phi = BY + A[2] + (B[2] - A[2]) * u;
  }
  const angLerp = (a, b, t) => a + (((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * t;
  function seatSetup(o) {                                                          // 從現在站的地方直直走到「坐下」片段的起點：座位沿路的位置由此決定
    const r0 = CL.clips.SitDown.root[0], k = CL.k; SQ.phiW = BY + r0[2];
    SQ.x0 = pelvis.position.x; SQ.z0 = pelvis.position.z; SQ.seatX = o.dRail + 0.02; SQ.dx = Math.sin(SQ.phiW); SQ.dz = Math.cos(SQ.phiW);
    SQ.len = Math.max(0.3, (SQ.seatX - r0[1] * k - SQ.x0) / SQ.dx); SQ.seatZ = SQ.z0 + SQ.dz * SQ.len - r0[0] * k;
  }
  function seqUpdate(dt, t, o) {
    const s = SQ, sd = CL.clips.SitDown, su = CL.clips.StandUp;
    if (st.snapSit) { st.snapSit = false; if (o.sit) { seatSetup(o); st.seq = 'sit'; s.cur = null; play('Sit', true, 0); s.cw = s.carry = s.rail = 1; st.sit = 1; } }
    if (s.cur) { s.cur.t += dt * s.cur.speed; if (s.prev) s.prev.t += dt * s.prev.speed; s.xf = Math.min(1, s.xf + dt / s.fade); }
    switch (st.seq) {
      case 'ride': if (o.sit && o.stopped && st.stand > 0.9) { seatSetup(o); st.seq = 'toRail'; s.cur = null; play('Walk', true, 0, WALK_TS); s.dist = 0; } break;
      case 'toRail':
        s.cw = Math.min(1, s.cw + dt / 0.35); s.carry = Math.min(1, s.carry + dt / 0.6); s.dist += CL.walkV * dt * s.cw;
        s.x = s.x0 + s.dx * s.dist; s.z = s.z0 + s.dz * s.dist; s.phi = s.phiW;
        if (s.dist >= s.len) { st.seq = 'sitdown'; play('SitDown', false, 0.25); }
        break;
      case 'sitdown': seatRoot(sd.root, s.cur.t); s.rail = smooth((s.cur.t - 0.7) / 0.9); if (s.cur.t >= sd.dur) { st.seq = 'sit'; play('Sit', true, 0.3); } break;
      case 'sit': s.x = s.seatX; s.z = s.seatZ; s.phi = BY; s.rail = 1; if (!o.sit) { st.seq = 'standup'; play('StandUp', false, 0.3); } break;
      case 'standup':
        seatRoot(su.root, s.cur.t); s.rail = 1 - smooth((s.cur.t - 0.2) / 0.9);
        if (s.cur.t >= su.dur) { st.seq = 'toBoard'; play('Walk', true, 0.3, WALK_TS); s.ex = s.x; s.ez = s.z; s.phiE = s.phi; s.dist = 0; s.len = Math.max(0.2, Math.hypot(s.x0 - s.x, s.z0 - s.z)); s.dx = (s.x0 - s.x) / s.len; s.dz = (s.z0 - s.z) / s.len; }
        break;
      case 'toBoard': {
        s.dist += CL.walkV * dt; s.x = s.ex + s.dx * s.dist; s.z = s.ez + s.dz * s.dist;
        s.phi = angLerp(angLerp(s.phiE, Math.atan2(s.dx, s.dz), smooth(s.dist / 0.6)), PHI_BOARD, smooth((s.dist - (s.len - 0.7)) / 0.7));
        if (s.dist >= s.len) st.seq = 'mount';
        break; }
      case 'mount': s.cw = Math.max(0, s.cw - dt / 0.4); s.carry = Math.max(0, s.carry - dt / 0.35); if (s.cw <= 0) { st.seq = 'ride'; s.cur = s.prev = null; } break;
    }
    st.off = st.seq !== 'ride';
    const w = smooth(s.cw);
    if (w > 0 && s.cur) {
      evalClip(s.cur, bufA, hA);
      if (s.xf < 1 && s.prev) { evalClip(s.prev, bufB, hB); const x = smooth(s.xf); for (let j = 0; j < bufA.length; j += 4) { const sg = bufA[j] * bufB[j] + bufA[j + 1] * bufB[j + 1] + bufA[j + 2] * bufB[j + 2] + bufA[j + 3] * bufB[j + 3] < 0 ? -1 : 1; for (let m = 0; m < 4; m++) bufA[j + m] = bufB[j + m] + (bufA[j + m] * sg - bufB[j + m]) * x; } hA.lerpVectors(hB, hA, x); }
      // 坐上護欄／下來時的小跳
      if (st.seq === 'sitdown') hA.y += 0.05 * Math.sin(Math.PI * smooth((s.cur.t - 0.5) / 1.1)) / R.S;
      qY.setFromAxisAngle(UP, s.phi + Math.PI);
      CL.bones.forEach((n, i) => procW[i].copy(R.W[n]));
      CL.bones.forEach((n, i) => {
        qC.set(bufA[i * 4], bufA[i * 4 + 1], bufA[i * 4 + 2], bufA[i * 4 + 3]).normalize();
        if (/Arm$|Hand$/.test(n)) qC.premultiply(n[0] === 'L' ? qAddL : qAddR);     // 原動作是壯漢，手臂張很開：整條手臂往身體收
        setW(n, procW[i].slerp(qC.premultiply(qY).multiply(CL.CB[i]), w));
      });
      hA.applyQuaternion(qY).add(toM(ra.set(s.x, 0, s.z)));
      R.bones.Hips.position.lerp(hA, w);
      // 鏡頭與影子跟著她的實際位置
      for (const n of ['Spine', 'Spine1', 'Spine2']) fk(n);
      ra.copy(R.P.Spine2); chest.lerp(rb.set(-ra.x * R.S, ra.y * R.S + 0.1, -ra.z * R.S), w);
      st.px = -R.bones.Hips.position.x * R.S; st.pz = -R.bones.Hips.position.z * R.S;
    } else { st.px = pelvis.position.x * 0; st.pz = 0; }
    // 板子：地上 → 右手拎著 → 靠在護欄
    board.position.set(0, 0, 0); board.quaternion.identity();
    if (s.carry > 0) {
      for (const n of ['RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']) fk(n);
      hand.set(-R.P.RightHand.x * R.S, R.P.RightHand.y * R.S, -R.P.RightHand.z * R.S);
      const c = smooth(s.carry), sp = Math.sin(s.phi), cp = Math.cos(s.phi);
      rb.set(hand.x - cp * 0.09, hand.y - 0.27, hand.z + sp * 0.09);            // 握在板身中段、板子貼在身體外側
      board.position.lerp(rb, c); board.quaternion.slerp(bq.setFromEuler(eul.set(HALF - 0.12, s.phi + HALF, 0, 'YXZ')), c);
      // 坐上護欄後板子平放在腳邊的路面上（輪子朝下、順著護欄）；原本立靠護欄，從後面看是一條黑柱（驗收 critic absent 第 1 條）
      if (s.rail > 0) { board.position.lerp(rb.set(s.seatX - 0.42, 0, s.seatZ + 0.55), s.rail); board.quaternion.slerp(bq2.setFromEuler(eul.set(0, 0.18, 0, 'YXZ')), s.rail); }
    }
  }

  // ── 滑板上的身體：Mixamo 的兩段動作（models/skate-clips.json）──
  //   Idle（Skateboarding Idle，原地 1 秒循環，放慢播）＝巡航時的底層姿勢；Push（Skateboard Kick Push，2.2 秒一下）＝蹬地，取代程式蹬地。
  //   資料格式跟走路片段相同（相對靜止姿勢的世界轉動），站姿跟我們一樣是左腳在前、胸口朝海，不用鏡像。
  // 疊在上面的：刻滑的髖肩反向擰／前彎／看彎、加速前後傾、顛簸、呼吸（＝程式姿勢相對基準站姿的「差」，各過一顆彈簧再加上去）；
  //   腳：片段給腳掌球相對板的位置，兩節骨 IK 把腿重新對過去——踩板的腳釘在板面、蹬地的腳落在地面；
  //   手臂：不擺姿勢。上臂／前臂各是一根低剛性的擺錘，目標是片段的方向往「自然下垂」鬆一些，被軀幹的加速度帶著晃、會過衝。
  // 蹲低衝（暴風）、腳煞、停下回頭仍是程式姿勢，按權重淡入淡出。
  // 影片動捕（2026-12-10，GVHMR 從長板下坡影片抽的，鏡像成左腳在前）：Ride＝站著刻滑、Low＝蹲低刻滑，各 4.5 秒循環。
  //   有這兩段時巡航改用 Ride 當底層（取代 Idle），蹲低衝也改用 Low（不再淡出成程式姿勢）；手臂擺錘少往下垂一點，保留影片裡找平衡的手。
  //   ?mocap=0 回到原本的 Mixamo Idle。
  let SKc = null, MOC = false;
  const QS = new URLSearchParams(location.search), MOCAP_ON = QS.get('mocap') !== '0';
  const CPH_OFF = QS.get('cphoff') != null ? +QS.get('cphoff') : 0.05;   // 片段相位對刻滑相位的偏移：量頭對腳的側移跟向心加速度，0.05 時相關 +0.98（2026-12-10）
  // 巡航的修正（Ride 片段自己帶 adj：bend＝上身扶直幾弧度、hipx＝髖往前收幾倍髖高、raise＝站高幾公尺）；網址 ?mbend= ?mhipx= 可蓋過
  let M_BEND = 0.10, M_HIPX = 0, M_RAISE = 0.045;
  const IDLE_TS = 0.5, PUSH_TS = 1.0, YAW_I = -0.61, YAW_M = -1.2;               // 片段裡胸口的朝向（算前彎的軸用）：Mixamo Idle／影片動捕
  let skA, skB, skW; const sH = V(), sH2 = V(), sToe = new Float32Array(6), sToe2 = new Float32Array(6), AD = { hip: [0, 0, 0], yaw: 0, bend: 0, twist: 0, hYaw: 0, hPitch: 0 }, PB = {}, sprA = {};
  const SPRA = [['hip', 14, 0.9], ['yaw', 11, 0.8], ['bend', 8, 0.65], ['twist', 7, 0.6], ['hYaw', 6, 0.75], ['hPitch', 6, 0.8]];
  const skS = { t: 0, cp: V(), cv: V(), ca: V(), init: false, arm: {} }, qY1 = Qn(), qS = Qn(), qS2 = Qn(), qFoot = Qn(), qToe = Qn(), ax = V(), tv = V(), tv2 = V(), dz = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.035) * (DECK / (DECK - 0.035));
  function cbFor(data) {                                                           // CB＝C·綁定朝向（四肢把她的靜止方向對到原骨架的；軀幹不修）
    PARENT.LeftToeBase = 'LeftFoot'; PARENT.RightToeBase = 'RightFoot';
    const CHILD = {}; for (const n in PARENT) CHILD[PARENT[n]] = CHILD[PARENT[n]] || n; Object.assign(CHILD, { Hips: 'Spine', Spine2: 'Neck' });
    return data.bones.map(b => { const q = Qn(), ld = data.restDir[b], ch = CHILD[b];
      if (ld && ch && !/^(Hips|Spine|Spine1|Spine2|Neck)$/.test(b)) q.setFromUnitVectors(ra.subVectors(R.bindP[ch], R.bindP[b]).normalize(), rb.set(ld[0], ld[1], ld[2]));
      return q.multiply(R.bindQ[b]); });
  }
  function attachSkate(data) {
    if (!rig) return false;
    for (const b of data.bones) if (!R.bones[b]) { console.warn('skate clips: missing bone', b); return false; }
    data.CB = cbFor(data); data.hipM = R.bindP.Hips.y; data.idx = {}; data.bones.forEach((b, i) => { data.idx[b] = i; });
    for (const c of Object.values(data.clips)) { c.q = Float32Array.from(c.q); c.hips = Float32Array.from(c.hips); c.toe = Float32Array.from(c.toe); }
    skA = new Float32Array(data.bones.length * 4); skB = new Float32Array(data.bones.length * 4); skW = data.bones.map(() => Qn());
    SKc = data; MOC = MOCAP_ON && !!(data.clips.Ride && data.clips.Low);
    if (MOC) { const a = data.clips.Ride.adj || {}; M_BEND = +(QS.get('mbend') ?? a.bend ?? 0.3); M_HIPX = +(QS.get('mhipx') ?? a.hipx ?? 0.08); M_RAISE = a.raise ?? 0.045; }
    return true;
  }
  function evalSk(name, t, out, h, toe) {
    const cl = SKc.clips[name], tt = ((t % cl.dur) + cl.dur) % cl.dur, f = tt * SKc.fps, i = Math.min(Math.floor(f), cl.frames - 2), u = f - i, n = out.length, q = cl.q, a0 = i * n, b0 = a0 + n;
    for (let j = 0; j < n; j += 4) {
      const x0 = q[a0 + j], y0 = q[a0 + j + 1], z0 = q[a0 + j + 2], w0 = q[a0 + j + 3]; let x1 = q[b0 + j], y1 = q[b0 + j + 1], z1 = q[b0 + j + 2], w1 = q[b0 + j + 3];
      if (x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0) { x1 = -x1; y1 = -y1; z1 = -z1; w1 = -w1; }
      out[j] = x0 + (x1 - x0) * u; out[j + 1] = y0 + (y1 - y0) * u; out[j + 2] = z0 + (z1 - z0) * u; out[j + 3] = w0 + (w1 - w0) * u;
    }
    const H = cl.hips; h.set(H[i * 3] + (H[i * 3 + 3] - H[i * 3]) * u, H[i * 3 + 1] + (H[i * 3 + 4] - H[i * 3 + 1]) * u, H[i * 3 + 2] + (H[i * 3 + 5] - H[i * 3 + 2]) * u).multiplyScalar(SKc.hipM);
    for (let m = 0; m < 6; m++) toe[m] = cl.toe[i * 6 + m] + (cl.toe[i * 6 + 6 + m] - cl.toe[i * 6 + m]) * u;
  }
  function springs(obj, list, store, dt, hard = 1) {
    for (const [key, w0, z0] of list) {
      const tg = obj[key], arr = typeof tg !== 'number', n = arr ? tg.length : 1, s = store[key] || (store[key] = { x: new Float32Array(n), v: new Float32Array(n), init: false }), w = w0 * hard, h = Math.min(dt, 0.05);
      for (let i = 0; i < n; i++) { const target = arr ? tg[i] : tg; if (!s.init) { s.x[i] = target; s.v[i] = 0; }
        s.v[i] += (w * w * (target - s.x[i]) - 2 * z0 * w * s.v[i]) * h; s.x[i] += s.v[i] * h; if (arr) tg[i] = s.x[i]; else obj[key] = s.x[i]; }
      s.init = true;
    }
  }
  function skateLayer(dt, t, o, w) {
    const D = SKc, B = R.bones, S = R.S, h = Math.min(dt, 0.05);
    if (MOC) {                                                                      // 站著刻滑 ↔ 蹲低刻滑（蹲低衝的權重），兩段同一個時間軸
      // 片段時間軸跟著場景的 S 形刻滑相位走（o.cph 0–1），片段裡的左右壓板才會跟路線的左右彎對上（2026-12-10：原本各走各的，重心常倒向彎道外側）
      if (o.cph != null) skS.t = (o.cph + CPH_OFF) * D.clips.Ride.dur; else skS.t += dt * (0.8 + 0.2 * Math.min(1, o.speed / 8));
      evalSk('Ride', skS.t, skA, sH, sToe);
      const lw = smooth(o.tuck || 0);
      if (lw > 0.002) { evalSk('Low', skS.t, skB, sH2, sToe2);
        for (let j = 0; j < skA.length; j += 4) { const sg = skA[j] * skB[j] + skA[j + 1] * skB[j + 1] + skA[j + 2] * skB[j + 2] + skA[j + 3] * skB[j + 3] < 0 ? -1 : 1; for (let m = 0; m < 4; m++) skA[j + m] += (skB[j + m] * sg - skA[j + m]) * lw; }
        sH.lerp(sH2, lw); for (let m = 0; m < 6; m++) sToe[m] += (sToe2[m] - sToe[m]) * lw; }
      sH.x -= M_HIPX * D.hipM * (1 - lw) * (1 - st.pushW);
    } else {
      skS.t += dt * IDLE_TS * (0.7 + 0.3 * Math.min(1, o.speed / 8));
      evalSk('Idle', skS.t, skA, sH, sToe);
    }
    if (st.pushW > 0.002) {                                                        // 巡航 ↔ 蹬地：兩段各取一格，按權重混
      evalSk('Push', st.phase * D.clips.Push.dur, skB, sH2, sToe2); const x = smooth(st.pushW);
      for (let j = 0; j < skA.length; j += 4) { const sg = skA[j] * skB[j] + skA[j + 1] * skB[j + 1] + skA[j + 2] * skB[j + 2] + skA[j + 3] * skB[j + 3] < 0 ? -1 : 1; for (let m = 0; m < 4; m++) skA[j + m] += (skB[j + m] * sg - skA[j + m]) * x; }
      sH.lerp(sH2, x); for (let m = 0; m < 6; m++) sToe[m] += (sToe2[m] - sToe[m]) * x;
    }
    // 疊加層（身體座標的轉動，換到模型座標）：整個人繞 Y（髖的反向擰）、脊椎分攤扭轉與前彎、頭再多轉一點
    const YAW_C = MOC ? YAW_M : YAW_I; ax.set(Math.cos(YAW_C), 0, -Math.sin(YAW_C));
    D.bones.forEach((n, i) => { skW[i].copy(R.W[n]); });
    D.bones.forEach((n, i) => {
      qC.set(skA[i * 4], skA[i * 4 + 1], skA[i * 4 + 2], skA[i * 4 + 3]).normalize();
      const up = /Spine|Neck|Head|Shoulder|Arm|Hand/.test(n), sw = n === 'Spine' ? 0.34 : n === 'Spine1' ? 0.67 : 1, hd = n === 'Head' ? 1 : n === 'Neck' ? 0.4 : 0;
      qS.setFromAxisAngle(UP, AD.yaw + (up ? AD.twist * sw : 0) + AD.hYaw * hd);
      if (up) qS.multiply(qS2.setFromAxisAngle(ax, -(AD.bend * sw) + AD.hPitch * hd));
      setW(n, skW[i].slerp(qC.premultiply(conj(qS2, qS)).multiply(D.CB[i]), w));
    });
    // 髖：片段相對板的位置＋疊加的位移（前腳掌球的高度對到板面，差的那一點也補給髖）
    tv.set(-AD.hip[0] / S, AD.hip[1] / S - 0.012 / S, -AD.hip[2] / S).add(sH);
    B.Hips.position.lerp(tv, w); R.P.Hips = B.Hips.position;
    for (const n of ['Spine', 'Spine1', 'Spine2']) fk(n);
    // 腳：腳掌球釘在片段給的位置（板面／地面），兩節骨 IK 重新對腿
    for (let L = 0; L < 2; L++) {
      const sd = L ? 'Right' : 'Left';
      qFoot.copy(R.W[sd + 'Foot']); qToe.copy(R.W[sd + 'ToeBase']);
      fk(sd + 'UpLeg'); ra.copy(R.P[sd + 'UpLeg']); fk(sd + 'Leg'); rp.subVectors(R.P[sd + 'Leg'], ra); fk(sd + 'Foot');
      const hh = L ? DECK + dz(sToe[4] - DECK) : DECK;                             // 左腳一直在板上；右腳離板面 3.5 公分內算踩著
      rc.set(sToe[L * 3] * D.hipM, hh / S, sToe[L * 3 + 2] * D.hipM).sub(tv2.subVectors(R.bindP[sd + 'ToeBase'], R.bindP[sd + 'Foot']).applyQuaternion(qA.copy(R.bindQ[sd + 'Foot']).invert().premultiply(qFoot)));
      rc.lerpVectors(R.P[sd + 'Foot'], rc, w);
      ik(ra, rc, R.thigh, R.shin, rp, rb); rp.copy(e);
      delta(D0, 'Hips');
      aim(sd + 'UpLeg', sd + 'Leg', D0, rdir.subVectors(rb, ra).normalize(), rp, D1);
      aim(sd + 'Leg', sd + 'Foot', D1, rdir.subVectors(rc, rb).normalize(), null, D2);
      setW(sd + 'Foot', qFoot); setW(sd + 'ToeBase', qToe);
    }
    // 手臂：擺錘。軀幹（胸口）的加速度＋板的加減速與過彎的離心力把它帶著晃
    tv.copy(R.P.Spine2); if (!skS.init) { skS.cp.copy(tv); skS.init = true; }
    tv2.subVectors(tv, skS.cp).multiplyScalar(S / Math.max(dt, 1e-3)); skS.cp.copy(tv);              // 胸口速度（m/s，模型座標的方向）
    ra.subVectors(tv2, skS.cv).multiplyScalar(1 / Math.max(dt, 1e-3)); skS.cv.copy(tv2); skS.ca.lerp(ra.clampLength(0, 12), 1 - Math.exp(-10 * dt));
    tv.set(o.lean * 3.0, 0, -st.acc).add(skS.ca).multiplyScalar(-1);                                 // 慣性力的方向（模型座標：+X＝她的左、+Z＝板頭）
    for (const sd of ['Left', 'Right']) for (const [n, ch, relax, om, gain] of [[sd + 'Arm', sd + 'ForeArm', 0.42, 4.6, 0.030], [sd + 'ForeArm', sd + 'Hand', 0.30, 3.8, 0.045]]) {
      const s = skS.arm[n] || (skS.arm[n] = { d: V(), v: V(), init: false }), sgn = sd === 'Left' ? 1 : -1;
      delta(D0, n); rd.subVectors(R.bindP[ch], R.bindP[n]).normalize().applyQuaternion(D0);          // 片段（已混合）給的方向
      // 目標：往自然下垂鬆一些（肩膀放低、手肘微彎往前），再被慣性力推偏
      re.set(sgn * 0.16, -1, n.includes('Fore') ? 0.30 : 0.02).normalize(); re.lerpVectors(rd, re, MOC ? relax * 0.35 : relax).addScaledVector(tv, gain).normalize();
      if (!s.init) { s.d.copy(re); s.init = true; }
      s.v.addScaledVector(rf.subVectors(re, s.d), om * om * h).multiplyScalar(Math.exp(-2 * 0.32 * om * h)); s.d.addScaledVector(s.v, h).normalize();
      qB.setFromUnitVectors(rd, s.d); qS.copy(qI).slerp(qB, w);
      setW(n, qA.copy(R.W[n]).premultiply(qS));
      if (n.includes('Fore')) setW(sd + 'Hand', qA.copy(R.W[sd + 'Hand']).premultiply(qS));
      else { setW(sd + 'ForeArm', qA.copy(R.W[sd + 'ForeArm']).premultiply(qS)); setW(sd + 'Hand', qA.copy(R.W[sd + 'Hand']).premultiply(qS)); }
    }
  }

  // ── 手臂不穿進骨盆、臀、大腿 ──
  // 身體的碰撞體（模型座標，跟著骨頭走；大小在載入時從綁定姿勢的網格量）：骨盆＝兩個髖關節之間的膠囊、臀＝骨盆後方的一顆球、
  // 兩條大腿＝髖→膝上段的膠囊。前臂中點、手腕、手掌三個點拿去測；穿進去就把整條手臂繞肩膀往外轉到剛好離開（再留 2.5 公分給外套）。
  // 只擋「往裡」的那一部分：沒穿就不動，擺錘的晃動照舊。推出去很快（不穿模）、放回來慢（不跳）。
  const colS = { Left: Qn(), Right: Qn() }, cNeed = Qn(), cQ = Qn(), cButt = V(), cSh = V(), cPt = V(), cDir = V(), cBestP = V(), cBestD = V(), cT = V(), cT2 = V();
  function capPen(p, a, b, rad, out) {                                             // 點 p 穿進膠囊 a–b（半徑 rad）多深；out＝往外推的方向
    cT.subVectors(b, a); const l2 = cT.lengthSq(), tt = l2 > 1e-9 ? THREE.MathUtils.clamp(cT2.subVectors(p, a).dot(cT) / l2, 0, 1) : 0;
    out.copy(p).sub(a).addScaledVector(cT, -tt); const dd = out.length(); out.multiplyScalar(1 / Math.max(dd, 1e-5)); return rad - dd;
  }
  function armCollide(dt) {
    const S = R.S, mg = 0.025 / S;
    for (const sd of ['Left', 'Right']) { fk(sd + 'UpLeg'); fk(sd + 'Leg'); }
    delta(D0, 'Hips'); cButt.set(0, -0.01, -R.buttZ).applyQuaternion(D0).add(R.P.Hips);
    const caps = [[R.P.LeftUpLeg, R.P.RightUpLeg, R.hipR], [cButt, cButt, R.buttR],
      [R.P.LeftUpLeg, tv.lerpVectors(R.P.LeftUpLeg, R.P.LeftLeg, 0.6), R.thighR], [R.P.RightUpLeg, tv2.lerpVectors(R.P.RightUpLeg, R.P.RightLeg, 0.6), R.thighR],
      [tv, R.P.LeftLeg, R.thighR * 0.78], [tv2, R.P.RightLeg, R.thighR * 0.78]];                       // 大腿下段到膝蓋：細一點
    for (const sd of ['Left', 'Right']) {
      for (const n of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) fk(sd + n);
      cSh.copy(R.P[sd + 'Arm']); const el = R.P[sd + 'ForeArm'], wr = R.P[sd + 'Hand'];
      cNeed.identity();
      for (let it = 0; it < 3; it++) {
        let worst = 0;
        for (let k = 0; k < 3; k++) {
          // 測試點：前臂中點、手腕、手掌（手腕再往前 7 公分）；都先套上目前算出來的外推
          if (k === 0) cPt.lerpVectors(el, wr, 0.5); else if (k === 1) cPt.copy(wr); else cPt.subVectors(wr, el).normalize().multiplyScalar(0.07 / S).add(wr);
          cPt.sub(cSh).applyQuaternion(cNeed).add(cSh); const pr = (k === 2 ? 0.035 : 0.03) / S;
          for (const c of caps) { const pen = capPen(cPt, c[0], c[1], c[2] + pr + mg, cDir); if (pen > worst) { worst = pen; cBestP.copy(cPt); cBestD.copy(cDir); } }
        }
        if (worst <= 1e-5) break;
        ra.subVectors(cBestP, cSh).normalize(); rb.copy(cBestP).addScaledVector(cBestD, worst * 1.05).sub(cSh).normalize();
        cNeed.premultiply(cQ.setFromUnitVectors(ra, rb));
      }
      const s = colS[sd], grow = Math.abs(cNeed.w) < Math.abs(s.w);                // 需要的角度變大＝正在穿：快推；變小：慢慢放
      s.slerp(cNeed, 1 - Math.exp(-(grow ? 40 : 6) * dt));
      if (Math.abs(s.w) < 0.99999) for (const n of ['Arm', 'ForeArm', 'Hand']) setW(sd + n, qA.copy(R.W[sd + n]).premultiply(s));
    }
  }

  // ── 手腕與手掌：放鬆的自然下垂（在所有動作層與碰撞之後，每個狀態都套）──
  // 不沿用動作片段的手腕扭轉（擺錘與碰撞只轉了上臂的方向，手掌會歪成往裡勾）。手掌的朝向每格重新決定：
  //   手指順著前臂、略往身體外側與後方帶（＝手腕只彎一點點，而且永遠是往外，不往身體勾）；掌心朝大腿（朝身體中軸），拇指自然就在前面；
  //   前臂的扭轉跟著掌心轉六成。手掌自己再多一顆小彈簧（比前臂慢半拍，會往外甩一下），偏離前臂最多 18°。
  const hS = { Left: { d: V(), v: V(), init: false }, Right: { d: V(), v: V(), init: false } }, hF = V(), hP = V(), hD = V(), hN = V(), hQ = Qn(), hQ2 = Qn();
  function handRelax(dt) {
    if (!R.palm) return;
    const h = Math.min(dt, 0.05);
    for (const sd of ['Left', 'Right']) {
      if (!R.palm[sd]) continue;
      for (const n of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) fk(sd + n);
      const el = R.P[sd + 'ForeArm'], wr = R.P[sd + 'Hand'], s = hS[sd];
      hF.subVectors(wr, el).normalize();
      // 掌心要朝的方向：從手腕指向身體中軸（同高度），取跟前臂垂直的部分
      hP.set(R.P.Hips.x - wr.x, 0, R.P.Hips.z - wr.z); hP.addScaledVector(hF, -hP.dot(hF)); if (hP.lengthSq() < 1e-6) hP.set(sd === 'Left' ? -1 : 1, 0, 0); hP.normalize();
      // 手指的方向：前臂方向往外（離開身體）偏 8°、往後偏 3°
      hD.copy(hF).addScaledVector(hP, -0.14).addScaledVector(rf.set(0, 0, -1), 0.05).normalize();
      if (!s.init) { s.d.copy(hD); s.v.set(0, 0, 0); s.init = true; }
      s.v.addScaledVector(rf.subVectors(hD, s.d), 8 * 8 * h).multiplyScalar(Math.exp(-2 * 0.4 * 8 * h)); s.d.addScaledVector(s.v, h).normalize();
      const cs = s.d.dot(hF); if (cs < 0.951) { rf.copy(s.d).addScaledVector(hF, -cs).normalize(); s.d.copy(hF).multiplyScalar(0.951).addScaledVector(rf, 0.309); }   // 最多 18°
      // 前臂：方向不動，繞自己的軸把掌心轉過去六成
      delta(D0, sd + 'ForeArm'); hN.copy(R.palm[sd]).applyQuaternion(D0); hN.addScaledVector(hF, -hN.dot(hF));
      if (hN.lengthSq() > 1e-6) { hQ.setFromUnitVectors(hN.normalize(), hP); setW(sd + 'ForeArm', qA.copy(R.W[sd + 'ForeArm']).premultiply(hQ2.identity().slerp(hQ, 0.6))); }
      // 手掌：整個重新對——綁定姿勢的（手指方向, 掌心）→（s.d, 朝身體）
      hQ.setFromUnitVectors(R.hdir[sd], s.d); hN.copy(R.palm[sd]).applyQuaternion(hQ); hN.addScaledVector(s.d, -hN.dot(s.d)).normalize();
      rf.copy(hP).addScaledVector(s.d, -hP.dot(s.d)).normalize();
      hQ2.setFromUnitVectors(hN, rf);
      setW(sd + 'Hand', qA.copy(R.bindQ[sd + 'Hand']).premultiply(hQ).premultiply(hQ2));
    }
  }
  // [姿勢欄位, 彈簧頻率 ω（越小越慢）, 阻尼比（<1 會過衝）]
  const SPR = [['hip', 16, 0.9], ['yaw', 13, 0.85], ['bend', 9.5, 0.7], ['twist', 8.5, 0.62], ['roll', 9, 0.7], ['hYaw', 7, 0.75], ['hPitch', 7, 0.8], ['hL', 6.2, 0.5], ['hR', 5.6, 0.5]], spr = {};
  const pony = { x: V(), v: V() }, pq = Qn(), pv = V();
  const st = { dcv: 0, acc: 0, cv0: null, v0: null, bumpD: 0, bump: 0, glanceT: 6, seq: 'ride', off: false, snapSit: false, px: 0, pz: 0, brake: 0, stand: 0, look: 0, sit: 0, sitE: 0, pushW: 0, pushing: false, phase: 0, left: 0, drive: 0, wave: 0, nextWave: 5, spin: 0, height: 1.5, flap: 0 };
  const chest = V(0, 1.1, 0);

  // 開始蹬地 n 下（已經在蹬就不重來）
  function startPush(n = 3) { if (!st.pushing) { st.pushing = true; st.phase = 0; st.left = SKc ? Math.min(n, 2) : n; } }   // 片段的一下比較長（2.2 秒），最多連兩下

  function update(dt, t, o) {   // o: { speed, spin(輪子轉角增量), yaw, pitch, lean, carve(−1..1), tuck, braking, stopped, look, sit(0/1), dRail }
    const k = x => 1 - Math.exp(-x * dt);
    st.brake += ((o.braking ? 1 : 0) - st.brake) * k(5);
    st.stand += ((o.stopped ? 1 : 0) - st.stand) * k(3);
    st.look += ((o.look && o.stopped ? 1 : 0) - st.look) * k(1.8);
    const useClips = !!(rig && CL);
    if (useClips) st.sit += ((/^(toRail|sitdown|sit|standup)$/.test(st.seq) ? 1 : 0) - st.sit) * k(1.1);   // 給鏡頭用：人在護欄那邊
    else { st.sit = Math.min(1, Math.max(0, st.sit + (o.sit ? dt : -dt) / 1.8)); st.off = st.sit > 0.02; }
    st.sitE = smooth(st.sit);
    // 蹬地：一下 0.82 秒，前 48% 腳在地上往後撥
    // 蹬地一下＝伸腳 0.2 秒 → 著地往後撥 → 抬起收回 0.36 秒。著地時腳相對地面不動：在板的座標裡以板速往後走
    //（板速超過 2.5 m/s 後只跟一部分，不然一兩格就撥完、看不到動作）
    const useSk = !!(rig && SKc), vf = Math.max(1.3, o.speed < 2.5 ? o.speed : 2.5 + 0.22 * (o.speed - 2.5)), tC = 0.7 / vf, T = useSk ? SKc.clips.Push.dur / PUSH_TS : 0.2 + tC + 0.36;
    if (st.pushing) { st.phase += dt / T; if (st.phase >= 1) { st.phase -= 1; if (--st.left <= 0) st.pushing = false; } }
    st.pushW += ((st.pushing ? 1 : 0) - st.pushW) * k(useSk ? 3.5 : st.pushing ? 7 : 5);
    const ph = st.phase, tp = ph * T, reach = tp < 0.2, contact = !reach && tp < 0.2 + tC, u = reach ? tp / 0.2 : contact ? (tp - 0.2) / tC : (tp - 0.2 - tC) / 0.36;
    st.drive = st.pushing && contact ? Math.sin(Math.PI * u) : 0;
    if (useSk) { const c0 = SKc.clips.Push.contact[0] - 0.03, c1 = SKc.clips.Push.contact[1] + 0.05; st.drive = st.pushing && ph > c0 && ph < c1 ? Math.sin(Math.PI * (ph - c0) / (c1 - c0)) : 0; }   // 片段裡右腳著地的那一段才加速

    // ── 姿勢混合 ──
    const cv = o.carve || 0, run = Math.min(1, o.speed / 6);
    mixPose(P0, POSE.cruise, POSE.tuck, o.tuck);
    if (useSk) mixPose(PB, P0, P0, 0);                                           // 基準站姿：之後 P0 − PB＝疊加層
    // 巡航的活動：隨刻滑一起一伏、手臂反向擺
    const live = (1 - o.tuck * 0.7) * run;
    P0.hip[1] -= 0.045 * Math.abs(cv) * live; P0.hip[0] += 0.03 * cv * live; P0.bend += 0.08 * cv * live; P0.twist += 0.12 * cv * live;
    P0.hL[0] -= 0.10 * live * (0.5 + 0.5 * cv); P0.hL[1] += 0.10 * live * (0.5 + 0.5 * cv); P0.hL[2] -= 0.06 * cv * live;
    P0.hR[0] += 0.10 * live * (0.5 - 0.5 * cv); P0.hR[1] += 0.10 * live * (0.5 - 0.5 * cv); P0.hR[2] += 0.06 * cv * live;
    {
      const dcv = st.cv0 == null ? 0 : (cv - st.cv0) / Math.max(dt, 1e-3); st.cv0 = cv; st.dcv += (THREE.MathUtils.clamp(dcv, -3, 3) - st.dcv) * k(8);
      const acc = st.v0 == null ? 0 : (o.speed - st.v0) / Math.max(dt, 1e-3); st.v0 = o.speed; st.acc += (THREE.MathUtils.clamp(acc, -4, 4) - st.acc) * k(4);
      const lead = THREE.MathUtils.clamp(cv + st.dcv * 0.35, -1.3, 1.3), ex = Math.abs(cv);
      // 髖與肩反向擰；彎中段壓膝、出彎（曲率在減小）時伸起來；頭先看向彎的出口
      P0.yaw -= 0.16 * cv * live; P0.twist += 0.34 * cv * live; P0.hYaw += 0.30 * lead * live;
      P0.hip[1] -= 0.035 * ex * live - 0.03 * THREE.MathUtils.clamp(-Math.sign(cv) * st.dcv * 0.5, 0, 1) * live;
      // 傾斜從腳踝與板來，上身比板直一點（側站時「往板的側邊倒」＝上身的前後彎）
      P0.bend -= o.lean * 0.32 * (-Math.sin(P0.yaw)) * live;
      // 外側的手張開高一點找平衡、內側（拖在後面）的手低
      P0.hL[0] -= 0.07 * Math.max(cv, 0) * live; P0.hL[1] += 0.10 * Math.max(cv, 0) * live - 0.04 * Math.max(-cv, 0) * live;
      P0.hR[0] += 0.07 * Math.max(-cv, 0) * live; P0.hR[1] += 0.10 * Math.max(-cv, 0) * live - 0.04 * Math.max(cv, 0) * live;
      // 加速身體往前、煞車往後（板的前後＝她的左右）
      P0.hip[2] -= 0.022 * st.acc; P0.roll = (P0.roll || 0) + 0.035 * st.acc * (-Math.sin(P0.yaw));
      // 路面的小顛簸：膝蓋吸掉（板在抖、骨盆幾乎不動）
      st.bumpD += o.speed * dt; const bump = (Math.sin(st.bumpD * 3.1) * Math.sin(st.bumpD * 0.73 + 1) + 0.5 * Math.sin(st.bumpD * 7.9)) * Math.min(1, o.speed / 9);
      st.bump = bump * 0.006; P0.hip[1] -= bump * 0.004;
      // 呼吸、重心在兩腳間慢慢換、偶爾轉頭看一眼海
      const br = Math.sin(t * 1.5); P0.bend += br * 0.012; P0.hL[1] += br * 0.008; P0.hR[1] += br * 0.008;
      P0.hip[2] += Math.sin(t * 0.37) * 0.018 * (1 - o.tuck); P0.hip[0] += Math.sin(t * 0.23 + 1) * 0.008;
      st.glanceT -= dt; if (st.glanceT < -1.8) st.glanceT = 7 + (Math.sin(t * 7.7) * 0.5 + 0.5) * 7;
      const gl = st.glanceT < 0 ? smooth(Math.min(-st.glanceT * 2.5, (1.8 + st.glanceT) * 2.5, 1)) : 0;
      P0.hYaw += (0.05 - P0.hYaw) * gl * (1 - o.tuck) * run + Math.sin(t * 0.41) * 0.05; P0.hPitch += Math.sin(t * 0.29) * 0.025;
    }
    P0.hip[1] += Math.sin(t * 1.9) * 0.006;
    if (useSk) { for (const kk of ['yaw', 'bend', 'twist', 'hYaw', 'hPitch']) AD[kk] = P0[kk] - PB[kk]; for (let i = 0; i < 3; i++) AD.hip[i] = P0.hip[i] - PB.hip[i]; AD.hYaw *= 0.7; const up = (1 - st.pushW) * (MOC ? 1 - o.tuck : 1); AD.hip[1] += M_RAISE * up; AD.bend -= M_BEND * up; springs(AD, SPRA, sprA, dt); }   // 片段的站姿蹲得比較低：巡航時站高一點、上身直一點（悠哉）
    if (st.pushW > 0.002 && !useSk) {
      mixPose(P1, POSE.push, POSE.push, 0);
      const cyc = contact ? Math.sin(Math.PI * u) : 0, sw = reach ? -smooth(u) : contact ? -1 + 2 * u : 1 - smooth(u);   // 腳在前 −1 … 腳在後 +1
      if (reach) { P1.fB[2] = 0.12 - 0.36 * smooth(u); P1.fB[1] = 0.02 + 0.09 * Math.sin(Math.PI * u); P1.fB[4] = -0.15 * u; }
      else if (contact) { P1.fB[2] = -0.24 + 0.7 * u; P1.fB[1] = 0; P1.fB[4] = 0.55 * smooth((u - 0.55) / 0.45); }
      else { P1.fB[2] = 0.46 - 0.34 * smooth(u); P1.fB[1] = 0.03 + 0.16 * Math.sin(Math.PI * u); P1.fB[4] = 0.55 * (1 - u); }
      // 前腿先蹲、撥的時候上身往前壓、手臂反向擺
      P1.hip[1] -= 0.06 * (reach ? smooth(u) : contact ? 1 - 0.5 * u : 0.5 * (1 - u)); P1.hip[2] -= 0.04 * sw; P1.bend += 0.05 + 0.16 * cyc;
      P1.hL[2] += 0.17 * sw; P1.hL[1] += 0.04 * Math.abs(sw); P1.hR[2] -= 0.22 * sw; P1.hR[1] += 0.05; P1.twist += 0.18 * sw;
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
    if (st.sitE > 0.002 && !useClips) {
      mixPose(P1, POSE.sit, POSE.sit, 0);
      const x0 = o.dRail;
      P1.hip[0] = x0 - 0.02; P1.fF[0] += x0; P1.fB[0] += x0;
      P1.fF[1] += Math.sin(t * 1.3) * 0.05; P1.fB[1] += Math.sin(t * 1.3 + 2.2) * 0.05; P1.fF[0] += Math.sin(t * 1.3) * 0.03; P1.fB[0] += Math.sin(t * 1.3 + 2.2) * 0.03;   // 晃腳
      P1.hYaw = Math.sin(t * 0.23) * 0.5 + Math.sin(t * 0.11 + 1) * 0.25; P1.hPitch = 0.06 + Math.sin(t * 0.17) * 0.05; P1.bend += Math.sin(t * 0.9) * 0.012;
      mixPose(P0, P0, P1, st.sitE);
      P0.hip[1] += Math.sin(Math.PI * st.sitE) * 0.2;                              // 換位置時小跳一下
    }
    for (const [key, w0, z0] of SPR) {
      const tg = P0[key], arr = typeof tg !== 'number', n = arr ? tg.length : 1, s = spr[key] || (spr[key] = { x: new Float32Array(n), v: new Float32Array(n), init: false });
      const hard = st.sitE > 0.02 && !useClips ? 3 : 1, w = w0 * hard, h = Math.min(dt, 0.05);
      for (let i = 0; i < n; i++) {
        const target = arr ? tg[i] : tg; if (!s.init) { s.x[i] = target; s.v[i] = 0; }
        s.v[i] += (w * w * (target - s.x[i]) - 2 * z0 * w * s.v[i]) * h; s.x[i] += s.v[i] * h;
        if (arr) tg[i] = s.x[i]; else P0[key] = s.x[i];
      }
      s.init = true;
    }
    const p = P0, sit = useClips ? 0 : st.sitE;                                // 有真模型＋走路片段時，護欄那一段全交給片段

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
    if (rig) p.hip[1] += LIFT * (1 - sit);
    pelvis.position.set(p.hip[0], p.hip[1], p.hip[2]); pelvis.rotation.set(0, p.yaw, p.roll, 'YXZ');
    torso.rotation.set(-p.bend, p.twist, p.roll, 'YXZ'); head.rotation.set(p.hPitch + p.bend * 0.15, p.hYaw, 0, 'YXZ');
    pelvis.updateMatrix(); torso.updateMatrix(); m4.multiplyMatrices(pelvis.matrix, torso.matrix);
    chest.set(0, 0.25, 0).applyMatrix4(m4).applyMatrix4(body.matrix);
    // 腿
    for (const Lg of legs) {
      const f = Lg.s < 0 ? p.fF : p.fB, ground = f[1] < DECK - 0.03 || sit > 0.5;
      a.set(Lg.s * 0.09, -0.04, 0).applyMatrix4(pelvis.matrix);
      const cy = Math.cos(f[3]), sy = Math.sin(f[3]);                              // 腳尖方向 (−sin, 0, −cos)
      c.set(f[0], f[1] + (ground ? 0.12 * Math.sin(Math.max(f[4], 0)) * (1 - sit) : 0), f[2]); if (ground) toBody(c);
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
    if (rig) poseRig(p, o, g, sit);
    if (useSk) { const wS = (MOC ? 1 : 1 - o.tuck) * (1 - st.brake) * (1 - st.stand) * (1 - sit); if (wS > 0.002) skateLayer(dt, t, o, smooth(wS)); else { skS.init = false; for (const n in skS.arm) skS.arm[n].init = false; } }
    if (useClips) seqUpdate(dt, t, o);
    if (rig) { armCollide(dt); handRelax(dt); }
    if (rig && R.ponyU) {
      const sp = Math.min(1, o.speed / 14), wd = o.wind || 0.5, h = Math.min(dt, 0.05);
      // root 座標的目標位移（公尺）：風把頭髮往板尾（+Z）拖、往上飄一點；側向加速度把它甩向彎外
      pv.set(-(o.carve || 0) * 0.05 + Math.sin(t * 3.1) * 0.012 * wd, 0.05 * sp + Math.sin(t * 9.3) * 0.012 * (sp + 0.3 * wd), 0.13 * sp + 0.02 * wd + Math.sin(t * 11.7 + 1) * 0.02 * (sp + 0.3 * wd));
      pv.applyAxisAngle(UP, -(root.rotation.y - o.yaw));
      pony.v.addScaledVector(pv.sub(pony.x), 70 * h).multiplyScalar(Math.exp(-5 * h)); pony.x.addScaledVector(pony.v, h);
      // root → 模型座標（轉 180°、除以放大倍率）→ 扣掉頭骨相對綁定的轉動 → 網格的原始座標
      pv.set(-pony.x.x / R.S, pony.x.y / R.S, -pony.x.z / R.S).applyQuaternion(pq.copy(R.bindQ.Head).invert().premultiply(R.W.Head).invert()).applyMatrix3(R.ponyInv);
      R.ponyU.value.copy(pv);
    }
    if (st.seq === 'ride' && st.sitE < 0.01) board.position.y += st.bump;        // 板跟著路面的小顛簸抖
  }
  update(0, 0, { speed: 0, spin: 0, yaw: 0, pitch: 0, lean: 0, carve: 0, tuck: 0, braking: false, stopped: false, look: false, sit: 0, dRail: 3 });
  return { root, board, body, update, st, chest, startPush, mat, attachModel, attachClips, attachSkate, get rig() { return rig; }, R, SQ };
}
