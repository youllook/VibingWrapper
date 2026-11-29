// 步驟 3 驗收（只在開發時用）：灰模分層遮罩 vs Codex 拆的四層標準答案。
// 開 index.html?freeze=1&ids=1，主控台：
//   await (await import('./check.js')).score()          逐層 IoU＋像素一致率
//   await (await import('./check.js')).compare()        上＝我們／中＝目標／下＝差異
//   await (await import('./check.js')).optimize({cAz:[62,6], ...}, 'near')   座標下降（metric：near／far／all）
const W = 480, H = 270, DIR = '../../docs/space-elevator/_codex/layers/';
const NAMES = ['near', 'cloud', 'earth', 'sky'];
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const pixels = (img) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(img, 0, 0, W, H); return g.getImageData(0, 0, W, H).data; };

let GT = null;
async function truth() {
  if (GT) return GT;
  GT = new Uint8Array(W * H).fill(3);
  for (const [i, n] of [[2, 'L3_earth'], [1, 'L2_cloud'], [0, 'L1_near']]) {
    const d = pixels(await load(DIR + n + '.png'));
    for (let k = 0; k < W * H; k++) if (d[k * 4 + 3] > 127) GT[k] = i;
  }
  return GT;
}
async function ours(theme) {
  const d = pixels(await load(theme.mask(W, H))), m = new Uint8Array(W * H);
  for (let k = 0; k < W * H; k++) {
    const r = d[k * 4] > 127, g = d[k * 4 + 1] > 127, b = d[k * 4 + 2] > 127;
    m[k] = r && !g && !b ? 0 : g && !r && !b ? 1 : b && !r && !g ? 2 : 3;
  }
  return m;
}

export async function score(theme = window.theme) {
  await theme.ready;
  const gt = await truth(), mine = await ours(theme), out = {};
  let agree = 0, sum = 0;
  for (let k = 0; k < W * H; k++) agree += mine[k] === gt[k];
  NAMES.forEach((n, i) => {
    let inter = 0, uni = 0, a = 0, b = 0;
    for (let k = 0; k < W * H; k++) { const x = mine[k] === i, y = gt[k] === i; inter += x && y; uni += x || y; a += x; b += y; }
    out[n] = { iou: +(inter / uni).toFixed(3), ours: +(a / W / H).toFixed(3), target: +(b / W / H).toFixed(3) }; sum += inter / uni;
  });
  out.meanIoU = +(sum / 4).toFixed(3); out.agree = +(agree / W / H).toFixed(3);
  // far 指標：把雲＋地球當「地表」、天空另一類，只看近景以外的像素（地平線位置）
  let fa = 0, fn = 0;
  for (let k = 0; k < W * H; k++) if (gt[k] !== 0 && mine[k] !== 0) { fn++; fa += (gt[k] === 3) === (mine[k] === 3); }
  out.horizon = +(fa / fn).toFixed(3);
  return out;
}

const metric = (s, kind) => (kind === 'near' ? s.near.iou : kind === 'far' ? s.horizon * 0.7 + s.cloud.iou * 0.3 : s.agree);

export async function optimize(P, kind = 'all', rounds = 4, theme = window.theme) {
  const cur = Object.fromEntries(Object.entries(P).map(([k, [v]]) => [k, v]));
  const step = Object.fromEntries(Object.entries(P).map(([k, [, s]]) => [k, s]));
  const ev = async (v) => { theme.set(v); return metric(await score(theme), kind); };
  let best = await ev(cur); const log = [];
  for (let r = 0; r < rounds; r++) {
    for (const k of Object.keys(P)) {
      let improved = false;
      for (const dir of [1, -1]) {
        const v = { ...cur, [k]: cur[k] + dir * step[k] }, s = await ev(v);
        if (s > best) { best = s; Object.assign(cur, v); improved = true; log.push([k, +v[k].toFixed(3), +s.toFixed(4)]); break; }
      }
      if (!improved) step[k] /= 2;
    }
  }
  theme.set(cur);
  return { best: +best.toFixed(4), cur, log };
}

export async function compare(theme = window.theme) {
  const pal = [[230, 60, 60], [235, 235, 235], [70, 110, 230], [25, 25, 30]];
  const gt = await truth(), mine = await ours(theme);
  const c = document.createElement('canvas'); c.width = W; c.height = H * 3;
  const g = c.getContext('2d'), im = g.createImageData(W, H * 3);
  for (let k = 0; k < W * H; k++) {
    const put = (row, col) => { const o = (row * W * H + k) * 4; im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2]; im.data[o + 3] = 255; };
    put(0, pal[mine[k]]); put(1, pal[gt[k]]); put(2, mine[k] === gt[k] ? pal[gt[k]].map((v) => v / 4) : pal[mine[k]]);
  }
  g.putImageData(im, 0, 0);
  c.id = 'cmp'; Object.assign(c.style, { position: 'fixed', left: '0', top: '0', height: '100vh', zIndex: 9 });
  document.getElementById('cmp')?.remove(); document.body.appendChild(c);
  return c.toDataURL('image/png');
}
