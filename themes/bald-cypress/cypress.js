// 落羽松產生器：載入時用程式長樹（不讀模型檔），外加羽狀葉、樹皮、冬枝的 canvas 貼圖。
// 一棵樹回傳兩個 BufferGeometry：bark（樹幹＋枝的管子）和 leaves（羽葉卡，一張卡＝一小段帶羽葉的小枝）。
// 形狀：單一主幹筆直長到樹頂（樹腳外擴成板根、有縱溝）→ 下段光禿 → 上段沿主幹螺旋長出很多短枝，
//      越往上越短，整體是尖塔形；短枝左右互生小枝，小枝上掛水平的羽葉片。
// 另有 growKnees()：水邊的「膝根」，從水裡冒出來的一根根小圓錐。
import * as THREE from 'three';

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// ── 貼圖 ──
// 羽葉：一根小枝上左右互生 5–6 根羽枝，每根羽枝兩排細針葉。
// R＝明暗，G＝這根羽枝的編號（秋天每根轉色不同），A＝輪廓。卡片縱向＝小枝方向。
export function leafTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const R = rng(7);
  g.lineCap = 'round';
  const cx = size / 2;
  // 主小枝
  g.strokeStyle = 'rgb(110,250,0)'; g.lineWidth = size * 0.012;
  g.beginPath(); g.moveTo(cx, size * 0.98); g.lineTo(cx + size * 0.01, size * 0.04); g.stroke();
  // 羽枝多而密、細長、微彎下垂；針葉細長往前斜，整片像一根柔軟的羽毛（不是一片片卵形小葉）
  const N = 15;
  for (let i = 0; i < N; i++) {
    const side = i % 2 ? 1 : -1;
    const y0 = size * (0.95 - i * 0.062);
    const len = size * (0.46 - i * 0.022) * (0.85 + R() * 0.3);
    const ang = side * (0.75 + (R() - 0.5) * 0.2);
    const gid = ((i >> 1) * 30 + 15) | 0;
    const droop = side * size * (0.03 + R() * 0.03);
    const P = (u) => { const x = cx + Math.sin(ang) * len * u, y = y0 - Math.cos(ang) * len * u; return [x + droop * u * u * 0, y + Math.abs(droop) * u * u]; };
    g.strokeStyle = `rgb(110,${gid},0)`; g.lineWidth = size * 0.004;
    g.beginPath(); g.moveTo(cx, y0); for (let k = 1; k <= 8; k++) { const [x, y] = P(k / 8); g.lineTo(x, y); } g.stroke();
    const M = 34;
    for (let k = 2; k <= M; k++) {
      const u = k / (M + 1);
      const [px, py] = P(u), [qx, qy] = P(Math.min(1, u + 0.02));
      const da = Math.atan2(qx - px, -(qy - py));
      const nl = size * 0.05 * (1 - u * 0.55) * (0.8 + R() * 0.4);
      for (const s2 of [-1, 1]) {
        const a2 = da + s2 * (0.85 + (R() - 0.5) * 0.25);
        const tone = (150 + R() * 100) | 0;
        g.strokeStyle = `rgb(${tone},${gid},0)`; g.lineWidth = size * (0.0042 + R() * 0.0015);
        g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(a2) * nl, py - Math.cos(a2) * nl); g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

// 樹皮：紅褐色、縱向纖維狀長條剝落；兩個方向都能無縫重複。R＝明暗，G＝苔（樹腳用）
export function barkTexture(w = 256, h = 1024) {
  // 落羽松樹皮：一條條長縱向纖維帶（寬窄不一、微彎、上下長短交錯），帶之間是深淺溝；
  // 局部剝落露出紅橘內皮，外皮風化偏灰。R＝明暗（也當凹凸高度），G＝苔（樹腳用），B＝紅色內皮遮罩
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const R = rng(11);
  g.fillStyle = 'rgb(55,0,0)'; g.fillRect(0, 0, w, h);                 // 溝底
  const wrap = (fn) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(dx, dy); };
  const strip = (x, y, l, wd, sway, style) => wrap((dx, dy) => {
    g.strokeStyle = style; g.lineWidth = wd; g.beginPath();
    g.moveTo(x + dx, y + dy);
    g.bezierCurveTo(x + dx + sway, y + dy + l * 0.33, x + dx - sway * 0.6, y + dy + l * 0.66, x + dx + sway * 0.3, y + dy + l); g.stroke();
  });
  g.lineCap = 'round';
  // 1) 主纖維帶：寬窄差很多（4–30 px），長短交錯；每條帶自己一個明暗，邊緣再壓一條亮稜
  for (let i = 0; i < 110; i++) {
    const v = (110 + R() * 120) | 0, x = R() * w, y = R() * h, l = 150 + R() * 650, wd = 4 + R() * R() * 28, sw = (R() - 0.5) * 18;
    strip(x, y, l, wd, sw, `rgba(${v},0,0,0.92)`);
    strip(x - wd * 0.35, y + 6, l - 12, Math.max(1, wd * 0.18), sw, `rgba(${Math.min(255, v + 50)},0,0,0.6)`);
  }
  // 2) 帶上的細纖維
  for (let i = 0; i < 160; i++) {
    const v = R() < 0.5 ? (90 + R() * 50) | 0 : (165 + R() * 60) | 0;
    strip(R() * w, R() * h, 40 + R() * 160, 2.5 + R() * 3, (R() - 0.5) * 5, `rgba(${v},0,0,0.3)`);
  }
  // 3) 深縱溝：粗細不一、斷斷續續
  for (let i = 0; i < 55; i++) strip(R() * w, R() * h, 60 + R() * 380, 1.5 + R() * R() * 7, (R() - 0.5) * 10, 'rgba(20,0,0,0.9)');
  // 4) 翹起的皮片：短而寬的亮片，下緣一條陰影；一部分露出紅橘內皮
  for (let i = 0; i < 60; i++) {
    const x = R() * w, y = R() * h, l = 25 + R() * 90, wd = 5 + R() * 14, inner = R() < 0.45;
    strip(x + wd * 0.55, y + 3, l, Math.max(1.5, wd * 0.3), 0, 'rgba(18,0,0,0.75)');      // 翹起那側的陰影
    strip(x, y, l, wd, (R() - 0.5) * 4, inner ? 'rgba(200,0,255,0.9)' : `rgba(${(200 + R() * 55) | 0},0,0,0.85)`);
  }
  // 橫向小裂紋
  g.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = R() * w, y = R() * h, l = 4 + R() * 14;
    wrap((dx, dy) => { g.strokeStyle = 'rgba(25,0,0,0.75)'; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + l, y + dy + (R() - 0.5) * 4); g.stroke(); });
  }
  // 5) 苔斑（G，只在樹腳用）
  for (let i = 0; i < 40; i++) {
    const x = R() * w, y = R() * h, r = 6 + R() * 22;
    wrap((dx, dy) => { g.fillStyle = `rgba(0,${(140 + R() * 110) | 0},0,0.35)`; g.globalCompositeOperation = 'lighter';
      g.beginPath(); g.ellipse(x + dx, y + dy, r * 0.5, r * 1.4, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; });
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// 冬天落光的細小枝：彎曲、粗細漸變、一層層分叉的細枝網（不是直棍），落了葉的卡片改顯示這張
export function twigTexture(size = 512) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const R = rng(23);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  function shoot(x, y, ang, len, w, depth) {
    const n = 6; let px = x, py = y, a = ang;
    const bendDir = R() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      a += bendDir * 0.06 + (R() - 0.5) * 0.28;                 // 慢慢彎＋小折
      const nx = px + Math.sin(a) * len / n, ny = py - Math.cos(a) * len / n;
      g.lineWidth = Math.max(0.8, w * (1 - i / n * 0.7));
      g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      if (depth > 0 && i >= 1 && i < n - 1 && R() < 0.75) {
        const side = (i % 2 ? 1 : -1);
        shoot(nx, ny, a + side * (0.5 + R() * 0.5), len * (0.35 + R() * 0.25) * (1 - i / n * 0.5), w * 0.6, depth - 1);
      }
      px = nx; py = ny;
    }
    g.lineWidth = Math.max(0.8, w * 0.35);                    // 芽
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(a) * size * 0.02, py - Math.cos(a) * size * 0.02); g.stroke();
  }
  shoot(size * 0.5, size * 0.99, (R() - 0.5) * 0.2, size * 0.92, size * 0.014, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  return t;
}

