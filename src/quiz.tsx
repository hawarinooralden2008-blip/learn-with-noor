import { useEffect, useRef, useState } from 'react';
import { ExamBody } from './exam';

type W = { id: number; word: string; meaning: string };
type Q = { w: W; opts: string[]; right: number };

const KEY = 'lwn_quiz_miss';
const MOST = 10;
const LEAST = 4;

const readMiss = (): Record<string, number> => {
    try { const r = localStorage.getItem(KEY); const o = r ? JSON.parse(r) : null; return o && typeof o === 'object' ? o : {}; }
    catch (e) { return {}; }
};
const writeMiss = (m: Record<string, number>) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} };

/* up to ten of his own studied words, with the ones he keeps getting wrong weighted up */
function pickWords(pool: W[], miss: Record<string, number>, n: number): W[] {
    const items = pool.slice();
    const out: W[] = [];
    while (out.length < n && items.length > 0) {
        const w = items.map(it => 1 + 2 * Math.min(4, miss[String(it.id)] || 0));
        let total = 0;
        for (const x of w) total += x;
        let r = Math.random() * total;
        let k = 0;
        for (; k < items.length; k += 1) { r -= w[k]; if (r <= 0) break; }
        if (k >= items.length) k = items.length - 1;
        out.push(items[k]);
        items.splice(k, 1);
    }
    return out;
}

function buildQuiz(pool: W[], all: W[], miss: Record<string, number>): Q[] {
    const chosen = pickWords(pool, miss, Math.min(MOST, pool.length));
    const meanings = all.map(p => p.meaning);
    return chosen.map(w => {
        const opts: string[] = [w.meaning];
        let guard = 0;
        while (opts.length < 4 && guard < 600) {
            guard += 1;
            const c = meanings[Math.floor(Math.random() * meanings.length)];
            if (!c || c === w.meaning || opts.indexOf(c) >= 0) continue;
            opts.push(c);
        }
        for (let i = opts.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = opts[i]; opts[i] = opts[j]; opts[j] = t;
        }
        return { w, opts, right: opts.indexOf(w.meaning) };
    });
}

const ICON = <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
    <rect x="7" y="4" width="18" height="24" rx="3" fill="#fff" stroke="#2b2118" strokeWidth="2" />
    <path d="M12 11h8M12 16h8M12 21h4" stroke="#ff7b00" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M18 21l2.6 2.6L26 18" stroke="#1b7a3a" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
</svg>;

