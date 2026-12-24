"""Macht aus dem gezeichneten Symbol (1024 x 1024, siehe game/test/icon.html?fertig) die App-Symbole.
Aufruf: python tools/icon.py bild.png   (braucht Pillow und iconutil)"""
import os, subprocess, sys, tempfile
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = Image.open(sys.argv[1]).convert('RGB').resize((1024, 1024), Image.LANCZOS)

# iOS: volles Quadrat ohne Transparenz, die Ecken rundet das iPhone selbst
src.save(f'{ROOT}/ios/Reiterhof/Assets.xcassets/AppIcon.appiconset/icon-1024.png')

# macOS: abgerundete Kachel (824 von 1024) mit weichem Schatten
S, K, R = 4, 824, 185
m = Image.new('L', (K * S, K * S), 0)
ImageDraw.Draw(m).rounded_rectangle((0, 0, K * S - 1, K * S - 1), R * S, fill=255)
m = m.resize((K, K), Image.LANCZOS)
o = (1024 - K) // 2
mask = Image.new('L', (1024, 1024), 0); mask.paste(m, (o, o))
shadow = ImageChops.offset(mask, 0, 12).filter(ImageFilter.GaussianBlur(14)).point(lambda v: int(v * 0.38))
mac = Image.merge('RGBA', [Image.new('L', (1024, 1024), 0)] * 3 + [shadow])
tile = Image.new('RGBA', (1024, 1024)); tile.paste(src.resize((K, K), Image.LANCZOS), (o, o)); tile.putalpha(mask)
mac = Image.alpha_composite(mac, tile)
with tempfile.TemporaryDirectory() as t:
    d = f'{t}/icon.iconset'; os.mkdir(d)
    for n in (16, 32, 128, 256, 512):
        for f in (1, 2):
            mac.resize((n * f, n * f), Image.LANCZOS).save(f'{d}/icon_{n}x{n}{"@2x" if f == 2 else ""}.png')
    subprocess.run(['iconutil', '-c', 'icns', d, '-o', f'{ROOT}/app/icon.icns'], check=True)
print('fertig')
