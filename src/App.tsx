import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileButton, FileCard, TextField } from './ui';
import { topBoard, startPlayer, revealWord, claimDevice, myScore, myName, setName, checkName, touchStreak, restoreStreak, sb, authError, markStudied, type Row, type StreakInfo } from './board';
import { entries as general } from './data';
import { book, LESSONS } from './book';
import logo from './photos/logo.png';
import { TrialGift, WordRequest, Friends } from './extras';
import { Rank } from './rank';

type E = { id: number; word: string; meaning: string; line: string; lineAr: string; title: string; year: number; kind: string; book?: boolean; pos?: string; lesson?: string; sec?: string; def?: string; partial?: boolean; alt?: string[] };
const bookEntries: E[] = book.map(b => ({ id: b.id, word: b.word, meaning: b.meaning, line: b.eg, lineAr: '', title: '', year: 0, kind: 'كتابي', book: true, pos: b.pos, lesson: b.lesson, sec: b.sec, def: b.def, partial: b.partial, alt: b.alt }));
const entries: E[] = [...bookEntries, ...general];

const FEATURED: E[] = (() => {
    const seen: Record<string, boolean> = {};
    const out: E[] = [];
    for (const e of bookEntries) {
        if (e.sec !== 'key' || e.partial || !e.lesson || seen[e.lesson]) continue;
        seen[e.lesson] = true; out.push(e);
        if (out.length === 10) break;
    }
    return out;
})();

const FEATURED_FILM: E[] = entries.filter(e => !e.book && e.kind !== 'مثال').slice(0, 10);
const FEATURED_EX: E[] = entries.filter(e => e.kind === 'مثال').slice(0, 10);
const FRONT: E[] = [...FEATURED_FILM, ...FEATURED_EX];

function Sub({ line, word }: { line: string; word: string }) {
    const i = line.toLowerCase().indexOf(word.toLowerCase());
    if (i < 0) return <>{line}</>;
    return <>{line.slice(0, i)}<span className="ln-hit">{line.slice(i, i + word.length)}</span>{line.slice(i + word.length)}</>;
}

function Scribble() {
    return <svg className="ln-scribble" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8 C 30 1, 55 11, 90 5 S 160 2, 198 7" fill="none" stroke="#ff7b00" strokeWidth="4" strokeLinecap="round" /></svg>;
}

// Trial: scene button + speech only on cards listed here. Timestamps confirmed against the video's captions.
const SCENES: Record<number, { v: string; t: number }> = {
    1385: { v: 'oIbJcBxkszQ', t: 98 },
    1386: { v: 'oIbJcBxkszQ', t: 114 },
    1387: { v: 'oIbJcBxkszQ', t: 78 },
    1377: { v: 'HPKCTSQYGHg', t: 142 },
    1378: { v: 'HPKCTSQYGHg', t: 134 },
    1379: { v: 'HPKCTSQYGHg', t: 192 },
    1380: { v: 'HPKCTSQYGHg', t: 206 },
    1381: { v: 'oj1K77OeNns', t: 88 },
    1382: { v: 'oj1K77OeNns', t: 158 },
    1383: { v: 'oj1K77OeNns', t: 114 },
    1384: { v: 'oj1K77OeNns', t: 172 },
    1371: { v: 'oj1K77OeNns', t: 132 },
    1372: { v: 'oj1K77OeNns', t: 142 },
    1373: { v: 'HPKCTSQYGHg', t: 120 },
    1374: { v: 'HPKCTSQYGHg', t: 176 },
    1375: { v: 'oj1K77OeNns', t: 166 },
    1376: { v: 'oj1K77OeNns', t: 174 },
    1365: { v: 'x2-MCPa_3rU', t: 12 },
    1366: { v: 'HPKCTSQYGHg', t: 80 },
    1367: { v: 'oj1K77OeNns', t: 44 },
    1368: { v: 'oj1K77OeNns', t: 38 },
    1369: { v: 'HPKCTSQYGHg', t: 50 },
    1370: { v: 'oj1K77OeNns', t: 40 },
    1289: { v: 'oj1K77OeNns', t: 72 },
    1293: { v: 'oj1K77OeNns', t: 22 },
    1304: { v: 'oj1K77OeNns', t: 76 },
    1327: { v: 'oj1K77OeNns', t: 12 },
    1339: { v: 'oj1K77OeNns', t: 106 },
    1342: { v: 'oj1K77OeNns', t: 92 },
    859: { v: 'HPKCTSQYGHg', t: 84 },
    942: { v: 'HPKCTSQYGHg', t: 132 },
    972: { v: 'HPKCTSQYGHg', t: 202 },
    981: { v: 'HPKCTSQYGHg', t: 208 },
    1004: { v: 'HPKCTSQYGHg', t: 168 },
    1051: { v: 'HPKCTSQYGHg', t: 162 },
    1054: { v: 'HPKCTSQYGHg', t: 164 },
    1133: { v: 'x2-MCPa_3rU', t: 12 },
    1189: { v: 'HPKCTSQYGHg', t: 198 },
    1244: { v: 'HPKCTSQYGHg', t: 194 },
    1256: { v: 'HPKCTSQYGHg', t: 50 },
    1059: { v: 'HPKCTSQYGHg', t: 44 },
    408: { v: 'HPKCTSQYGHg', t: 138 },
    744: { v: 'HPKCTSQYGHg', t: 214 },
    768: { v: 'HPKCTSQYGHg', t: 114 },
    718: { v: 'HPKCTSQYGHg', t: 66 },
    795: { v: 'HPKCTSQYGHg', t: 136 },
    824: { v: 'HPKCTSQYGHg', t: 216 },
    923: { v: 'HPKCTSQYGHg', t: 204 },
    797: { v: 'HPKCTSQYGHg', t: 128 },
    1235: { v: 'HPKCTSQYGHg', t: 178 },
    983: { v: 'x2-MCPa_3rU', t: 82 },
    925: { v: '-X0dxn40r_c', t: 78 },
    1255: { v: '9FnO3igOkOk', t: 43 },
    759: { v: 'vNc43oKqQzg', t: 116 },
    1181: { v: 'vNc43oKqQzg', t: 64 },
    1024: { v: 'x2-MCPa_3rU', t: 24 },
    1114: { v: 'bs5mmHzjVsM', t: 10 },
    1184: { v: 'AsemWIZUk4k', t: 7 },
    62: { v: 'tYc2jQaM8gM', t: 42 },
    110: { v: '2I91DJZKRxs', t: 64 },
    164: { v: 'YL3w73MAuIM', t: 40 },
    51: { v: '8gcRTMr-rlg', t: 115 },
    15: { v: '84vIz1Pqx5I', t: 25 },
    32: { v: 'lJ83ILGA8yI', t: 185 },
    96: { v: 'Tbvj6DoIBtM', t: 5 },
    226: { v: 'YVVTZgwYwVo', t: 200 },
    248: { v: 'ypKSbnYOrwE', t: 0 },
    290: { v: 'ZSNyiSetZ8Y', t: 10 },
    416: { v: 'HF15bOeWNlM', t: 50 },
    451: { v: '1YGfrGKK9Mo', t: 15 },
    244: { v: 'thkDWSUzQDo', t: 40 },
    337: { v: 'ct3AF4WFZw8', t: 140 },
    364: { v: 'DfHJDLoGInM', t: 0 },
    419: { v: 'zSQ4jQkubxs', t: 0 },
    411: { v: 'cPAbx5kgCJo', t: 0 },
    458: { v: 'atkoWr-ZaxE', t: 0 },
    462: { v: 'P23bmzUAfXU', t: 45 },
    474: { v: 'ZjbSKknc2rc', t: 25 },
    476: { v: 'vaH_PkcSsVo', t: 40 },
    495: { v: 'PSBfcpqICvY', t: 40 },
    536: { v: 'zYCx_7J1MDk', t: 0 },
    553: { v: 'AyrP-pwDayE', t: 0 },
    568: { v: 'BZSb0JCWcXk', t: 0 },
    572: { v: '9K30e9O3Nng', t: 10 },
    599: { v: 'LdMb9D9WF5k', t: 0 },
    615: { v: 'FRIUhO4MdGU', t: 170 },
    641: { v: 'jX-_bMFaYm4', t: 90 },
    667: { v: 'LEmFWRWLeGU', t: 40 },
    684: { v: 'moSFlvxnbgk', t: 100 },
    201: { v: 'vdtqSaJO-iM', t: 25 },
    202: { v: 'GC7Aqc-h9no', t: 8 },
    204: { v: 'E8Viuz8PPts', t: 20 },
};

