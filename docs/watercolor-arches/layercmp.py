"""分層比對：用 a2 拆景的分層（band.npy）當遮罩，逐層比較渲染截圖跟 a2。

usage: python -I layercmp.py <a2.png> <a2_layers 資料夾> <render.png> <輸出資料夾>
輸出：layers.md（每層數字＋相似分）、layers.jpg（每層 a2｜渲染 並排，只露出該層）
相似分 0–100：色（平均 Lab 色差）、明暗（亮度分布）、細節（高頻能量比）、結構（模糊後亮度相關）各 25。
"""
import sys, os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

NAMES = ['L0 天空＋遠林', 'L1 中景（遠拱門）', 'L2 中近景（樹、中段路、柵欄）', 'L3 近景（近路、石、左柵欄）', 'L4 最近（近拱門、前景草）']


def lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def hf(gray):   # 高頻能量：原圖減 3px 模糊
    g = Image.fromarray(gray.astype(np.uint8))
    return np.abs(gray - np.asarray(g.filter(ImageFilter.GaussianBlur(3)), float))


def main(a2p, layd, renp, outd):
    os.makedirs(outd, exist_ok=True)
    A = np.asarray(Image.open(a2p).convert('RGB'), float)
    H, W = A.shape[:2]
    R = np.asarray(Image.open(renp).convert('RGB').resize((W, H), Image.LANCZOS), float)
    band = np.load(os.path.join(layd, 'band.npy'))
    if band.shape != (H, W):
        band = np.asarray(Image.fromarray(band.astype(np.uint8)).resize((W, H), Image.NEAREST))
    LA, LR = lab(A), lab(R)
    gA, gR = LA[..., 0], LR[..., 0]
    hA, hR = hf(gA * 2.55), hf(gR * 2.55)
    bA = np.asarray(Image.fromarray((gA * 2.55).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), float)
    bR = np.asarray(Image.fromarray((gR * 2.55).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), float)
    rows, tiles = [], []
    n = int(band.max()) + 1
    for k in range(n):
        m = band == k
        if m.sum() < 500: continue
        dE = float(np.linalg.norm(LA[m].mean(0) - LR[m].mean(0)))
        chA, chR = np.hypot(LA[m][:, 1], LA[m][:, 2]).mean(), np.hypot(LR[m][:, 1], LR[m][:, 2]).mean()
        Lm = (gA[m].mean(), gR[m].mean()); Ls = (gA[m].std(), gR[m].std())
        det = (hA[m].mean(), hR[m].mean())
        x, y = bA[m] - bA[m].mean(), bR[m] - bR[m].mean()
        corr = float((x * y).sum() / (np.sqrt((x * x).sum() * (y * y).sum()) + 1e-6))
        s_col = max(0, 25 * (1 - dE / 40))
        s_val = max(0, 25 * (1 - (abs(Lm[0] - Lm[1]) / 30 + abs(Ls[0] - Ls[1]) / 20) / 2))
        s_det = 25 * min(det) / max(max(det), 1e-6)
        s_str = max(0, 25 * corr)
        score = s_col + s_val + s_det + s_str
        rows.append((k, NAMES[k] if k < len(NAMES) else f'L{k}', m.mean(), score, dE, chA, chR, Lm, Ls, det, corr, (s_col, s_val, s_det, s_str)))
        # 只露出這層的並排圖
        def masked(img):
            o = img.copy(); o[~m] = o[~m] * 0.15 + 30; return Image.fromarray(o.astype(np.uint8)).resize((480, 270))
        tiles.append((NAMES[k] if k < len(NAMES) else f'L{k}', masked(A), masked(R), score))
    # 報告
    with open(os.path.join(outd, 'layers.md'), 'w', encoding='utf-8') as f:
        f.write('| 層 | 佔畫面 | 相似分 | 色 | 明暗 | 細節 | 結構 | 色差ΔE | 彩度 a2→渲染 | 亮度均值 a2→渲染 | 亮度起伏 a2→渲染 | 細節 a2→渲染 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n')
        for k, nm, cov, sc, dE, chA, chR, Lm, Ls, det, corr, parts in rows:
            f.write(f'| {nm} | {cov:.0%} | **{sc:.0f}** | {parts[0]:.0f} | {parts[1]:.0f} | {parts[2]:.0f} | {parts[3]:.0f} | {dE:.1f} | {chA:.0f}→{chR:.0f} | {Lm[0]:.0f}→{Lm[1]:.0f} | {Ls[0]:.0f}→{Ls[1]:.0f} | {det[0]:.1f}→{det[1]:.1f} |\n')
        tot = sum(r[2] * r[3] for r in rows) / sum(r[2] for r in rows)
        f.write(f'\n加權總分（依佔畫面比例）：**{tot:.0f}**\n')
    try: fnt = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 20)
    except Exception: fnt = None
    sheet = Image.new('RGB', (980, len(tiles) * 300), (18, 18, 18)); d = ImageDraw.Draw(sheet)
    for i, (nm, a, r, sc) in enumerate(tiles):
        y = i * 300; sheet.paste(a, (10, y + 26)); sheet.paste(r, (500, y + 26))
        d.text((10, y + 2), f'{nm}　a2', fill=(230, 230, 230), font=fnt); d.text((500, y + 2), f'渲染　相似分 {sc:.0f}', fill=(230, 230, 230), font=fnt)
    sheet.save(os.path.join(outd, 'layers.jpg'), quality=85)
    print(open(os.path.join(outd, 'layers.md'), encoding='utf-8').read())


if __name__ == '__main__':
    main(*sys.argv[1:5])