// ── 樹 ──
const KIND = {
  //        高 m        樹幹半徑         光禿比    冠寬 m   主枝數      葉卡上限  葉卡大小
  tall:   { h: [17, 23], r: [0.2, 0.25], bare: [0.36, 0.44], crown: 3.9, limbs: [40, 48], budget: 9000, card: 0.6 },
  middle: { h: [10, 14], r: [0.13, 0.16], bare: [0.32, 0.4], crown: 2.6, limbs: [26, 32], budget: 5000, card: 0.5 },
  sapling:{ h: [3.5, 6], r: [0.05, 0.07], bare: [0.06, 0.12], crown: 1.4, limbs: [14, 18], budget: 1400, card: 0.45 },
};
const KIND_ID = { tall: 0, middle: 1, sapling: 2 };

export function growTree(kind, seed) {
  const K = KIND[kind], R = rng(seed + 101 * KIND_ID[kind]);
  const lerp = (a, b, t) => a + (b - a) * t, pick = (r) => lerp(r[0], r[1], R());
  const H = pick(K.h), trunkR = pick(K.r), bareY = H * pick(K.bare);
  const bark = { pos: [], nor: [], uv: [], sw: [], idx: [] };
  const cards = [];
  const up = new THREE.Vector3(0, 1, 0);
  const flutePh = R() * 6.28, fluteN = 5 + (R() * 3 | 0);

  // 管子：沿折線掃一圈，平行傳輸法框；flute＝只給主幹：樹腳板根的縱向稜
  function tube(pts, rad, sides, flute = false) {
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
      const wrap = Math.max(1, Math.round(2 * Math.PI * rad[0] / 0.5));
      const fl = flute ? Math.exp(-pts[i].y / 1.1) : 0;
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const n = nrm.clone().multiplyScalar(ca).add(bin.clone().multiplyScalar(sa));
        const rr = rad[i] * (1 + fl * 0.45 * Math.max(0, Math.sin(a * fluteN + flutePh)) ** 2);
        const p = pts[i].clone().addScaledVector(n, rr);
        bark.pos.push(p.x, p.y, p.z); bark.nor.push(n.x, n.y, n.z);
        bark.uv.push(k / sides * wrap, along / 1.8);   // 一張貼圖＝周長 0.5 m × 高 1.8 m（長纖維）
        bark.sw.push(Math.max(0, pts[i].y - bareY * 0.7) / H);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = base + i * (sides + 1) + k, b = a + sides + 1;
      bark.idx.push(a, a + 1, b, a + 1, b + 1, b);   // 逆時針朝外：原本繞向反了，畫出來的是管子內側的後半圈（法線朝太陽 → 逆光下樹幹反而全亮）
    }
  }

  // 羽葉卡：沿一段枝掛水平的羽葉，卡片長軸順著枝往外
  function sprays(pts, from, spacing, hfOuter) {
    let total = 0; const segL = [];
    for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]); segL.push(l); total += l; }
    const count = Math.max(1, Math.round(total * (1 - from) / spacing));
    for (let j = 0; j < count; j++) {
      let d = total * (from + (1 - from) * (j + R() * 0.8) / count), i = 0;
      while (i < segL.length - 1 && d > segL[i]) { d -= segL[i]; i++; }
      const p = pts[i].clone().lerp(pts[i + 1], Math.min(1, d / segL[i]));
      const bd = pts[i + 1].clone().sub(pts[i]).normalize();
      const side = j % 2 ? 1 : -1;
      // 羽葉片大致水平、略下垂，往枝的左右斜出去
      const n = new THREE.Vector3((R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5).normalize();
      let sv = bd.clone().cross(up); if (sv.lengthSq() < 1e-4) sv.set(1, 0, 0); sv.normalize().multiplyScalar(side);
      let tt = bd.clone().multiplyScalar(0.6).add(sv.multiplyScalar(0.8)).add(new THREE.Vector3(0, -0.15 - R() * 0.15, 0));
      tt.sub(n.clone().multiplyScalar(tt.dot(n))).normalize();
      p.addScaledVector(new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.5, R() - 0.5), K.card * 0.15);
      const horiz = Math.hypot(p.x, p.z);
      const outer = Math.min(1, horiz / K.crown * 0.7 + hfOuter * 0.3);
      cards.push({ p, n, t: tt, s: K.card * (0.75 + R() * 0.45), outer, hf: p.y / H });
    }
  }

  // 主幹：筆直、微晃，一路收細到樹頂
  const seg = 16, tp = [], tr = [];
  let lean = new THREE.Vector3((R() - 0.5) * 0.04, 1, (R() - 0.5) * 0.04).normalize(), p = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    if (i > 0) { lean.add(new THREE.Vector3((R() - 0.5) * 0.025, 0, (R() - 0.5) * 0.025)).normalize(); p = p.clone().addScaledVector(lean, H / seg); }
    tp.push(p.clone());
    // 樹腳外擴（落羽松的裙襬），往上幾乎等粗、近樹頂才快速收
    const flare = 1 + 1.1 * Math.exp(-p.y / 0.9);
    tr.push(Math.max(0.01, trunkR * (1 - 0.88 * Math.pow(u, 1.6)) * flare));
  }
  // 樹腳加密：板根需要多幾圈
  const base = [0, 0.15, 0.35, 0.6, 0.9, 1.3].map((y) => new THREE.Vector3(0, y, 0));
  const baseR = base.map((q) => trunkR * (1 + 1.1 * Math.exp(-q.y / 0.9)));
  const trunkPts = [...base, ...tp.filter((q) => q.y > 1.4)], trunkRad = [...baseR, ...tr.filter((_, i) => tp[i].y > 1.4)];
  tube(trunkPts, trunkRad, kind === 'sapling' ? 7 : 14, kind !== 'sapling');
  const trunkAt = (y) => {
    let i = 0; while (i < trunkPts.length - 2 && trunkPts[i + 1].y < y) i++;
    const f = Math.min(1, Math.max(0, (y - trunkPts[i].y) / Math.max(1e-4, trunkPts[i + 1].y - trunkPts[i].y)));
    return { p: trunkPts[i].clone().lerp(trunkPts[i + 1], f), r: lerp(trunkRad[i], trunkRad[i + 1], f) };
  };

  // 下段幾根枯短枝殘樁
  for (let i = 0; i < 0; i++) {
    const y = lerp(2.5, bareY, R()); if (y >= bareY) continue;
    const { p: tpnt, r } = trunkAt(y); const a = R() * 6.28;
    const d = new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)).normalize();
    tube([tpnt.clone(), tpnt.clone().addScaledVector(d, r + 0.3 + R() * 0.4)], [r * 0.08, r * 0.03], 4);
  }

  // 主枝：沿主幹螺旋，越往上越短 → 尖塔
  const nL = Math.round(pick(K.limbs)), phi0 = R() * 6.28;
  for (let i = 0; i < nL; i++) {
    const f = (i + R() * 0.6) / nL;                                  // 0＝最下面
    const y = lerp(bareY, H * 0.97, f);
    const { p: tpnt, r } = trunkAt(y);
    const phi = phi0 + i * 2.39996;
    const out = new THREE.Vector3(Math.cos(phi), 0, Math.sin(phi));
    const len = K.crown * (0.3 + 0.68 * Math.pow(1 - f, 0.85)) * (0.75 + R() * 0.4);
    const rise = lerp(0.12, 0.8, f) + (R() - 0.5) * 0.2;             // 下層平伸、上面更陡
    let d = out.clone().addScaledVector(up, rise).normalize();
    // 自然彎曲：先往上拱、再往外平伸下垂，末梢微微上翹；每節左右交錯折一點（長小枝的地方會偏），不是直棍
    const n = Math.max(4, Math.ceil(len / 0.32));
    const sag = lerp(0.15, 0.03, f) * (0.7 + R() * 0.6);
    const perp = new THREE.Vector3(-out.z, 0, out.x);
    const pts = [tpnt.clone().addScaledVector(out, r * 0.6)], rad = [Math.max(0.01, r * (0.14 + R() * 0.06))];
    let q = pts[0].clone(), zig = R() < 0.5 ? 1 : -1;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const bend = -sag * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5) + (u > 0.8 ? 0.06 : 0);   // 下垂，尾端上翹
      d = d.clone().addScaledVector(perp, zig * 0.09 + (R() - 0.5) * 0.1).add(new THREE.Vector3((R() - 0.5) * 0.08, bend + (R() - 0.5) * 0.04, (R() - 0.5) * 0.08)).normalize();
      zig = -zig;
      q = q.clone().addScaledVector(d, len / n); pts.push(q);
      rad.push(Math.max(0.005, rad[0] * Math.pow(1 - u, 0.9) + 0.004));
    }
    tube(pts, rad, rad[0] > 0.04 ? 6 : 4);
    // 小枝：左右互生，彎彎的、先下垂再抬頭；長的再分一根更細的
    const nb = Math.max(3, Math.round(len / 0.38));
    let side = R() < 0.5 ? 1 : -1;
    for (let b = 0; b < nb; b++) {
      const u = 0.2 + 0.75 * (b + R() * 0.5) / nb;
      const ip = Math.min(n - 1, Math.floor(u * n));
      const bp = pts[ip].clone().lerp(pts[ip + 1], u * n - ip);
      const bd = pts[ip + 1].clone().sub(pts[ip]).normalize();
      let sv = bd.clone().cross(up); if (sv.lengthSq() < 1e-4) sv.set(1, 0, 0); sv.normalize().multiplyScalar(side); side = -side;
      let cd = bd.clone().multiplyScalar(0.55 + R() * 0.3).add(sv.multiplyScalar(0.8)).add(new THREE.Vector3(0, (R() - 0.6) * 0.3, 0)).normalize();
      const cl = (len * (1 - u) * 0.7 + 0.35) * (0.7 + R() * 0.5);
      const twig = [bp.clone()]; let tq = bp.clone();
      for (let k = 1; k <= 4; k++) {
        cd = cd.clone().add(new THREE.Vector3((R() - 0.5) * 0.35, (k < 3 ? -0.12 : 0.1) + (R() - 0.5) * 0.15, (R() - 0.5) * 0.35)).normalize();
        tq = tq.clone().addScaledVector(cd, cl / 4); twig.push(tq);
      }
      const tr0 = Math.max(0.005, rad[ip] * 0.5);
      tube(twig, [tr0, tr0 * 0.75, tr0 * 0.5, Math.max(0.004, tr0 * 0.3), 0.003], 3);
      if (cl > 0.7 && R() < 0.7) {                                   // 再分一根細枝
        const j = 1 + (R() * 2 | 0), sp = twig[j];
        const sd = twig[j + 1].clone().sub(sp).normalize().applyAxisAngle(up, (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.4));
        const s1 = sp.clone().addScaledVector(sd, cl * 0.25).add(new THREE.Vector3(0, -cl * 0.03, 0));
        const s2 = s1.clone().addScaledVector(sd, cl * 0.2).add(new THREE.Vector3((R() - 0.5) * 0.1, cl * 0.02, (R() - 0.5) * 0.1));
        tube([sp, s1, s2], [0.004, 0.0035, 0.003], 3);
        sprays([sp, s1, s2], 0.1, K.card * 0.45, 1 - f);
      }
      sprays(twig, 0.05, K.card * 0.4, 1 - f);
    }
    sprays(pts, 0.25, K.card * 0.42, 1 - f);
  }
  // 樹頂一小簇
  const top = trunkPts[trunkPts.length - 1];
  sprays([top.clone().add(new THREE.Vector3(0, -1.2, 0)), top.clone().add(new THREE.Vector3(0, 0.3, 0))], 0, K.card * 0.35, 1);

  // 葉卡太多就均勻抽掉
  let list = cards;
  if (list.length > K.budget) { const k = K.budget / list.length; list = list.filter(() => R() < k); }
  return pack(bark, list, H, kind);
}