function Ticket({ e, quiz, onLearn, onPlay, cheer }: { e: E; quiz: boolean; onLearn?: () => void; onPlay?: (s: { v: string; t: number }) => void; cheer?: boolean }) {
    const [shown, setShown] = useState(false);
    const [speakMsg, setSpeakMsg] = useState('');
    const hide = quiz && !shown;
    const tilt = e.id % 2 === 0 ? 'ln-t1' : 'ln-t2';
    const film = !e.book && e.kind !== 'مثال';
    const mean = (e.meaning || '').trim();
    const hasMean = mean !== '' && !mean.includes('مقطوع في الصورة');
    return <article className={`ln-ticket ${tilt}${e.book ? ' ln-book' : ''}`}>
        {cheer && <span className="ln-cheer" aria-hidden="true"><Pet joy /></span>}
        <div className="ln-stub">
            <span className="ln-admit">ADMIT ONE</span>
            <span className="ln-kind">{e.book ? 'قاموس' : e.kind}</span>
        </div>
        <div className="ln-perf" aria-hidden="true" />
        <div className="ln-main">
            <div className="ln-wordwrap">
                <div className="ln-word" dir="ltr">{e.word}</div>
                <Scribble />
            </div>
            {e.pos ? <div className="ln-pos" dir="ltr">({e.pos})</div> : null}
            {hide
                ? (hasMean ? <FileButton variant="secondary" compact onClick={() => setShown(true)}>اظهر المعنى</FileButton> : null)
                : (hasMean ? <div className="ln-meaning">{mean}</div> : null)}
            {e.book && e.def ? <div className="ln-example" dir="ltr"><span className="ln-example-tag">=</span> {e.def}</div> : null}
            {e.book && e.line ? <div className="ln-example" dir="ltr"><span className="ln-example-tag">e.g.</span> {e.line}</div> : null}
            <div className="ln-actions"><button type="button" className="ln-listen" onClick={() => { if (onLearn) onLearn(); sayWord(e.word, e.line, setSpeakMsg); }}>🔊 اسمعها</button>{SCENES[e.id]
                ? <a className="ln-scene ln-scene-big" href={`https://www.youtube.com/watch?v=${SCENES[e.id].v}&t=${SCENES[e.id].t}s`} target="_blank" rel="noopener noreferrer">🎬 شوف المشهد</a>
                : <a className="ln-yt" href={`https://www.youtube.com/results?search_query=${encodeURIComponent('how to pronounce ' + e.word.replace(/\(.*?\)/g, '').trim() + ' in English')}`} target="_blank" rel="noopener noreferrer">▶ شوف على يوتيوب</a>}{speakMsg && <span className="ln-partial">{speakMsg}</span>}</div>
            {film && <div className="ln-screen">
                <div className="ln-subtitle ln-en" dir="ltr"><Sub line={e.line} word={e.word} /></div>
                {!hide && <div className="ln-subtitle ln-ar">{e.lineAr}</div>}
            </div>}
            {!e.book && !film && <div className="ln-example"><span className="ln-example-tag">مثال</span> <span dir="ltr"><Sub line={e.line} word={e.word} /></span></div>}
            {film && <div className="ln-film"><bdi dir="ltr">{e.title}</bdi>{e.year > 0 && <span> ({e.year})</span>}</div>}
        </div>
    </article>;
}

