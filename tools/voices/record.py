"""Records every line in lines.json that has no recording yet, each in the one fixed voice of whoever says it.
Usage: python record.py <folder of Qwen3-TTS-12Hz-1.7B-Base> <folder for the .wav files> [how many at once]   (needs qwen-tts; about 3 s of work per second of speech on 4 cores)
Then: python pack.py <that folder>.  README.md has the whole story."""
import json, re, sys, time
from pathlib import Path
import soundfile as sf, torch
from qwen_tts import Qwen3TTSModel

NEW = '--new' in sys.argv and (sys.argv.remove('--new') or True)  # skip what public/voices already has
HERE, OUT = Path(__file__).parent, Path(sys.argv[2]); OUT.mkdir(exist_ok=True)
AT_ONCE = int(sys.argv[3]) if len(sys.argv) > 3 else 10
cast = json.load(open(HERE / 'cast.json')); lines = json.load(open(HERE / 'lines.json'))
# How to say what is written for the eye.
SAY = [(r'88-D', 'eighty-eight D'), (r'\b8:14\b', 'eight fourteen'), (r'’', "'"), (r'"', '')]
def say(t):
    for a, b in SAY: t = re.sub(a, b, t)
    return t
torch.set_num_threads(4)
model = Qwen3TTSModel.from_pretrained(sys.argv[1], device_map='cpu', dtype=torch.bfloat16)
start = time.time()
for voice, c in cast.items():
    todo = sorted((l for l in lines if l['voice'] == voice and not (OUT / f"{l['id']}.wav").exists() and not (NEW and (HERE.parents[1] / 'public/voices' / f"{l['id']}.mp3").exists())), key=lambda l: len(l['text']))
    if not todo: continue
    ref = model.create_voice_clone_prompt(str(HERE / 'ref' / f'{voice}.mp3'), c['says'])
    for i in range(0, len(todo), AT_ONCE):
        some = todo[i:i + AT_ONCE]; torch.manual_seed(int(sys.argv[4]) if len(sys.argv) > 4 else 7)
        longest = max(len(l['text']) for l in some)
        wavs, rate = model.generate_voice_clone(text=[say(l['text']) for l in some], language=['English'] * len(some), voice_clone_prompt=ref * len(some), max_new_tokens=60 + longest * 2)
        for l, w in zip(some, wavs): sf.write(OUT / f"{l['id']}.wav", w, rate)
        print(voice, i + len(some), 'of', len(todo), round(time.time() - start), 's', flush=True)
