# Voices

Every line is spoken by an invented voice, made with Qwen3-TTS (Apache 2.0). No real person was copied: the VoiceDesign model made each voice from the description in `cast.json`, and the clip it gave is in `ref/`. The Base model then reads every line in that one voice, so a person always sounds the same.

After adding or changing lines:

    npx vitest run --dir scripts lines      # lists every spoken line in lines.json
    python tools/voices/record.py <model folder> <wav folder>   # records only what is missing from the wav folder
    python tools/voices/check.py <wav folder> --drop            # speech recognition compares each with its text
    python tools/voices/pack.py <wav folder>                    # tools/voices/lines and seconds.json

`pack.py` keeps the recordings already in `lines/`. To record only new lines with an empty wav folder, add `--new` to `record.py`. Every build joins them into about 40 packs in `public/voices` (not in git) through `bundle.mjs`; the game fetches a pack when a line in it is about to be said, so **publish the `voices` folder of `dist` together with `index.html`**. A line with no recording still works: its words show and the radio clicks.

To change a voice, replace its clip in `ref/` and its words in `cast.json`, then record all its lines again. Models: huggingface.co/Qwen, `Qwen3-TTS-12Hz-1.7B-VoiceDesign` and `Qwen3-TTS-12Hz-1.7B-Base`.