function speakIt(word: string, line: string, setMsg?: (m: string) => void) {
    const ss: SpeechSynthesis | undefined = (typeof window !== 'undefined' && (window as any).speechSynthesis) || undefined;
    if (!ss || typeof SpeechSynthesisUtterance === 'undefined') { setMsg && setMsg('المتصفح ده مش بيدعم الصوت'); return; }
    try {
        ss.cancel();
        const clean = (t: string) => t.replace(/\(([^)]*)\)/g, ' ').replace(/[\/]/g, ' ').replace(/…/g, ' ');
        const parts = [clean(word), clean(line || '')].filter(x => x.trim());
        parts.forEach((p, i) => {
            const u = new SpeechSynthesisUtterance(p);
            u.lang = 'en-US'; u.rate = i === 0 ? 0.8 : 0.9;
            (window as any).__ln_spoke = ((window as any).__ln_spoke || 0);
            u.onstart = () => { (window as any).__ln_spoke++; };
            u.onerror = (ev: any) => { setMsg && setMsg('الصوت مش شغال هنا'); (window as any).__ln_err = ev && ev.error; };
            ss.speak(u);
        });
    } catch { setMsg && setMsg('الصوت مش شغال هنا'); }
}

function recUrl(word: string): string {
    const k = word.replace(/\(.*?\)/g, '').replace(/[\/]/g, ' ').replace(/[^a-zA-Z ]/g, '').trim().toLowerCase();
    return /^[a-z]+$/.test(k) ? `https://ssl.gstatic.com/dictionary/static/sounds/20200429/${k}--_gb_1.mp3` : '';
}
function sayWord(word: string, line: string, setMsg?: (m: string) => void) {
    const url = recUrl(word);
    if (!url) { speakIt(word, line, setMsg); return; }
    let done = false;
    const fall = () => { if (!done) { done = true; speakIt(word, line, setMsg); } };
    try {
        const a = new Audio(url);
        a.onerror = fall;
        const pr = a.play();
        if (pr && typeof pr.catch === 'function') pr.catch(fall);
    } catch (err) { fall(); }
}

const faq = [
    { q: 'الموقع ده إيه؟', a: 'قاموس صغير بتذاكر منه كلمات إنجليزي. كل كلمة ليها تذكرة فيها المعنى بالعربي وجملة تفهم منها الكلمة.' },
    { q: 'أدور على كلمة إزاي؟', a: 'اكتب في خانة البحث فوق. تقدر تكتب الكلمة بالإنجليزي أو معناها بالعربي، ولو كتبت جزء منها أو غلطت حرف هتلاقيها برضه. وتقدر كمان تدوس على حرف من A لـ Z.' },
    { q: 'وضع الاختبار بيشتغل إزاي؟', a: 'دوس على "وضع الاختبار"، المعنى والترجمة بيختفوا. جرّب تفتكر المعنى الأول، وبعدين دوس "اظهر المعنى" تتأكد. دوس "اقفل وضع الاختبار" ترجع كل حاجة.' },
    { q: 'إيه الكروت اللي مكتوب عليها "من كتابي"؟', a: 'دي كلمات كتابك بالمعنى زي ما هو مطبوع في الكتاب، ومعاها نوع الكلمة والدرس. دوس على "من كتابي" فوق عشان تشوفها لوحدها، واختار الدرس.' },
    { q: 'الكلمات جاية منين؟', a: 'فيه كلمات معاها جملة مشهورة من فيلم أو كرتون، واسم الفيلم مكتوب تحتها. وكلمات "من كتابي" معناها زي المطبوع في الكتاب. باقي الكلمات معاها جملة بسيطة مكتوب جنبها "مثال".' },
    { q: 'مش لاقي كلمة، أعمل إيه؟', a: 'جرّب تكتب جزء من الكلمة أو معناها بالعربي. لو مش موجودة، قول لنور عليها وهيضيفها في النسخة الجاية.' },
];

function Bot() {
    const [open, setOpen] = useState(false);
    const [sel, setSel] = useState<number | null>(null);
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const d = ref.current;
        if (!d) return;
        if (open && !d.open) d.showModal();
        if (!open && d.open) d.close();
    }, [open]);
    return <>
        <button type="button" className="ln-bubble" aria-label="افتح المساعد" onClick={() => { setSel(null); setOpen(true); }}>
            <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M5 6h22a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H15l-7 6v-6H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fff" stroke="#2b2118" strokeWidth="2" strokeLinejoin="round" /><circle cx="10" cy="15" r="2" fill="#ff7b00" /><circle cx="16" cy="15" r="2" fill="#ff7b00" /><circle cx="22" cy="15" r="2" fill="#ff7b00" /></svg>
        </button>
        <button type="button" className="ln-bubble ln-bubble-top" aria-label="افتح المساعد" onClick={() => { setSel(null); setOpen(true); }}>
            <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M5 6h22a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H15l-7 6v-6H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fff" stroke="#2b2118" strokeWidth="2" strokeLinejoin="round" /><circle cx="10" cy="15" r="2" fill="#ff7b00" /><circle cx="16" cy="15" r="2" fill="#ff7b00" /><circle cx="22" cy="15" r="2" fill="#ff7b00" /></svg>
        </button>
        <dialog ref={ref} className="ln-bot" dir="rtl" onClose={() => setOpen(false)} onClick={e => { if (e.target === ref.current) setOpen(false); }}>
            <div className="ln-bot-head">
                <span className="ln-bot-title">اسأل الدفتر</span>
                <button type="button" className="ln-bot-x" aria-label="اقفل" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="ln-bot-body">
                <div className="ln-msg ln-msg-bot">أهلاً! اختار سؤال وأنا أجاوبك.</div>
                {sel !== null && <>
                    <div className="ln-msg ln-msg-me">{faq[sel].q}</div>
                    <div className="ln-msg ln-msg-bot">{faq[sel].a}</div>
                </>}
                <div className="ln-chips">
                    {faq.map((f, i) => i !== sel && <button key={f.q} type="button" className="ln-chip" onClick={() => setSel(i)}>{f.q}</button>)}
                </div>
            </div>
        </dialog>
    </>;
}

