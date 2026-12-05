// 植被填補工具 veg —— 原型幾何（tuft／herb／mat／litter）＋葉片貼圖集
// 來源：themes/_lib/veg/（VEG_VERSION 見 veg.js）。主題用的是複製到 themes/<id>/lib/veg/ 的一份，改這裡要同步過去。
//
// 貼圖集格式（固定，換來源不改 API）：2048×2048 RGBA，不是顏色圖 ——
//   R＝明暗（葉脈、皺摺；0.75 當作「不變」）  G＝第二色遮罩（花心）  B＝保留  A＝輪廓
// 顏色全由物候資料在建幾何時算進頂點色，所以換月份＝重建幾何，貼圖集不動。
// 實拍葉片：loadLeafPhotos(leaves.png) 把去飽和的 CC0 照片蓋進同一格（SPRITES 的矩形不變）；沒載就用手繪的。
import * as THREE from 'three';

export const ATLAS_SIZE = 2048;
// 名稱: [x, y, w, h, 底色明暗]（畫布座標，y 往下；葉基在矩形下緣中央、葉尖朝上）
export const SPRITES = {
  blade0: [0, 0, 96, 1024, 190], blade1: [96, 0, 96, 1024, 190], blade2: [192, 0, 96, 1024, 180],
  plume: [288, 0, 128, 512, 235], spikelet: [416, 0, 64, 512, 190], panicle: [480, 0, 256, 512, 215],
  solid: [288, 512, 64, 64, 195], burr: [352, 512, 128, 128, 190],
  bidens: [736, 0, 512, 512, 185], ovate: [1248, 0, 256, 384, 185], deadleaf: [1504, 0, 256, 256, 180], daisy: [1760, 0, 256, 256, 235],
  trifoliate: [0, 1024, 512, 512, 185], round: [512, 1024, 512, 512, 185], puff: [1024, 1024, 256, 256, 225], petal5: [1280, 1024, 256, 256, 225],
};

export function rng(seed) {   // mulberry32
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------- 貼圖集（canvas 手繪的灰階） ----------
const sh = (v, m = 0, a = 1) => `rgba(${v | 0},${m | 0},255,${a})`;

// 一片葉：沿中軸 t∈0–1，半寬 prof(t)，邊緣加鋸齒；回傳 Path2D（原點在葉基，葉尖朝 −y）
function leafPath(len, wid, { teeth = 0, depth = 0.08, round = false, tip = 0.7, base = 0.9 } = {}) {
  const p = new Path2D(), N = 60, L = [], Rr = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    let w = Math.pow(Math.sin(Math.PI * Math.pow(t, tip)), base) * wid / 2;
    if (teeth) { const k = (t * teeth) % 1; w *= 1 - depth * (round ? Math.abs(Math.sin(k * Math.PI)) : k) * (t > 0.08 && t < 0.97 ? 1 : 0); }
    L.push([-w, -t * len]); Rr.push([w, -t * len]);
  }
  p.moveTo(0, 0); for (const q of L) p.lineTo(q[0], q[1]); for (let i = N; i >= 0; i--) p.lineTo(Rr[i][0], Rr[i][1]); p.closePath();
  return p;
}
function paintLeaf(g, r, len, wid, o = {}) {
  const path = leafPath(len, wid, o), base = o.shade ?? 185;
  g.save(); g.fillStyle = sh(base); g.fill(path); g.clip(path);
  // 葉面的雜斑：一塊塊深淺，不然平得像塑膠
  for (let i = 0; i < 90; i++) { g.fillStyle = sh(base + (r() - 0.5) * 70, 0, 0.16); g.beginPath(); g.ellipse((r() - 0.5) * wid, -r() * len, 2 + r() * wid * 0.12, 2 + r() * len * 0.05, r() * 3, 0, 7); g.fill(); }
  // 兩半邊一明一暗（葉面沿中肋微折）
  g.fillStyle = sh(base - 40, 0, 0.22); g.fillRect(0, -len, wid, len);
  // 側脈
  const nv = o.veins ?? 7;
  g.lineCap = 'round';
  for (let i = 1; i <= nv; i++) {
    const t = i / (nv + 1) * 0.86 + 0.04, y = -t * len, w = Math.sin(Math.PI * Math.pow(t, o.tip ?? 0.7)) * wid / 2;
    for (const s of [-1, 1]) {
      g.strokeStyle = sh(base - 55, 0, 0.5); g.lineWidth = Math.max(1, wid * 0.012);
      g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * w * 0.5, y - len * 0.05, s * w * 0.98, y - len * 0.14); g.stroke();
      g.strokeStyle = sh(base + 45, 0, 0.35); g.lineWidth = Math.max(1, wid * 0.008);
      g.beginPath(); g.moveTo(0, y - 1.5); g.quadraticCurveTo(s * w * 0.5, y - len * 0.05 - 2, s * w * 0.98, y - len * 0.14 - 2); g.stroke();
    }
  }
  // 中肋：暗溝＋亮線
  g.strokeStyle = sh(base - 60, 0, 0.6); g.lineWidth = Math.max(1.5, wid * 0.03); g.beginPath(); g.moveTo(1, 0); g.lineTo(1, -len * 0.97); g.stroke();
  g.strokeStyle = sh(base + 55, 0, 0.7); g.lineWidth = Math.max(1, wid * 0.014); g.beginPath(); g.moveTo(-1, 0); g.lineTo(-1, -len * 0.95); g.stroke();
  // 蟲咬、病斑（別太乾淨）
  const holes = o.holes ?? 3;
  for (let i = 0; i < holes; i++) {
    const x = (r() - 0.5) * wid * 0.7, y = -(0.15 + r() * 0.75) * len, s = wid * (0.015 + r() * 0.04);
    g.fillStyle = sh(base - 90, 0, 0.75); g.beginPath(); g.ellipse(x, y, s * 1.7, s * 1.3, r() * 3, 0, 7); g.fill();
    if (r() < 0.5) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(x, y, s, s * 0.8, r() * 3, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
  }
  // 邊緣收暗
  g.strokeStyle = sh(base - 50, 0, 0.5); g.lineWidth = Math.max(2, wid * 0.03); g.stroke(path);
  g.restore();
}

