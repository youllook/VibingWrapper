"""近景貼圖：Codex 重畫稿 → 對齊原圖 → 細節取重畫稿、明暗顏色取原圖 → 可拼接的方向把接縫兩側的細節接起來 → 裁回原範圍、放大 k 倍。透明度用原圖的放大。
python merge_tex.py <名稱> <輸出.webp>"""
import cv2, numpy as np, json, sys
n, out = sys.argv[1], sys.argv[2]; m = json.load(open('meta.json'))[n]; k, px, py, w, h = m['k'], m['px'], m['py'], m['w'], m['h']
pad = cv2.imread(f'{n}.png'); PH, PW = pad.shape[:2]; gen = cv2.imread(f'{n}_raw.png')
g = lambda x: cv2.GaussianBlur(cv2.cvtColor(x, cv2.COLOR_BGR2GRAY), (0, 0), 2).astype(np.float32)
Wm = np.eye(2, 3, dtype=np.float32)
try: cc, Wm = cv2.findTransformECC(g(pad), g(cv2.resize(gen, (PW, PH), interpolation=cv2.INTER_AREA)), Wm, cv2.MOTION_AFFINE, (3, 200, 1e-6), None, 5)
except cv2.error: cc = -1
print(n, 'gen', gen.shape[:2], 'ecc', round(cc, 3), 'shift', np.round(Wm[:, 2], 2).tolist())
sx, sy = gen.shape[1] / PW, gen.shape[0] / PH
A = np.array([[Wm[0, 0] * sx / k, Wm[0, 1] * sx / k, Wm[0, 2] * sx], [Wm[1, 0] * sy / k, Wm[1, 1] * sy / k, Wm[1, 2] * sy]], np.float32)
al = cv2.warpAffine(gen, A, (PW * k, PH * k), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT).astype(np.float32)
up = cv2.resize(pad, (PW * k, PH * k), interpolation=cv2.INTER_CUBIC).astype(np.float32)
s = 2.0 * k
hf = al - cv2.GaussianBlur(al, (0, 0), s); lf = cv2.GaussianBlur(up, (0, 0), s)
def seam(hf, P, axis):
    """可拼接方向：內容 c∈[0,P) 的細節，從「重畫稿自己畫在尾端補邊」的那一份漸變過來 → 尾巴接回開頭時細節是連續的。"""
    if not P: return hf
    P *= k; N = hf.shape[axis] - 2 * P; t = np.arange(P) / P; t = (t * t * (3 - 2 * t))
    a = np.take(hf, np.arange(P + N, P + N + P), axis); b = np.take(hf, np.arange(P, 2 * P), axis)
    sh = [1, 1, 1]; sh[axis] = P; mix = a * (1 - t.reshape(sh)) + b * t.reshape(sh)
    idx = [slice(None)] * 3; idx[axis] = slice(P, 2 * P); hf = hf.copy(); hf[tuple(idx)] = mix; return hf
hf = seam(seam(hf, px, 1), py, 0)
res = np.clip(lf + hf, 0, 255)[py * k:py * k + h * k, px * k:px * k + w * k].astype(np.uint8)
try:
    a = cv2.imread(f'{n}_alpha.png', 0); a2 = cv2.resize(a, (w * k, h * k), interpolation=cv2.INTER_CUBIC)
    res = np.dstack([res, a2])
except Exception: pass
cv2.imwrite(out, res, [cv2.IMWRITE_WEBP_QUALITY, 92]); print(out, res.shape)
