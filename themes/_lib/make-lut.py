"""從目標圖自動算調色 LUT（2026-12-04，共用後製 post.js 用）

做法：Reinhard 色彩轉移——把截圖和目標圖都轉成 Lab，量各自三個通道的平均與標準差，
把截圖的分布搬成目標圖的分布；把這個轉換套在 32³ 色格上，存成 1024×32 的 PNG
（x＝藍色切片×32＋紅、y＝綠；sRGB 值），post.js 在 sRGB 輸出前查表。

用法：python make-lut.py <截圖.png> <目標圖.png> <輸出.png> [--strength 1.0] [--keep-light 0.0]
  --strength   轉移強度 0–1（1＝完全照目標分布；LUT 在畫面上還有 lutMix 可以再調）
  --keep-light 0–1，保留原本明暗的比例（只想搬色調、不想動亮度時調高）
兩張圖構圖最好相同（同一個鏡頭），否則量到的是兩個不同畫面的平均色。
"""
import argparse
import numpy as np
from PIL import Image

N = 32


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


M = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]])
MI = np.linalg.inv(M)
WP = np.array([0.95047, 1.0, 1.08883])


def rgb_to_lab(rgb):
    xyz = srgb_to_lin(rgb) @ M.T / WP
    f = np.where(xyz > 216 / 24389, np.cbrt(xyz), (24389 / 27 * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lab_to_rgb(lab):
    fy = (lab[..., 0] + 16) / 116
    fx, fz = fy + lab[..., 1] / 500, fy - lab[..., 2] / 200
    f = np.stack([fx, fy, fz], -1)
    xyz = np.where(f ** 3 > 216 / 24389, f ** 3, (116 * f - 16) / (24389 / 27)) * WP
    return lin_to_srgb(xyz @ MI.T)


def load(p):
    im = Image.open(p).convert('RGB')
    im.thumbnail((640, 640))
    return np.asarray(im, dtype=np.float64).reshape(-1, 3) / 255


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shot'); ap.add_argument('target'); ap.add_argument('out')
    ap.add_argument('--strength', type=float, default=1.0)
    ap.add_argument('--keep-light', type=float, default=0.0)
    a = ap.parse_args()
    s, t = rgb_to_lab(load(a.shot)), rgb_to_lab(load(a.target))
    ms, ss, mt, st = s.mean(0), s.std(0) + 1e-6, t.mean(0), t.std(0) + 1e-6
    print('截圖 Lab 平均', ms.round(2), '標準差', ss.round(2))
    print('目標 Lab 平均', mt.round(2), '標準差', st.round(2))

    g = (np.arange(N) / (N - 1))
    b, gg, r = np.meshgrid(g, g, g, indexing='ij')            # [b][g][r]
    grid = np.stack([r, gg, b], -1)
    lab = rgb_to_lab(grid)
    moved = (lab - ms) * (st / ss) + mt
    moved[..., 0] = moved[..., 0] * (1 - a.keep_light) + lab[..., 0] * a.keep_light
    lab2 = lab + (moved - lab) * a.strength
    rgb = lab_to_rgb(lab2)                                     # [b][g][r][3]
    strip = rgb.transpose(1, 0, 2, 3).reshape(N, N * N, 3)     # y＝g，x＝b*N＋r
    Image.fromarray((np.clip(strip, 0, 1) * 255 + 0.5).astype(np.uint8)).save(a.out)
    print('寫出', a.out)


if __name__ == '__main__':
    main()