// 膝根：一群小圓錐，散在樹腳 0.8–3 m 外，從水裡／泥裡冒出 0.2–0.7 m
export function growKnees(seed, n = 9) {
  const R = rng(seed + 777);
  const bark = { pos: [], nor: [], uv: [], sw: [], idx: [] };
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, d = 0.9 + R() * 2.4, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 0.25 + R() * 0.5, r = 0.07 + R() * 0.08, sides = 7, rings = 5;
    const base = bark.pos.length / 3;
    for (let j = 0; j <= rings; j++) {
      const u = j / rings, y = -0.6 + (h + 0.6) * u;
      const rr = r * (1.6 - 0.6 * u) * Math.sqrt(Math.max(0.02, 1 - Math.pow(u, 3)));   // 圓頭
      for (let k = 0; k <= sides; k++) {
        const t = k / sides * 6.28, ca = Math.cos(t), sa = Math.sin(t);
        bark.pos.push(x + ca * rr, y, z + sa * rr); bark.nor.push(ca, 0.35 + u * 0.6, sa);
        bark.uv.push(k / sides, u * 0.8); bark.sw.push(0);
      }
    }
    for (let j = 0; j < rings; j++) for (let k = 0; k < sides; k++) {
      const p0 = base + j * (sides + 1) + k, p1 = p0 + sides + 1;
      bark.idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1);
    }
  }
  return pack(bark, [], 1, 'knee').bark;
}

