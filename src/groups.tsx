import { useEffect, useRef, useState } from 'react';
import {
    myGroups, createGroup, joinGroup, groupLeave, groupPeople, groupChat, groupSend,
    groupRemove, groupBlock, groupReport,
    type GroupRow, type GroupPerson, type GroupMsg,
} from './board';

const RULE = 'الستريك بيزيد في اليوم اللي ذاكر فيه اتنين على الأقل من أعضاء الجروب.';

function clock(iso: string): string {
    try {
        const d = new Date(iso);
        const now = new Date();
        const t = d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
        if (d.toDateString() === now.toDateString()) return t;
        return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' · ' + t;
    } catch (e) { return ''; }
}

function todayLine(g: GroupRow): string {
    if (g.others_today >= 2) return 'النهاردة اتحسب في الستريك ✓';
    if (g.others_today === 1) return 'واحد ذاكر النهاردة، فاضل واحد';
    if (g.i_today) return 'انت ذاكرت النهاردة، مستنيين حد تاني';
    return 'لسه محدش ذاكر النهاردة';
}

/* The whole section stays hidden until supabase-groups.sql has been pasted:
   myGroups() returns null while the functions are missing. */
export function Groups({ signedIn }: { signedIn: boolean }) {
    const [list, setList] = useState<GroupRow[] | null>(null);
    const [openId, setOpenId] = useState('');
    const [mode, setMode] = useState<'' | 'new' | 'join'>('');
    const [name, setName] = useState('');
    const [code, setCode] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);

    const load = async () => { setList(await myGroups()); };

    useEffect(() => { if (signedIn) load(); else setList(null); }, [signedIn]);

    const fail = (e: unknown) => {
        const m = String((e as Error)?.message || '');
        if (m.includes('name_short')) return 'اسم الجروب قصير. اكتب حرفين على الأقل.';
        if (m.includes('name_long')) return 'اسم الجروب طويل. خليه 30 حرف على الأكثر.';
        if (m.includes('too_many_groups')) return 'انت عامل 5 جروبات بالفعل. امسح واحد الأول.';
        if (m.includes('not_signed_in')) return 'ادخل بحسابك الأول.';
        if (m.includes('not_member')) return 'انت مش عضو في الجروب ده.';
        if (m.includes('too_long')) return 'الرسالة طويلة. خليها 500 حرف على الأكثر.';
        return 'حصلت مشكلة. جرّب تاني.';
    };

    const make = async () => {
        const n = name.replace(/\s+/g, ' ').trim();
        if (n.length < 2) { setMsg('اكتب اسم الجروب الأول.'); return; }
        setBusy(true); setMsg('');
        try {
            const g = await createGroup(n);
            setName(''); setMode(''); setMsg('اتعمل ✓ ابعت الكود لأصحابك.');
            await load();
            setOpenId(g.id);
        } catch (e) { setMsg(fail(e)); }
        setBusy(false);
    };

    const join = async () => {
        const c = code.trim().toUpperCase();
        if (!c) { setMsg('اكتب كود الجروب.'); return; }
        setBusy(true); setMsg('');
        try {
            const r = await joinGroup(c);
            if (r === 'joined') { setMsg('دخلت الجروب ✓'); setCode(''); setMode(''); }
            else if (r === 'no_group') setMsg('مفيش جروب بالكود ده. راجع الكود مع صاحبه.');
            else if (r === 'already') setMsg('انت عضو في الجروب ده أصلاً.');
            else if (r === 'full') setMsg('الجروب كامل (20 عضو).');
            else if (r === 'blocked') setMsg('مش متاح.');
            else setMsg('حصلت مشكلة. جرّب تاني.');
            await load();
        } catch (e) { setMsg(fail(e)); }
        setBusy(false);
    };

    if (!signedIn || list === null) return null;

    const open = list.find(g => g.id === openId) || null;

    if (open) {
        return <GroupView g={open} onBack={() => { setOpenId(''); load(); }} onChanged={load} />;
    }

    return <section className="ln-req">
        <div className="ln-req-head">
            <h3 className="ln-req-h">الجروبات</h3>
            <span className="ln-fr-count">{list.length} جروب</span>
        </div>
        <p className="ln-req-tiny">الجروب بالدعوة: انت اللي تبعت الكود، ومحدش يدخل من غير كودك. {RULE}</p>

        <div className="ln-grp-btns">
            <button type="button" className={`ln-req-btn${mode === 'new' ? ' on' : ''}`} onClick={() => { setMode(mode === 'new' ? '' : 'new'); setMsg(''); }}>اعمل جروب</button>
            <button type="button" className={`ln-req-btn${mode === 'join' ? ' on' : ''}`} onClick={() => { setMode(mode === 'join' ? '' : 'join'); setMsg(''); }}>ادخل بكود</button>
        </div>

        {mode === 'new' && <div className="ln-fr-add">
            <input className="ln-finput" dir="auto" maxLength={30} placeholder="اسم الجروب" value={name} onChange={e => setName(e.target.value)} />
            <button type="button" className="ln-fbtn" disabled={busy} onClick={make}>{busy ? '…' : 'اعمل'}</button>
        </div>}
        {mode === 'join' && <div className="ln-fr-add">
            <input className="ln-finput" dir="ltr" maxLength={6} placeholder="كود الجروب" value={code} onChange={e => setCode(e.target.value.toUpperCase())} />
            <button type="button" className="ln-fbtn" disabled={busy} onClick={join}>{busy ? '…' : 'ادخل'}</button>
        </div>}
        {msg && <p className="ln-fmsg">{msg}</p>}

        {list.length === 0
            ? <p className="ln-req-tiny" style={{ marginTop: 10 }}>لسه مفيش جروب. اعمل واحد وابعت الكود لأصحابك، والستريك هيبدأ يزيد لما تذاكروا انت وواحد معاك.</p>
            : <div className="ln-req-list">
                <div className="ln-req-lh">جروباتك</div>
                {list.map(g => <button type="button" key={g.id} className="ln-grp-card" onClick={() => { setOpenId(g.id); setMsg(''); }}>
                    <span className="ln-grp-nm">{g.name}{g.is_owner ? <em className="ln-grp-own">صاحبها</em> : null}</span>
                    <span className="ln-grp-meta">
                        <b className="ln-fr-streak">🔥 {g.streak}</b>
                        <span className="ln-grp-sub">{g.members} من {g.cap} · {todayLine(g)}</span>
                    </span>
                </button>)}
            </div>}
    </section>;
}