const PAINT = {
  blade(g, w, h, r, k) {
    // 禾草葉：基部稍窄、三分之一處最寬、往上收尖；細平行脈＋中肋
    const hw = w / 2 - 5, p = new Path2D(), N = 80, top = k === 2 ? 0.86 : 1;
    const prof = (t) => t < 0.14 ? 0.62 + t / 0.14 * 0.38 : Math.pow(Math.max(0, 1 - Math.pow((t - 0.14) / 0.86, 1.9)), 0.8);
    p.moveTo(w / 2 - hw * prof(0), h);
    for (let i = 0; i <= N; i++) { const t = i / N * top; p.lineTo(w / 2 - hw * prof(t) + (k === 2 && i > N - 4 ? (r() - 0.5) * 8 : 0), h - t * h); }
    for (let i = N; i >= 0; i--) { const t = i / N * top; p.lineTo(w / 2 + hw * prof(t) + (k === 2 && i > N - 4 ? (r() - 0.5) * 8 : 0), h - t * h); }
    p.closePath();
    g.save(); const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, sh(150)); gr.addColorStop(0.2, sh(188)); gr.addColorStop(1, sh(200));
    g.fillStyle = gr; g.fill(p); g.clip(p);
    for (let i = 0; i < 26; i++) { const x = 5 + r() * (w - 10); g.strokeStyle = sh(150 + r() * 90, 0, 0.3); g.lineWidth = 1 + r() * 2.5; g.beginPath(); g.moveTo(x, h); g.lineTo(w / 2 + (x - w / 2) * 0.2, 0); g.stroke(); }
    g.fillStyle = sh(140, 0, 0.25); g.fillRect(w / 2, 0, w / 2, h);
    g.strokeStyle = sh(120, 0, 0.5); g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2 + 2, h); g.lineTo(w / 2 + 1, h * 0.04); g.stroke();
    g.strokeStyle = sh(240, 0, 0.75); g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2 - 2, h); g.lineTo(w / 2 - 1, h * 0.06); g.stroke();
    for (let i = 0; i < 9 + k * 5; i++) {   // 鏽斑、枯點
      const x = 8 + r() * (w - 16), y = r() * h; g.fillStyle = sh(90 + r() * 50, 0, 0.5 + r() * 0.3);
      g.beginPath(); g.ellipse(x, y, 2 + r() * 5, 5 + r() * 22, 0, 0, 7); g.fill();
    }
    g.strokeStyle = sh(130, 0, 0.55); g.lineWidth = 4; g.stroke(p);
    g.restore();
  },
  plume(g, w, h, r) {   // 白茅花穗：紡錘形的一束絲毛
    g.lineCap = 'round';
    for (let i = 0; i < 900; i++) {
      const t = r(), y = h - 8 - t * (h - 30), env = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.6) * (w / 2 - 8), s = r() < 0.5 ? -1 : 1, x0 = w / 2 + s * r() * env * 0.25;
      g.strokeStyle = sh(205 + r() * 50, 0, 0.35 + r() * 0.4); g.lineWidth = 0.8 + r() * 1.2;
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + s * r() * env, y - 12 - r() * 34); g.stroke();
    }
    g.strokeStyle = sh(170, 0, 0.7); g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.2); g.stroke();
  },
  spikelet(g, w, h, r) {   // 牛筋草的一根指狀穗：穗軸一側兩排小穗
    g.strokeStyle = sh(170); g.lineWidth = 5; g.beginPath(); g.moveTo(w * 0.36, h); g.lineTo(w * 0.36, 6); g.stroke();
    for (let i = 0; i < 44; i++) {
      const y = h - 14 - i * (h - 30) / 44, s = i % 2;
      g.fillStyle = sh(150 + r() * 70); g.beginPath(); g.ellipse(w * (0.5 + s * 0.14), y, w * 0.2, 13, -0.5 - s * 0.25, 0, 7); g.fill();
      g.strokeStyle = sh(110, 0, 0.6); g.lineWidth = 1.5; g.stroke();
    }
  },
  panicle(g, w, h, r) {   // 芒花：一束往上散開、末端下垂的細枝
    g.lineCap = 'round';
    for (let b = 0; b < 26; b++) {
      const y0 = h - 6 - r() * h * 0.45, a = (r() - 0.5) * 1.1, L = h * (0.4 + r() * 0.35), x1 = w / 2 + Math.sin(a) * L * 0.55, y1 = y0 - Math.cos(a) * L;
      const cx = w / 2 + Math.sin(a) * L * 0.2, cy = y0 - L * 0.75;
      for (let k = 0; k < 34; k++) {
        const t = r(), u = 1 - t, x = u * u * (w / 2) + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
        g.strokeStyle = sh(190 + r() * 60, 0, 0.3 + r() * 0.4); g.lineWidth = 0.8 + r();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 16, y - 6 - r() * 16); g.stroke();
      }
      g.strokeStyle = sh(175, 0, 0.6); g.lineWidth = 1.6; g.beginPath(); g.moveTo(w / 2, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    }
    g.strokeStyle = sh(165); g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.35); g.stroke();
  },
  solid(g, w, h) { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, sh(140)); gr.addColorStop(0.4, sh(225)); gr.addColorStop(1, sh(130)); g.fillStyle = gr; g.fillRect(0, 0, w, h); },
  burr(g, w, h, r) {   // 咸豐草的瘦果球：一把放射的黑刺
    g.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const a = r() * 6.283, L = w * (0.28 + r() * 0.18); g.strokeStyle = sh(150 + r() * 90); g.lineWidth = 2 + r() * 1.5; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * L, h / 2 + Math.sin(a) * L); g.stroke(); }
  },
  bidens(g, w, h, r) {   // 三出複葉：頂小葉大、兩片側小葉，鋸齒緣
    g.strokeStyle = sh(175); g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.56); g.stroke();
    for (const s of [-1, 1]) { g.save(); g.translate(w / 2, h * 0.66); g.rotate(s * 1.02); paintLeaf(g, r, h * 0.42, w * 0.26, { teeth: 11, depth: 0.2, veins: 5 }); g.restore(); }
    g.save(); g.translate(w / 2, h * 0.58); paintLeaf(g, r, h * 0.56, w * 0.36, { teeth: 14, depth: 0.2, veins: 7 }); g.restore();
  },
  ovate(g, w, h, r) {   // 藿香薊：卵形、鈍鋸齒、短柄
    g.strokeStyle = sh(175); g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.84); g.stroke();
    g.save(); g.translate(w / 2, h * 0.86); paintLeaf(g, r, h * 0.84, w * 0.9, { teeth: 13, depth: 0.1, round: true, tip: 0.55, veins: 6 }); g.restore();
  },
  deadleaf(g, w, h, r) {
    g.save(); g.translate(w / 2, h - 6); g.rotate((r() - 0.5) * 0.3); paintLeaf(g, r, h * 0.92, w * 0.62, { teeth: 7, depth: 0.25, tip: 0.8, veins: 6, holes: 9, shade: 170 }); g.restore();
  },
  daisy(g, w, h, r) {   // 咸豐草：5–6 片寬舌狀花、末端三齒，黃花心
    const n = 5 + (r() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      g.save(); g.translate(w / 2, h / 2); g.rotate(i / n * 6.283 + (r() - 0.5) * 0.18);
      const L = w * (0.4 + r() * 0.06), W = w * 0.2, p = new Path2D();
      p.moveTo(0, -w * 0.08); p.bezierCurveTo(-W, -L * 0.45, -W * 0.95, -L * 0.9, -W * 0.55, -L); p.lineTo(-W * 0.25, -L * 0.94); p.lineTo(0, -L * 1.02); p.lineTo(W * 0.25, -L * 0.94); p.lineTo(W * 0.55, -L);
      p.bezierCurveTo(W * 0.95, -L * 0.9, W, -L * 0.45, 0, -w * 0.08);
      g.fillStyle = sh(228 + r() * 20); g.fill(p); g.save(); g.clip(p);
      for (let k = -2; k <= 2; k++) { g.strokeStyle = sh(185, 0, 0.5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(k * W * 0.12, -w * 0.1); g.lineTo(k * W * 0.3, -L); g.stroke(); }
      g.restore(); g.strokeStyle = sh(170, 0, 0.6); g.lineWidth = 2; g.stroke(p); g.restore();
    }
    g.fillStyle = sh(215, 255); g.beginPath(); g.arc(w / 2, h / 2, w * 0.13, 0, 7); g.fill();
    for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * w * 0.12; g.fillStyle = sh(140 + r() * 110, 255, 0.8); g.beginPath(); g.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 1.6 + r() * 2, 0, 7); g.fill(); }
  },
  trifoliate(g, w, h, r) {   // 酢漿草：三片倒心形小葉
    for (let i = 0; i < 3; i++) {
      g.save(); g.translate(w / 2, h / 2); g.rotate(i * 2.094 + (r() - 0.5) * 0.14);
      const L = w * (0.42 + r() * 0.04), W = w * 0.36, p = new Path2D();
      p.moveTo(0, 0); p.bezierCurveTo(-W * 0.35, -L * 0.3, -W * 1.05, -L * 0.75, -W * 0.5, -L); p.quadraticCurveTo(-W * 0.12, -L * 1.06, 0, -L * 0.84);
      p.quadraticCurveTo(W * 0.12, -L * 1.06, W * 0.5, -L); p.bezierCurveTo(W * 1.05, -L * 0.75, W * 0.35, -L * 0.3, 0, 0);
      g.fillStyle = sh(188); g.fill(p); g.save(); g.clip(p);
      for (let k = 0; k < 40; k++) { g.fillStyle = sh(185 + (r() - 0.5) * 60, 0, 0.18); g.beginPath(); g.arc((r() - 0.5) * W * 1.6, -r() * L, 4 + r() * 16, 0, 7); g.fill(); }
      g.fillStyle = sh(140, 0, 0.25); g.fillRect(0, -L * 1.1, W, L * 1.1);
      g.strokeStyle = sh(120, 0, 0.6); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -L * 0.84); g.stroke();
      g.strokeStyle = sh(235, 0, 0.5); g.lineWidth = 1.6; g.beginPath(); g.moveTo(-2, 0); g.lineTo(-2, -L * 0.84); g.stroke();
      g.restore(); g.strokeStyle = sh(135, 0, 0.55); g.lineWidth = 3; g.stroke(p); g.restore();
    }
  },
  round(g, w, h, r) {   // 雷公根：腎圓形、鈍齒緣、掌狀脈從缺口放射
    const cx = w / 2, cy = h * 0.5, R = w * 0.43, p = new Path2D(), nx = cx, ny = cy + R * 0.34;
    p.moveTo(nx, ny);
    for (let i = 0; i <= 120; i++) { const a = Math.PI / 2 + 0.3 + i / 120 * (Math.PI * 2 - 0.6), rr = R * (0.955 + 0.045 * Math.abs(Math.sin(i / 120 * 15 * Math.PI))); p.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    p.closePath();
    g.fillStyle = sh(186); g.fill(p); g.save(); g.clip(p);
    for (let k = 0; k < 70; k++) { g.fillStyle = sh(185 + (r() - 0.5) * 60, 0, 0.16); g.beginPath(); g.arc(cx + (r() - 0.5) * R * 2, cy + (r() - 0.5) * R * 2, 5 + r() * 22, 0, 7); g.fill(); }
    const hg = g.createRadialGradient(cx - R * 0.25, cy - R * 0.3, 0, cx, cy, R); hg.addColorStop(0, sh(235, 0, 0.3)); hg.addColorStop(1, sh(150, 0, 0.25)); g.fillStyle = hg; g.fillRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.62, ex = cx + Math.cos(a) * R * 0.95, ey = cy + Math.sin(a) * R * 0.95;
      g.strokeStyle = sh(238, 0, 0.55); g.lineWidth = 2.6; g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo((nx + ex) / 2 + (r() - 0.5) * 14, (ny + ey) / 2, ex, ey); g.stroke();
      g.strokeStyle = sh(125, 0, 0.4); g.lineWidth = 1.5; g.beginPath(); g.moveTo(nx + 2, ny); g.quadraticCurveTo((nx + ex) / 2 + 3, (ny + ey) / 2 + 2, ex + 2, ey + 2); g.stroke();
    }
    for (let i = 0; i < 3; i++) { g.fillStyle = sh(95, 0, 0.6); g.beginPath(); g.ellipse(cx + (r() - 0.5) * R * 1.4, cy + (r() - 0.5) * R * 1.4, 4 + r() * 9, 3 + r() * 7, r() * 3, 0, 7); g.fill(); }
    g.restore(); g.strokeStyle = sh(130, 0, 0.6); g.lineWidth = 3.5; g.stroke(p);
  },
  puff(g, w, h, r) {   // 藿香薊的一個頭狀花：一團細絲
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) { const a = r() * 6.283, L = w * (0.2 + r() * 0.24), b = w * 0.06 * r(); g.strokeStyle = sh(190 + r() * 65, r() < 0.3 ? 255 : 0, 0.5 + r() * 0.4); g.lineWidth = 1.2 + r() * 1.6; g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * b, h / 2 + Math.sin(a) * b); g.lineTo(w / 2 + Math.cos(a) * L, h / 2 + Math.sin(a) * L); g.stroke(); }
    g.fillStyle = sh(170, 0, 0.5); g.beginPath(); g.arc(w / 2, h / 2, w * 0.1, 0, 7); g.fill();
  },
  petal5(g, w, h, r) {   // 酢漿草花：五瓣、深色脈紋、淺色花喉
    for (let i = 0; i < 5; i++) {
      g.save(); g.translate(w / 2, h / 2); g.rotate(i * 1.2566 + 0.2);
      const L = w * 0.44, W = w * 0.24, p = new Path2D(); p.moveTo(0, 0); p.bezierCurveTo(-W * 0.5, -L * 0.3, -W, -L * 0.85, -W * 0.3, -L); p.quadraticCurveTo(0, -L * 1.03, W * 0.3, -L); p.bezierCurveTo(W, -L * 0.85, W * 0.5, -L * 0.3, 0, 0);
      g.fillStyle = sh(225); g.fill(p); g.save(); g.clip(p);
      for (let k = -2; k <= 2; k++) { g.strokeStyle = sh(150, 0, 0.55); g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(k * W * 0.3, -L); g.stroke(); }
      g.restore(); g.strokeStyle = sh(165, 0, 0.5); g.lineWidth = 2; g.stroke(p); g.restore();
    }
    const cg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.14); cg.addColorStop(0, sh(230, 255, 1)); cg.addColorStop(1, sh(230, 255, 0)); g.fillStyle = cg; g.fillRect(0, 0, w, h);
  },
};

