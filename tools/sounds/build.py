"""Cuts, layers and levels the recordings in RECIPE into one small file: src/assets/sounds.mp3, with src/assets/sounds.json saying where each sound is.
Usage: python3 tools/sounds/build.py <Free Firearm Library folder> <CC0-Public-Domain-Sounds folder>   (needs ffmpeg, numpy, scipy)
Where the recordings come from: tools/sounds/SOURCES.md. All are CC0."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

RATE = 32000
GUNS, CC0 = map(Path, sys.argv[1:3])
HERE = Path(__file__).resolve().parents[2] / 'src/assets'
P, M = GUNS / 'Prepared SFX', GUNS / 'Master Tracks'
W, S, I, R = CC0 / 'warfork-cc0/sounds', CC0 / 'sci-fi-sounds/Audio', CC0 / 'kenney_impactsounds/Audio', CC0 / 'kenney_rpgaudio/Audio'
SM, TB, WH = CC0 / 'bb - Smol Mechanisms (May 2021)', CC0 / 'bb - Toolbox Rummaging (Sept 2021)', CC0 / 'Micro Pack - Organic Wooshes'
A = CC0 / 'beast_or_animal'

def L(path, gain=1.0, at=0.0, skip=None, speed=1.0, low=None, high=None, n=0, length=9.0):
    """One layer. skip: seconds into the file, or None to start on the n-th loud moment."""
    return dict(path=path, gain=gain, at=at, skip=skip, speed=speed, low=low, high=high, n=n, length=length)

def shot(path, n, length, thump, bite=1.0):
    """A recorded shot is thin up close, so put some weight under it."""
    return length, [L(path, bite, n=n), L(S / 'explosionCrunch_000.ogg', thump, speed=1.25, low=900), L(I / 'impactSoft_heavy_000.ogg', thump, speed=1.1)]

RECIPE = {  # name: (seconds, layers, loudness)
    'pistol0': (*shot(P / '1911/A_42P.wav', 0, .6, .4), 1), 'pistol1': (*shot(P / '1911/A_34P.wav', 0, .6, .4), 1),
    'rifle0': (*shot(P / 'AR-15/D_32P.wav', 0, .5, .35), 1), 'rifle1': (*shot(P / 'AR-15/D_24P.wav', 0, .5, .35), 1), 'rifle2': (*shot(P / 'AR-15/D_32P.wav', 1, .5, .35), 1),
    'shotgun0': (*shot(P / 'Nova/O_17P.wav', 0, .85, .7), 1), 'shotgun1': (*shot(P / 'Nova/O_21P.wav', 0, .85, .7), 1),
    'pump': (.75, [L(M / 'Nova/O_6.wav', length=.75)], .5),
    'rail': (1.2, [L(P / 'Tikka/W_24P.wav', 1), L(W / 'weapons/electrobolt_strong.ogg', .6), L(S / 'lowFrequency_explosion_001.ogg', .5)], 1),
    'launcher': (.9, [L(W / 'weapons/grenlaunch_strong.ogg'), L(I / 'impactPlate_heavy_000.ogg', .4)], .9),
    'cannon': (.45, [L(S / 'laserLarge_001.ogg', .5, speed=1.2), L(P / 'AR-15/D_32P.wav', .7)], .8),
    'magOut': (.4, [L(M / 'AK-47/C_11.wav')], .5), 'magIn': (.4, [L(M / 'AK-47/C_10.wav')], .6), 'slide': (.45, [L(M / '1911/A_17.wav')], .6), 'dry': (.25, [L(M / '1911/A_19.wav')], .45),
    'cock': (.8, [L(M / 'AK-47/C_14.wav')], .5), 'draw': (.45, [L(R / 'cloth1.ogg', .6), L(R / 'metalLatch.ogg', .5, at=.13)], .4),
    'flesh0': (.3, [L(I / 'impactPunch_medium_000.ogg'), L(W / 'weapons/blade_hitflsh1.ogg', .25)], .6), 'flesh1': (.3, [L(I / 'impactPunch_medium_001.ogg'), L(W / 'weapons/blade_hitflsh3.ogg', .25)], .6),
    'crit': (.32, [L(I / 'impactMetal_light_000.ogg', .7), L(I / 'impactGlass_light_000.ogg', .5), L(I / 'impactPunch_medium_001.ogg', .6)], .7),
    'kill': (.5, [L(I / 'impactPunch_heavy_000.ogg'), L(I / 'impactPlate_medium_000.ogg', .4), L(TB / 'Good Thunk.wav', .4)], .8),
    'metal0': (.3, [L(I / 'impactMetal_medium_000.ogg')], .6), 'metal1': (.45, [L(I / 'impactMetal_heavy_001.ogg'), L(I / 'impactPlate_heavy_000.ogg', .5)], .8), 'ric': (.4, [L(W / 'weapons/ric2.ogg')], .5),
    'boom0': (1.7, [L(W / 'weapons/rocket_strong_explosion.ogg'), L(S / 'explosionCrunch_003.ogg', .7)], 1), 'boom1': (1.1, [L(W / 'weapons/gren_strong_explosion1.ogg', .8), L(S / 'explosionCrunch_001.ogg', .7)], 1),
    'thud': (.6, [L(I / 'impactMining_000.ogg'), L(I / 'impactSoft_heavy_001.ogg', .7)], .9), 'heart': (.3, [L(I / 'impactSoft_heavy_001.ogg', speed=.8, low=160)], .8),
    'zap': (.3, [L(S / 'laserSmall_002.ogg', .6), L(W / 'weapons/laser_hit1.ogg'), L(W / 'weapons/laser_hit2.ogg', .9, at=.08)], .6),
    'shield': (.5, [L(S / 'forceField_002.ogg', .8), L(I / 'impactGlass_medium_001.ogg', .7)], .7),
    'charge': (1.2, [L(W / 'weapons/electrobolt_hum.ogg')], .6), 'click': (.1, [L(SM / 'Click Button 2.wav')], .5),
    'growl': (1.0, [L(A / 'Growl 2.wav', skip=.2)], .7), 'chitter': (.55, [L(SM / 'Jagged Scissors 2.wav', high=900)], .5),
    'servo': (.5, [L(W / 'movers/door_start.ogg')], .6), 'keys': (.45, [L(SM / 'Cable Coiler 3.wav')], .5),
    'whoosh': (.35, [L(WH / 'Swish 3.wav')], .5), 'swish': (.3, [L(WH / 'Swish 1.wav')], .5), 'cloth': (.35, [L(R / 'cloth2.ogg')], .4), 'hook': (.5, [L(R / 'metalLatch.ogg'), L(TB / 'Pull Tape 1.wav', .8, at=.06)], .6),
    'coins': (.45, [L(R / 'handleCoins.ogg')], .5), 'pickup': (.5, [L(W / 'items/weapon_pickup.ogg')], .6), 'ratchet': (.6, [L(SM / 'Ratchet Harsh 1.wav')], .5), 'drawer': (.45, [L(M / 'AR-15/D_4.wav')], .5),
    'bell': (1.4, [L(I / 'impactBell_heavy_000.ogg')], .7), 'radio': (.16, [L(W / 'weapons/laser_hit0.ogg', .3, low=3500, high=500), L(SM / 'Click Button 1.wav', .7)], .35),
    'step0': (.16, [L(I / 'footstep_grass_000.ogg')], .45), 'step1': (.16, [L(I / 'footstep_grass_001.ogg')], .45), 'step2': (.16, [L(I / 'footstep_grass_002.ogg')], .45), 'step3': (.16, [L(I / 'footstep_grass_003.ogg')], .45),
    'hatch': (.9, [L(W / 'movers/door_stop.ogg')], .6), 'rebuild': (.8, [L(W / 'world/player_respawn.ogg')], .7),
    'engine': (2.0, [L(S / 'spaceEngineLarge_001.ogg', .7, skip=.5), L(S / 'thrusterFire_001.ogg', .5, skip=.5)], .6),  # loops
}
LOOPS = {'engine': .5}

cache = {}
def load(path):
    if path not in cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[path] = np.frombuffer(raw, np.float32).astype(float)
    return cache[path]

def moments(x):
    """Where each separate loud moment starts, in samples."""
    n = RATE // 1000; e = np.abs(x[:len(x) // n * n]).reshape(-1, n).max(1); out = []; last = -10 ** 6
    for i in np.flatnonzero(e > e.max() * .25):
        if i - last > 400: out.append(i)
        last = i
    return [max(0, i * n - n) for i in out]

def layer(l, size):
    x = load(l['path'])
    a = int(l['skip'] * RATE) if l['skip'] is not None else moments(x)[l['n']]
    x = x[a:a + int((min(size / RATE, l['length']) + .1) * l['speed'] * RATE)]
    if l['speed'] != 1: x = resample_poly(x, 100, round(100 * l['speed']))
    for kind in ('low', 'high'):
        if l[kind]: x = sosfilt(butter(2, l[kind], kind, fs=RATE, output='sos'), x)
    x = x / (np.abs(x).max() + 1e-9) * l['gain']; at = int(l['at'] * RATE); out = np.zeros(size); x = x[:size - at]; out[at:at + len(x)] = x
    return out

def make(name, seconds, layers, loud):
    over = LOOPS.get(name, 0); size = int((seconds + over) * RATE); x = sum(layer(l, size) for l in layers)
    x = np.tanh(1.6 * x / np.abs(x).max()) / np.tanh(1.6)  # denser, as a close shot is
    if over:  # fold the end over the start, so it can go round without a seam
        k = int(over * RATE); r = np.sqrt(np.linspace(0, 1, k)); x[:k] = x[:k] * r + x[-k:] * r[::-1]; x = x[:-k]
    else:
        k = int(min(.5, seconds * .5) * RATE); x[-k:] *= np.linspace(1, 0, k) ** 2; x[:16] *= np.linspace(0, 1, 16)
    return x / np.abs(x).max() * loud * .9

pad = lambda s: np.zeros(int(s * RATE))
mark = pad(.2); mark[1600:1616] = .95  # the game looks for this click, since decoders add different amounts of silence in front
parts, where, t = [mark], {}, len(mark)
for name, (seconds, layers, loud) in RECIPE.items():
    x = make(name, seconds, layers, loud)
    if name in LOOPS: k = 1600; x = np.concatenate([x[-k:], x, x[:k]]); where[name] = [round((t + k - 1600) / RATE, 4), seconds]
    else: where[name] = [round((t - 1600) / RATE, 4), round(len(x) / RATE, 3)]
    parts += [x, pad(.06)]; t += len(x) + len(parts[-1])
x = np.concatenate(parts); HERE.mkdir(exist_ok=True)
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '80k', str(HERE / 'sounds.mp3')], input=x.astype(np.float32).tobytes(), check=True)
(HERE / 'sounds.json').write_text(json.dumps(where) + '\n')
print(f'{len(where)} sounds, {len(x) / RATE:.1f} s, {(HERE / "sounds.mp3").stat().st_size // 1024} KB')
