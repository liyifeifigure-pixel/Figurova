#!/usr/bin/env python3
# 生成 Figurova 应用图标（雪糕）：
#   1. Windows exe 图标 ICO（透明雪糕）
#   2. Android 各密度 ic_launcher.png / ic_launcher_round.png（雪糕 + 米底）
#   3. Android adaptive 前景 ic_launcher_foreground.png（雪糕透明背景，居中）
from PIL import Image, ImageDraw
import os

ROOT = r'D:/temp/Fiwods'
ANDROID_SRC = os.path.join(ROOT, 'src', 'assets', 'android-icon-new.png')   # 2064x2064 米底雪糕
SNOW_SRC = os.path.join(ROOT, 'public', 'logo-transparent.png')              # 兼容旧图标源（已无米底）

android_full = Image.open(ANDROID_SRC).convert('RGBA')

# 提取雪糕：把接近米色 (#FFF7EE) 的像素变透明，得到透明背景的雪糕用作 ICO + adaptive foreground
def strip_bg(im, bg=(255, 247, 238), tol=12):
    out = im.copy()
    r, g, b, _ = im.split()
    mask = Image.new('L', im.size, 255)
    px = mask.load()
    pr, pg, pb = r.load(), g.load(), b.load()
    for y in range(im.size[1]):
        for x in range(im.size[0]):
            if abs(pr[x, y] - bg[0]) <= tol and abs(pg[x, y] - bg[1]) <= tol and abs(pb[x, y] - bg[2]) <= tol:
                px[x, y] = 0
    out.putalpha(mask)
    return out

snow = strip_bg(android_full)
# 顺便保存一份透明雪糕作为 ICO 源（旧路径保持兼容）
snow.save(os.path.join(ROOT, 'public', 'logo-transparent.png'))

# 1. Windows ICO（多尺寸）
ico_sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
snow.save(os.path.join(ROOT, 'src', 'assets', 'icon_new.ico'), sizes=ico_sizes)
print('✓ ICO -> src/assets/icon_new.ico')

# 2. Android 图标
launcher_density = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fg_density = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}


def make_round(im, size):
    im = im.resize((size, size), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size, size), fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def make_foreground(snow_im, size):
    target = int(size * 0.66)
    s = snow_im.resize((target, target), Image.LANCZOS)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    off = (size - target) // 2
    out.paste(s, (off, off), s)
    return out


for d, s in launcher_density.items():
    dpath = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res', f'mipmap-{d}')
    android_full.resize((s, s), Image.LANCZOS).save(os.path.join(dpath, 'ic_launcher.png'))
    make_round(android_full, s).save(os.path.join(dpath, 'ic_launcher_round.png'))
    make_foreground(snow, fg_density[d]).save(os.path.join(dpath, 'ic_launcher_foreground.png'))
    print(f'✓ mipmap-{d}: launcher/round {s}px, foreground {fg_density[d]}px')

print('全部完成')