let _atlas = null;
export function makeAtlas() {
  if (_atlas) return _atlas;
  const S = ATLAS_SIZE, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), r = rng(20261205);
  for (const [name, [x, y, w, h]] of Object.entries(SPRITES)) {
    g.save(); g.beginPath(); g.rect(x + 2, y + 2, w - 4, h - 4); g.clip(); g.translate(x, y);
    const m = /^blade(\d)$/.exec(name);
    (m ? PAINT.blade : PAINT[name])(g, w, h, r, m ? +m[1] : 0);
    g.restore();
  }
  const t = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  _atlas = { texture: t, canvas: c, photo: false };
  bakeAtlas();
  return _atlas;
}
// 畫布 → 貼圖資料。透明處的 R 補成該格的底色明暗：縮小貼圖（mipmap）時邊緣才不會滲黑
function bakeAtlas() {
  const S = ATLAS_SIZE, d = _atlas.canvas.getContext('2d').getImageData(0, 0, S, S).data;
  for (const [x, y, w, h, base] of Object.values(SPRITES)) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const k = (j * S + i) * 4, a = d[k + 3];
      if (a === 0) { d[k] = base; d[k + 1] = 0; d[k + 2] = 255; }
      else if (a < 255) { d[k] = Math.round(d[k] * (a / 255) + base * (1 - a / 255)); }
    }
  }
  _atlas.texture.image.data.set(d); _atlas.texture.needsUpdate = true;
}
// 實拍葉片：載入 leaves.png（make_leaves.py 產的，格子位置同 SPRITES；整格透明＝那一格沿用手繪），蓋掉對應的格子。
// 要在 fillVegetation() 之前 await（替身貼圖集是照當時的貼圖集烘的）。回傳換掉的格子名稱。
export async function loadLeafPhotos(url) {
  const A = makeAtlas(), g = A.canvas.getContext('2d');
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('veg: 載不到 ' + url)); i.src = String(url); });
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = ATLAS_SIZE;
  const tg = tmp.getContext('2d', { willReadFrequently: true }); tg.drawImage(img, 0, 0, ATLAS_SIZE, ATLAS_SIZE);
  const done = [];
  for (const [name, [x, y, w, h]] of Object.entries(SPRITES)) {
    const d = tg.getImageData(x, y, w, h).data; let any = false; for (let k = 3; k < d.length; k += 64) if (d[k] > 8) { any = true; break; }
    if (!any) continue;
    g.clearRect(x, y, w, h); g.drawImage(tmp, x, y, w, h, x, y, w, h); done.push(name);
  }
  A.photo = true; bakeAtlas();
  return done;
}


