# HANDOFF — Learn with Noor (موقع كلمات إنجليزي)

Written 9 Dec 2026 for whoever picks this up next. Read this before touching anything.

## What the site is

An English vocabulary site built for Noor, an Egyptian Thanaweya Amma student who reads Arabic and is weak in English. Two sections: words from famous films and cartoons, and the words of his book (Let's Hang Out, 3rd secondary) with their printed Arabic meanings. Plus accounts, a daily streak, friends, a streak bet, 1:1 chat, a friends leaderboard and a quiz.

Live site (the only one): https://hawarinooralden2008-blip.github.io/learn-with-noor/

## Repo and branches

GitHub repo: `hawarinooralden2008-blip/learn-with-noor` (public).

- `main` — the **built site**. GitHub Pages serves it from the repo root. Every deploy force-pushes a single commit built from `dist/`, so do not hand-edit `main`.
- `src` — the **source**: React 18 + Vite 5 + TypeScript. This is what you change.

The working copy used to build all of this lived at `/downloads/learnnoor` in the task sandbox; the `src` branch is that folder, committed.

```
npm install
npm run build      # vite build + SSR build + scripts/prerender.mjs  -> dist/
bash deploy-gh.sh "$(cat /home/sandbox/.vault/github-token-2ddc96/password)"
```

- `deploy-gh.sh <github-token>` copies `dist/` into a fresh git repo, force-pushes it to `main`, and enables Pages. It is idempotent.
- The GitHub token lives in the task sandbox vault at the path above. Never commit it and never paste it into a file that gets pushed.
- Pages publishes 45–55 s after the push. Check with:
  `curl -s https://hawarinooralden2008-blip.github.io/learn-with-noor/ | grep -o 'نسخة [^<]*'`
- Before every deploy, bump the stamp `<p className="ln-build">…</p>` in `src/App.tsx` (format «نسخة 9 ديسمبر · 8:53ص») so builds can be told apart. Noor reads it to know whether he has the new version.
- After every deploy, open the live site at **390 px** (cloud browser, `set-viewport --preset mobile`), check the thing you changed, and send a screenshot.

**Netlify is frozen.** It is not the live site. Do not deploy to it, do not delete it, do not republish or signpost the old File link.

## Supabase

Project id: `oylgugeykgbxfaqpgcud` — https://supabase.com/dashboard/project/oylgugeykgbxfaqpgcud

- URL and the **anon** key are in `src/board.ts`. Both are public by design (the browser needs them). There is no service key anywhere in the repo.
- The anon key cannot run DDL. Every schema change is applied by **Noor pasting a file into Dashboard → SQL Editor → Run**. Write each stage as a self-contained, re-runnable file with a check block at the end, hand it to him with one short Arabic line, and wait for his «تم» before deploying UI that depends on it.
- Stage files, in the order they were applied:

| file | what it adds |
| --- | --- |
| `supabase-trial-requests.sql` | word requests (`word_requests`, `request_word`, public list view) and the trial gift (`trial_codes`, `trial_sessions`, `app_settings`, `claim_trial_code`) |
| `supabase-owner-by-account.sql` / `supabase-owner-and-automint.sql` | `app_owners` allowlist + `is_owner()` + auto-minting of trial codes; the first account created becomes the owner |
| `trial-email-route-b.sql`, `functions/trial-email.ts` | optional trial-email delivery: either a Postgres trigger with `pg_net` (route B) or an Edge Function called `trial-email`. Only needed if the gift email is wanted |
| `supabase-friends-stage1.sql` | `friend_codes`, `friend_requests`, `friendships`, `blocks`, `study_days` + `my_friend_code`, `add_friend`, `my_requests`, `respond_request`, `my_friends`, `pair_streak`, `mark_studied`, `block_user`, `unblock_user` |
| `supabase-chat-stage2.sql` | 1:1 chat: `dm_messages`, `reports`, `are_friends`, `either_blocked`, `my_threads`, `dm_thread`, `send_dm`, `mark_thread_read`, `report_dm` |
| `supabase-bet-stage25.sql` | streak bet: `bets`, `bet_end_votes`, `today_cairo`, `bet_run`, `challenge_friend`, `respond_bet`, `vote_end_bet`, `settle_bet`, `cancel_bet`, `my_bets`; also redefines `mark_studied` and `pair_streak` |
| `supabase-chat-full.sql` | full chat on top of stage 2: `dm_typing`, media columns on `dm_messages`, the private `dm` storage bucket + policies, `chat_threads`, `chat_send`, `chat_thread`, `chat_delete`, `chat_typing_set`, `chat_typing_get` |
| `supabase-rank.sql` | `friends_board()` — me plus my friends ranked by points, for the «الترتيب» page |
| `supabase-quiz-pool.sql` | studied words on the account: `study_words` + `study_sync(words, missed)`. **Pasted by Noor 9 Dec** and verified the same day: a fresh sign-in on a clean browser got the account's 9 words back. The page still falls back to the phone copy if the call fails. |
| `supabase-groups.sql` | groups: `study_groups`, `group_members`, `group_messages`, `group_blocks`, `group_reports` + `create_group`, `join_group`, `group_leave`, `my_groups`, `group_people`, `group_chat`, `group_send`, `group_remove`, `group_block`, `group_report`, `group_streak`. Written and tested on a local Postgres 16. **Not pasted, and no page code uses it**: Noor said «فكك من الجروبات دلوقتي» on 9 Dec and asked for the dictionary instead. A draft UI (`src/groups.tsx` + group calls at the end of `src/board.ts`) was written but is deliberately uncommitted and not imported anywhere. Group streak rule: a day counts when at least two different members studied. |

- Tables that predate these stages and are **not** in the repo: `players` (id, user_id, name, score, streak, created_at, last_day), the public `board` view over it, and the score functions `start_player`, `reveal_word`, `claim_device`, `my_score`, `set_name`, `my_name`, `touch_streak`, `restore_streak`. They were created in the dashboard before the repo existed. `board` is the one public view: `id, name, score, streak`. **Points = one per word opened**, and `friends_board()` reads the same numbers the public leaderboard shows.
- Storage buckets: `dm` (private, chat photos and voice notes, path `<uid>/<file>`), plus whatever the trial gift uses.

## The dictionary (added 11 Dec 2026)

Noor asked for «كل كلمات الانجلش». It is a separate page, not mixed into the book words.

- `src/dict.tsx` — the search page. Button «📖 مش لاقي كلمة؟ دور في القاموس الكامل» sits under the search controls in the words view; `view === 'dict'`.
- `public/dict/*.json` — the data, one file per two-letter prefix (568 files, 15 MB total). `meta.json` carries the counts. Fetched on demand, so opening the page loads nothing.
- 190,765 headwords, 93,543 with Arabic, 97,222 English-only. Sources and licences are printed on the page and in `public/dict/LICENSE.txt`: FreeDict eng-ara 0.6.3 (GPL-2.0+), Wiktionary via kaikki.org (CC BY-SA 4.0), Princeton WordNet 3.0 (WordNet licence). **The attribution and licence block must stay on the page** — it is a licence condition, not decoration.
- `scripts/build-dict.py` regenerates the shards; `NOTES-dict.md` has the inputs and the known gaps.
- Page weight for one search at 390 px: index 4 KB + app.js 217 KB gzipped (unchanged, shared with the rest of the site) + one shard (25 KB for `ex`, 145 KB worst case for `co`).

## Sound (fixed 11 Dec 2026)

Noor reported «مشكلة مفيش صوت». The site used the phone's speech voices, and his iPhone has none for English, so nothing played. Every word now has a real mp3.

- `public/audio/<two letters>/<slug>.mp3` — 13,512 clips, ~41 MB total, average 3 KB, biggest 6.5 KB, mono 22.05 kHz 32 kbps.
- `src/audio.ts` — `clipUrl()` / `playClip()`; the speaker buttons play the file first and use `speechSynthesis` only when no clip exists. Keep the slug rules in `src/audio.ts` and `scripts/gen_audio.py` identical.
- Coverage: every word on the site plus dictionary headwords with wordfreq zipf >= 4.5. A rare dictionary word still falls back to the phone voice, and the example sentence under a card is still spoken by the phone voice.
- Regenerate with `scripts/gen_audio.py` (Piper voice en_US-lessac-medium, not in the repo).

## Where the content lives

- `src/data.ts` — **1387** general entries, ids `1`–`1387`, shape `{ id, word, meaning, line, lineAr, title, year, kind }`.
  - **92** of them are film/cartoon cards: `kind` is «فيلم» (29) or «كرتون» (63) and `title`/`year` name the film. Their `line` is a real quote that was checked against the clip itself (frame captions), never copied from a script site.
  - **1295** are `kind: 'مثال'` with a simple example sentence.
- `src/book.ts` — **1605** entries from his book, ids `5001`+, shape `{ id, word, pos, meaning, lesson, sec, def, eg, partial, alt }`. `meaning` is the Arabic **as printed in the book** — never guessed or improved. Only 27 have an `eg` example sentence.
- `src/photos/logo.png` — the popcorn logo (variant 4).
- Audio: there are **no audio files**. A word is spoken by the browser's speech synthesis (`speakIt` / `sayWord` in `src/App.tsx`), with the card's line as context.
- Video: **never hosted, never embedded as our own file.** A film card carries the YouTube id and the second (`sec`), and the card exposes exactly one control — a direct link `https://www.youtube.com/watch?v=<id>&t=<sec>s` («🎬 شوف المشهد»). An in-page modal exists but does not work for him under Lockdown Mode; do not make it the primary control.
- `NOTES-scenes.md` — how the film clips and their lines were found and checked.

## App shape (`src/`)

- `App.tsx` — the whole word list, search, letters, quiz-mode toggle, the account page («صفحتي»), the streak hero, the global leaderboard, and the view switch `words | me | rank`. The build stamp and `<Quiz />` are at the bottom.
- `board.ts` — every Supabase call (auth, score, streak, friends, chat, bets, rank).
- `extras.tsx` — trial gift, word requests, friends section, bet card.
- `chat.tsx` — the full chat UI (list, room, photos, voice, reply, delete, report).
- `rank.tsx` — the «الترتيب» page.
- `quiz.tsx` — «امتحن نفسك»: 10 questions max from the words that person opened (`lwn_heard`) or searched (`lwn_search`), 4 options, score at the end, misses weighted up in the next round (`lwn_quiz_miss`). All three keys are **localStorage, per device**. Below 4 studied words it shows «افتح كام كلمة الأول».
- `style.css` — everything visual. Chat classes are prefixed `lnc-`, quiz `ln-quiz-`, rank `ln-rk-` (they were prefixed to stop collisions with the word cards).

## Rules he set — do not break them

- **No phone number and no WhatsApp link anywhere on the site.** He said no twice.
- **Never host or embed film footage.** Only a link to a clip that was opened and confirmed.
- **Book meanings are the printed Arabic.** Never guess, never "improve".
- One video control per card, and it is the exact-second YouTube link.
- Logo is popcorn variant 4; cream/orange/red palette; short Egyptian Arabic copy; he reads Arabic only.
- No email shown publicly on the leaderboard.
- Netlify frozen (see above).
- He changes his mind fast and everything reaches him through the main agent's WhatsApp. Take the newest instruction, and check the live page at phone width after every publish.

## Open items he asked for, not built yet

1. **Groups** — invite-only, cap 20, owner can remove or block, any member can report, only members can read. Planned in that shape; no SQL written.
2. **Uploading his own words or a PDF of words, and quizzing from them.** Needs: a private storage bucket per user (`{uid}/file.pdf`) with an owner-only read rule and short-lived links; a server-side extractor (Edge Function) because text cannot be pulled reliably in the page; and a **review screen** where he confirms each word/meaning pair before it enters his quiz — mixed Arabic/English PDFs come out reversed or disconnected, scans give nothing, and the review is also what protects the printed-Arabic rule.
3. **Exam-style questions** (BUILT 9 Dec: the «زي الوزارة» tab in `src/exam.tsx` + a 244-question bank from the site's own sentences, `scripts/gen-exam-bank.mjs`; the ministry's Model 1 items are in it word for word). What is still missing is a sentence for each of the book's words:: a sentence with a blank and four options a/b/c/d. Size of the job as of 9 Dec: 1387 words already have a usable sentence (92 film lines, of which 16 are too short to blank, plus 1295 simple examples); **1576 book words have none** and need one written and checked each, roughly 45 batches of 30–40. Book entries carry `pos` so same-type options can be grouped; the general entries have no `pos` field yet.
4. **Quiz pool per account** — it is per device today. Moving it to the account (so it follows him to another phone) needs one small table and one paste.
5. **Voice recording in chat has never been tested with a real microphone** — the cloud browser has none. The upload path itself is proven with a real audio file.

## History worth knowing

- The «اسأل الدفتر» questions bot was built, removed, restored, and finally removed again at his request when the quiz replaced it (git `dea2869` on `src`). One revert brings it back.
- Stages 1, 2, 2.5, full chat and rank were each applied by him pasting the file; each was then verified by signing in through the API as a test account and by a 390 px screenshot.
- Two test accounts exist in his project for verifying friends, chat, bets and rank: `lwn.test1@example.com` and `lwn.test2@example.com`, and they are friends with each other. **Their passwords are deliberately not written here because this repo is public** — ask main for them. Sign out of the cloud browser after using them, and avoid giving them points: a test player shows up on his public leaderboard.
