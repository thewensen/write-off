"""Trims, levels and shrinks the recordings into tools/voices/lines, one small file per line, and writes how long each is to seconds.json. The build joins them (bundle.mjs).
Usage: python pack.py <folder of .wav files>   (needs ffmpeg). Files of lines that no longer exist are removed."""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
ROOT, IN = Path(__file__).resolve().parents[2], Path(sys.argv[1]); OUT = ROOT / 'tools/voices/lines'; OUT.mkdir(parents=True, exist_ok=True)
ids = [l['id'] for l in json.load(open(ROOT / 'tools/voices/lines.json'))]
CUT = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse'
def one(i):
    o = OUT / f'{i}.mp3'
    if (IN / f'{i}.wav').exists():
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', IN / f'{i}.wav', '-af', CUT + ',speechnorm=p=0.8:e=6,loudnorm=I=-17:TP=-1.5:LRA=11', '-ar', '24000', '-ac', '1', '-b:a', '48k', '-map_metadata', '-1', o], check=True)
    if not o.exists(): return None
    return i, round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', o], capture_output=True, text=True, check=True).stdout), 1)
with ThreadPoolExecutor(4) as p: done = dict(x for x in p.map(one, ids) if x)
for f in OUT.glob('*.mp3'):
    if f.stem not in done: f.unlink()
json.dump(done, open(ROOT / 'tools/voices/seconds.json', 'w'), separators=(',', ':'), sort_keys=True)
print(len(done), 'of', len(ids), 'lines,', round(sum(f.stat().st_size for f in OUT.glob('*.mp3')) / 1e6, 1), 'MB')