function pack(bark, list, H, kind) {
  const barkG = new THREE.BufferGeometry();
  barkG.setAttribute('position', new THREE.Float32BufferAttribute(bark.pos, 3));
  barkG.setAttribute('normal', new THREE.Float32BufferAttribute(bark.nor.map((v, i, a) => v), 3));
  barkG.setAttribute('uv', new THREE.Float32BufferAttribute(bark.uv, 2));
  barkG.setAttribute('aSway', new THREE.Float32BufferAttribute(bark.sw, 1));
  barkG.setIndex(bark.idx);
  barkG.computeBoundingSphere();

  // 葉卡：每張 4 個角，aHub＝卡心（風吹時繞卡心翻），aRnd＝(亂數, 外側度, 高度比, 種類)
  const n = list.length, P = new Float32Array(n * 12), N = new Float32Array(n * 12), U = new Float32Array(n * 8), HUB = new Float32Array(n * 12), RN = new Float32Array(n * 16), IDX = new Uint32Array(n * 6);
  const kid = KIND_ID[kind] ?? 0;
  const R = rng(n + 5);
  list.forEach((c, i) => {
    const b = c.n.clone().cross(c.t).normalize();
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const rr = R();
    corners.forEach(([x, y], k) => {
      const q = c.p.clone().addScaledVector(b, x * c.s * 0.75).addScaledVector(c.t, (y - 0.15) * c.s);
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
