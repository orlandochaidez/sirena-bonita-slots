# Processes generated Sirena Bonita art in ./art into compressed webp assets
# in ./public/assets. Source sheets were generated on pure black, so black is
# keyed to alpha (unmultiplied) — glow survives, dark edges stay readable on
# the deep-teal reels.
import glob
import os

import numpy as np
from PIL import Image, ImageDraw

A = 'art'
O = 'public/assets'
os.makedirs(O, exist_ok=True)


def find(stem):
    hits = sorted(glob.glob(f'{A}/*{stem}*.png'))
    assert hits, stem
    return hits[0]


def black_key(im, knee=58.0):
    arr = np.array(im.convert('RGB')).astype(np.float32)
    mx = arr.max(2)
    alpha = np.clip(mx / knee, 0, 1)
    rgb = np.where(alpha[..., None] > 0.01, arr / np.maximum(alpha[..., None], 0.01), 0)
    out = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def trim(im, thresh=14):
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > thresh)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def fit(im, mx):
    w, h = im.size
    s = mx / max(w, h)
    return im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


def save(im, name, q=86):
    im.save(f'{O}/{name}.webp', 'WEBP', quality=q, method=6)
    print(name, im.size)


def hue_shift(im, target_h, mask_fn=None, sat=1.15):
    arr = np.array(im).astype(np.float32) / 255
    rgb = arr[:, :, :3]
    mx = rgb.max(2); mn = rgb.min(2); d = mx - mn + 1e-6
    r_, g_, b_ = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
    h = np.where(mx == r_, ((g_ - b_) / d) % 6,
                 np.where(mx == g_, (b_ - r_) / d + 2, (r_ - g_) / d + 4)) / 6
    s = np.where(mx > 0, d / (mx + 1e-6), 0)
    v = mx
    m = np.ones_like(h, bool) if mask_fn is None else mask_fn(h, s, v)
    h2 = np.where(m, target_h, h)
    s2 = np.where(m, np.clip(s * sat, 0, 1), s)
    i = np.floor(h2 * 6) % 6; f = h2 * 6 - np.floor(h2 * 6)
    p = v * (1 - s2); q = v * (1 - f * s2); t = v * (1 - (1 - f) * s2)
    out = np.zeros_like(rgb)
    for k, (R, G, B) in enumerate([(v, t, p), (q, v, p), (p, v, t),
                                   (p, q, v), (t, p, v), (v, p, q)]):
        sel = i == k
        out[sel, 0] = R[sel]; out[sel, 1] = G[sel]; out[sel, 2] = B[sel]
    arr[:, :, :3] = out
    return Image.fromarray((arr * 255).clip(0, 255).astype(np.uint8))


# --- background (1152x2048 == 1080x1920 ratio) ---
bg = Image.open(find('sb-bg')).convert('RGB').resize((1080, 1920), Image.LANCZOS)
bg.save(f'{O}/bg.webp', 'WEBP', quality=80, method=6)
print('bg', bg.size)

# --- logo ---
logo = fit(trim(black_key(Image.open(find('sb-logo')))), 1080)
save(logo, 'logo')

# --- symbols: strict 4x3 sheet ---
sheet = Image.open(find('sb-symbols-sheet')).convert('RGB')
W, H = sheet.size
names = ['sym_sirena', 'sym_wild', 'sym_guitar', 'sym_trumpet',
         'sym_maracas', 'sym_accordion', 'coin', 'sym_A',
         'sym_K', 'sym_Q', 'sym_J', 'sym_10']
coin = None
for idx, name in enumerate(names):
    c, r = idx % 4, idx // 4
    cell = sheet.crop((c * W // 4, r * H // 3, (c + 1) * W // 4, (r + 1) * H // 3))
    im = fit(trim(black_key(cell)), 240)
    if name == 'coin':
        coin = im
    else:
        save(im, name)

# cash coin: cover the embossed $ with a clean gold disc so the value /
# jackpot label text sits on it (rim + turquoise gems stay).
coin = coin.resize((240, 240), Image.LANCZOS)
disc = Image.new('RGBA', (240, 240), (0, 0, 0, 0))
d = ImageDraw.Draw(disc)
for rad in range(76, 0, -1):
    t = rad / 76
    col = (int(255 - 60 * t), int(214 - 70 * t), int(110 - 60 * t), 255)
    d.ellipse([120 - rad, 120 - rad, 120 + rad, 120 + rad], fill=col)
d.ellipse([44, 44, 196, 196], outline=(146, 92, 10, 255), width=5)
d.ellipse([52, 52, 188, 188], outline=(255, 236, 170, 255), width=3)
coin.alpha_composite(disc)
save(coin, 'coin')
for n, hh in [('grand', 0.0), ('major', 0.78), ('minor', 0.58), ('mini', 0.36)]:
    save(hue_shift(coin, hh, sat=1.05), f'coin_{n}')

# --- UI sheet: frame / plaque / spin stacked vertically ---
ui = Image.open(find('sb-ui-sheet')).convert('RGB')
arr = np.array(ui).max(2)
rows = arr.max(1) > 26
segs = []
inside = False
for y, v in enumerate(rows):
    if v and not inside:
        st = y; inside = True
    if not v and inside:
        segs.append((st, y)); inside = False
if inside:
    segs.append((st, len(rows)))
segs = [s for s in segs if s[1] - s[0] > 40]
print('ui row segments', segs)
assert len(segs) == 3, segs
pieces = [trim(black_key(ui.crop((0, y0, ui.size[0], y1)))) for y0, y1 in segs]
frame, plaque, spin = pieces
# squeeze the full carved border into 56x54px so the in-game 9-slice border
# exactly fills the reel margin and never eats the outer symbols
fr = frame.resize((530, 412), Image.LANCZOS)
SL, ST, L, T = 76, 74, 56, 54
out = Image.new('RGBA', (530, 412), (0, 0, 0, 0))
def _part(box, xy, size):
    out.alpha_composite(fr.crop(box).resize(size, Image.LANCZOS), xy)
_part((0, 0, SL, ST), (0, 0), (L, T)); _part((530 - SL, 0, 530, ST), (530 - L, 0), (L, T))
_part((0, 412 - ST, SL, 412), (0, 412 - T), (L, T)); _part((530 - SL, 412 - ST, 530, 412), (530 - L, 412 - T), (L, T))
_part((SL, 0, 530 - SL, ST), (L, 0), (530 - 2 * L, T)); _part((SL, 412 - ST, 530 - SL, 412), (L, 412 - T), (530 - 2 * L, T))
_part((0, ST, SL, 412 - ST), (0, T), (L, 412 - 2 * T)); _part((530 - SL, ST, 530, 412 - ST), (530 - L, T), (L, 412 - 2 * T))
save(out, 'frame9')
# crop the enamel bands so the plaque keeps the old 600x190 footprint
pw, ph = plaque.size
plaque = plaque.crop((0, int(ph*0.11), pw, int(ph*0.89))).resize((600, 190), Image.LANCZOS)
save(plaque, 'plaque_grand')
redmask = lambda h, s, v: ((h < 0.05) | (h > 0.92)) & (s > 0.4)
for n, hh in [('major', 0.78), ('minor', 0.58), ('mini', 0.36)]:
    save(hue_shift(plaque, hh, redmask, 1.0), f'plaque_{n}')
save(fit(spin, 380), 'spin')

# drop Sirena Bonita leftovers
for old in ['sym_sirena', 'sym_guitar', 'sym_trumpet', 'sym_maracas', 'sym_accordion']:
    p = f'{O}/{old}.webp'
    if os.path.exists(p):
        os.remove(p)
print('ok')
