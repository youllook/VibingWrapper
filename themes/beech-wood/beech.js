// 山毛櫸產生器：載入時用程式長樹（不讀模型檔），外加葉片簇、樹皮的 canvas 貼圖。
// 一棵樹回傳兩個 BufferGeometry：bark（枝幹管子）和 leaves（葉片卡，一張卡＝一小簇 4 片葉）。
// 形狀：主幹到分岔 → 7–8 根上揚主枝（螺旋排列、往外彎）→ 側枝左右交錯、越往外越平（層板）；
//      主枝內側不長葉，所以樹冠是幾團葉雲、中間露出暗色枝幹。粗細照 pipe model，樹根外擴。
import * as THREE from 'three';

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ── 貼圖 ──
// 葉簇：R＝明暗（葉脈、斑駁），G＝這片葉在簇裡的編號（給秋天每片葉不同色），A＝輪廓
export function leafTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const R = rng(7);
  g.translate(size / 2, size * 0.96);
  // 小枝（紅褐）
  g.strokeStyle = 'rgba(90,40,30,1)'; g.lineWidth = size * 0.012; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.02, -size * 0.4, -size * 0.02, -size * 0.78); g.stroke();
  // 4 片卵形葉，扇形排開
  const leaves = [[-0.55, 0.2, 0.36], [0.5, 0.36, 0.38], [-0.32, 0.55, 0.4], [0.2, 0.74, 0.34]];
  leaves.forEach(([ang, at, len], i) => {
    g.save();
    g.translate(0, -size * at * 0.95);
    g.rotate(ang * 1.4);
    const L = size * len, W = L * 0.36;
    // 葉身
    g.beginPath(); g.moveTo(0, 0);
    g.bezierCurveTo(W, -L * 0.15, W * 0.95, -L * 0.75, 0, -L);
    g.bezierCurveTo(-W * 0.95, -L * 0.75, -W, -L * 0.15, 0, 0);
    g.closePath();
    const tone = 150 + R() * 50;
    g.fillStyle = `rgb(${tone},${i * 60 + 20},0)`; g.fill();
    g.clip();
    // 斑駁
    for (let k = 0; k < 40; k++) {
      const v = tone + (R() - 0.5) * 50;
      g.fillStyle = `rgba(${v | 0},${i * 60 + 20},0,0.35)`;
      g.beginPath(); g.arc((R() - 0.5) * W * 2, -R() * L, size * (0.01 + R() * 0.03), 0, 7); g.fill();
    }
    // 平行側脈＋主脈（亮一點，逆光時葉脈會透亮）
    g.strokeStyle = `rgba(${Math.min(255, tone + 60) | 0},${i * 60 + 20},0,0.8)`; g.lineWidth = size * 0.006;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L); g.stroke();
    g.lineWidth = size * 0.004;
    for (let k = 1; k < 8; k++) {
      const y = -L * k / 8.5;
      g.beginPath(); g.moveTo(0, y); g.lineTo(W * 0.9, y - L * 0.12); g.moveTo(0, y); g.lineTo(-W * 0.9, y - L * 0.12); g.stroke();
    }
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

// 樹皮：灰白光滑、橫向皮孔、一點地衣；兩個方向都能無縫重複。R＝明暗，G＝地衣
export function barkTexture(w = 256, h = 512) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const R = rng(11);
  g.fillStyle = 'rgb(170,0,0)'; g.fillRect(0, 0, w, h);
  const blot = (x, y, r, col) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.fillStyle = col; g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.6 + R() * 0.8), 0, 0, 7); g.fill(); } };
  for (let i = 0; i < 260; i++) { const v = 150 + (R() - 0.5) * 60; blot(R() * w, R() * h, 6 + R() * 30, `rgba(${v | 0},0,0,0.18)`); }
  for (let i = 0; i < 40; i++) blot(R() * w, R() * h, 4 + R() * 14, `rgba(185,${(120 + R() * 120) | 0},0,0.55)`);   // 地衣
  for (let i = 0; i < 160; i++) {                                     // 皮孔：橫向短暗線
    const x = R() * w, y = R() * h, l = 2 + R() * 7;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.fillStyle = 'rgba(70,0,0,0.6)'; g.fillRect(x + dx, y + dy, l, 1.2); }
  }
  for (let i = 0; i < 6; i++) {                                       // 枝痕：眉形
    const x = R() * w, y = R() * h;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { g.strokeStyle = 'rgba(80,0,0,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(x + dx, y + dy, 10, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// ── 樹 ──
const KIND = {
  //        高 m      分岔比   主枝數   主枝仰角(與垂直)  側枝階數  葉卡上限  無葉段
  tall:   { h: [24, 30], fork: [0.52, 0.62], limbs: [7, 8], tilt: [0.32, 0.55], orders: 4, budget: 7000, bare: 0.42, card: 0.85 },
  middle: { h: [11, 15], fork: [0.3, 0.4],  limbs: [5, 6], tilt: [0.45, 0.75], orders: 3, budget: 3200, bare: 0.3,  card: 0.7 },
  sapling:{ h: [3, 5.5], fork: [0.15, 0.25], limbs: [0, 0], tilt: [0, 0],       orders: 2, budget: 900,  bare: 0.0,  card: 0.42 },
};
const KIND_ID = { tall: 0, middle: 1, sapling: 2 };

export function growTree(kind, seed) {
  const K = KIND[kind], R = rng(seed + 101 * KIND_ID[kind]);
  const lerp = (a, b, t) => a + (b - a) * t, pick = (r) => lerp(r[0], r[1], R());
  const H = pick(K.h), forkY = H * pick(K.fork);
  const bark = { pos: [], nor: [], uv: [], sw: [], idx: [] };
  const cards = [];                    // { p, n, t(切向), s, outer, hf }
  const up = new THREE.Vector3(0, 1, 0);
  const crownR = kind === 'tall' ? H * 0.32 : kind === 'middle' ? H * 0.38 : H * 0.4;

  // 管子：沿折線掃一圈，平行傳輸法框
  function tube(pts, rad, sides) {
    const base = bark.pos.length / 3;
    let nrm = new THREE.Vector3();
    const t0 = pts[1].clone().sub(pts[0]).normalize();
    nrm.copy(Math.abs(t0.y) < 0.9 ? up : new THREE.Vector3(1, 0, 0)).cross(t0).normalize();
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      const t = (i < pts.length - 1 ? pts[i + 1].clone().sub(pts[i]) : pts[i].clone().sub(pts[i - 1])).normalize();
      nrm.sub(t.clone().multiplyScalar(nrm.dot(t))).normalize();
      const bin = t.clone().cross(nrm);
      if (i > 0) along += pts[i].distanceTo(pts[i - 1]);
      const wrap = Math.max(1, Math.round(2 * Math.PI * rad[0] / 0.7));
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const n = nrm.clone().multiplyScalar(ca).add(bin.clone().multiplyScalar(sa));
        const p = pts[i].clone().addScaledVector(n, rad[i]);
        bark.pos.push(p.x, p.y, p.z); bark.nor.push(n.x, n.y, n.z);
        bark.uv.push(k / sides * wrap, along / 0.7);
        bark.sw.push(Math.max(0, pts[i].y - forkY * 0.6) / H);       // 擺動權重：越高越晃
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = base + i * (sides + 1) + k, b = a + sides + 1;
      bark.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  // 一根枝：從 p0 沿 dir 長 len，起始半徑 r0；order 0＝主幹
  function branch(p0, dir, len, r0, order, outward) {
    const seg = Math.max(2, Math.min(order === 0 ? 14 : 8, Math.ceil(len / (order <= 1 ? 1.2 : 0.6))));
    const pts = [p0.clone()], rad = [r0];
    let d = dir.clone(), p = p0.clone();
    const step = len / seg;
    for (let i = 1; i <= seg; i++) {
      const u = i / seg;
      if (order === 0) d.add(new THREE.Vector3((R() - 0.5) * 0.04, 0, (R() - 0.5) * 0.04)).normalize();
      else if (order === 1) {
        // 主枝：離開分岔很陡，往外拱、末端微垂
        d.addScaledVector(outward, 0.07 * (0.5 + u)).add(new THREE.Vector3(0, -0.02 * u, 0));
        d.add(new THREE.Vector3((R() - 0.5) * 0.08, (R() - 0.5) * 0.04, (R() - 0.5) * 0.08)).normalize();
      } else {
        // 側枝：攤平成層板、尾端稍微下垂
        d.y = d.y * 0.82 - 0.03 * u;
        d.add(new THREE.Vector3((R() - 0.5) * 0.18, (R() - 0.5) * 0.06, (R() - 0.5) * 0.18)).normalize();
      }
      p = p.clone().addScaledVector(d, step);
      pts.push(p);
      let r = r0 * (1 - 0.72 * u);
      if (order === 0) r = r0 * (1 - 0.8 * Math.pow(u, 1.3)) * (1 + 0.6 * Math.pow(Math.max(0, 1 - (p.y / 1.2)), 3));   // 主幹一路收細到樹頂＋樹根外擴
      rad.push(Math.max(r, 0.004));
    }
    if (order === 0) rad[0] = r0 * 1.7;
    const sides = order === 0 ? 12 : order === 1 ? 8 : order === 2 ? 5 : 3;
    if (r0 > 0.006) tube(pts, rad, sides);

    // 子枝
    if (order >= 1 && order < K.orders) {
      const n = order === 1 ? 7 + (R() * 4 | 0) : order === 2 ? 5 + (R() * 3 | 0) : 3 + (R() * 2 | 0);
      let side = R() < 0.5 ? 1 : -1;
      const startU = order === 1 ? K.bare + 0.08 : 0.15;
      for (let i = 0; i < n; i++) {
        const u = startU + (1 - startU) * (i + 0.5 + (R() - 0.5) * 0.5) / n;
        const ip = Math.min(seg - 1, Math.floor(u * seg));
        const bp = pts[ip].clone().lerp(pts[ip + 1], u * seg - ip);
        const bd = pts[ip + 1].clone().sub(pts[ip]).normalize();
        // 左右交錯：在枝的水平側面
        let sideV = bd.clone().cross(up); if (sideV.lengthSq() < 1e-4) sideV.set(1, 0, 0); sideV.normalize().multiplyScalar(side);
        side = -side;
        const cd = bd.clone().multiplyScalar(0.55).add(sideV.multiplyScalar(0.85)).add(new THREE.Vector3(0, 0.12 + (R() - 0.5) * 0.2, 0)).normalize();
        const cl = len * (1 - u) * (order === 1 ? 0.62 : 0.6) * (0.75 + R() * 0.5) + 0.3;
        const rr = rad[ip] * (0.55 + R() * 0.15);
        branch(bp, cd, cl, rr, order + 1, outward);
      }
    }
    // 葉：末梢枝、以及上一階的外段
    const leafy = order >= K.orders - 1 || kind === 'sapling';
    if (leafy) {
      const from = order >= K.orders ? 0.15 : 0.5;
      const count = Math.max(1, Math.round(len * (1 - from) / (K.card * 0.28)));
      for (let i = 0; i < count; i++) {
        const u = from + (1 - from) * (i + R() * 0.8) / count;
        const ip = Math.min(seg - 1, Math.floor(u * seg));
        const p = pts[ip].clone().lerp(pts[ip + 1], u * seg - ip);
        const t = pts[ip + 1].clone().sub(pts[ip]).normalize();
        // 卡片大致水平（葉面朝天），隨機傾斜
        const n = new THREE.Vector3((R() - 0.5) * 0.9, 1, (R() - 0.5) * 0.9).normalize();
        let tt = t.clone().sub(n.clone().multiplyScalar(t.dot(n)));
        if (tt.lengthSq() < 1e-4) tt.set(1, 0, 0); tt.normalize();
        tt.applyAxisAngle(n, (R() - 0.5) * 1.6);
        p.addScaledVector(new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5), K.card * 0.4);
        const horiz = Math.hypot(p.x, p.z);
        const outer = Math.min(1, horiz / crownR * 0.6 + Math.max(0, p.y - forkY) / Math.max(1, H - forkY) * 0.5);
        cards.push({ p, n, t: tt, s: K.card * (0.8 + R() * 0.45), outer, hf: p.y / H });
      }
    }
    return { pts, rad };
  }

  // 主幹＋主枝
  const trunkR = kind === 'tall' ? 0.33 + R() * 0.08 : kind === 'middle' ? 0.14 + R() * 0.04 : 0.035 + R() * 0.015;
  if (kind === 'sapling') {
    branch(new THREE.Vector3(0, 0, 0), new THREE.Vector3((R() - 0.5) * 0.1, 1, (R() - 0.5) * 0.1).normalize(), H, trunkR, 1, new THREE.Vector3(0, 0, 0));
  } else {
    // 主幹一路長到樹頂附近（不是在分岔點就停），主枝沿主幹錯開高度螺旋長出：
    // 下層較平較長、上層較陡較短；最下面一根是粗的共主幹，做出山毛櫸常見的 V 形分岔
    const leadH = H * (kind === 'tall' ? 0.84 : 0.8);
    const trunk = branch(new THREE.Vector3(0, 0, 0), up.clone(), leadH, trunkR, 0);
    const at = (y) => {                                          // 主幹在高度 y 的點與半徑
      const P = trunk.pts; let i = 0; while (i < P.length - 2 && P[i + 1].y < y) i++;
      const f = Math.min(1, Math.max(0, (y - P[i].y) / Math.max(1e-4, P[i + 1].y - P[i].y)));
      return { p: P[i].clone().lerp(P[i + 1], f), r: lerp(trunk.rad[i], trunk.rad[i + 1], f) };
    };
    const nL = Math.round(pick(K.limbs)) + 1;
    const phi0 = R() * 6.28;
    for (let i = 0; i < nL; i++) {
      const f = i / (nL - 1);
      const y = lerp(forkY, leadH - 1.2, Math.pow(f, 0.85)) + (R() - 0.5) * 0.6;
      const { p, r } = at(y);
      const phi = phi0 + i * 2.39996 + (R() - 0.5) * 0.5;       // 黃金角螺旋
      const out = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
      const co = i === 0;                                       // 共主幹
      const tilt = co ? 0.22 + R() * 0.1 : lerp(K.tilt[1] + 0.2, K.tilt[0], f) + (R() - 0.5) * 0.12;
      const d = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(out, Math.sin(tilt)).normalize();
      const len = Math.max(2.2, (H - y) * (co ? 1.0 : 0.95 + R() * 0.3) + (1 - f) * crownR * 0.25);
      branch(p.addScaledVector(out, r * 0.5), d, len, r * (co ? 0.78 : 0.5 + R() * 0.15), 1, out);
    }
  }

  // 葉卡太多就均勻抽掉
  let list = cards;
  if (list.length > K.budget) { const k = K.budget / list.length; list = list.filter(() => R() < k); }

  const barkG = new THREE.BufferGeometry();
  barkG.setAttribute('position', new THREE.Float32BufferAttribute(bark.pos, 3));
  barkG.setAttribute('normal', new THREE.Float32BufferAttribute(bark.nor, 3));
  barkG.setAttribute('uv', new THREE.Float32BufferAttribute(bark.uv, 2));
  barkG.setAttribute('aSway', new THREE.Float32BufferAttribute(bark.sw, 1));
  barkG.setIndex(bark.idx);
  barkG.computeBoundingSphere();

  // 葉卡：每張 4 個角，aHub＝卡心（風吹時繞卡心翻），aRnd＝(亂數, 外側度, 高度比, 種類)
  const n = list.length, P = new Float32Array(n * 12), N = new Float32Array(n * 12), U = new Float32Array(n * 8), HUB = new Float32Array(n * 12), RN = new Float32Array(n * 16), IDX = new Uint32Array(n * 6);
  const kid = KIND_ID[kind];
  list.forEach((c, i) => {
    const b = c.n.clone().cross(c.t).normalize();
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const rr = R();
    corners.forEach(([x, y], k) => {
      const q = c.p.clone().addScaledVector(b, x * c.s).addScaledVector(c.t, (y - 0.2) * c.s);
      P.set([q.x, q.y, q.z], i * 12 + k * 3); N.set([c.n.x, c.n.y, c.n.z], i * 12 + k * 3);
      U.set(uvs[k], i * 8 + k * 2); HUB.set([c.p.x, c.p.y, c.p.z], i * 12 + k * 3);
      RN.set([rr, c.outer, c.hf, kid], i * 16 + k * 4);
    });
    IDX.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  });
  const leafG = new THREE.BufferGeometry();
  leafG.setAttribute('position', new THREE.BufferAttribute(P, 3));
  leafG.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  leafG.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  leafG.setAttribute('aHub', new THREE.BufferAttribute(HUB, 3));
  leafG.setAttribute('aRnd', new THREE.BufferAttribute(RN, 4));
  leafG.setIndex(new THREE.BufferAttribute(IDX, 1));
  leafG.computeBoundingSphere();

  return { bark: barkG, leaves: leafG, height: H, kind, cards: n, tris: bark.idx.length / 3 + n * 2 };
}

// 冬天的光禿細枝：之字形小枝＋左右小側枝＋細長芽，落了葉的卡片改顯示這張
export function twigTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const R = rng(23);
  g.strokeStyle = '#fff'; g.lineCap = 'round';
  function shoot(x, y, ang, len, w, depth) {
    let px = x, py = y, a = ang;
    const n = 5;
    for (let i = 0; i < n; i++) {
      a += (i % 2 ? 0.28 : -0.28) + (R() - 0.5) * 0.15;      // 之字形
      const nx = px + Math.sin(a) * len / n, ny = py - Math.cos(a) * len / n;
      g.lineWidth = Math.max(1, w * (1 - i / n * 0.6));
      g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (depth > 0 && i > 0) shoot(nx, ny, a + (i % 2 ? 0.8 : -0.8), len * 0.45, w * 0.6, depth - 1);
      px = nx; py = ny;
    }
    g.lineWidth = Math.max(1, w * 0.5);                      // 細長芽
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(a) * size * 0.04, py - Math.cos(a) * size * 0.04); g.stroke();
  }
  shoot(size / 2, size * 0.98, (R() - 0.5) * 0.3, size * 0.9, size * 0.018, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}
