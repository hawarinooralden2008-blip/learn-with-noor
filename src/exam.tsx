import { useEffect, useMemo, useRef, useState } from 'react';
import { BANK, type BankItem } from './exam-bank';

/* «زي الوزارة» — a sentence with a gap and four choices a/b/c/d, the shape of
   the ministry's own papers.

   The seven items of MODEL1 are the ministry's Model 1 for English, 3rd
   secondary, 2025/2026 (Practice Test 1), copied word for word from the
   ministry's PDF. The ministry published no answer key with the paper; the
   right option is the one the sentence needs, and for these seven it is also
   the option a teacher key circulating with the paper gives. Arabic meanings
   under the answer are the printed ones from his book where the book has the
   word, and left out where it does not.

   Everything else comes from BANK (src/exam-bank.ts), built by
   scripts/gen-exam-bank.mjs from the sentences already on the site. */

type Q = { pre: string; post: string; o: string[]; a: number; ar?: string; src?: string };

const MODEL1: Q[] = [
    { pre: 'Educational projects often support ', post: ' groups who lack equal opportunities.', o: ['popular', 'central', 'powerful', 'marginalized'], a: 3, ar: 'مهمش' },
    { pre: "Don't ", post: " the difficulty of this exam; it's very challenging.", o: ['understand', 'underline', 'underestimate', 'undertake'], a: 2, ar: 'يقلل من شأن' },
    { pre: 'The sky was ', post: ', so we could not see the sun.', o: ['overcast', 'bright', 'sunny', 'vague'], a: 0, ar: 'ملبد بالغيوم' },
    { pre: 'The baby began to ', post: ' loudly when it was hungry.', o: ['whisper', 'moan', 'laugh', 'clap'], a: 1, ar: 'يئن' },
    { pre: 'The chicks are ', post: ' from their eggs now.', o: ['hatching', 'catching', 'watching', 'matching'], a: 0 },
    { pre: 'Cars ', post: ' harmful gas emissions that pollute the air.', o: ['produce', 'introduce', 'deduce', 'misuse'], a: 0, ar: 'ينتج - يولد' },
    { pre: 'When we went out, it was ', post: ' cats and dogs.', o: ['watching', 'dropping', 'playing', 'raining'], a: 3, ar: 'تمطر بغزارة' },
];

const HOW_MANY = 10;

function shuffle<T>(a: T[]): T[] {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = r[i]; r[i] = r[j]; r[j] = t;
    }
    return r;
}

function fromBank(n: number): Q[] {
    return shuffle(BANK as BankItem[]).slice(0, n).map(b => ({ pre: b.pre, post: b.post, o: b.o, a: b.a, ar: b.ar, src: 'bank' }));
}

const LETTERS = ['a', 'b', 'c', 'd'];

