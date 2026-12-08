# Film-scene cards: verified clip ledger

State: 63 of 69 film cards have a verified clip (build stamp 3:26م, 8 December).
Still without a clip (6): 1289 volunteer, 1293 walk, 1304 way, 1327 whole, 1339 wish, 1342 wizard.
These words are free to be swapped (user: "مش هتفرق الكلمة أي"), so any common word verified in a clip can take their slot.

## Verified clips (word -> youtube id @ second)

The Lion King, HPKCTSQYGHg (275s, caption track read in full):
- son @178 "You are my son and the one true King."
- prepared @78 (-X0dxn40r_c, separate clip)
- try @50 "Try not to make a sound."
- serious @44 "Oh, no, sire, you can't be serious."
- responsibility @138 "Because it's your responsibility!"
- past @66 "You gotta put your past behind you."
- kingdom @214 "Besides, this is my kingdom."
- alive @114 "You've been alive all this time."
- worry @136 "So why worry?"
- need @128 "No one needs me."
- fight @216 "If I don't fight for it, who will?"
- believe @204 "I can't believe it."
- repeat @84 "Repeat after me, hakuna matata."
- sometimes @132 "Sometimes bad things happen."
- return @202 "The King has returned."
- mean @208 "What do you mean?"
- place @168 "You must take your place in the circle of life."
- inside @162 "Look inside yourself, Simba."
- become @164 "You are more than what you have become."
- find @198 "You won't find him here."
- thought @194 "I thought he was with you."
- lesson @80 "Then maybe you need a new lesson." (unused)
- ground @38 "OK, stay low to the ground, right, yeah." (unused, awkward line)
- sound @50 "Try not to make a sound." (unused, same line as try)
- forget @156 "You have forgotten who you are and so have forgotten me." (unused)

Forrest Gump, x2-MCPa_3rU (162s):
- run @24 "Run, forrest!"
- wind @82 "I could run like the wind blows."
- hurry @12 "Run away! Hurry!"
- away @12 same line (unused)
- believe @78 "Now, you wouldn't believe if I told you..." (unused)

Other verified: mischief @116 and swear @64 on vNc43oKqQzg; snowman @10 on bs5mmHzjVsM; truth @43 on 9FnO3igOkOk.

## Method that works

1. Open the embed in the cloud browser: https://www.youtube.com/embed/<id>?autoplay=1&mute=1&start=0&cc_load_policy=1 , wait ~12s.
2. execute-js with background=true: read `#movie_player`.getDuration(), then loop `seekTo(t,true)`, sleep 330ms, collect `.ytp-caption-segment` text, dedupe.
3. Collect with `--collect-handle jsjob-N` after ~55s.

## What fails

- The caption endpoint /api/timedtext and ytInitialPlayerResponse return 200 with an empty body. Do not rely on them.
- Many clips never initialise in the embed: getDuration() returns 0 and no captions appear. Seen on -X0dxn40r_c, vNc43oKqQzg, 9FnO3igOkOk, bs5mmHzjVsM, lzWJiZP7j6o, rWiyJXywKwc, NLjX5gcmVfc. Retry a clip once, then move on.
- Official Harry Potter / LOTR clips are embed-blocked by WMG.
- Tabs 2 and 3 in the cloud browser often return nothing even when the script is identical to tab 1; scan one tab at a time and treat a 0-line result as "this clip did not load", not as "no captions".

## Update, 4:38م 8 December

All film cards now have a verified clip: 69 -> 75 -> 81 -> 89 cards, live stamp "نسخة 8 ديسمبر · 4:38م".

New captioned clip found: Shrek, oj1K77OeNns (188s, Binge Society "This swamp needs draining"). Words used from it:
swamp @72, house @22, move @76, bed @12, know @106, invited @92, privacy @44, signs @38, terrifying @40,
attention @132, land @142, road @166, whistle @174, look @88, hear @158, anyone @114, singing @172.

Also added from The Lion King HPKCTSQYGHg: lesson @80, sound @50, life @120, remember @176, help @142,
nothing @134, seen @192, gone @206. From Forrest Gump x2-MCPa_3rU: away @12.

### Better scanning method (works)
On the WATCH page (not the embed), with the player loaded:
  const pl=document.querySelector("#movie_player");
  pl.getOption("captions","tracklist").length   // 0 means no captions at all -> skip the clip
  pl.setOption("captions","track",{languageCode:"en"});
then seek loop (seekTo + 330ms + read .ytp-caption-segment). This gave 72 lines on the Shrek clip where the embed method gave 0.

### Clips screened with NO caption track (do not retry)
Toy Story: QHY77szNHvM, nVeNlaUCa2E, VLWd8tzQhc0, U9avzS31kFQ, rWiyJXywKwc
Nemo: bB_8avdEfTM, eZnkIkQ45t0, NLjX5gcmVfc, y9FGsJ3PYVw
Frozen: AiX-WvMNDPc, e2Vj51JWOWs
Aladdin: a1XML8RN1lI, 4Nsnx3uAJcE
Shrek others: a9a3pwQ-Jsk, em9lziI07M4, lzWJiZP7j6o (15s)

### Next
Need new captioned clips for film variety. Best bet: Binge Society "Scene (HD CLIP)" uploads (they had captions), and screening via the tracklist check above before spending time on a scan.