function Gate({ onOk }: { onOk: () => void }) {
    const [code, setCode] = useState('');
    const [bad, setBad] = useState(false);
    const go = () => { if (code.trim() === '2008') onOk(); else setBad(true); };
    return <FileCard lang="ar" dir="rtl">
        <div className="ln-paper ln-gatepage">
            <div className="ln-strip" aria-hidden="true" />
            <div className="ln-gatewrap">
                <img className="ln-logo" src={logo} alt="شعار Learn with Noor" />
                <h1 className="ln-title" dir="ltr">Learn with <span>Noor</span></h1>
                <Scribble />
                <div className="ln-ticket ln-gate">
                    <div className="ln-stub"><span className="ln-admit">ADMIT ONE</span><span className="ln-kind">تذكرة دخول</span></div>
                    <div className="ln-perf" aria-hidden="true" />
                    <div className="ln-main" onKeyDown={e => { if (e.key === 'Enter') go(); }}>
                        <div className="ln-gate-q">اكتب الكود عشان تدخل</div>
                        <TextField label="الكود" value={code} onChange={v => { setCode(v); setBad(false); }} />
                        <FileButton variant="primary" onClick={go}>ادخل</FileButton>
                        {bad && <div className="ln-gate-bad" role="status">الكود مش مظبوط، جرّب تاني.</div>}
                    </div>
                </div>
            </div>
            <div className="ln-strip" aria-hidden="true" />
        </div>
    </FileCard>;
}

const AR = /[\u064B-\u065F\u0640]/g;
function norm(t: string) {
    return t.toLowerCase().replace(AR, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^a-z0-9\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function lev(a: string, b: string, max: number) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        let best = i;
        for (let j = 1; j <= b.length; j++) {
            const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            cur.push(v);
            if (v < best) best = v;
        }
        if (best > max) return max + 1;
        prev = cur;
    }
    return prev[b.length];
}
const index = entries.map(e => {
    const m = norm((e.meaning + ' ' + (e.def || '')).replace(/\([^)]*\)/g, ' '));
    return { e, w: e.word.toLowerCase(), wn: norm(e.word), al: (e.alt || []).map(norm), m, mt: m.split(' ').filter(Boolean), l: norm(e.line + ' ' + e.lineAr + ' ' + e.title + ' ' + (e.lesson ? LESSONS[e.lesson].title : '')) };
});
function scoreOne(x: (typeof index)[number], q: string) {
    if (x.wn === q || x.al.includes(q)) return 100;
    if (x.al.some(t => t.startsWith(q))) return 84;
    if (x.wn.startsWith(q)) return 85;
    if (x.mt.includes(q)) return 80;
    if (x.mt.some(t => t.startsWith(q))) return 70;
    if (x.wn.includes(q)) return 60;
    if (q.length >= 3 && x.m.includes(q)) return 50;
    if (q.length >= 4 && x.l.includes(q)) return 30;
    const max = q.length >= 7 ? 2 : q.length >= 3 ? 1 : 0;
    if (max > 0) {
        let d = lev(q, x.wn, max);
        if (d <= max) return 25 - d;
        if (q.length >= 4) { d = lev(q, x.wn.slice(0, q.length), 1); if (d <= 1) return 22; }
        for (const t of x.mt) { if (t.length >= 3 && lev(q, t, max) <= max) return 20; }
    }
    return 0;
}
function search(q: string) {
    const toks = q.split(' ').filter(Boolean);
    const out: { e: E; s: number }[] = [];
    for (const x of index) {
        let s = scoreOne(x, q);
        if (s === 0 && toks.length > 1) {
            let min = 1000;
            for (const t of toks) { const v = scoreOne(x, t); if (v < min) min = v; }
            s = min < 1000 && min > 0 ? min : 0;
        }
        if (s > 0) out.push({ e: x.e, s });
    }
    out.sort((a, b) => b.s - a.s || (a.e.book ? 0 : 1) - (b.e.book ? 0 : 1) || a.e.id - b.e.id);
    return out.map(o => o.e);
}
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const KINDS = [['book', '★ قاموس'], ['all', 'الكل'], ['film', 'من أفلام وكرتون'], ['ex', 'أمثلة']] as const;

function Board({ me, onRows }: { me?: string; onRows?: (r: Row[]) => void }) {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [err, setErr] = useState('');
    const load = async () => {
        try { const rs = await topBoard(); setRows(rs); if (onRows) onRows(rs); setErr(''); }
        catch (e) { setErr('مش قادر أجيب الترتيب دلوقتي. جرّب تاني بعد شوية.'); }
    };
    useEffect(() => { load(); }, []);
    return <section className="ln-card ln-board">
        <div className="ln-board-head">
            <h3>لوحة المتصدرين</h3>
            <button type="button" className="ln-link" onClick={load}>حدّث</button>
        </div>
        {err && <p className="ln-me-p ln-me-warn">{err}</p>}
        {rows && rows.length === 0 && <div className="ln-empty"><span aria-hidden="true">🏅</span><p>مفيش حد سجل لسه. خليك الأول.</p></div>}
        {rows && rows.length > 0 && <ol className="ln-rows">
            {rows.map((r, i) => <li key={r.name + i} className={`ln-row-item${me && r.name === me ? ' on' : ''}`}>
                <span className="ln-rank">#{i + 1}</span>
                <span className="ln-nm">{r.name}{me && r.name === me ? <em className="ln-you">انت</em> : null}</span>
                <span className="ln-sc">{r.score}</span>
            </li>)}
        </ol>}
    </section>;
}

