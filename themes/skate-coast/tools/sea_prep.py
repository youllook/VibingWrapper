"""Gemini 切片視角的海影片 → 只留遠景（海）像素；被近景（護欄、路、草）蓋住的地方，每一欄以邊界為鏡面把上面的海往下翻過來補，
鏡頭晃動時露出來的幾十個像素看起來還是海（有紋理、會動），不會看到影片裡的護欄、淹上路的浪，也不會是直條。輸出逐格 PNG 給 far_loop.py 接循環。"""
import cv2, numpy as np, os, sys
src, maskp, out = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
c = cv2.VideoCapture(src); W, H = int(c.get(3)), int(c.get(4))
far = cv2.resize(cv2.imread(maskp, 0), (W, H), interpolation=cv2.INTER_AREA) > 250
far = cv2.erode(far.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(bool)
Y = np.arange(H)[:, None]
ys = np.where(far, Y, -1); last = np.maximum.accumulate(ys, 0)               # 每欄：往上最近的有效列（邊界）
src_y = np.where(far, Y, 2 * last - Y)                                         # 以邊界為鏡面往上翻
for _ in range(6):                                                             # 翻過頭碰到無效的（或出界），再對下一個邊界翻一次
    bad = (src_y < 0) | ~far[np.clip(src_y, 0, H - 1), np.arange(W)[None, :]]
    if not bad.any(): break
    src_y = np.where(bad, np.clip(2 * last - np.abs(src_y - last) % np.maximum(1, 2 * np.maximum(last, 1)), 0, H - 1), src_y)
src_y = np.where(last < 0, Y, np.clip(src_y, 0, H - 1)); xs = np.broadcast_to(np.arange(W), (H, W))
i = 0
while True:
    ok, f = c.read()
    if not ok: break
    i += 1; cv2.imwrite(os.path.join(out, f'{i:04d}.png'), f[src_y, xs])
print(i, 'frames', W, H, 'valid', far.mean().round(3))
