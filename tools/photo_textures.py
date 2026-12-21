"""Schneidet aus den Hof-Fotos (fotos/*.HEIC -> vorher per sips nach JPG) kachelbare Texturen
und rechnet dazu Normalenkarten.  Aufruf: python photo_textures.py <jpg-ordner> <ausgabe-ordner>"""
import sys, numpy as np
from PIL import Image, ImageOps, ImageFilter
from scipy.ndimage import gaussian_filter, percentile_filter

SRC, OUT = sys.argv[1], sys.argv[2]
cache = {}


def L(n):
    if n not in cache:
        cache[n] = ImageOps.exif_transpose(Image.open(f'{SRC}/IMG_{n}.jpg')).convert('RGB')
    return cache[n]


def coeffs(dst, src):
    A, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(b, float))


def rect(n, quad, w, h, prev=1000):
    """quad in Koordinaten der 1000px-Vorschau (laengste Seite) -> entzerrtes Rechteck w x h"""
    im = L(n)
    s = max(im.size) / prev
    c = coeffs([(0, 0), (w, 0), (w, h), (0, h)], [(x * s, y * s) for x, y in quad])
    return im.transform((w, h), Image.PERSPECTIVE, c, Image.BICUBIC)


def lin(im):
    return (np.asarray(im).astype(np.float64) / 255) ** 2.2


def srgb(a):
    return Image.fromarray((np.clip(a, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype('uint8'))


def flat(a, sigma=0.12, keep=1.0):
    """grossflaechige Helligkeitsverlaeufe (Licht, Vignette) entfernen, mittlere Farbe behalten"""
    s = sigma * max(a.shape[:2])
    out = np.empty_like(a)
    for c in range(3):
        low = gaussian_filter(a[..., c], s, mode='reflect')
        out[..., c] = a[..., c] / np.maximum(low, 1e-3) * a[..., c].mean()
    return a * (1 - keep) + out * keep


def seamless(a, frac=0.22):
    """macht ein Bild in beiden Richtungen kachelbar (Ueberblendung mit verschobener Kopie)"""
    h, w = a.shape[:2]
    for axis, n in ((1, w), (0, h)):
        k = int(n * frac)
        t = np.linspace(0, 1, k)[:, None] if axis == 0 else np.linspace(0, 1, k)[None, :]
        t = t[..., None]
        if axis == 1:
            left, right = a[:, :k], a[:, n - k:]
            core = a[:, k:n - k] if False else a
            # rechtes Ende in den Anfang hineinblenden, dann Ende abschneiden
            blended = right * (1 - t) + left * t
            a = np.concatenate([blended, a[:, k:n - k]], axis=1)
        else:
            top, bot = a[:k], a[n - k:]
            blended = bot * (1 - t) + top * t
            a = np.concatenate([blended, a[k:n - k]], axis=0)
    return a


def normal_map(a, strength=2.0, blur=1.0, hp=0.05):
    lum = a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11
    h = gaussian_filter(lum, blur, mode='wrap')
    h = h - gaussian_filter(h, hp * max(h.shape), mode='wrap')
    h = h / (np.std(h) + 1e-6)
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx, ny, nz = -dx * strength * 0.1, dy * strength * 0.1, np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], -1)
    return Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype('uint8'))


def grade(a, gain=(1, 1, 1), sat=1.0, gamma=1.0):
    a = a * np.array(gain)
    m = a.mean(-1, keepdims=True)
    a = m + (a - m) * sat
    return np.clip(a, 0, 1) ** gamma


def save(a, name, size, normal=None, q=90):
    img = srgb(a).resize(size, Image.LANCZOS)
    img.save(f'{OUT}/{name}.jpg', quality=q)
    if normal:
        nm = normal_map(lin(img), **normal)
        nm.save(f'{OUT}/{name}_n.jpg', quality=93)
    print(name, size)


# Kiefer der grossen Truhe (Bild 2412, Bretter waagrecht -> drehen, Maserung laengs v)
a = lin(rect('2412', [(0, 0), (1000, 0), (1000, 262), (0, 275)], 3200, 1050))
a = grade(flat(a, 0.2, 0.85), (1.05, 1.0, 0.95), 1.0)
a = np.rot90(seamless(a, 0.15), 1)
save(a, 'pine', (512, 1536), dict(strength=1.4, blur=1.2, hp=0.03))

# Laminat (helle Eiche, Brett in Bild 2388)
a = lin(rect('2388', [(425, 4), (865, 4), (865, 165), (425, 150)], 1800, 660))
a = grade(flat(a, 0.15, 1.0), (1.0, 1.0, 1.0), 0.95)
a = seamless(a, 0.18)
save(a, 'laminate', (1024, 512), dict(strength=0.8, blur=1.0, hp=0.03))

# Saegespaene (Reitstall-Box, Bild 2400)
a = lin(rect('2400', [(142, 650), (232, 650), (232, 828), (142, 828)], 380, 740))
a = grade(flat(a, 0.25, 0.7), (1.02, 1.0, 0.97), 1.05)
a = seamless(a, 0.25)
save(a, 'sawdust', (512, 1024), dict(strength=3.0, blur=0.8, hp=0.05))

# Dunkler Teppich (Bild 2388)
a = lin(rect('2388', [(805, 575), (995, 575), (995, 742), (805, 742)], 760, 900))
a = grade(flat(a, 0.2, 1.0), (1, 1, 1), 1.0)
a = seamless(a, 0.25)
save(a, 'carpet', (512, 512), dict(strength=3.5, blur=0.7, hp=0.06))

# Raufaser-Wand (Bild 2410 oben)
a = lin(rect('2410', [(5, 3), (515, 3), (515, 92), (5, 92)], 2050, 370))
a = flat(a, 0.08, 1.0)
a = seamless(a, 0.2)
save(a, 'plaster', (1024, 256), dict(strength=4.0, blur=1.2, hp=0.04))

# Spielteppich: Gras und Weg (Bilder 2398, 2410)
a = lin(rect('2410', [(130, 565), (420, 565), (428, 680), (118, 680)], 1160, 700))
a = grade(flat(a, 0.2, 1.0), (1, 1, 1), 1.0)
a = seamless(a, 0.25)
save(a, 'matgrass', (512, 310), dict(strength=2.5, blur=0.8, hp=0.06))
a = lin(rect('2410', [(492, 622), (580, 622), (583, 700), (488, 700)], 360, 360))
a = grade(flat(a, 0.2, 1.0), (1, 1, 1), 1.0)
a = seamless(a, 0.25)
save(a, 'matpath', (256, 256), dict(strength=2.5, blur=0.8, hp=0.06))

# Backstein-Druck (Bild 2410, Streifen ueber den Fenstern)
a = lin(rect('2410', [(4, 190), (735, 187), (735, 228), (4, 231)], 2924, 164))
a = grade(flat(a, 0.06, 1.0), (1, 1, 1), 1.0)
a = seamless(a, 0.08)
save(a, 'brick', (2048, 128), None)

# helle Variante fuer den Holzstall (dessen Kiefer ist blasser als die geoelte Truhe)
im = Image.open(f'{OUT}/pine.jpg')
a = lin(im)
l = (a * np.array([0.3, 0.59, 0.11])).sum(-1, keepdims=True)
a = l + (a - l) * 0.85
a = 1 - (1 - a) * 0.8
a = a * np.array([1.0, 0.97, 0.9])
srgb(a).save(f'{OUT}/pinelight.jpg', quality=90)
print('pinelight')
