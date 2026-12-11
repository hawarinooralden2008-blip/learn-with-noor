import { useEffect, useMemo, useRef, useState } from 'react';
import { playClip } from './audio';

/* The dictionary: 190k English headwords served as small per-prefix files, so
   opening the page costs nothing and one search fetches one small file.
   Sources and licences are printed at the bottom of the page. */

type Row = [string[], string, string];
type Shard = Record<string, Row>;

const BASE = (import.meta as any).env?.BASE_URL || '/';
const cache = new Map<string, Promise<Shard>>();

function prefixOf(w: string): string {
    const c0 = w[0] || 'x';
    const c1 = w[1] || '_';
    const a = c0 >= 'a' && c0 <= 'z' ? c0 : 'x';
    const b = c1 >= 'a' && c1 <= 'z' ? c1 : '_';
    return a + b;
}

function shard(p: string): Promise<Shard> {
    let hit = cache.get(p);
    if (!hit) {
        hit = fetch(`${BASE}dict/${p}.json`).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
        cache.set(p, hit);
    }
    return hit;
}

function norm(s: string): string {
    return (s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
}

/* "apples" / "went" / "running": if the exact word is not a headword, try the
   plain form before telling him it is missing. */
function stems(w: string): string[] {
    const out: string[] = [];
    const push = (s: string) => { if (s && s !== w && s.length > 1 && out.indexOf(s) < 0) out.push(s); };
    if (w.endsWith("'s")) push(w.slice(0, -2));
    if (w.endsWith('ies')) push(w.slice(0, -3) + 'y');
    if (w.endsWith('es')) push(w.slice(0, -2));
    if (w.endsWith('s')) push(w.slice(0, -1));
    if (w.endsWith('ied')) push(w.slice(0, -3) + 'y');
    if (w.endsWith('ed')) { push(w.slice(0, -2)); push(w.slice(0, -1)); }
    if (w.endsWith('ing')) { push(w.slice(0, -3)); push(w.slice(0, -3) + 'e'); }
    if (w.endsWith('ly')) push(w.slice(0, -2));
    if (w.endsWith('er')) { push(w.slice(0, -2)); push(w.slice(0, -1)); }
    if (w.endsWith('est')) { push(w.slice(0, -3)); }
    return out;
}

function lev(a: string, b: string, max: number): number {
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

function near(q: string, s: Shard): string[] {
    const out: string[] = [];
    const max = q.length >= 8 ? 2 : q.length >= 4 ? 1 : 0;
    for (const w of Object.keys(s)) {
        if (out.length >= 8) break;
        if (w.startsWith(q)) { out.push(w); continue; }
        if (max > 0 && Math.abs(w.length - q.length) <= max && lev(q, w, max) <= max) out.push(w);
    }
    return out.slice(0, 8);
}

function say(word: string) {
    playClip(word).then(ok => { if (!ok) sayVoice(word); });
}

function sayVoice(word: string) {
    try {
        const ss = window.speechSynthesis;
        if (!ss || typeof SpeechSynthesisUtterance === 'undefined') return;
        ss.cancel();
        const u = new SpeechSynthesisUtterance(word);
        u.lang = 'en-US';
        u.rate = 0.85;
        ss.speak(u);
    } catch (e) { /* no voice on this phone */ }
}

const POS_AR: Record<string, string> = { n: 'اسم', v: 'فعل', adj: 'صفة', adv: 'ظرف' };

type Found = { word: string; row: Row; from?: string };

export function Dict({ onBack }: { onBack: () => void }) {
    const [q, setQ] = useState('');
    const [tried, setTried] = useState('');
    const [found, setFound] = useState<Found | null>(null);
    const [sugg, setSugg] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [miss, setMiss] = useState(false);
    const [meta, setMeta] = useState<{ headwords: number; with_arabic: number; english_only: number } | null>(null);
    const boxRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        fetch(`${BASE}dict/meta.json`).then(r => (r.ok ? r.json() : null)).then(m => m && setMeta(m)).catch(() => {});
    }, []);

    const look = async (raw: string) => {
        const w = norm(raw);
        if (!w) return;
        setBusy(true); setMiss(false); setFound(null); setSugg([]); setTried(w);
        const s = await shard(prefixOf(w));
        if (s[w]) { setFound({ word: w, row: s[w] }); setBusy(false); return; }
        for (const st of stems(w)) {
            if (s[st]) { setFound({ word: st, row: s[st], from: w }); setBusy(false); return; }
        }
        setSugg(near(w, s));
        setMiss(true);
        setBusy(false);
        window.setTimeout(() => boxRef.current?.scrollIntoView({ block: 'nearest' }), 60);
    };

    const pick = (w: string) => { setQ(w); look(w); };

    const ar = useMemo(() => (found ? found.row[0] || [] : []), [found]);
    const pos = found ? found.row[1] || '' : '';
    const en = found ? found.row[2] || '' : '';

    return <div className="ln-dict">
        <div className="ln-dk-top">
            <button type="button" className="ln-back" onClick={onBack}>الكلمات ←</button>
            <span className="ln-dict-title">القاموس</span>
        </div>

        <form className="ln-dict-form" onSubmit={e => { e.preventDefault(); look(q); }}>
            <input className="ln-dict-in" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                placeholder="اكتب أي كلمة إنجليزي" value={q} onChange={e => setQ(e.target.value)} />
            <button type="submit" className="ln-dict-go" disabled={busy}>{busy ? '…' : 'دوّر'}</button>
        </form>
        <p className="ln-dict-hint">
            {meta ? `${meta.headwords.toLocaleString('en-US')} كلمة إنجليزي، ${meta.with_arabic.toLocaleString('en-US')} منهم بمعنى عربي.` : 'كل كلمات الإنجليزي اللي في القاموس.'}
            {' '}ده غير كلمات كتابك: كلماتك وستريكك في مكانهم زي ما هم.
        </p>

        {busy && <p className="ln-dict-loading">بندور…</p>}

        {found && <div className="ln-dict-card" ref={boxRef}>
            <div className="ln-dict-head">
                <span className="ln-dict-word" dir="ltr">{found.word}</span>
                {pos ? <span className="ln-dict-pos">{POS_AR[pos] || pos}</span> : null}
                <button type="button" className="ln-dict-say" onClick={() => say(found.word)} aria-label="اسمع الكلمة">🔊</button>
            </div>
            {found.from && <p className="ln-dict-from">«{found.from}» شكل تاني من الكلمة دي.</p>}
            {ar.length > 0
                ? <ul className="ln-dict-ar">{ar.map((a, i) => <li key={i}>{a}</li>)}</ul>
                : <p className="ln-dict-noar">مفيش معنى عربي للكلمة دي في المصادر المفتوحة. التعريف الإنجليزي تحت.</p>}
            {en && <div className="ln-dict-en" dir="ltr">{en}</div>}
            {en && <button type="button" className="ln-dict-say-en" onClick={() => say(en)}>🔊 اسمع التعريف بالإنجليزي</button>}
        </div>}

        {miss && <div className="ln-dict-card ln-dict-miss" ref={boxRef}>
            <p className="ln-dict-misst">مش لاقي «<bdi dir="ltr">{tried}</bdi>» في القاموس.</p>
            <p className="ln-dict-hint2">راجع الحروف، أو جرّب الكلمة من غير إضافات (s / ed / ing).</p>
            {sugg.length > 0 && <div className="ln-dict-sugg">
                <span className="ln-dict-sugglbl">يمكن تقصد:</span>
                {sugg.map(s => <button type="button" key={s} className="ln-dict-chip" dir="ltr" onClick={() => pick(s)}>{s}</button>)}
            </div>}
        </div>}

        <div className="ln-dict-src">
            <div className="ln-dict-srch">المصادر والرخص</div>
            <p>
                القاموس ده مبني على مصادر مفتوحة، ومفيش فيه كلمة واحدة من قاموس مدفوع:
            </p>
            <ul>
                <li>FreeDict English–Arabic 0.6.3 (ArabEyes) — رخصة GNU GPL 2.0 أو أحدث. <a href="https://freedict.org/" target="_blank" rel="noopener noreferrer">freedict.org</a></li>
                <li>ويكاموس الإنجليزي عبر kaikki.org — رخصة CC BY-SA 4.0. <a href="https://kaikki.org/dictionary/English/" target="_blank" rel="noopener noreferrer">kaikki.org</a></li>
                <li>WordNet 3.0 — جامعة برينستون، رخصة WordNet. <a href="https://wordnet.princeton.edu/" target="_blank" rel="noopener noreferrer">wordnet.princeton.edu</a></li>
            </ul>
            <p>
                ملفات القاموس نفسها (المشتقة من المصادر دي) متاحة للتحميل من نفس الموقع، بنفس الرخص،
                في مجلد <bdi dir="ltr">/dict/</bdi>. لو وزّعت نسخة منها، لازم تحافظ على نفس الرخص والنسبة دي.
                {' '}<a href={`${BASE}dict/LICENSE.txt`} target="_blank" rel="noopener noreferrer">نص الرخص كامل</a>
            </p>
        </div>
    </div>;
}