export function ExamBody({ onClose }: { onClose: () => void }) {
    const [stage, setStage] = useState<'intro' | 'q' | 'done'>('intro');
    const [qs, setQs] = useState<Q[]>([]);
    const [i, setI] = useState(0);
    const [picked, setPicked] = useState<number | null>(null);
    const [score, setScore] = useState(0);
    const [wrong, setWrong] = useState<string[]>([]);
    const [mode, setMode] = useState<'wiz' | 'bank'>('wiz');
    const endRef = useRef<HTMLDivElement>(null);
    // after answering, bring the «التالي» button into view without a scroll hunt
    useEffect(() => {
        if (picked !== null && endRef.current) endRef.current.scrollIntoView({ block: 'nearest' });
    }, [picked]);

    const start = (m: 'wiz' | 'bank') => {
        const list = m === 'wiz' ? MODEL1.slice() : fromBank(HOW_MANY);
        if (!list.length) return;
        setMode(m); setQs(list); setI(0); setPicked(null); setScore(0); setWrong([]); setStage('q');
    };

    const answer = (k: number) => {
        if (picked !== null || !qs[i]) return;
        setPicked(k);
        if (k === qs[i].a) setScore(s => s + 1);
        else setWrong(w => w.concat(qs[i].o[qs[i].a]));
    };

    const next = () => {
        if (i + 1 >= qs.length) setStage('done');
        else { setI(i + 1); setPicked(null); }
    };

    const q = qs[i];
    const line = score === qs.length && qs.length > 0 ? 'كلهم صح. زي الوزارة بالظبط.'
        : score >= Math.ceil(qs.length * 0.7) ? 'تمام. راجع اللي غلطت فيه وارجع تاني.'
        : 'راجع الكلمات دي كويس، الأسئلة دي بتتكرر في الامتحان.';

    const note = useMemo(() => {
        if (mode === 'wiz') return 'أسئلة نموذج ١ منقولة من ورقة الوزارة زي ما هي.';
        return 'الجمل من الكلمات اللي على الموقع، والاختيارات كلمات من كتابك.';
    }, [mode]);

    return <>
        {stage === 'intro' && <>
            <p className="ln-quiz-intro">زي ورقة الوزارة: جملة فيها فراغ، وأربع اختيارات <bdi dir="ltr">a / b / c / d</bdi>، وواحد بس صح.</p>
            <button type="button" className="ln-quiz-next" onClick={() => start('wiz')}>امتحان الوزارة — نموذج ١ (٧ أسئلة)</button>
            <button type="button" className="ln-quiz-x2" onClick={() => start('bank')}>امتحان من كلمات الموقع (١٠ أسئلة)</button>
            <p className="ln-quiz-note">أسئلة نموذج ١ من ورقة الوزارة الإنجليزية تالتة ثانوي ٢٠٢٥/٢٠٢٦ زي ما هي. الامتحان التاني جمل من الموقع، والاختيارات كلها كلمات من كتابك.</p>
        </>}
        {stage === 'q' && q && <>
            <div className="ln-quiz-step">سؤال {i + 1} من {qs.length}</div>
            <div className="ln-ex-tag" dir="ltr">Choose the correct answer from a, b, c, or d:</div>
            <p className="ln-ex-q" dir="ltr">{q.pre}<span className="ln-ex-blank" aria-label="فراغ" />{q.post}</p>
            <div className="ln-quiz-opts">
                {q.o.map((o, k) => {
                    const cls = picked === null ? '' : k === q.a ? ' right' : k === picked ? ' wrong' : ' dim';
                    return <button key={o + String(k)} type="button" className={`ln-quiz-opt ln-ex-opt${cls}`} disabled={picked !== null} onClick={() => answer(k)}>
                        <span className="ln-ex-letter">{LETTERS[k]})</span><span dir="ltr">{o}</span>
                    </button>;
                })}
            </div>
            {picked !== null && <>
                <div className={`ln-quiz-fb${picked === q.a ? ' ok' : ''}`}>
                    {picked === q.a ? 'صح ✓' : <>الصح: <bdi dir="ltr">{LETTERS[q.a]}) {q.o[q.a]}</bdi>{q.ar ? ` — ${q.ar}` : ''}</>}
                </div>
                <p className="ln-ex-sent" dir="ltr">{q.pre}<b>{q.o[q.a]}</b>{q.post}</p>
                <button type="button" className="ln-quiz-next" onClick={next}>{i + 1 >= qs.length ? 'شوف النتيجة' : 'التالي'}</button>
                <div ref={endRef} />
            </>}
        </>}
        {stage === 'done' && <>
            <div className="ln-quiz-end">نتيجتك</div>
            <div className="ln-quiz-big">{score} <small>من {qs.length}</small></div>
            <p className="ln-quiz-line">{line}</p>
            {wrong.length > 0 && <p className="ln-quiz-note">اللي غلطت فيه: <bdi dir="ltr">{wrong.join(' · ')}</bdi></p>}
            <p className="ln-quiz-note">{note}</p>
            <button type="button" className="ln-quiz-next" onClick={() => start(mode)}>{mode === 'wiz' ? 'امتحان الوزارة تاني' : 'امتحان تاني من كلمات الموقع'}</button>
            <button type="button" className="ln-quiz-x2" onClick={() => start(mode === 'wiz' ? 'bank' : 'wiz')}>{mode === 'wiz' ? 'جرّب امتحان من كلمات الموقع' : 'جرّب امتحان الوزارة'}</button>
            <button type="button" className="ln-quiz-x2" onClick={onClose}>اقفل</button>
        </>}
    </>;
}
