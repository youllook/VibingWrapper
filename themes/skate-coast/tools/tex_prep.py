"""近景貼圖放大前的準備：可拼接的四邊用環繞補 PAD 像素（放大後再裁掉，接縫才接得起來）；去背的把顏色往透明處延伸（不然放大後邊緣會帶黑邊），透明度另存。"""
import cv2, numpy as np, json, os
SRC = 'E:/DesktopPet/.claude/worktrees/gifted-tharp-0f8f79/themes/_sandbox/skate-coast-slice/tex/'
PAD = 64
# 名稱：(放大倍率, 包邊方式) 包邊：wrapxy 兩向都拼、wrapx 只橫向拼、wrapy 只直向拼、none 不拼（去背圖卡）
JOBS = {'asphalt': (3, 'wrapy'), 'ground': (3, 'wrapxy'), 'wall': (2, 'wrapx'), 'beam': (3, 'wrapx'),
        'plants': (2, 'none'), 'tree': (2, 'none'), 'branch': (3, 'none'), 'post': (3, 'none')}
meta = {}
for n, (k, mode) in JOBS.items():
    a = cv2.imread(SRC + n + '.webp', cv2.IMREAD_UNCHANGED); h, w = a.shape[:2]
    rgb, al = a[..., :3], (a[..., 3] if a.shape[2] == 4 else None)
    if al is not None:            # 顏色往透明處延伸：反覆模糊填補
        m = (al > 8).astype(np.float32); c = rgb.astype(np.float32) * m[..., None]; mm = m.copy()
        for _ in range(12):
            cb = cv2.GaussianBlur(c, (0, 0), 4); mb = cv2.GaussianBlur(mm, (0, 0), 4)
            fill = cb / np.maximum(mb[..., None], 1e-4); c = np.where(mm[..., None] > 0.5, c, fill * (mb[..., None] > 1e-3)); mm = np.maximum(mm, (mb > 1e-3).astype(np.float32))
        rgb = np.clip(c, 0, 255).astype(np.uint8); cv2.imwrite(f'in/{n}_alpha.png', al)
    py = PAD if mode in ('wrapxy', 'wrapy') else 0; px = PAD if mode in ('wrapxy', 'wrapx') else 0
    if py or px: rgb = np.pad(rgb, ((py, py), (px, px), (0, 0)), mode='wrap')
    cv2.imwrite(f'in/{n}.png', rgb); meta[n] = dict(k=k, mode=mode, w=w, h=h, px=px, py=py, short=min(rgb.shape[:2]) * k)
json.dump(meta, open('in/meta.json', 'w'), indent=1); print(json.dumps(meta))
