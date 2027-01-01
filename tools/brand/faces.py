"""Cuts the talk portraits to size (od, dez and fp come from scripts/portraits.mjs) and paints Pell, who only ever shows up as a bad video call.
Usage: python3 tools/brand/faces.py   (needs numpy and Pillow)"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT, N = 'src/ui/brand/', 264
def finish(im, name, sat=.86, grain=0):
    a = np.asarray(im).astype(float); g = a.mean(-1, keepdims=True); a = g + (a - g) * sat; y, x = np.mgrid[:N, :N] / N - .5
    a = a * (1.06 - .9 * (x * x + y * y))[..., None] + np.random.default_rng(5).normal(0, 1, (N, N, 1)) * grain
    Image.fromarray(np.clip(a, 0, 255).astype('uint8')).save(OUT + name + '.webp', quality=80, method=6)
for name, box in dict(od=(60, 40, 420, 400), dez=(70, 40, 430, 400), fp=(0, 0, 480, 480)).items():
    finish(Image.open(f'shots/face-{name}.png').convert('RGB').crop(box).resize((N, N), Image.LANCZOS), name)
S = 1056; im = Image.new('RGB', (S, S), (60, 56, 66)); d = ImageDraw.Draw(im)
for y in range(0, S, 62): d.polygon([(0, y), (S, y + 14), (S, y + 46), (0, y + 32)], fill=(196, 190, 196) if y < 700 else (150, 142, 150))  # the blinds behind his desk
d.rectangle([0, 0, 70, S], fill=(40, 36, 44)); d.rectangle([640, 0, 668, S], fill=(70, 64, 74)); im = im.filter(ImageFilter.GaussianBlur(13))
man = Image.new('L', (S, S), 0); m = ImageDraw.Draw(man)
m.polygon([(90, S), (130, 860), (250, 780), (420, 716), (440, 600), (620, 600), (640, 716), (810, 780), (930, 860), (966, S)], fill=255)
m.polygon([(372, 300), (392, 214), (456, 164), (540, 152), (626, 172), (682, 232), (694, 320), (690, 430), (664, 540), (610, 618), (560, 650), (504, 650), (452, 618), (400, 540), (376, 430)], fill=255)
m.ellipse([352, 384, 392, 476], fill=255); m.ellipse([676, 384, 714, 476], fill=255)
man = man.filter(ImageFilter.GaussianBlur(7)); A = np.asarray(man) / 255.
g = lambda s: np.asarray(man.filter(ImageFilter.GaussianBlur(s))) / 255.
rim = np.clip(1 - g(16), 0, 1) * A; Y, X = np.mgrid[:S, :S]; glow = np.exp(-(((X - 530) / 190) ** 2 + ((Y - 600) / 250) ** 2))  # lit from below by his own screen
body = np.array([17, 15, 20.]) + rim[..., None] * np.array([190, 184, 196]) + glow[..., None] * np.array([26, 30, 38])
a = np.asarray(im) * (1 - A[..., None]) + body * A[..., None]; im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
over = Image.new('RGBA', (S, S)); o = ImageDraw.Draw(over)
o.polygon([(450, 706), (530, 800), (612, 706), (588, 690), (530, 756), (474, 690)], fill=(150, 148, 158, 255)); o.polygon([(506, 790), (554, 790), (570, 1056), (488, 1056)], fill=(92, 30, 24, 255))
for x in (418, 556): o.rounded_rectangle([x, 352, x + 92, 408], 16, outline=(120, 116, 126, 255), width=7); o.polygon([(x + 12, 360), (x + 62, 360), (x + 44, 402), (x + 10, 402)], fill=(206, 216, 226, 215))
o.line([(510, 372), (556, 372)], fill=(120, 116, 126, 255), width=7); o.line([(486, 544), (572, 540)], fill=(70, 62, 70, 255), width=8)
im.paste(over.filter(ImageFilter.GaussianBlur(3)), (0, 0), over.filter(ImageFilter.GaussianBlur(3))); im = im.resize((N, N), Image.LANCZOS)
a = np.asarray(im).astype(float); a[::3] *= .78; a[150:158] = np.roll(a[150:158], 11, 1) * 1.12; a[61:64] = np.roll(a[61:64], -7, 1)
finish(Image.fromarray(np.clip(a * np.array([1.02, .98, 1.06]), 0, 255).astype('uint8')), 'pell', .9, 7)
