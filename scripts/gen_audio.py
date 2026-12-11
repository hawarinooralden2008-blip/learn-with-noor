#!/usr/bin/env python3
"""Generate pronunciation clips (mp3, mono 22 kHz, 32 kbps) with Piper.

Words: every word on the site (book + films + examples) plus the common
dictionary headwords (wordfreq zipf >= 4.5). Files land in
public/audio/<first two chars of the slug>/<slug>.mp3, which is exactly the
path src/audio.ts builds in the page.

Usage: python3 gen_audio.py [start] [count]
"""
import io, json, os, re, subprocess, sys, time

VOICE = '/tmp/voices/en_US-lessac-medium.onnx'
OUT = '/downloads/learnnoor/public/audio'
WORDS = '/tmp/voices/words.json'


def clean(w: str) -> str:
    w = re.sub(r'\([^)]*\)', ' ', w)
    w = re.sub(r'\s+', ' ', w).strip(' ,.;:')
    return w


def slug(w: str) -> str:
    s = w.lower().replace("'", '').replace('’', '')
    s = re.sub(r'[^a-z0-9]+', '_', s).strip('_')
    return s


def build_list():
    site = []
    for f in ('/downloads/learnnoor/src/data.ts', '/downloads/learnnoor/src/book.ts'):
        s = open(f, encoding='utf-8').read()
        site += [m.group(1) for m in re.finditer(r'word:\s*"([^"]+)"', s)]
    site = [clean(w) for w in site]

    from wordfreq import zipf_frequency
    common = []
    for p in os.listdir('/downloads/learnnoor/public/dict'):
        if not p.endswith('.json') or p == 'meta.json':
            continue
        for w in json.load(open(f'/downloads/learnnoor/public/dict/{p}', encoding='utf-8')):
            if zipf_frequency(w, 'en') >= 4.5:
                common.append(w)
    allw = {}
    for w in site:
        s = slug(w)
        if s and 1 <= len(w) <= 40:
            allw.setdefault(s, w)
    for w in common:
        s = slug(w)
        if s and 1 <= len(w) <= 40:
            allw.setdefault(s, w)
    items = sorted(allw.items())
    json.dump(items, open(WORDS, 'w', encoding='utf-8'), ensure_ascii=False)
    print('words', len(items), 'site', len(set(slug(clean(w)) for w in site)))
    return items


def main():
    if not os.path.exists(WORDS):
        build_list()
    items = json.load(open(WORDS, encoding='utf-8'))
    start = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    count = int(sys.argv[2]) if len(sys.argv) > 2 else len(items)
    from piper import PiperVoice
    voice = PiperVoice.load(VOICE)
    t0 = time.time()
    made = 0
    for s, w in items[start:start + count]:
        d = os.path.join(OUT, s[:2] if len(s) > 1 else s[0] + '_')
        path = os.path.join(d, s + '.mp3')
        if os.path.exists(path) and os.path.getsize(path) > 800:
            continue
        os.makedirs(d, exist_ok=True)
        chunks = list(voice.synthesize(w))
        pcm = b''.join(c.audio_int16_bytes for c in chunks)
        if not pcm:
            continue
        subprocess.run(
            ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
             '-f', 's16le', '-ar', '22050', '-ac', '1', '-i', 'pipe:0',
             '-c:a', 'libmp3lame', '-b:a', '32k', '-ac', '1', '-ar', '22050',
             '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse',
             path],
            input=pcm, check=False)
        made += 1
    print('made', made, 'in', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
