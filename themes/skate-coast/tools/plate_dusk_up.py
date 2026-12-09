# 黃昏底圖 1672 寬 → 4K：先 ECC 對齊到正午 1080 底圖，放大後借正午 4K 的細節（乘法高頻），只在兩張局部結構一致處借
import cv2, numpy as np
noon1 = cv2.imread('plate.png').astype(np.float32) / 255           # 1920x1080
noon4 = cv2.imread('E:/DesktopPet/.claude/worktrees/gifted-tharp-0f8f79/themes/skate-coast/assets/plate.webp').astype(np.float32) / 255
dusk = cv2.resize(cv2.imread('plate_raw.png'), (1920, 1080), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
g = lambda a: cv2.GaussianBlur(cv2.cvtColor(a, cv2.COLOR_BGR2GRAY), (0, 0), 2)
hpf = lambda a: a - cv2.GaussianBlur(a, (0, 0), 6)
W = np.eye(2, 3, dtype=np.float32)
cc, W = cv2.findTransformECC(hpf(g(noon1)), hpf(g(dusk)), W, cv2.MOTION_AFFINE, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
print('ecc', round(cc, 3), W.round(4).tolist())
al = cv2.warpAffine(dusk, W, (1920, 1080), flags=cv2.INTER_CUBIC + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
up = cv2.resize(al, (3840, 2160), interpolation=cv2.INTER_LANCZOS4)
# 局部結構相關（在 1080 上算）
a, b = hpf(g(noon1)), hpf(g(al)); bl = lambda x: cv2.GaussianBlur(x, (0, 0), 10)
corr = bl(a * b) / np.sqrt(bl(a * a) * bl(b * b) + 1e-6)
w = cv2.resize(np.clip((corr - 0.35) / 0.35, 0, 1), (3840, 2160))[..., None]
ratio = np.clip(noon4 / (cv2.GaussianBlur(noon4, (0, 0), 2.5) + 0.02), 0.6, 1.6)
out = np.clip(up * (1 + (ratio - 1) * w), 0, 1)
cv2.imwrite('plate_dusk_4k.png', (out * 255).round().astype(np.uint8))
cv2.imwrite('E:/DesktopPet/.claude/worktrees/gifted-tharp-0f8f79/themes/skate-coast/assets/plate_dusk.webp', (out * 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 90])
for n, (y, x) in {'town': (650, 2100), 'cloud': (250, 1400), 'sea': (900, 300)}.items():
    cv2.imwrite(f'c4_{n}.jpg', np.hstack([(up[y:y+500, x:x+700] * 255).astype(np.uint8), (out[y:y+500, x:x+700] * 255).astype(np.uint8)]), [1, 90])
print('mean w', float(w.mean()))
