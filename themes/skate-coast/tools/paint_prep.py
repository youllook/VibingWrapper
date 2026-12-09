"""遠景底圖 → Blender 用的兩張底色：land_paint（天空與海的像素換成附近陸地的顏色，投影溢出去也不會出現白雲）、
sea_paint（海的大色塊，畫上去的浪線和閃光糊掉，動的浪交給算圖），再加一張遮罩（R 陸地、G 海）。"""
import sys, numpy as np, cv2
src, out = sys.argv[1], sys.argv[2]
im = cv2.imread(src).astype(np.float32); H, W = im.shape[:2]
b, g, r = im[..., 0], im[..., 1], im[..., 2]
hor = int(round(H * (1 - 0.655)))
land = ((g > b + 8) | (r > b + 8)).astype(np.uint8)
far = ((b - g < 50) & (b - r > 20) & (np.maximum(np.maximum(r, g), b) < 190)); far[hor:] = False; land |= far.astype(np.uint8)   # 地平線以上偏藍綠的遠山
land = cv2.morphologyEx(land, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
land = cv2.morphologyEx(land, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
n, lab, st, _ = cv2.connectedComponentsWithStats(land)
keep = np.zeros_like(land)
for i in range(1, n):
    if st[i, 4] > 4000: keep[lab == i] = 1
land = keep
n, lab, st, _ = cv2.connectedComponentsWithStats(land); land = (lab == 1 + int(np.argmax(st[1:, 4]))).astype(np.uint8)   # 只留最大的一塊（天上被誤判的碎雲丟掉）
# 陸地裡的洞（白牆、沙灘反光）補起來
ff = (1 - land).copy(); m = np.zeros((H + 2, W + 2), np.uint8); cv2.floodFill(ff, m, (0, 0), 2); cv2.floodFill(ff, m, (0, H - 1), 2)
land[ff == 1] = 1
sea = np.zeros_like(land); sea[hor:] = 1 - land[hor:]
print('地平線列', hor, '陸地', land.mean().round(3), '海', sea.mean().round(3))
hole = cv2.dilate(1 - land, np.ones((3, 3), np.uint8))
small = 4
lp = cv2.inpaint(cv2.resize(im.astype(np.uint8), (W // small, H // small)), cv2.resize(hole, (W // small, H // small), interpolation=cv2.INTER_NEAREST), 6, cv2.INPAINT_TELEA)
lp = cv2.resize(lp, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
a = cv2.GaussianBlur(land.astype(np.float32), (0, 0), 1.5)[..., None]
cv2.imwrite(out + '/land_paint.png', (im * a + lp * (1 - a)).astype(np.uint8))
sm = sea.astype(np.float32)
num = cv2.GaussianBlur(im * sm[..., None], (0, 0), 14); den = cv2.GaussianBlur(sm, (0, 0), 14)[..., None]
sp = np.where(den > 0.02, num / np.maximum(den, 1e-4), 0)
known = (den[..., 0] > 0.02).astype(np.uint8)
sp = cv2.inpaint(cv2.resize(sp.astype(np.uint8), (W // small, H // small)), cv2.resize(1 - known, (W // small, H // small), interpolation=cv2.INTER_NEAREST), 6, cv2.INPAINT_TELEA)
cv2.imwrite(out + '/sea_paint.png', cv2.resize(sp, (W, H), interpolation=cv2.INTER_CUBIC))
cv2.imwrite(out + '/mask.png', np.dstack([np.zeros_like(land), sea * 255, land * 255]))
# 天空的漸層（每一列取沒有雲的藍）：給合成用
sky = np.zeros((H, 3), np.float32)
for y in range(hor):
    row = im[y][(land[y] == 0)]; 
    if len(row) < 50: sky[y] = sky[y - 1]; continue
    k = np.argsort(row[:, 2])[: max(20, len(row) // 8)]; sky[y] = row[k].mean(0)
sky[hor:] = sky[hor - 1]; sky = cv2.GaussianBlur(sky.reshape(H, 1, 3), (1, 0), 25, sigmaY=25) if False else cv2.blur(sky.reshape(H, 1, 3), (1, 41))
cv2.imwrite(out + '/sky_grad.png', np.repeat(sky, 16, 1).astype(np.uint8))
print('天空 頂', sky[5, 0][::-1].round(), '地平線', sky[hor - 3, 0][::-1].round())
