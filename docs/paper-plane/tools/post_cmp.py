# 共用後製試驗：量 Lab 平均/標準差與目標圖的差距，並拼對照圖（2026-12-04）
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, r'../../../themes/_lib')
import importlib.util
spec = importlib.util.spec_from_file_location('ml', r'../../../themes/_lib/make-lut.py'); ml = importlib.util.module_from_spec(spec); spec.loader.exec_module(ml)
names = [('目標圖', '../target.png'), ('原本（中性）', 's_neutral.png'), ('只套 LUT', 's_lut.png'), ('電影感', 's_film.png'), ('電影感＋LUT', 's_filmlut.png')]
t = ml.rgb_to_lab(ml.load('../target.png')); mt, st = t.mean(0), t.std(0)
for n, p in names:
    s = ml.rgb_to_lab(ml.load(p)); dE = np.linalg.norm(s.mean(0) - mt)
    print(f'{n:14s} L/a/b 平均 {s.mean(0).round(2)}  標準差 {s.std(0).round(2)}  平均色差 ΔE {dE:.2f}')
f = ImageFont.truetype('C:/Windows/Fonts/msjh.ttc', 28)
W, H = 960, 540
tiles = []
for n, p in names:
    im = Image.open(p).convert('RGB').resize((W, H)); ImageDraw.Draw(im).text((14, 10), n, fill=(200, 30, 30), font=f); tiles.append(im)
S = Image.new('RGB', (W * 2, H * 3), (255, 255, 255))
for i, im in enumerate(tiles): S.paste(im, ((i % 2) * W, (i // 2) * H))
S.save('post_compare.jpg', quality=90)
