"""九塊 Codex 重畫稿拼回 4K 底圖：每塊先對齊原圖（仿射），細節取重畫稿、整體明暗顏色取原圖（低頻換成原圖的），重疊處羽化。"""
import cv2, numpy as np, json
K = 2; T = json.load(open('tiles.json')); src = cv2.imread('../plate.png'); H, W = src.shape[:2]
TW, TH = 768, 432; up = cv2.resize(src, (W * K, H * K), interpolation=cv2.INTER_CUBIC).astype(np.float32)
g = lambda x: cv2.GaussianBlur(cv2.cvtColor(x, cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)
acc = np.zeros_like(up, np.float64); ws = np.zeros(up.shape[:2], np.float64)
OV = (768 - 576) * K
rx = np.minimum(np.arange(TW * K) + .5, TW * K - np.arange(TW * K) - .5); ry = np.minimum(np.arange(TH * K) + .5, TH * K - np.arange(TH * K) - .5)
ramp = lambda r: (lambda t: t * t * (3 - 2 * t))(np.clip(r / OV, 0, 1))
for n, x, y in T:
    gen = cv2.imread(f'{n}_raw.png'); orig = src[y:y + TH, x:x + TW]
    Wm = np.eye(2, 3, dtype=np.float32)
    try: cc, Wm = cv2.findTransformECC(g(orig), g(cv2.resize(gen, (TW, TH), interpolation=cv2.INTER_AREA)), Wm, cv2.MOTION_AFFINE, (3, 200, 1e-6), None, 5)
    except cv2.error: cc = -1
    # Wm 把原圖座標對到重畫稿（縮到 768×432 後）的座標 → 換算到 K 倍
    sx, sy = gen.shape[1] / TW, gen.shape[0] / TH
    A = np.array([[Wm[0, 0] * sx / K, Wm[0, 1] * sx / K, Wm[0, 2] * sx], [Wm[1, 0] * sy / K, Wm[1, 1] * sy / K, Wm[1, 2] * sy]], np.float32)
    al = cv2.warpAffine(gen, A, (TW * K, TH * K), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT).astype(np.float32)
    o = up[y * K:(y + TH) * K, x * K:(x + TW) * K]
    s = 5.0
    fused = al - cv2.GaussianBlur(al, (0, 0), s) + cv2.GaussianBlur(o, (0, 0), s)
    wt = np.outer(ramp(ry) if y > 0 else np.where(np.arange(TH * K) < TH * K / 2, 1, ramp(ry)), ramp(rx) if x > 0 else np.where(np.arange(TW * K) < TW * K / 2, 1, ramp(rx)))
    if y + TH >= H: wt *= np.where(np.arange(TH * K) >= TH * K / 2, 1, ramp(ry))[:, None] / np.maximum(ramp(ry), 1e-6)[:, None] ** 0 if False else 1
    wt = np.outer(np.where((np.arange(TH * K) < TH * K / 2) & (y == 0) | (np.arange(TH * K) >= TH * K / 2) & (y + TH >= H), 1, ramp(ry)),
                  np.where((np.arange(TW * K) < TW * K / 2) & (x == 0) | (np.arange(TW * K) >= TW * K / 2) & (x + TW >= W), 1, ramp(rx))) + 1e-6
    acc[y * K:(y + TH) * K, x * K:(x + TW) * K] += fused * wt[..., None]; ws[y * K:(y + TH) * K, x * K:(x + TW) * K] += wt
    print(n, 'ecc', round(cc, 3), 'shift px', np.round(Wm[:, 2], 2).tolist())
out = np.clip(acc / ws[..., None], 0, 255).astype(np.uint8); cv2.imwrite('plate_4k.png', out)
small = cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA); print('vs original (downsized) mean diff', np.abs(small.astype(int) - src.astype(int)).mean().round(2))
