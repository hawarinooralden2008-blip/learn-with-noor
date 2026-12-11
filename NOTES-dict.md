# القاموس — how the dictionary section was built

Added 11 Dec 2026, at Noor's request: he wanted every English word in the site.

## What is live

A separate «القاموس» page (button under the search controls, `src/dict.tsx`).
It is not mixed into the book words or his study list.

- 190,765 headwords: 93,543 with at least one Arabic meaning, 97,222 with an
  English definition only.
- Search fetches one small file per two-letter prefix from `public/dict/`, so
  opening the page downloads no data. `co.json` is the biggest shard (474 KB
  raw / ~145 KB gzipped); `ex.json` is 81 KB raw / 25 KB gzipped.
- Missing word → «مش لاقي الكلمة» plus up to 8 near matches from the same shard.
- Plural / -ed / -ing forms fall back to the plain form ("apples" is a headword
  itself; "running" finds "run").
- Each result has a speaker button (browser English voice) and, when there is
  no Arabic, the English definition is read aloud too.

## Sources (licences must stay on the page — see `public/dict/LICENSE.txt`)

| source | what it gives | licence |
| --- | --- | --- |
| FreeDict English–Arabic 0.6.3 (ArabEyes) | Arabic meanings, 87,424 entries | GPL-2.0-or-later |
| Wiktionary English via kaikki.org | Arabic translations + definitions | CC BY-SA 4.0 |
| Princeton WordNet 3.0 | English definitions, part of speech, sense order | WordNet licence |

No paid dictionary was scraped or copied.

## Rebuilding

```
# inputs (not in the repo): /downloads/dictsrc/{eng-ara.tei, WNdb-3.0.tar.gz, kaikki-ar.jsonl}
python3 scripts/build-dict.py     # writes public/dict/*.json + meta.json
npm run build
```

`kaikki-ar.jsonl` is `zcat kaikki.org-dictionary-English.jsonl.gz | grep -F '"code": "ar"'`
from https://kaikki.org/dictionary/English/ (534 MB compressed, 3.4 GB raw).

## Known gaps

- Words that have neither an Arabic meaning nor a WordNet/Wiktionary definition
  are not included (about 1M Wiktionary-only headwords, mostly inflections,
  names and technical terms).
- Arabic glosses come from two sources with different styles; some entries have
  several near-duplicates, and a few are wrong (Wiktionary noise).
- WordNet sense order is by frequency, so occasionally the definition shown is
  not the everyday sense.

## Pronunciation clips (11 Dec 2026)

Noor said «مشكلة مفيش صوت»: the site relied on the phone's speech voices and his
iPhone played nothing. Now every word has a real mp3 clip.

- 13,512 clips: every word on the site (book + films + examples, 2,581 distinct)
  plus the common dictionary headwords (wordfreq zipf >= 4.5).
- Piper (en_US-lessac-medium, neural, offline) -> mp3 mono 22.05 kHz 32 kbps,
  silence trimmed. Total ~41 MB, average 3 KB, biggest 6.5 KB.
- Path: `public/audio/<first two chars>/<slug>.mp3`, slug = lowercase, apostrophes
  dropped, everything else non-alphanumeric -> `_`. `src/audio.ts` builds the same
  path, so keep the two in step.
- Playback: `playClip()` plays the file; `speechSynthesis` runs only when a clip
  is missing (a rare dictionary word). The sentence under a card is still spoken
  by the phone voice, not by a clip.
- Regenerate: `python3 scripts/gen_audio.py [start] [count]` (resumable, skips
  files already there). Voice model is not in the repo:
  https://huggingface.co/rhasspy/piper-voices (en/en_US/lessac/medium).