// ---------- 顏色 ----------
const lin = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
export const hexLin = (hex) => { const n = parseInt(hex.slice(1), 16); return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)]; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- 幾何累加器 ----------
class Geo {
  constructor() { this.pos = []; this.uv = []; this.col = []; this.c2 = []; this.w = []; this.idx = []; this.n = 0; }
  // w＝[柔軟度倍率, 相位, 0, 透光]；彎曲量與 AO 在 finish() 依全株高度一起算
  vert(p, sprite, u, v, col, c2, flex, phase, trans) {
    const [x, y, w, h] = SPRITES[sprite];
    this.pos.push(p[0], p[1], p[2]); this.uv.push((x + 2 + u * (w - 4)) / ATLAS_SIZE, (y + 2 + (1 - v) * (h - 4)) / ATLAS_SIZE);
    this.col.push(col[0], col[1], col[2]); this.c2.push(c2[0], c2[1], c2[2]); this.w.push(flex, phase, 0, trans);
    return this.n++;
  }
  // 沿路徑的一條帶子：pts＝[[x,y,z]…]、side＝每點的橫向單位向量、half＝半寬、colAt(v)、fold＝中線沿法線凹下去的量
  strip(pts, side, half, sprite, colAt, { c2 = [0, 0, 0], flex = 1, phase = 0, trans = 1, fold = 0, v0 = 0, v1 = 1 } = {}) {
    const N = pts.length, cols = fold ? 3 : 2, base = this.n;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), v = lerp(v0, v1, t), p = pts[i], s = side[i], hw = typeof half === 'function' ? half(t) : half, c = colAt(t);
      const a = pts[Math.min(N - 1, i + 1)], b = pts[Math.max(0, i - 1)], tx = a[0] - b[0], ty = a[1] - b[1], tz = a[2] - b[2];
      // 法線＝切線 × 橫向
      let nx = ty * s[2] - tz * s[1], ny = tz * s[0] - tx * s[2], nz = tx * s[1] - ty * s[0]; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      this.vert([p[0] - s[0] * hw, p[1] - s[1] * hw, p[2] - s[2] * hw], sprite, 0, v, c, c2, flex, phase, trans);
      if (fold) this.vert([p[0] - nx * fold * hw, p[1] - ny * fold * hw, p[2] - nz * fold * hw], sprite, 0.5, v, c, c2, flex, phase, trans);
      this.vert([p[0] + s[0] * hw, p[1] + s[1] * hw, p[2] + s[2] * hw], sprite, 1, v, c, c2, flex, phase, trans);
    }
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < cols - 1; k++) { const a = base + i * cols + k, b = a + cols; this.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  // 一張葉片或花：中心 c、「葉尖方向」up、橫向 right（都帶長度＝半徑）；cup＝中央往法線反向凹的比例
  card(c, up, right, sprite, col, { c2 = [0, 0, 0], flex = 1, phase = 0, trans = 1, cup = 0, colTip = null, anchor = 0.5, fold = 0, simple = false } = {}) {
    const base = this.n, nx = up[1] * right[2] - up[2] * right[1], ny = up[2] * right[0] - up[0] * right[2], nz = up[0] * right[1] - up[1] * right[0];
    const L = Math.hypot(up[0], up[1], up[2]), nl0 = Math.hypot(nx, ny, nz) || 1, Wd = Math.hypot(right[0], right[1], right[2]);
    const Ng = simple ? 2 : 3;   // 小葉用 2 個三角形就好
    for (let j = 0; j < Ng; j++) for (let i = 0; i < Ng; i++) {
      const u = i / (Ng - 1), v = j / (Ng - 1), a = (u - 0.5) * 2, b = (v - anchor) * 2, k = cup * L * (1 - Math.max(Math.abs(a), Math.abs(v - 0.5) * 2)) / (Math.hypot(nx, ny, nz) || 1);
      const d = cup * L * 0.6 * (v - 0.5) * (v - 0.5) * 4;   // 葉尖、葉基微微下垂
      const f = fold * Wd * Math.abs(a) / nl0;   // 沿中肋對折成 V 形
      this.vert([c[0] + right[0] * a + up[0] * b - nx * (k - f), c[1] + right[1] * a + up[1] * b - ny * (k - f) - d, c[2] + right[2] * a + up[2] * b - nz * (k - f)], sprite, u, v, colTip ? mix3(col, colTip, v) : col, c2, flex, phase, trans);
    }
    for (let j = 0; j < Ng - 1; j++) for (let i = 0; i < Ng - 1; i++) { const a = base + j * Ng + i, b = a + Ng; this.idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  finish(sp, stiff) {
    const P = this.pos, n = this.n; let H = 0.01, R = 0.01, sumY = 0;
    const mc = [0, 0, 0];
    for (let i = 0; i < n; i++) { H = Math.max(H, P[i * 3 + 1]); R = Math.max(R, Math.hypot(P[i * 3], P[i * 3 + 2])); sumY += P[i * 3 + 1]; }
    for (let i = 0; i < n; i++) {
      const y = Math.max(0, P[i * 3 + 1]), r = Math.hypot(P[i * 3], P[i * 3 + 2]), t = y / H;
      this.w[i * 4] *= t * t * H * (1 - stiff * 0.8);                                   // 風吹時這個頂點位移多少（公尺／單位風）
      this.w[i * 4 + 2] = (0.3 + 0.7 * sstep(0, 0.6, t)) * (0.72 + 0.28 * sstep(0, R * 0.8, r + y * 0.6));   // 根部、叢心較暗
      const k = 0.5 + 0.5 * this.w[i * 4 + 2]; mc[0] += this.col[i * 3] * k; mc[1] += this.col[i * 3 + 1] * k; mc[2] += this.col[i * 3 + 2] * k;   // 平均色要含 AO，跟烘出來的一致
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aC2', new THREE.Float32BufferAttribute(this.c2, 3));
    g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 4)); g.setIndex(this.idx); g.computeVertexNormals();
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H / 2, 0), Math.hypot(H, R));
    return { geometry: g, H, R: R * 1.02, topY: clamp(sumY / n / H * 1.25, 0.25, 0.95), tris: this.idx.length / 3, mean: mul3(mc, 1 / Math.max(1, n)) };
  }
}

