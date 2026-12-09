"""把 Blender 算出來的遠景連續格接成無縫循環影片：多算的最後 FADE 格疊化到開頭。
python tools/far_loop.py <格的資料夾> <輸出.mp4> [--fps 24] [--fade 48] [--crf 19]"""
import cv2, numpy as np, sys, os, subprocess, glob
src, out = sys.argv[1], sys.argv[2]
opt = lambda k, d: type(d)(sys.argv[sys.argv.index('--' + k) + 1]) if '--' + k in sys.argv else d
fps, fade, crf = opt('fps', 24), opt('fade', 48), opt('crf', 19)
files = sorted(glob.glob(os.path.join(src, '*.png'))); n = len(files) - fade; assert n > fade, '格數不夠'
h, w = cv2.imread(files[0]).shape[:2]
ff = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{w}x{h}', '-r', str(fps), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-g', '6', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', out], stdin=subprocess.PIPE)
for i in range(n):
    a = cv2.imread(files[i])
    if i < fade: k = i / fade; a = cv2.addWeighted(cv2.imread(files[n + i]), 1 - k, a, k, 0)
    ff.stdin.write(a.tobytes())
ff.stdin.close(); ff.wait(); print(out, n, 'frames', round(n / fps, 2), 's', os.path.getsize(out) // 1024, 'KB')
