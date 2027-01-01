"""Paints the worn surfaces of the interface: chipped paint, scuffed steel, stained paper, and the weathered logo.
Usage: python3 tools/brand/wear.py <logo picture with a clear ground, from logo.svg>   (needs numpy and Pillow)
The app icons in brand/ are the clean ones from logo.mjs with wear.webp laid on top, once: redraw them with logo.mjs before doing it again."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
R = np.random.default_rng(88)
OUT = 'src/ui/brand/'
def blur(a, s):  # wraps round, so tiles have no seams
    n, m = a.shape; f = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(m)[None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * f, a.shape)
def noise(n, *sizes, m=None):
    t = 0
    for i, s in enumerate(sizes): x = blur(R.normal(size=(n, m or n)), s); t = t + x / x.std() / (1.5 ** i)
    return t / np.std(t)
def scratches(n, many, longest, m=None, slant=None):
    m = m or n; im = Image.new('L', (m * 2, n * 2)); d = ImageDraw.Draw(im)
    for _ in range(many):
        x, y = R.integers(m * 2), R.integers(n * 2); a = R.normal(slant, .18) if slant is not None else R.uniform(0, 3.14); l = R.exponential(longest) + 4
        for ox in (-2 * m, 0, 2 * m):
            for oy in (-2 * n, 0, 2 * n): d.line([x + ox, y + oy, x + ox + l * np.cos(a), y + oy + l * np.sin(a)], fill=int(R.integers(60, 255)), width=int(R.choice([1, 1, 2])))
    return np.asarray(im.resize((m, n), Image.LANCZOS)) / 255.
def step(a, lo, hi): return np.clip((a - lo) / (hi - lo), 0, 1)
def mix(a, b, k): return a * (1 - k[..., None]) + np.array(b) * k[..., None]
def save(a, name, q=72): Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT + name, quality=q, method=6)

def chips(n, m=None, amount=1.75):
    """Where paint has come off: big flakes near each other, and a scatter of small ones."""
    big, small, where = noise(n, 7, 2.5, 1, m=m), noise(n, 1.6, .8, m=m), noise(n, 42, m=m)
    return np.maximum(step(big + where * .55, amount, amount + .18), step(small + where * .5, 2.5, 2.8))

def wear():
    n = 384; c = chips(n); rim = np.clip(np.roll(c, (1, 1), (0, 1)) - c, 0, 1); s = scratches(n, 46, 26, slant=-.5); dirt = step(noise(n, 30, 9, 3), -.6, 3) * .5
    a = dirt; rgb = np.ones((n, n, 3)) * np.array([38, 24, 14.])
    rust = mix(np.ones((n, n, 3)) * np.array([46, 32, 25.]), [112, 58, 30], step(noise(n, 3, 1), 0, 1.5))
    rgb = rgb * (1 - c[..., None]) + rust * c[..., None]; a = np.maximum(a, c * .92)
    rgb = mix(rgb, [255, 236, 196], rim * .9); a = np.maximum(a, rim * .55)
    k = s * (1 - c) * .5; rgb = mix(rgb, [250, 232, 200], step(k, .1, .3)); a = np.maximum(a, k)
    save(np.dstack([rgb, a * 255]), 'wear.webp', 60)
def steel():
    n = 384; brushed = blur(R.normal(size=(n, n)), .6); brushed = np.fft.irfft2(np.fft.rfft2(brushed) * np.exp(-2 * (np.pi * 14) ** 2 * np.fft.rfftfreq(n)[None] ** 2), (n, n)); brushed /= brushed.std()
    v = 41 + brushed * 1.6 + noise(n, 40, 12) * 3.2 + noise(n, .7) * 1.3
    rgb = v[..., None] * np.array([1.03, .97, .9]); c = chips(n, amount=2.1)
    rgb = mix(rgb, [84, 46, 26], c * .6 * step(noise(n, 2), -1, 1)); rgb = mix(rgb, [122, 110, 96], scratches(n, 40, 30, slant=.3) * .42)
    save(rgb, 'steel.webp', 66)
def paper():
    n = 512; v = noise(n, 60, 20) * 4 + noise(n, 1.2, .6) * 2.6; rgb = np.array([211, 194, 155.]) + v[..., None] * np.array([1, 1.05, 1.25])
    y, x = np.mgrid[:n, :n]; w = noise(n, 22) * 3
    for cx, cy, r in ((120, 380, 64), (405, 110, 88)):  # somebody's mug
        d = np.hypot(x - cx, y - cy) + w; rgb = mix(rgb, [150, 108, 62], np.exp(-((d - r) / 2.6) ** 2) * .34 * step(noise(n, 26), -.9, .8)); rgb = mix(rgb, [170, 132, 84], step(r - d, 0, 20) * .07)
    for pos, ax in ((256, x), (170, y)):  # folded in a pocket
        d = ax - pos + w * .4; rgb = mix(rgb, [132, 110, 74], np.exp(-(d / 1.1) ** 2) * .35); rgb = mix(rgb, [240, 228, 196], np.exp(-((d - 2.4) / 1.4) ** 2) * .4)
    rgb = mix(rgb, [112, 84, 50], step(noise(n, 2.2, 1) + noise(n, 50) * .4, 2.5, 3.2) * .5)
    save(rgb, 'paper.webp', 62)
def erode():
    n = 384; a = 1 - np.maximum(chips(n, amount=2.15) * .85, scratches(n, 26, 22, slant=-.5) * .6)
    save(np.dstack([np.zeros((n, n, 3)), a * 255]), 'erode.webp', 50)
def logo(src):
    """The same drawing as logo.svg, as painted steel letters that have been outside for years."""
    im = Image.open(src).convert('RGBA'); A = np.asarray(im).astype(float); n, m, _ = A.shape; rgb, al = A[..., :3], A[..., 3] / 255
    lum = rgb.mean(-1); face = step(lum, 52, 82) * al
    soft = lambda a, s: np.asarray(Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(s))) / 255.
    grey = lum[..., None]; rgb = (grey + (rgb - grey) * .74) * np.array([.9, .86, .8])
    h = soft(face, 2.5) + soft(face, 7) + noise(n, 9, 3, m=m) * .016; gy, gx = np.gradient(h); light = np.clip(-(gx * .7 + gy) * 5.5, -1, 1)
    rgb = rgb * (1 + .5 * light * face)[..., None] + np.clip(light, 0, 1)[..., None] * face[..., None] * np.array([42, 36, 24])
    rgb *= (1 - .2 * step(noise(n, 60, 18, 5, m=m), -.3, 2.4) * face)[..., None]
    edge = np.clip(1 - soft(face, 9), 0, 1) * face  # paint goes first along the edges
    c = np.maximum(chips(n, m, 1.9), step(noise(n, 4, 1.5, m=m) + edge * 3.4, 2.45, 2.7)) * face
    rust = mix(np.ones((n, m, 3)) * np.array([50, 36, 29.]), [124, 66, 34], step(noise(n, 4, 1.2, m=m), -.2, 1.5))
    rgb = rgb * (1 - c[..., None] * .94) + rust * c[..., None] * .94
    rim = np.clip(np.roll(c, (2, 1), (0, 1)) - c, 0, 1) * face; rgb = mix(rgb, [255, 232, 180], rim * .5)
    rgb = mix(rgb, [236, 214, 170], scratches(n, 90, 60, m, -.5) * .3 * face)
    dark = al * (1 - face); rgb = mix(rgb, [19, 16, 14], dark * .75); rgb = mix(rgb, [74, 60, 48], dark * (scratches(n, 80, 30, m) * .5 + chips(n, m, 2.3) * .35))
    save(np.dstack([rgb, al * 255]), 'logo.webp', 82)
if __name__ == '__main__':
    wear(); steel(); paper(); erode()
    if len(sys.argv) > 1: logo(sys.argv[1])