export function Quiz({ pool, all, onMiss }: { pool: W[]; all: W[]; onMiss?: (m: Record<string, number>) => void }) {
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState<'mean' | 'exam'>('mean');
    const [stage, setStage] = useState<'intro' | 'q' | 'done'>('intro');
    const [qs, setQs] = useState<Q[]>([]);
    const [i, setI] = useState(0);
    const [picked, setPicked] = useState<number | null>(null);
    const [score, setScore] = useState(0);
    const [missed, setMissed] = useState<string[]>([]);
    const [known, setKnown] = useState(0);
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const d = ref.current;
        if (!d) return;
        if (open && !d.open) d.showModal();
        if (!open && d.open) d.close();
    }, [open]);

    const start = () => {
        if (pool.length < LEAST) return;
        const m = readMiss();
        setQs(buildQuiz(pool, all, m));
        setI(0); setPicked(null); setScore(0); setMissed([]); setStage('q');
    };
    const openIt = () => { setKnown(Object.keys(readMiss()).length); setStage('intro'); setOpen(true); };

    const answer = (k: number) => {
        if (picked !== null || !qs[i]) return;
        setPicked(k);
        const q = qs[i];
        const m = readMiss();
        const key = String(q.w.id);
        if (k === q.right) {
            setScore(s => s + 1);
            const n = Math.max(0, (m[key] || 0) - 1);
            if (n === 0) delete m[key]; else m[key] = n;
        } else {
            m[key] = Math.min(6, (m[key] || 0) + 1);
            setMissed(ms => ms.concat(q.w.word));
        }
        writeMiss(m);
        if (onMiss) onMiss(m);
    };

    const next = () => {
        if (i + 1 >= qs.length) setStage('done');
        else { setI(i + 1); setPicked(null); }
    };

    const line = score === qs.length && qs.length > 0 ? 'كلهم صح. جامد.'
        : score >= 7 ? 'كويس. جرّب تاني وتجيب العلامة الكاملة.'
        : score >= 4 ? 'محتاج مراجعة. الكلمات اللي غلطت فيها هتجيلك تاني.'
        : 'ابدأ بالكلمات اللي غلطت فيها، وهتلاقيها كتير في الامتحان الجاي.';

    return <>
        <button type="button" className="ln-bubble" aria-label="امتحن نفسك" onClick={openIt}>{ICON}</button>
        <button type="button" className="ln-bubble ln-bubble-top" aria-label="امتحن نفسك" onClick={openIt}>{ICON}</button>
        <dialog ref={ref} className="ln-quiz" dir="rtl" onClose={() => setOpen(false)} onClick={e => { if (e.target === ref.current) setOpen(false); }}>
            <div className="ln-quiz-head">
                <span className="ln-quiz-title">امتحن نفسك</span>
                <button type="button" className="ln-quiz-x" aria-label="اقفل" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="ln-quiz-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'mean'} className={`ln-quiz-tab${tab === 'mean' ? ' on' : ''}`} onClick={() => setTab('mean')}>معاني الكلمات</button>
                <button type="button" role="tab" aria-selected={tab === 'exam'} className={`ln-quiz-tab${tab === 'exam' ? ' on' : ''}`} onClick={() => setTab('exam')}>زي الوزارة</button>
            </div>
            <div className="ln-quiz-body">
                {tab === 'exam' ? <ExamBody onClose={() => setOpen(false)} /> : <>
                {stage === 'intro' && (pool.length < LEAST
                    ? <>
                        <p className="ln-quiz-intro">افتح كام كلمة الأول.</p>
                        <p className="ln-quiz-note">الامتحان بيجي من الكلمات اللي انت فتحتها أو دوّرت عليها. افتح {LEAST} كلمات على الأقل (دوس «اسمعها» على الكارت) وارجع امتحن نفسك.</p>
                        <button type="button" className="ln-quiz-x2" onClick={() => setOpen(false)}>تمام</button>
                    </>
                    : <>
                        <p className="ln-quiz-intro">الامتحان من الكلمات اللي انت فتحتها: {pool.length} كلمة. في كل سؤال أربع معاني وواحد بس صح، وفي الآخر تاخد درجتك.</p>
                        {known > 0
                            ? <p className="ln-quiz-note">عندك {known} كلمة بتغلط فيها، هتجيلك أكتر من غيرها.</p>
                            : <p className="ln-quiz-note">اللي تغلط فيه هيرجعلك في الامتحان الجاي أكتر من اللي تعرفه.</p>}
                        <button type="button" className="ln-quiz-next" onClick={start}>يلا نبدأ</button>
                    </>)}
                {stage === 'q' && qs[i] && <>
                    <div className="ln-quiz-step">سؤال {i + 1} من {qs.length}</div>
                    <div className="ln-quiz-word" dir="ltr">{qs[i].w.word}</div>
                    <div className="ln-quiz-opts">
                        {qs[i].opts.map((o, k) => {
                            const cls = picked === null ? '' : k === qs[i].right ? ' right' : k === picked ? ' wrong' : ' dim';
                            return <button key={o + String(k)} type="button" className={`ln-quiz-opt${cls}`} disabled={picked !== null} onClick={() => answer(k)}>{o}</button>;
                        })}
                    </div>
                    {picked !== null && <div className={`ln-quiz-fb${picked === qs[i].right ? ' ok' : ''}`}>{picked === qs[i].right ? 'صح ✓' : `الصح: ${qs[i].w.meaning}`}</div>}
                    {picked !== null && <button type="button" className="ln-quiz-next" onClick={next}>{i + 1 >= qs.length ? 'شوف النتيجة' : 'التالي'}</button>}
                </>}
                {stage === 'done' && <>
                    <div className="ln-quiz-end">نتيجتك</div>
                    <div className="ln-quiz-big">{score} <small>من {qs.length}</small></div>
                    <p className="ln-quiz-line">{line}</p>
                    {missed.length > 0 && <p className="ln-quiz-note">غلطت في: {missed.join(' · ')}</p>}
                    <button type="button" className="ln-quiz-next" onClick={start}>امتحن تاني</button>
                    <button type="button" className="ln-quiz-x2" onClick={() => setOpen(false)}>اقفل</button>
                </>}
                </>}
            </div>
        </dialog>
    </>;
}
