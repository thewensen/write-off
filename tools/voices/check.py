"""Listens to every recording with speech recognition and lists those whose words differ from the script, or that run on or stop short.
Usage: python check.py <folder of .wav files> [--drop]   (needs faster-whisper, librosa; HF_HUB_DISABLE_XET=1 helps behind a strict proxy). --drop deletes the doubtful ones, so record.py makes them again."""
import difflib, json, re, sys
from pathlib import Path
import librosa, numpy as np
from faster_whisper import WhisperModel
HERE, IN = Path(__file__).parent, Path(sys.argv[1]); m = WhisperModel('base.en', device='cpu', compute_type='int8', cpu_threads=4)
NUM = dict(zip('0 1 2 3 4 5 6 7 8 9 10 11 12'.split(), 'zero one two three four five six seven eight nine ten eleven twelve'.split()))
def plain(t): return ''.join(NUM.get(w, w) for w in re.findall(r"[a-z]+|\d+", t.lower().replace('’', '').replace("'", '').replace('88-d', 'eightyeightd').replace('8:14', 'eightfourteen')))
bad = n = 0; total = 0
for l in json.load(open(HERE / 'lines.json')):
    f = IN / f"{l['id']}.wav"
    if not f.exists(): continue
    a, _ = librosa.load(f, sr=16000); n += 1; s = len(a) / 16000; total += s
    heard = ' '.join(x.text.strip() for x in m.transcribe(a, beam_size=3, language='en')[0])
    near = difflib.SequenceMatcher(None, plain(l['text']), plain(heard), autojunk=False).ratio(); pace = len(l['text']) / s
    if near < 0.84 or pace > 26 or pace < 5.5 and s > 2.5 or np.abs(a).max() < .05:
        bad += 1; print(f"{l['voice']:10} {near:.2f} {s:.1f}s {pace:.0f}/s | {l['text']} | {heard}", flush=True)
        if '--drop' in sys.argv: f.unlink()
print(n, 'checked,', bad, 'doubtful,', round(total / 60, 1), 'minutes')