const jit = (r, c, amt) => { const k = 1 + (r() - 0.5) * 2 * amt, w = (r() - 0.5) * amt; return [c[0] * k * (1 + w), c[1] * k, c[2] * k * (1 - w)]; };
// 一條往外倒、受重力下垂的曲線；回傳點列與每點的橫向向量
function arc(base, az, len, theta0, droop, segs, twist, r) {
  const pts = [], side = [], dx = Math.cos(az), dz = Math.sin(az), sx = -dz, sz = dx;
  let p = base.slice(), ds = len / segs;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, th = Math.min(2.7, theta0 + droop * Math.pow(t, 1.7));
    pts.push(p.slice());
    const tw = twist * t, ct = Math.cos(tw), st = Math.sin(tw), ox = Math.cos(th) * dx, oz = Math.cos(th) * dz, oy = -Math.sin(th);   // o＝帶面內垂直於切線的方向
    side.push([sx * ct + ox * st, oy * st, sz * ct + oz * st]);
    p = [p[0] + Math.sin(th) * dx * ds, p[1] + Math.cos(th) * ds, p[2] + Math.sin(th) * dz * ds];
  }
  return { pts, side };
}

function ctx(sp, o) {
  const m = o.month - 1, wear = o.wear ?? 0.5, lush = o.lushness ?? 0.7, dryness = o.dryness ?? 1, g = o.grade || {};
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let L = hexLin(sp.col.lush), D = hexLin(sp.col.dry);
  // 主題調色（不動物候資料）：盛期葉色往 grade.green 靠，保留一半物種間的明暗差；sat＝飽和度倍率；dry＝枯色往這個色靠
  if (g.green) { const G = hexLin(g.green), k = clamp(lum(L) / (lum(G) || 1), 0.5, 1.7); L = mix3(L, mul3(G, lerp(1, k, g.keep ?? 0.5)), g.amount ?? 0.7); }
  if (g.dry) D = mix3(D, hexLin(g.dry), g.amount ?? 0.7);
  if (g.sat != null) { const l = lum(L); L = L.map((c) => Math.max(0, l + (c - l) * g.sat)); }
  // 穗色：結實量在高峰附近＝剛抽的嫩穗（白茅銀白、五節芒帶粉紫的銀色），過了高峰才是稻草色
  const seed = sp.seed[m], young = sstep(0.45, 0.85, seed);
  let head = sp.col.head ? hexLin(sp.col.head) : D; if (sp.col.headYoung) head = mix3(head, hexLin(sp.col.headYoung), young);
  const detail = clamp(o.detail ?? 1, 0.15, 1);
  return { m, wear, lush, dryness, L, D, fol: sp.foliage[m] * (0.65 + 0.35 * lush), folRaw: sp.foliage[m], dry: clamp((sp.dry[m] + wear * 0.22 - 0.08) * dryness),
    hK: lerp(1, sp.height[m], Math.min(1, dryness)), bloom: Math.min(1.8, sp.bloom[m] * (o.flowers ?? 1)), seed: Math.min(1.8, seed * (o.plumes ?? 1)), young,
    detail, wK: (o.bladeWidth ?? 1) / Math.sqrt(detail), fs: o.flowerSize ?? 1,
    stem: sp.col.stem ? hexLin(sp.col.stem) : mix3(L, D, 0.5), head };
}