function AuthBox({ onDone }: { onDone: () => void }) {
    const [mode, setMode] = useState<'in' | 'up'>('in');
    const [email, setEmail] = useState('');
    const [pw, setPw] = useState('');
    const [nm, setNm] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const run = async (m: 'up' | 'in') => {
        const e = email.trim().toLowerCase();
        if (!e.includes('@') || !e.includes('.')) { setMsg('اكتب إيميل صح.'); return; }
        if (pw.length < 6) { setMsg('الباسورد لازم 6 حروف على الأقل.'); return; }
        const wantNm = nm.replace(/\s+/g, ' ').trim();
        if (m === 'up' && wantNm) {
            const bad = checkName(wantNm);
            if (bad) { setMsg(bad); return; }
        }
        setBusy(true); setMsg('');
        try {
            if (m === 'up') {
                const { data, error } = await sb.auth.signUp({ email: e, password: pw });
                if (error) throw new Error(error.message);
                if (!data.session) { setMsg('اتعمل الحساب، بس محتاج تأكيد من الإيميل الأول.'); setBusy(false); return; }
                if (wantNm) { try { await setName(wantNm); } catch (err) { /* name clash: he can change it on صفحتي */ } }
                setMsg('تم. انت داخل.');
            } else {
                const { error } = await sb.auth.signInWithPassword({ email: e, password: pw });
                if (error) throw new Error(error.message);
                setMsg('تم. انت داخل.');
            }
            onDone();
        } catch (err) { setMsg(authError(String((err as Error).message || ''))); }
        setBusy(false);
    };
    const isUp = mode === 'up';
    return <section className="ln-card ln-form">
        <h3 className="ln-form-h">{isUp ? 'حساب جديد' : 'تسجيل الدخول'}</h3>
        <label className="ln-flabel" htmlFor="ln-email">البريد الإلكتروني</label>
        <input id="ln-email" className="ln-finput" type="email" inputMode="email" dir="ltr" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <label className="ln-flabel" htmlFor="ln-pw">كلمة السر</label>
        <input id="ln-pw" className="ln-finput" type="password" dir="ltr" autoComplete={isUp ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} />
        {isUp ? <>
            <label className="ln-flabel" htmlFor="ln-nm">اسمك في الترتيب <span className="ln-fopt">(اختياري)</span></label>
            <input id="ln-nm" className="ln-finput" dir="auto" maxLength={20} value={nm} onChange={e => setNm(e.target.value)} />
        </> : null}
        {msg && <p className="ln-fmsg">{msg}</p>}
        <button type="button" className="ln-fbtn" disabled={busy} onClick={() => run(isUp ? 'up' : 'in')}>{busy ? '…' : isUp ? 'اعمل حساب' : 'دخول'}</button>
        <button type="button" className="ln-fswitch" onClick={() => { setMode(isUp ? 'in' : 'up'); setMsg(''); }}>
            {isUp ? 'عندك حساب؟ ادخل' : 'معندكش حساب؟ اعمل حساب جديد'}
        </button>
        <p className="ln-fnote">الحساب بس عشان نقطك تتحفظ وتظهر في الترتيب. الكلمات والبحث شغالين من غير حساب.</p>
    </section>;
}

function Pet({ joy }: { joy: boolean }) {
    return <div className={`ln-pet${joy ? ' joy' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 120 120">
            <g className="ln-pet-body">
                <path d="M60 36q7-15 19-15" stroke="#5aa832" strokeWidth="5" fill="none" strokeLinecap="round" />
                <ellipse cx="60" cy="70" rx="38" ry="33" fill="#ffe6b8" stroke="#c95f00" strokeWidth="3" />
                <path d="M26 96l-9 12M94 96l9 12" stroke="#c95f00" strokeWidth="5" strokeLinecap="round" />
                <circle cx="34" cy="76" r="5" fill="#ffb0a0" opacity=".65" />
                <circle cx="86" cy="76" r="5" fill="#ffb0a0" opacity=".65" />
                <g className="ln-pet-eyes">
                    <ellipse className="ln-pet-eye" cx="47" cy="65" rx="5.5" ry="7" fill="#3b1f00" />
                    <ellipse className="ln-pet-eye" cx="73" cy="65" rx="5.5" ry="7" fill="#3b1f00" />
                </g>
                <g className="ln-pet-happy">
                    <path d="M41 66q6-8 12 0" stroke="#3b1f00" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                    <path d="M67 66q6-8 12 0" stroke="#3b1f00" strokeWidth="3.5" fill="none" strokeLinecap="round" />
                </g>
                <path d="M52 82q8 8 16 0" stroke="#3b1f00" strokeWidth="3" fill="none" strokeLinecap="round" />
            </g>
        </svg>
    </div>;
}

function StreakHero({ streak, days, joy, broken, restoresLeft, signedIn, onRestore, msg, score, total, rank }: {
    streak: number; days: string[]; joy: boolean; broken: boolean; restoresLeft: number; signedIn: boolean; onRestore: () => void; msg: string; score: number; total: number; rank: number;
}) {
    const today = new Date();
    const week: { key: string; label: string; on: boolean; now: boolean }[] = [];
    const AR = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
    for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const key = d.toLocaleDateString('en-CA');
        week.push({ key, label: AR[(d.getDay() + 1) % 7], on: days.indexOf(key) >= 0, now: i === 0 });
    }
    const pct = total > 0 ? Math.max(2, Math.min(100, Math.round((score / total) * 100))) : 0;
    const hit = [3, 7, 14, 30, 60, 100].indexOf(streak) >= 0;
    const line = hit ? `وصلت ${streak} أيام — فشار كبر معاك`
        : streak > 0 ? 'كمّل، فشار مستنيك بكرة'
        : 'لسه مفيش ستريك. افتح كلمة النهاردة';
    return <>
        <section className="ln-dk-hero">
            <div className="ln-dk-lbl">مجموع نقطك</div>
            <div className="ln-dk-big">{score}<small>نقطة</small></div>
            <div className="ln-dk-bar"><i style={{ width: `${pct}%` }} /></div>
            <div className="ln-dk-tiny">من {total} كلمة في الموقع</div>
        </section>
        <div className="ln-dk-row">
            <div className="ln-dk-half">
                <div className="ln-dk-k">الستريك</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                    <svg className="ln-dk-flame" viewBox="0 0 100 130" aria-hidden="true">
                        <path d="M50 4c14 26 34 34 34 62a34 34 0 0 1-68 0C16 40 38 32 50 4z" fill="#ff4d1a" />
                        <path d="M50 44c8 14 17 18 17 32a17 17 0 0 1-34 0c0-14 9-18 17-32z" fill="#ffb02e" />
                    </svg>
                    <div className="ln-dk-v">{streak}</div>
                    <div className="ln-dk-pet"><Pet joy={joy} /></div>
                </div>
                <div className="ln-dk-k" style={{ marginTop: 2 }}>يوم ورا بعض</div>
            </div>
            <div className="ln-dk-half">
                <div className="ln-dk-k">المركز</div>
                <div className="ln-dk-v">{rank ? `#${rank}` : '—'}</div>
                <div className="ln-dk-k" style={{ marginTop: 22 }}>في الترتيب</div>
            </div>
        </div>
        <section className="ln-dk-half" style={{ marginTop: 10 }}>
            <div className="ln-dk-k">أسبوعك</div>
            <div className="ln-week">
                {week.map(w => <span key={w.key} className={`ln-day${w.on ? ' on' : ''}${w.now ? ' now' : ''}`}>{w.label}</span>)}
            </div>
            <p className={`ln-dk-tiny${hit ? ' hit' : ''}`} style={{ marginTop: 8 }}>{line}</p>
        </section>
        {msg && <p className="ln-dk-tiny" style={{ color: '#ffb0a0' }}>{msg}</p>}
        <p className="ln-dk-tiny">
            {signedIn
                ? broken
                    ? restoresLeft > 0
                        ? <><span>فوّت يوم؟ عندك استرجاع واحد الشهر ده </span><button type="button" className="ln-dk-pill" onClick={onRestore}>استرجع</button></>
                        : <span>استخدمت استرجاعك الشهر ده. الشهر الجاي يرجع.</span>
                    : <span>لو فوّت يوم، عندك استرجاع واحد كل شهر.</span>
                : <span>سجّل دخول عشان الستريك يتحفظ والاسترجاع يشتغل.</span>}
        </p>
    </>;
}

function AccountCard({ user, name, onName, onAuth }: { user: string; name: string; onName: (n: string) => void; onAuth: () => void }) {
    const [val, setVal] = useState(name);
    const [edit, setEdit] = useState(!name);
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { setVal(name); if (name) setEdit(false); }, [name]);
    const save = async () => {
        const n = val.replace(/\s+/g, ' ').trim();
        const bad = checkName(n);
        if (bad) { setMsg(bad); return; }
        setBusy(true); setMsg('');
        try {
            const saved = await setName(n);
            onName(saved);
            setEdit(false);
            setMsg('تم. اسمك اتحفظ.');
        } catch (e) {
            const m = String((e as Error).message || '');
            setMsg(m === 'name_taken' ? 'الاسم ده مأخوذ. اختار اسم تاني.'
                : m === 'name_blocked' ? 'الاسم ده مش مسموح. اختار اسم تاني.'
                : m === 'name_length' ? 'الاسم لازم يكون من 2 لـ 20 حرف.'
                : 'مش عارف أحفظ الاسم دلوقتي. جرّب تاني.');
        }
        setBusy(false);
    };
    const show = name && !edit;
    return <section className="ln-card ln-acct">
        <div className="ln-acct-head">
            <span className="ln-acct-lbl">حسابك</span>
            <button type="button" className="ln-link" onClick={async () => { await sb.auth.signOut(); onAuth(); }}>اخرج</button>
        </div>
        {show
            ? <div className="ln-acct-saved">
                <span className="ln-acct-nm">{name}</span>
                <button type="button" className="ln-link ln-acct-chg" onClick={() => { setVal(name); setMsg(''); setEdit(true); }}>تغيير</button>
            </div>
            : <div className="ln-acct-row">
                <input className="ln-field-in ln-acct-in" placeholder="الاسم في الترتيب" value={val} maxLength={20} dir="auto" onChange={e => setVal(e.target.value)} />
                <button type="button" className="ln-btn ln-btn-primary ln-btn-c" disabled={busy} onClick={save}>{busy ? '…' : 'احفظ الاسم'}</button>
            </div>}
        {msg ? <p className="ln-acct-note">{msg}</p> : (show ? null : <p className="ln-acct-note">الاسم ده اللي هيظهر في الترتيب.</p>)}
    </section>;
}