function GroupView({ g, onBack, onChanged }: { g: GroupRow; onBack: () => void; onChanged: () => void }) {
    const [people, setPeople] = useState<GroupPerson[]>([]);
    const [msgs, setMsgs] = useState<GroupMsg[]>([]);
    const [body, setBody] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [me, setMe] = useState('');
    const endRef = useRef<HTMLDivElement | null>(null);

    const load = async () => {
        try {
            setPeople(await groupPeople(g.id));
            setMsgs(await groupChat(g.id));
        } catch (e) { /* stays as it was */ }
    };

    useEffect(() => {
        load();
        const u = setTimeout(async () => {
            try { const { data } = await (await import('./board')).sb.auth.getUser(); setMe(data.user?.id || ''); } catch (e) {}
        }, 0);
        const t = window.setInterval(load, 25000);
        return () => { window.clearInterval(t); window.clearTimeout(u); };
    }, [g.id]);

    const copy = async () => {
        try { await navigator.clipboard.writeText(g.code); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch (e) {}
    };

    const send = async () => {
        const b = body.trim();
        if (!b) return;
        setBusy(true); setMsg('');
        try { await groupSend(g.id, b); setBody(''); await load(); endRef.current?.scrollIntoView({ block: 'nearest' }); }
        catch (e) { setMsg(String((e as Error)?.message || '').includes('too_long') ? 'الرسالة طويلة، خليها 500 حرف.' : 'الرسالة مبعتتش. جرّب تاني.'); }
        setBusy(false);
    };

    const remove = async (p: GroupPerson) => {
        if (!window.confirm(`تشيل ${p.name} من الجروب؟`)) return;
        try { await groupRemove(g.id, p.uid); } catch (e) {}
        load(); onChanged();
    };

    const block = async (p: GroupPerson) => {
        if (!window.confirm(`تحظر ${p.name}؟ هيطلع من الجروب ومش هيرجع بالكود تاني.`)) return;
        try { await groupBlock(g.id, p.uid); } catch (e) {}
        load(); onChanged();
    };

    const report = async (m: GroupMsg) => {
        const reason = window.prompt('اكتب سبب البلاغ (اختياري)');
        if (reason === null) return;
        try { await groupReport(g.id, m.id, reason); setMsg('اتبلّغ ✓'); } catch (e) { setMsg('البلاغ مبعتش. جرّب تاني.'); }
    };

    const leave = async () => {
        if (!window.confirm('تسيب الجروب؟')) return;
        try {
            const r = await groupLeave(g.id);
            if (r === 'owner_leaves') { setMsg('انت صاحب الجروب، مش هينفع تسيبه.'); return; }
        } catch (e) {}
        onBack();
    };

    const chrono = [...msgs].reverse();

    return <section className="ln-req">
        <div className="ln-req-head">
            <button type="button" className="ln-req-btn" onClick={onBack}>→ كل الجروبات</button>
            <span className="ln-fr-count">{g.members} من {g.cap}</span>
        </div>

        <div className="ln-grp-top">
            <div>
                <div className="ln-grp-title">{g.name}</div>
                <div className="ln-grp-rule">{RULE}</div>
            </div>
            <div className="ln-grp-flame">
                <svg viewBox="0 0 100 130" aria-hidden="true"><path d="M50 4c14 26 34 34 34 62a34 34 0 0 1-68 0C16 40 38 32 50 4z" fill="#ff4d1a" /><path d="M50 44c8 14 17 18 17 32a17 17 0 0 1-34 0c0-14 9-18 17-32z" fill="#ffb02e" /></svg>
                <b>{g.streak}</b>
                <span>يوم</span>
            </div>
        </div>
        <p className="ln-grp-today">{todayLine(g)}</p>

        <div className="ln-fr-code">
            <span className="ln-fr-codelbl">كود الجروب</span>
            <b className="ln-fr-codev" dir="ltr">{g.code}</b>
            <button type="button" className="ln-req-btn" onClick={copy}>{copied ? 'اتنسخ ✓' : 'انسخ'}</button>
        </div>
        <p className="ln-req-tiny">ابعت الكود ده للي تحب يدخل معاك.</p>
        {msg && <p className="ln-fmsg">{msg}</p>}

        <div className="ln-req-list">
            <div className="ln-req-lh">الأعضاء</div>
            {people.map(p => <div className="ln-req-row" key={p.uid}>
                <span className="ln-req-w">{p.name}{p.is_owner ? <em className="ln-grp-own">صاحبها</em> : null}</span>
                <span className="ln-fr-today">{p.studied_today ? 'ذاكر النهاردة ✓' : 'لسه'}</span>
                {g.is_owner && !p.is_owner && <span className="ln-grp-acts">
                    <button type="button" className="ln-fr-no" onClick={() => remove(p)}>شيل</button>
                    <button type="button" className="ln-fr-block" onClick={() => block(p)}>بلوك</button>
                </span>}
            </div>)}
        </div>

        <div className="ln-req-list">
            <div className="ln-req-lh">كلام الجروب</div>
            {chrono.length === 0 && <p className="ln-req-tiny">مفيش كلام لسه. اكتب أول رسالة.</p>}
            <div className="ln-grp-msgs">
                {chrono.map(m => <div key={m.id} className={`ln-grp-msg${m.uid === me ? ' me' : ''}`}>
                    <div className="ln-grp-who">{m.name} <span className="ln-grp-when">{clock(m.created_at)}</span></div>
                    <div className="ln-grp-body">{m.body}</div>
                    {m.uid !== me && <button type="button" className="ln-grp-rep" onClick={() => report(m)}>بلّغ</button>}
                </div>)}
                <div ref={endRef} />
            </div>
            <div className="ln-fr-add">
                <input className="ln-finput" dir="auto" maxLength={500} placeholder="اكتب رسالة" value={body} onChange={e => setBody(e.target.value)} />
                <button type="button" className="ln-fbtn" disabled={busy} onClick={send}>{busy ? '…' : 'ابعت'}</button>
            </div>
        </div>

        <button type="button" className="ln-grp-leave" onClick={leave}>{g.is_owner ? 'الجروب بتاعك' : 'اسيب الجروب'}</button>
    </section>;
}