// ---------- tuft：叢生禾草 ----------
function buildTuft(sp, o, r) {
  const G = new Geo(), C = ctx(sp, o), lf = sp.leaf, H0 = sp.h[1] * C.hK, baseR = sp.spread * (lf.patch || 0.2);
  // 休眠期（foliage 低）不是整叢變小變少：少掉的綠葉換成「枯黃仍站著」的舊葉，株高也照去年的算（台灣冬天的田埂是黃草，不是禿地）。
  // foliage 只決定綠葉占幾成；舊葉的長度不跟 height[] 縮。
  // 0.2.0：枯葉總共占幾成直接照物候的 dry[]（× dryness）—— 0.1.0 用 (1−foliage)×0.85 再疊 dry，12 月六七成是稻草，比資料還枯。
  //         其中「站著的舊葉」（全長）的比例跟著 1−foliage 走，其餘是當季葉子枯掉的；葉片總數不隨 foliage 縮（維持「不是變小變少」）。
  const pDead = C.dry * clamp(0.2 + 1.2 * (1 - C.folRaw)), pDry = pDead < 1 ? (C.dry - pDead) / (1 - pDead) : 0;
  const n = Math.max(3, Math.round(lerp(lf.n[0], lf.n[1], r()) * (0.65 + 0.35 * C.lush) * Math.max(C.folRaw, 0.78) * C.detail)), k = H0 / (sp.h[1] || 1), kOld = Math.max(C.hK, 0.85), coarse = C.detail < 0.6;
  for (let i = 0; i < n; i++) {
    const old = r() < pDead, az = r() * 6.283, c = Math.sqrt(r()), rad = baseR * c, isDry = old || r() < pDry;
    const len = lf.len * (old ? kOld : k) * (0.5 + 0.65 * r()) * (isDry ? 0.85 : 1);
    const th0 = lf.lean * (0.15 + 0.85 * c) * (0.6 + 0.8 * r()), droop = lf.droop * (0.35 + r()) * (isDry ? 1.5 : 1);
    const { pts, side } = arc([Math.cos(az) * rad, -0.004, Math.sin(az) * rad], az + (r() - 0.5) * (lf.patch ? 6 : 0.7), len, lf.patch ? th0 * (0.3 + r()) : th0, droop, coarse ? (len > 0.4 ? 4 : len > 0.12 ? 3 : 2) : len > 0.4 ? 6 : len > 0.12 ? 4 : 2, (r() - 0.5) * 1.6, r);
    if (r() < 0.12 + C.wear * 0.2) { const k0 = 2 + (r() * (pts.length - 3) | 0), kx = (r() - 0.5) * 0.5 * len, kz = (r() - 0.5) * 0.5 * len; for (let j = k0; j < pts.length; j++) { const f = (j - k0 + 1) / (pts.length - k0); pts[j][0] += kx * f; pts[j][2] += kz * f; pts[j][1] = Math.max(0.004, pts[j][1] - len * 0.45 * f); } }   // 折斷的葉
    const young = 1 + 0.22 * (1 - c), GREY = [0.2, 0.17, 0.12];
    const dryC = jit(r, mix3(C.D, GREY, r() * 0.65), 0.16), base = isDry ? mix3(C.L, dryC, 0.75 + r() * 0.25) : jit(r, mul3(mix3(C.L, C.D, r() * 0.22), young), 0.14);
    const tipDry = isDry ? 1 : clamp(C.dry * 1.8 + r() * 0.5 - 0.15), tipFrom = r() < C.dry ? r() * 0.5 : 0.45 + r() * 0.4;
    G.strip(pts, side, lf.wid * C.wK * (0.7 + 0.6 * r()) * (len > lf.len * k * 0.8 ? 1.1 : 0.9), 'blade' + (isDry ? 2 : r() < 0.6 ? 0 : 1),
      (t) => mix3(base, dryC, sstep(tipFrom, Math.min(1, tipFrom + 0.45), t) * tipDry), { phase: r(), trans: isDry ? 0.5 : 1, fold: lf.wid > 0.004 && !coarse ? 0.35 : 0 });
  }
  // 叢基一圈倒伏的枯舊葉（第 0 輪 critic：「草叢根部直接插在乾淨的土上」）
  if (!lf.patch) for (let i = 0, nt = Math.round(n * (0.25 + 0.5 * C.wear) * clamp(0.3 + 1.5 * C.dry)); i < nt; i++) {
    const az = r() * 6.283, len = lf.len * k * (0.3 + 0.5 * r()) * (lf.len > 0.5 ? 0.4 : 1), a = arc([Math.cos(az) * baseR * 0.6, 0.004, Math.sin(az) * baseR * 0.6], az, len, 1.15 + r() * 0.35, 0.5 * r(), 3, (r() - 0.5) * 2.5, r);
    for (const p of a.pts) p[1] = Math.max(0.003 + r() * 0.01, p[1]);
    const col = jit(r, mix3(C.D, [0.2, 0.17, 0.12], r() * 0.8), 0.2);
    G.strip(a.pts, a.side, lf.wid * C.wK * (0.6 + 0.6 * r()), 'blade2', () => col, { phase: r(), trans: 0.3, flex: 0.2 });
  }
  // 稈與穗
  const hd = sp.head, nh = hd ? Math.floor(lerp(hd.n[0], hd.n[1], r()) * C.seed + r() * 0.6) : 0;
  for (let i = 0; i < nh; i++) {
    const az = r() * 6.283, cl = H0 * (hd.kind === 'finger' ? 1.15 + r() * 0.5 : hd.kind === 'spike' ? 1.15 + r() * 0.6 : 0.85 + r() * 0.4), lean = hd.kind === 'finger' ? 0.25 + r() * 0.5 : hd.kind === 'spike' ? 0.3 + r() * 0.65 : 0.1 + r() * 0.35;   // spike：細稈斜斜伸出葉叢外
    const { pts, side } = arc([Math.cos(az) * baseR * 0.4, 0, Math.sin(az) * baseR * 0.4], az, cl, lean, 0.25 * r(), 4, 0, r);
    const sc = jit(r, mix3(C.stem, C.D, 0.3 + r() * 0.5), 0.1), hc = jit(r, C.head, 0.1);
    G.strip(pts, side, Math.max(0.0012, lf.wid * 0.22) * Math.sqrt(C.wK), 'solid', () => sc, { phase: r(), trans: 0.2 });
    const tip = pts[pts.length - 1], ph = r();
    if (hd.kind === 'finger') {
      const nf = 2 + (r() * 4 | 0);
      for (let f = 0; f < nf; f++) { const a = arc(tip, az + (f / nf) * 6.283 + r(), hd.len * (0.7 + 0.5 * r()), 0.5 + r() * 0.7, 0.4, 2, 0, r); G.strip(a.pts, a.side, 0.0032 * Math.sqrt(C.wK), 'spikelet', () => hc, { phase: ph, trans: 0.4 }); }
    } else {
      const L = hd.len * (0.75 + 0.5 * r()) * k, wdt = L * (hd.kind === 'panicle' ? 0.3 : 0.13);
      for (const rot of [0, 1.571]) { const a = arc(tip, az + rot * 0.02, L, lean + 0.15, hd.kind === 'panicle' ? 0.9 : 0.75, 3, rot, r); G.strip(a.pts, a.side, wdt, hd.sprite, () => hc, { phase: ph + 2, trans: lerp(0.35, 0.95, C.young), flex: 1.3 }); }   // 嫩穗透光：逆光時是亮的，不是稻草
    }
  }
  return G.finish(sp, sp.stiff);
}

