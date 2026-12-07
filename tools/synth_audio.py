# Synthesizes all original audio for Sirena Bonita: Fiesta Cash.
# Mariachi-flavored: trumpet lead, vihuela-style strums, guitarron bass,
# maraca shaker. Output: public/assets/audio/*.mp3 (+ .ogg for loops).
import subprocess
import wave

import numpy as np

SR = 44100
OUT = 'public/assets/audio'
rng = np.random.default_rng(11)


def t(d):
    return np.arange(int(SR * d)) / SR


def nf(m):
    return 440 * 2 ** ((m - 69) / 12)


def env(n, a=0.005, r=0.2):
    x = np.ones(n)
    A = int(a * SR)
    if A:
        x[:A] = np.linspace(0, 1, A)
    R = min(int(r * SR), n)
    x[-R:] *= np.linspace(1, 0, R) ** 2
    return x


def pluck(f, d, decay=3.0):
    tt = t(d)
    s = np.zeros_like(tt)
    for k, a in enumerate([1, .5, .3, .18, .1, .06]):
        s += a * np.sin(2 * np.pi * f * (k + 1) * tt) * np.exp(-tt * decay * (1 + k * 0.7))
    return s * np.minimum(1, tt * 400)


def trumpet(f, d):
    tt = t(d)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * tt) * np.minimum(1, tt * 6)
    ph = 2 * np.pi * f * np.cumsum(vib) / SR
    s = np.zeros_like(tt)
    for k in range(1, 9):
        s += np.sin(k * ph + 0.2 * np.sin(2 * np.pi * 5 * tt)) / k ** 0.95
    return s * np.minimum(1, tt * 30) * np.exp(-tt * 0.55)


def bell(f, d, decay=2.5):
    tt = t(d)
    s = np.zeros_like(tt)
    for r, a in [(1, 1), (2.76, .5), (5.4, .25), (8.9, .12)]:
        s += a * np.sin(2 * np.pi * f * r * tt) * np.exp(-tt * decay * r ** 0.5)
    return s * np.minimum(1, tt * 800)


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def maraca(d=0.09):
    x = noise(d)
    x = np.diff(np.concatenate([[0], x]))  # crude high-pass
    return x * np.exp(-t(d) * 55)


def drum(d=0.4, f0=120, f1=45):
    tt = t(d)
    f = f1 + (f0 - f1) * np.exp(-tt * 25)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9)


def lp(x, a=0.1):
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a * (x[i] - acc)
        y[i] = acc
    return y


def norm(x, peak=0.9):
    m = np.abs(x).max() or 1
    return x / m * peak


def mix(total, parts):
    out = np.zeros(int(SR * total))
    for start, sig, g in parts:
        i = int(start * SR)
        n = min(len(sig), len(out) - i)
        if n > 0:
            out[i:i + n] += sig[:n] * g
    return out


def save(name, x, br='96k'):
    x = np.clip(x, -1, 1)
    pcm = (x * 32767).astype(np.int16)
    p = f'/tmp/{name}.wav'
    with wave.open(p, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p,
                    '-codec:a', 'libmp3lame', '-b:a', br, f'{OUT}/{name}.mp3'], check=True)
    if name in ('music', 'reel_loop'):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p,
                        '-codec:a', 'libvorbis', '-q:a', '4', f'{OUT}/{name}.ogg'], check=True)
    print(name)


def strum(chord, d=0.5, g=0.16):
    return [(i * 0.014, pluck(nf(m), d, decay=5), g) for i, m in enumerate(chord)]


# ---------- music loop: 8 bars of son-style mariachi in G major ----------
bpm = 132
beat = 60 / bpm
bars = 8
L = bars * 4 * beat
# G  C  D  G | G  C  D  G   (roots + chord tones)
prog = [([43, 47, 50, 55, 59, 62], 43), ([48, 52, 55, 60, 64], 48),
        ([50, 54, 57, 62, 66], 50), ([43, 47, 50, 55, 59, 62], 43)] * 2
parts = []
# trumpet melody (midi, eighth-note grid, 0 = rest)
mel = [74, 0, 71, 74, 79, 0, 74, 71, 72, 0, 76, 72, 79, 0, 76, 72,
       74, 0, 78, 74, 81, 0, 78, 74, 79, 0, 74, 71, 67, 0, 0, 0,
       74, 0, 71, 74, 79, 0, 74, 71, 72, 0, 76, 79, 84, 0, 79, 76,
       78, 0, 74, 78, 81, 0, 78, 74, 79, 0, 0, 0, 79, 0, 0, 0]