function Me({ total, streak, score, user, myNm, setMyNm, joy, sInfo, onRestore, rMsg, days, onAuth, onBack }: { total: number; streak: number; score: number; user: string; myNm: string; setMyNm: (n: string) => void; joy: boolean; sInfo: StreakInfo | null; onRestore: () => void; rMsg: string; days: string[]; onAuth: () => void; onBack: () => void }) {
    const [rows, setRows] = useState<Row[]>([]);
    const onRows = (rs: Row[]) => setRows(rs);
    const rank = myNm ? rows.findIndex(r => r.name === myNm) + 1 : 0;
    const initial = (myNm || user || '؟').trim().charAt(0);
    return <div className="ln-me ln-dark">
        <div className="ln-dk-top">
            <div className="ln-dk-who">
                <div className="ln-dk-av">{initial}</div>
                <div>
                    <div className="ln-dk-nm">{myNm || (user ? 'من غير اسم' : 'ضيف')}</div>
                    <div className="ln-dk-sub">{user || 'من غير حساب'}</div>
                </div>
            </div>
            <button type="button" className="ln-back" onClick={onBack}>الكلمات ←</button>
        </div>
        {user
            ? <AccountCard user={user} name={myNm} onName={setMyNm} onAuth={onAuth} />
            : <AuthBox onDone={onAuth} />}
        <TrialGift signedIn={!!user} />
        <WordRequest />
        <Friends signedIn={!!user} />
        <StreakHero streak={sInfo ? sInfo.streak : streak} days={sInfo ? sInfo.days : days} joy={joy}
            broken={sInfo ? sInfo.broken : false} restoresLeft={sInfo ? sInfo.restores_left : 1}
            signedIn={!!user} onRestore={onRestore} msg={rMsg} score={score} total={total} rank={rank} />
        <Board me={myNm} onRows={onRows} />
        <p className="ln-dk-tiny" style={{ textAlign: 'center', marginTop: 12 }}>كل كلمة تفتحها بتاخد نقطة، من {total} كلمة في الموقع.</p>
    </div>;
}

const sbPage = (v: { short: string; title: string }) => {
  const m = String(v.short + ' ' + v.title).match(/SB\s*(\d+)/);
  return m ? Number(m[1]) : -1;
};
function InstallHint() {
    const [show, setShow] = useState(false);
    useEffect(() => {
        try {
            const ua = navigator.userAgent || '';
            const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
            const standalone = (window.navigator as any).standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
            if (ios && !standalone && localStorage.getItem('lwn_install_ok') !== '1') setShow(true);
        } catch (err) {}
    }, []);
    if (!show) return null;
    return <div className="ln-install">
        <span>📲 ثبّت الموقع على شاشتك: من سفاري دوس زر المشاركة ⬆️ وبعدين «إضافة إلى الشاشة الرئيسية».</span>
        <button type="button" onClick={() => { setShow(false); try { localStorage.setItem('lwn_install_ok', '1'); } catch (err) {} }}>تمام</button>
    </div>;
}