// ---------- herb：直立闊葉草本（對生葉、上部分枝、枝頂開花） ----------
function buildHerb(sp, o, r) {
  const G = new Geo(), C = ctx(sp, o), lf = sp.leaf, H0 = sp.h[1] * C.hK * (0.8 + 0.2 * r());
  const tips = [];
  const leafAt = (p, az, size, t, age) => {
    size *= Math.sqrt(C.wK); if (r() < 0.12) return;   // 有些節的葉子已經掉了
    // age 0＝新葉、1＝最老的下位葉：老葉下垂、偏黃、可能已掉
    const isDry = r() < C.dry * (0.15 + 1.0 * age * age);
    if (isDry) size *= 0.5 + 0.3 * r();   // 枯葉皺縮、垂掛
    const pitch = 0.45 - age * 1.0 + (r() - 0.5) * 0.7 - (isDry ? 0.9 : 0), dx = Math.cos(az), dz = Math.sin(az);
    const up = [dx * Math.cos(pitch), Math.sin(pitch), dz * Math.cos(pitch)], roll = (r() - 0.5) * (isDry ? 2.4 : 1.1);
    const rt = [-dz * Math.cos(roll), Math.sin(roll), dx * Math.cos(roll)], L = size * 0.5, W = size * 0.5 * (lf.wid / lf.len);
    const yel = r() < 0.05 + C.dry * 0.4 ? 0.35 + r() * 0.4 : 0;   // 有些葉子發黃（不是枯）
    const col = isDry ? jit(r, mix3(C.L, mix3(C.D, [0.16, 0.11, 0.06], 0.3 + r() * 0.6), 0.6 + 0.4 * r()), 0.16) : jit(r, mul3(mix3(mix3(C.L, C.D, age * 0.3), [0.3, 0.27, 0.05], yel), 1.0 - age * 0.4), 0.2);
    G.card([p[0] + up[0] * L, p[1] + up[1] * L, p[2] + up[2] * L], mul3(up, L), mul3(rt, W), lf.sprite, col, { phase: r(), trans: isDry ? 0.5 : 1, cup: isDry ? 0.7 + r() * 0.5 : 0.25 + r() * 0.45, fold: (r() - 0.25) * 0.7, flex: 1.15, simple: C.detail < 0.6, colTip: isDry ? mix3(col, [0.16, 0.11, 0.06], 0.5) : mul3(col, 1.25) });
  };
  const stemSeg = (a, b, wA, wB, col, ph) => {
    for (const rot of [0, 1.571]) { const s = [Math.cos(rot), 0, Math.sin(rot)]; G.strip([a, b], [s, s], (t) => lerp(wA, wB, t), 'solid', () => col, { phase: ph, trans: 0.15 }); }
  };
  const shoot = (p0, az, tilt, len, nodes, w0, depth) => {
    let p = p0.slice(), phi = r() * 6.283, d = [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)];
    const sc = jit(r, mix3(C.stem, C.D, depth ? 0.1 : 0.25), 0.1), ph = r();
    for (let i = 0; i < nodes; i++) {
      const t = (i + 1) / nodes, seg = len / nodes * (0.75 + 0.5 * r());
      d = [d[0] + (r() - 0.5) * 0.3, d[1] + 0.08, d[2] + (r() - 0.5) * 0.3]; const dl = Math.hypot(d[0], d[1], d[2]); d = [d[0] / dl, d[1] / dl, d[2] / dl];
      const q = [p[0] + d[0] * seg, p[1] + d[1] * seg, p[2] + d[2] * seg];
      stemSeg(p, q, w0 * (1 - 0.6 * (i / nodes)), w0 * (1 - 0.6 * t), sc, ph); p = q; phi += 1.571 + (r() - 0.5) * 0.5;
      const age = depth ? 0.15 * (1 - t) : 1 - t; let size = lf.len * (depth ? 0.7 : 1) * (0.55 + 0.75 * Math.sin(Math.PI * clamp(t * 0.85 + 0.1))) * (0.8 + 0.4 * r());
      for (const s of [0, Math.PI]) if (r() < C.fol * (1.05 - age * 0.55)) leafAt(p, phi + s + (r() - 0.5) * 0.3, size, t, age);
      if (!depth && t > 0.2 && t < 0.98) for (const sd of [0, Math.PI]) if (r() < 0.6 * C.fol * Math.min(1, C.detail + 0.25)) shoot(p, phi + sd + (r() - 0.5) * 0.5, 0.55 + r() * 0.6, (H0 - p[1]) * (0.5 + 0.6 * r()) + 0.05, 2 + (r() * 3 | 0), w0 * 0.55, 1);
    }
    tips.push({ p, d, az });
  };
  shoot([0, -0.005, 0], r() * 6.283, 0.08 + r() * 0.4, H0 * 0.92, Math.max(4, Math.round(lf.n[0] + r() * (lf.n[1] - lf.n[0]))), 0.0011 + H0 * 0.0016, 0);
  // 花與果：分給各枝頂，每朵一根細花梗
  const fl = sp.flower, hd = sp.head;
  const nF = fl ? Math.round(lerp(fl.n[0], fl.n[1], r()) * C.bloom) : 0, nH = hd ? Math.round(lerp(hd.n[0], hd.n[1], r()) * C.seed * 0.5) : 0;   // 瘦果是黑褐色的，太多會像一堆碎屑
  for (let i = 0; i < nF + nH; i++) {
    const tp = tips[(tips.length - 1 - (i % tips.length))], isHead = i >= nF, az = r() * 6.283, tl = 0.15 + r() * 0.5, L = 0.025 + r() * 0.06;
    const d = [tp.d[0] + Math.sin(tl) * Math.cos(az), tp.d[1] + 0.6, tp.d[2] + Math.sin(tl) * Math.sin(az)], dl = Math.hypot(d[0], d[1], d[2]);
    const q = [tp.p[0] + d[0] / dl * L, tp.p[1] + d[1] / dl * L, tp.p[2] + d[2] / dl * L], ph = r();
    stemSeg(tp.p, q, 0.0013, 0.001, C.stem, ph);
    const n = [d[0] / dl * 0.6, d[1] / dl + 0.5, d[2] / dl * 0.6], nl = Math.hypot(n[0], n[1], n[2]); n[0] /= nl; n[1] /= nl; n[2] /= nl;   // 花面朝上偏外
    let a = [n[1], -n[0], 0]; const al = Math.hypot(a[0], a[1], a[2]) || 1; a = [a[0] / al, a[1] / al, 0];
    const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
    if (isHead) { const s = hd.len * (0.8 + 0.4 * r()) * Math.sqrt(C.fs); for (const [u, v] of [[a, b], [a, n]]) G.card(q, mul3(u, s), mul3(v, s), hd.sprite, jit(r, C.head, 0.15), { phase: ph, trans: 0.2, simple: true }); continue; }
    const c1 = jit(r, hexLin(fl.col[0]), 0.07), c2 = hexLin(fl.col[1]), cl = fl.cluster || 1;
    for (let k = 0; k < cl; k++) {
      const s = fl.size * C.fs * (0.8 + 0.4 * r()), off = cl > 1 ? [(r() - 0.5) * fl.size * 2.2, (r() - 0.3) * fl.size * 0.8, (r() - 0.5) * fl.size * 2.2] : [0, 0, 0];
      const c = [q[0] + off[0], q[1] + off[1], q[2] + off[2]];
      G.card(c, mul3(a, s), mul3(b, s), fl.sprite, c1, { c2, phase: ph, trans: 0.7, cup: cl > 1 ? 0 : -0.25, simple: cl > 1 });
      if (cl > 1) G.card(c, mul3(a, s), mul3(n, s * 0.8), fl.sprite, c1, { c2, phase: ph, trans: 0.7, simple: true });   // 絨球從側面也看得到
    }
  }
  return G.finish(sp, sp.stiff);
}