for i, m in enumerate(mel):
    if m:
        parts.append((i * beat / 2, trumpet(nf(m), beat * 0.95), 0.16))
        parts.append((i * beat / 2, trumpet(nf(m - 12), beat * 0.95), 0.05))
for b, (chord, root) in enumerate(prog):
    bt = b * 4 * beat
    for off, g in [(0, 1.0), (1.5, 0.7), (2, 0.9), (3.5, 0.7)]:
        for s0, sig, gg in strum(chord, 0.45, 0.11 * g):
            parts.append((bt + off * beat + s0, sig, gg))
    for off, note in [(0, root - 12), (1, root - 5), (2, root - 12), (3, root - 5)]:
        parts.append((bt + off * beat, pluck(nf(note), beat * 1.4, decay=2.2), 0.5))
    for i in range(16):
        parts.append((bt + i * beat / 4, maraca(), 0.16 if i % 2 == 0 else 0.09))
save('music', norm(mix(L, parts), 0.68), br='112k')

# ---------- SFX ----------
d = 0.45
tt = t(d)
f = 300 + 1500 * tt / d
ws = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.2 + lp(noise(d), 0.2) * 0.8
save('spin', norm(ws * env(len(tt), 0.01, 0.25) +
                  mix(d, [(i * 0.05, maraca(), 0.5) for i in range(6)]), 0.8))
save('reel_loop', norm(mix(1.0, [(i * 0.0625, maraca(0.05), 0.7) for i in range(16)]), 0.5))
save('reel_stop', norm(mix(0.25, [(0, drum(0.25, 180, 60), 1), (0, pluck(nf(55), 0.2, 8), 0.5)]), 0.85))
save('coin_land', norm(mix(0.6, [(0, bell(1568, 0.6, 6), 1), (0, bell(2093, 0.5, 7), 0.5)]), 0.8))
save('coin_collect', norm(mix(0.35, [(0, bell(1760, 0.3, 9), 1), (0.05, bell(2349, 0.3, 9), 0.8)]), 0.8))
save('win_small', norm(mix(0.9, [(i * 0.11, trumpet(nf(m), 0.5), 0.5)
                                 for i, m in enumerate([67, 71, 74, 79])]), 0.8))
parts = [(i * 0.09, trumpet(nf(m), 0.6), 0.45)
         for i, m in enumerate([67, 71, 74, 79, 83, 86, 91])]
parts += [(s0 + 0.63, sig, gg) for s0, sig, gg in strum([55, 59, 62, 67, 71], 1.2, 0.2)]
parts += [(i * 0.05, maraca(), 0.3) for i in range(24)]
save('win_big', norm(mix(3.0, parts), 0.9))
chords = [[67, 71, 74], [72, 76, 79], [74, 78, 81], [79, 83, 86]]
parts = [(0, drum(0.6, 90, 40), 1)]
for i, c in enumerate(chords):
    for m in c:
        parts.append((0.15 + i * 0.42, trumpet(nf(m), 1.6 if i < 3 else 2.6), 0.3))
    parts.append((0.15 + i * 0.42, drum(0.4, 130, 55), 0.6))
for j in range(30):
    parts.append((1.9 + j * 0.06, bell(rng.uniform(1800, 3800), 0.4, 10), 0.16))
save('jackpot', norm(mix(5.0, parts), 0.92), br='128k')
parts = [(i * 0.09, trumpet(nf(m), 0.55), 0.45) for i, m in enumerate([62, 67, 71, 74, 79, 86])]
parts += [(0.55 + s0, sig, gg) for s0, sig, gg in strum([55, 59, 62, 67], 1.4, 0.2)]
parts += [(i * 0.045, maraca(), 0.35) for i in range(30)]
save('bonus_trigger', norm(mix(3.0, parts), 0.9))
d = 0.8
n = noise(d)
crack = np.zeros_like(n)
for k in range(14):
    s = int(rng.uniform(0, 0.45) * SR)
    L2 = int(rng.uniform(0.01, 0.05) * SR)
    crack[s:s + L2] += n[s:s + L2] * rng.uniform(0.4, 1)
crack += lp(noise(d), 0.03) * 3 * np.exp(-t(d) * 4)
save('lightning', norm(crack * env(len(crack), 0.001, 0.3), 0.8))
print('ok')