export default function App() {
    const [unlocked] = useState(true);
    const [vid, setVid] = useState<{ v: string; t: number } | null>(null);
    const [pop, setPop] = useState(0);
    const [q, setQ] = useState('');
    const [letter, setLetter] = useState('');
    const [kind, setKind] = useState<'all' | 'film' | 'ex' | 'book'>('all');
    const [quiz, setQuiz] = useState(false);
    const [les, setLes] = useState('');
    const [view, setView] = useState<'words' | 'me' | 'rank'>(() => { try { return new URLSearchParams(location.search).has('me') ? 'me' : 'words'; } catch (e) { return 'words'; } });
    const [heard, setHeard] = useState<Record<number, boolean>>({});
    const [pid, setPid] = useState('');
    const [serverScore, setServerScore] = useState<number | null>(null);
    const [user, setUser] = useState('');
    const [myNm, setMyNm] = useState('');
    const [joy, setJoy] = useState(false);
    const [cheer, setCheer] = useState(0);
    const cheerT = useRef<number | null>(null);
    const bumpCheer = (id: number) => {
        setCheer(id);
        if (cheerT.current) window.clearTimeout(cheerT.current);
        cheerT.current = window.setTimeout(() => setCheer(0), 1400);
    };
    const [sInfo, setSInfo] = useState<StreakInfo | null>(null);
    const [rMsg, setRMsg] = useState('');
    const joyT = useRef<number | null>(null);
    const bumpJoy = () => {
        setJoy(true);
        if (joyT.current) window.clearTimeout(joyT.current);
        joyT.current = window.setTimeout(() => setJoy(false), 900);
    };
    const onRestore = async () => {
        setRMsg('');
        try { setSInfo(await restoreStreak()); setRMsg('تم، الستريك رجع.'); bumpJoy(); }
        catch (e) { const m = String((e as Error).message || ''); setRMsg(m === 'no_restores' ? 'استخدمت استرجاعك الشهر ده.' : 'مفيش حاجة تترجع دلوقتي.'); }
    };
    const pidRef = useRef('');
    const setDevice = (id: string) => { pidRef.current = id; setPid(id); try { localStorage.setItem('lwn_pid', id); } catch (e) {} };
    const revealQ = useRef<Promise<void>>(Promise.resolve());
    const reveal = (wordId: number) => {
        revealQ.current = revealQ.current.then(async () => {
            try {
                let id = pidRef.current;
                if (!id && !user) {
                    const st = await startPlayer(1);
                    setDevice(st.id); setServerScore(st.score);
                    id = st.id;
                }
                setServerScore(await revealWord(id || null, wordId));
                if (user) markStudied().catch(() => {});
                bumpJoy();
            } catch (e) { /* offline or rate-limited: local count still shows */ }
        });
        return revealQ.current;
    };
    const afterAuth = async () => {
        const { data } = await sb.auth.getSession();
        const email = data.session?.user?.email || '';
        setUser(email);
        if (email) {
            try {
                if (pidRef.current) { setServerScore(await claimDevice(pidRef.current)); setDevice(''); }
                else { setServerScore(await myScore()); }
                setMyNm(await myName());
                setSInfo(await touchStreak());
            } catch (e) {}
        } else {
            setServerScore(null);
        }
    };
    useEffect(() => {
        sb.auth.getSession().then(({ data }) => {
            const email = data.session?.user?.email || '';
            setUser(email);
            if (email) { myScore().then(setServerScore).catch(() => {}); myName().then(setMyNm).catch(() => {}); touchStreak().then(setSInfo).catch(() => {}); }
        });
        const { data: sub } = sb.auth.onAuthStateChange(() => { afterAuth(); });
        return () => { sub.subscription.unsubscribe(); };
    }, []);
    const [days, setDays] = useState<string[]>([]);
    useEffect(() => {
        try {
            const p0 = localStorage.getItem('lwn_pid');
            if (p0) { pidRef.current = p0; setPid(p0); }
            const h = localStorage.getItem('lwn_heard');
            if (h) setHeard(JSON.parse(h));
            const raw = localStorage.getItem('lwn_days');
            const arr: string[] = raw ? JSON.parse(raw) : [];
            const today = new Date().toLocaleDateString('en-CA');
            if (!arr.includes(today)) { arr.push(today); localStorage.setItem('lwn_days', JSON.stringify(arr)); }
            setDays(arr);
        } catch (e) { setDays([]); }
    }, []);
    useEffect(() => { try { localStorage.setItem('lwn_heard', JSON.stringify(heard)); } catch (e) {} }, [heard]);
    const streak = useMemo(() => {
        const set = new Set(days);
        let n = 0;
        const d = new Date();
        for (;;) { const k = d.toLocaleDateString('en-CA'); if (!set.has(k)) break; n += 1; d.setDate(d.getDate() - 1); }
        return n;
    }, [days]);
    const dq = q;
    const nq = norm(dq);
    const isFront = !nq && !letter && kind === 'all';
    const list = useMemo(() => {
        if (isFront) return FRONT;
        let r = nq ? search(nq) : entries;
        if (!nq && letter) r = r.filter(e => e.word[0].toUpperCase() === letter);
        if (kind === 'book') r = r.filter(e => e.book && (!les || e.lesson === les));
        if (kind === 'film') r = r.filter(e => !e.book && e.kind !== 'مثال');
        if (kind === 'ex') r = r.filter(e => e.kind === 'مثال');
        return r;
    }, [nq, letter, kind, les, isFront]);
    const shown = list;
    return <FileCard lang="ar" dir="rtl">
        <div className="ln-paper">
            <div className="ln-strip" aria-hidden="true" />
            <section className="ln-body">
                <div className="ln-top">
                    <button type="button" className="ln-logo-btn" onClick={() => setPop(p => p + 1)} aria-label="كيس الفشار">
                        <img className="ln-logo-s" src={logo} alt="شعار Learn with Noor" />
                        {pop > 0 && <span className="ln-kernels" key={pop} aria-hidden="true"><i /><i /><i /><i /><i /></span>}
                    </button>
                    <h1 className="ln-title-s" dir="ltr">Learn with <span>Noor</span></h1>
                    <button type="button" className="ln-gift-nav" aria-label="الترتيب" onClick={() => setView('rank')}>🏆</button>
                    <button type="button" className="ln-gift-nav" aria-label="الهدية" onClick={() => { setView('me'); window.setTimeout(() => { const g = document.querySelector('.ln-gift'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'center' }); }, 400); }}>🎁</button>
                    <button type="button" className={`ln-nav${view === 'me' ? ' on' : ''}`} onClick={() => setView(view === 'words' ? 'me' : 'words')}>{view === 'words' ? 'صفحتي' : 'الكلمات'}</button>
                </div>
                {view === 'me' ? <Me total={entries.length} streak={streak} score={serverScore ?? Object.keys(heard).length} user={user} myNm={myNm} setMyNm={setMyNm} joy={joy} sInfo={sInfo} onRestore={onRestore} rMsg={rMsg} days={days} onAuth={afterAuth} onBack={() => setView('words')} /> : view === 'rank' ? <Rank signedIn={!!user} onBack={() => setView('me')} /> : <>
                <div className="ln-controls">
                    <TextField label="دور على كلمة: إنجليزي أو عربي" value={q} onChange={v => { setQ(v); setLetter(''); }} />
                    <div className="ln-chiprow" role="group" aria-label="النوع">
                        {KINDS.map(([k, t]) => <button key={k} type="button" className={`ln-fchip${kind === k ? ' on' : ''}`} onClick={() => { setKind(k); setLes(''); }}>{t}</button>)}
                    </div>
                    <div className="ln-letters" dir="ltr" role="group" aria-label="حروف">
                        <button type="button" className={`ln-let${letter === '' ? ' on' : ''}`} onClick={() => { setLetter(''); setQ(''); }}>All</button>
                        {LETTERS.map(L => <button key={L} type="button" className={`ln-let${letter === L ? ' on' : ''}`} onClick={() => { setLetter(L); setQ(''); }}>{L}</button>)}
                    </div>
                    <div className="ln-row">
                        <FileButton variant={quiz ? 'primary' : 'secondary'} compact onClick={() => setQuiz(!quiz)}>{quiz ? 'اقفل وضع الاختبار' : 'وضع الاختبار: اخفي المعنى'}</FileButton>
                        <div className="ln-count" role="status">{list.length} كلمة{nq || letter || kind !== 'all' ? ` من ${entries.length}` : ''}</div>
                    </div>
                </div>
                {list.length === 0 && <p className="ln-empty">مفيش نتيجة. جرّب جزء من الكلمة، أو معناها بالعربي، أو دوس على حرف.</p>}
                {isFront ? <>
                    <h3 className="ln-rowh">من أفلام وكرتون</h3>
                    <div className="ln-grid">{FEATURED_FILM.map(e => <Ticket key={e.id + String(quiz)} e={e} quiz={quiz} cheer={cheer === e.id} onPlay={setVid} onLearn={() => { setHeard(h => (h[e.id] ? h : { ...h, [e.id]: true })); bumpCheer(e.id); reveal(e.id); }} />)}</div>
                    <h3 className="ln-rowh">أمثلة</h3>
                    <div className="ln-grid">{FEATURED_EX.map(e => <Ticket key={e.id + String(quiz)} e={e} quiz={quiz} cheer={cheer === e.id} onPlay={setVid} onLearn={() => { setHeard(h => (h[e.id] ? h : { ...h, [e.id]: true })); bumpCheer(e.id); reveal(e.id); }} />)}</div>
                </> : <div className="ln-grid">{shown.map(e => <Ticket key={e.id + String(quiz)} e={e} quiz={quiz} cheer={cheer === e.id} onPlay={setVid} onLearn={() => { setHeard(h => (h[e.id] ? h : { ...h, [e.id]: true })); bumpCheer(e.id); reveal(e.id); }} />)}</div>}
                <p className="ln-note">الكلمات اللي عليها اسم فيلم أو كرتون معاها جملة مشهورة منه. كلمات "من كتابي" معناها زي المطبوع في الكتاب. باقي الكلمات معاها جملة بسيطة مكتوب جنبها "مثال". النسخة دي فيها {entries.length} كلمة، منهم {bookEntries.length} من كتابك.</p>
                </>}
            </section>
            <div className="ln-strip" aria-hidden="true" />
        </div>
        {vid && typeof document !== 'undefined' && createPortal(<div className="ln-modal" role="dialog" aria-modal="true" onClick={() => setVid(null)}>
            <div className="ln-modal-box" onClick={ev => ev.stopPropagation()}>
                <div className="ln-modal-top">
                    <span>🎬 المشهد</span>
                    <button type="button" className="ln-modal-x" onClick={() => setVid(null)}>✕</button>
                </div>
                <a className="ln-modal-cta" href={`https://www.youtube.com/watch?v=${vid.v}&t=${vid.t}s`} target="_blank" rel="noopener noreferrer">▶ شغّله على يوتيوب</a>
                <p className="ln-modal-hint">دوس الزرار ده وشوف المشهد من اللحظة الصح على يوتيوب.</p>
                <div className="ln-modal-frame">
                    <img className="ln-modal-poster" src={`https://i.ytimg.com/vi/${vid.v}/hqdefault.jpg`} alt="" />
                    <iframe title="scene" src={`https://www.youtube.com/embed/${vid.v}?start=${vid.t}&autoplay=1&rel=0&playsinline=1`} allow="autoplay; encrypted-media; fullscreen" allowFullScreen playsInline />
                </div>
            </div>
        </div>, document.body)}
        <InstallHint />
        <p className="ln-build">نسخة 8 ديسمبر · 7:48م</p>
        <Bot />
    </FileCard>;
}
