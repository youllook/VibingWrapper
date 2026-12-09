"""岩壁的高度圖：從畫好的岩壁貼圖推（暗的裂縫＝凹進去，亮的石面＝凸出來），左右可接。
python tools/wall_height.py tex/wall.webp tex/wall_h.webp"""
import cv2, numpy as np, sys
a = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED); g = cv2.cvtColor(a[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
al = a[..., 3] > 127 if a.shape[2] == 4 else np.ones(g.shape, bool)
g[~al] = np.median(g[al]); W = g.shape[1]
def blur(x, s):
    p = int(s * 3); y = cv2.copyMakeBorder(x, 0, 0, p, p, cv2.BORDER_WRAP); return cv2.GaussianBlur(y, (0, 0), s)[:, p:p + W]
h = blur(g, 5) * 0.25 + blur(g, 12) * 0.40 + blur(g, 32) * 0.35           # 細裂縫＋石塊＋大起伏
lo, hi = np.percentile(h[al], [2, 98]); h = np.clip((h - lo) / (hi - lo), 0, 1)
cv2.imwrite(sys.argv[2], (h * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 92]); print(h.shape, h.mean())