// ---------- mat：貼地成片（每片葉一根葉柄） ----------
function buildMat(sp, o, r) {
  const G = new Geo(), C = ctx(sp, o), lf = sp.leaf, H0 = sp.h[1] * C.hK, R = sp.spread;
  const n = Math.max(6, Math.round(lerp(lf.n[0], lf.n[1], r()) * C.fol * C.detail));
  const hubs = []; for (let i = 0; i < 5 + (r() * 4 | 0); i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.75; hubs.push([Math.cos(a) * d, Math.sin(a) * d]); }
  for (let i = 0; i < n; i++) {
    const hub = hubs[r() * hubs.length | 0], a = r() * 6.283, d = Math.pow(r(), 0.7) * R * 0.42, x = hub[0] + Math.cos(a) * d, z = hub[1] + Math.sin(a) * d;
    const edge = clamp(Math.hypot(x, z) / R), hp = H0 * (0.35 + 0.65 * r()) * (1 - 0.45 * edge), isDry = r() < C.dry * 0.8;
    const lx = x + Math.cos(a) * hp * 0.5, lz = z + Math.sin(a) * hp * 0.5, top = [lx, hp, lz], ph = r();
    const s0 = [Math.cos(a + 1.571), 0, Math.sin(a + 1.571)];
    G.strip([[x, -0.003, z], top], [s0, s0], 0.0009 + lf.len * 0.012, 'solid', () => C.stem, { phase: ph, trans: 0.2 });
    const size = lf.len * C.wK * (0.55 + 0.6 * r()) * (isDry ? 0.85 : 1), tilt = r() * 0.6, ta = r() * 6.283, yaw = r() * 6.283;
    // 葉面法線＝朝上往 ta 方向倒 tilt
    const nrm = [Math.sin(tilt) * Math.cos(ta), Math.cos(tilt), Math.sin(tilt) * Math.sin(ta)];
    let u = [Math.cos(yaw), 0, Math.sin(yaw)]; const dn = u[0] * nrm[0] + u[2] * nrm[2]; u = [u[0] - nrm[0] * dn, -nrm[1] * dn, u[2] - nrm[2] * dn]; const ul = Math.hypot(u[0], u[1], u[2]); u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v = [nrm[1] * u[2] - nrm[2] * u[1], nrm[2] * u[0] - nrm[0] * u[2], nrm[0] * u[1] - nrm[1] * u[0]];
    const col = isDry ? jit(r, mix3(C.L, C.D, 0.7 + 0.3 * r()), 0.14) : jit(r, mul3(mix3(C.L, C.D, r() * 0.15), 0.9 + 0.3 * (hp / H0)), 0.12);
    // 圓葉的葉柄接在缺口（貼圖下方 1/3），三出葉接在正中央
    G.card(top, mul3(u, size * 0.5), mul3(v, size * 0.5), lf.sprite, col, { phase: ph, trans: isDry ? 0.5 : 1, cup: (lf.sprite === 'round' ? -0.12 : 0.16) * (0.5 + r()), anchor: lf.sprite === 'round' ? (makeAtlas().photo ? 0.08 : 0.34) : 0.5, flex: 1.2, simple: i % 3 > 0 });
  }
  const fl = sp.flower, nF = fl ? Math.round(lerp(fl.n[0], fl.n[1], r()) * C.bloom) : 0;
  for (let i = 0; i < nF; i++) {
    const hub = hubs[r() * hubs.length | 0], a = r() * 6.283, x = hub[0] + (r() - 0.5) * R * 0.3, z = hub[1] + (r() - 0.5) * R * 0.3, hp = H0 * (1.1 + 0.6 * r()), ph = r();
    const top = [x + Math.cos(a) * hp * 0.25, hp, z + Math.sin(a) * hp * 0.25], s0 = [Math.cos(a + 1.571), 0, Math.sin(a + 1.571)];
    G.strip([[x, 0, z], top], [s0, s0], 0.0009, 'solid', () => C.stem, { phase: ph, trans: 0.2 });
    const s = fl.size * C.fs * (0.8 + 0.4 * r()), yaw = r() * 6.283, tl = 0.5 * r();
    G.card(top, [Math.cos(yaw) * s, Math.sin(tl) * s, Math.sin(yaw) * s], [-Math.sin(yaw) * s, 0, Math.cos(yaw) * s], fl.sprite, jit(r, hexLin(fl.col[0]), 0.08), { c2: hexLin(fl.col[1]), phase: ph, trans: 0.8, cup: -0.3 });
  }
  return G.finish(sp, sp.stiff);
}

// ---------- litter：枯稈、倒伏草、落葉 ----------
function buildLitter(sp, o, r) {
  const G = new Geo(), C = ctx(sp, o), lf = sp.leaf, R = sp.spread;
  const n = Math.max(2, Math.round(lerp(lf.n[0], lf.n[1], r()) * (0.5 + C.wear) * C.detail));
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.8, az = r() * 6.283, len = lf.len * (0.35 + 0.8 * r()), y = 0.004 + r() * 0.02, lift = r() < 0.25 ? 0.35 + r() * 0.5 : 0.04 + r() * 0.1;
    const A = arc([Math.cos(a) * d, y, Math.sin(a) * d], az, len, 1.571 - lift, lift * 1.4, 3, (r() - 0.5) * 2.4, r);
    for (const p of A.pts) p[1] = Math.max(0.003, p[1]);
    const col = jit(r, mix3(C.L, C.D, r()), 0.2);
    G.strip(A.pts, A.side, lf.wid * C.wK * (0.6 + 0.8 * r()), 'blade2', () => col, { phase: r(), trans: 0.3, fold: 0.2, flex: 0.2 });
  }
  const nd = Math.round((1 + r() * 4) * (0.4 + C.wear));
  for (let i = 0; i < nd; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.8, yaw = r() * 6.283, s = 0.018 + r() * 0.028, tl = (r() - 0.5) * 0.7;
    G.card([Math.cos(a) * d, 0.006 + r() * 0.012, Math.sin(a) * d], [Math.cos(yaw) * s, Math.sin(tl) * s, Math.sin(yaw) * s], [-Math.sin(yaw) * s * 0.7, 0, Math.cos(yaw) * s * 0.7], 'deadleaf',
      jit(r, mix3(C.D, [0.2, 0.12, 0.06], r() * 0.6), 0.2), { phase: r(), trans: 0.3, cup: 0.5 * (r() - 0.3), flex: 0.2 });
  }
  return G.finish(sp, 1);
}

const BUILDERS = { tuft: buildTuft, herb: buildHerb, mat: buildMat, litter: buildLitter };
export const VARIANTS = 3;
// 回傳 { geometry, H（高）, R（半徑）, topY（俯視卡放在幾成高）, tris, mean（平均底色，線性） }
export function buildVariant(sp, variant, opts) {
  const b = BUILDERS[sp.arch];
  if (!b) throw new Error('veg: 還沒有這個原型 ' + sp.arch);
  let h = 2166136261; for (const ch of sp.sci + '#' + variant + '#' + (opts.seed | 0)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return b(sp, opts, rng(h));
}
