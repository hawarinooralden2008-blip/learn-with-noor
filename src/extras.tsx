import { useEffect, useRef, useState } from 'react';
import { Chats } from './chat';
import { sb, myFriendCode, addFriend, myRequests, respondRequest, myFriends, blockUser, myThreads, dmThread, sendDm, markThreadRead, reportDm, chatState, chatThreads, myBets, challengeFriend, respondBet, voteEndBet, cancelBet, type Msg, type ChatState, type Bet } from './board';

/* ---------- trial helpers ---------- */

type Trial = { ends: string | null };

async function myTrial(): Promise<Trial> {
    try {
        const { data, error } = await sb.rpc('my_trial');
        if (error) return { ends: null };
        const j = data as { ok?: boolean; trial_ends_at?: string } | null;
        return { ends: j && j.ok && j.trial_ends_at ? j.trial_ends_at : null };
    } catch (e) { return { ends: null }; }
}

async function claimCode(): Promise<{ code?: string; ends?: string; error?: string }> {
    const { data: u } = await sb.auth.getUser();
    const uid = u && u.user ? u.user.id : '';
    if (!uid) return { error: 'signin' };
    const { data, error } = await sb.rpc('claim_trial_code', { p_account: uid });
    if (error) return { error: error.message };
    const j = data as { ok?: boolean; code?: string; trial_ends_at?: string; error?: string } | null;
    if (!j || !j.ok) return { error: (j && j.error) || 'no_codes' };
    return { code: j.code, ends: j.trial_ends_at };
}

function fmt(d: string | null | undefined): string {
    if (!d) return '';
    try { return new Date(d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }); } catch (e) { return d.slice(0, 10); }
}

/* ---------- dua text (placeholder until Noor sends his own) ---------- */
const DUA = [
    'اللهم اغفر لي ولوالدي وارحمهما كما ربّياني صغيرًا، واجعلنا جميعًا من أهل الخير والرضا والعافية'
];

/* ---------- gift box -> dua -> scratch card ---------- */

export function TrialGift({ signedIn }: { signedIn: boolean }) {
    const [stage, setStage] = useState<'closed' | 'dua' | 'card'>('closed');
    const [trial, setTrial] = useState<Trial>({ ends: null });
    const [code, setCode] = useState<string | null>(null);
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const drawing = useRef(false);
    const started = useRef(false);

    useEffect(() => { myTrial().then(setTrial); }, []);

    const paint = () => {
        const c = canvasRef.current;
        if (!c) return;
        const r = c.getBoundingClientRect();
        c.width = Math.round(r.width);
        c.height = Math.round(r.height);
        const x = c.getContext('2d');
        if (!x) return;
        const g = x.createLinearGradient(0, 0, c.width, c.height);
        g.addColorStop(0, '#cfd2d6');
        g.addColorStop(0.45, '#eef0f2');
        g.addColorStop(0.55, '#b9bec4');
        g.addColorStop(1, '#d9dde1');
        x.fillStyle = g;
        x.fillRect(0, 0, c.width, c.height);
        x.fillStyle = 'rgba(42,29,20,.55)';
        x.font = '700 15px system-ui, sans-serif';
        x.textAlign = 'center';
        x.fillText('اكشط هنا بإصبعك', c.width / 2, c.height / 2 + 5);
    };

    useEffect(() => { if (stage === 'card') paint(); }, [stage]);

    const erase = (ev: PointerEvent | React.PointerEvent) => {
        const c = canvasRef.current;
        if (!c) return;
        const r = c.getBoundingClientRect();
        const x = c.getContext('2d');
        if (!x) return;
        const px = ('clientX' in ev ? ev.clientX : 0) - r.left;
        const py = ('clientY' in ev ? ev.clientY : 0) - r.top;
        x.globalCompositeOperation = 'destination-out';
        x.beginPath();
        x.arc(px, py, 22, 0, Math.PI * 2);
        x.fill();
    };

    const begin = async () => {
        if (started.current) { drawing.current = true; return; }
        if (!signedIn) { setMsg('اعمل حساب أو ادخل الأول، عشان التجربة تتسجل باسمك.'); return; }
        started.current = true;
        drawing.current = true;
        setBusy(true);
        const r = await claimCode();
        setBusy(false);
        if (r.error === 'no_codes') { setMsg('الكودات خلصت دلوقتي. كلّم نور وهو يبعتلك كود.'); started.current = false; return; }
        if (r.error === 'signin') { setMsg('ادخل الأول عشان نفتحلك الكود.'); started.current = false; return; }
        if (r.error) { setMsg('حصلت مشكلة، جرّب تاني.'); started.current = false; return; }
        setCode(r.code || '');
        setTrial({ ends: r.ends || null });
    };

    const onDown = async (ev: React.PointerEvent) => {
        ev.preventDefault();
        await begin();
        if (started.current) erase(ev);
    };
    const onMove = (ev: React.PointerEvent) => { if (drawing.current) { ev.preventDefault(); erase(ev); } };
    const onUp = () => { drawing.current = false; };

    if (stage === 'closed') {
        return <section className="ln-gift">
            <div className="ln-gift-box" aria-hidden="true">🎁</div>
            <p className="ln-gift-h">فيه هدية مستنياك</p>
            <button type="button" className="ln-gift-btn" onClick={() => setStage('dua')}>🎁 افتح الهدية</button>
            {trial.ends ? <p className="ln-gift-note">تجربتك شغالة لحد {fmt(trial.ends)}</p> : <p className="ln-gift-note">كل كلمة في الموقع مفتوحة لك ٧ أيام بكود الهدية.</p>}
        </section>;
    }

    if (stage === 'dua') {
        return <section className="ln-gift ln-gift-dua">
            <div className="ln-dua">
                {DUA.map((d, i) => <p key={i}>{d}</p>)}
            </div>
            <button type="button" className="ln-gift-btn" onClick={() => setStage('card')}>خلصت ✓</button>
            <p className="ln-gift-note">اقرا الدعاء للآخر، وبعدها الكارت هيظهر.</p>
        </section>;
    }

    return <section className="ln-gift ln-gift-card">
        <div className="ln-charge">
            <div className="ln-charge-top">
                <span className="ln-charge-logo" aria-hidden="true">🍿</span>
                <span className="ln-charge-brand" dir="ltr">Learn with Noor</span>
            </div>
            <div className="ln-charge-word">كارت شحن · ٧ أيام</div>
            <div className="ln-charge-stage">
                <div className="ln-charge-code" dir="ltr">{code || (busy ? '…' : '')}</div>
                <canvas ref={canvasRef} className="ln-charge-scratch"
                    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onUp} />
            </div>
            <div className="ln-charge-foot">
                {trial.ends ? `التجربة شغالة لحد ${fmt(trial.ends)}` : 'اكشط الفضي بإصبعك عشان يطلع الكود.'}
            </div>
        </div>
        {msg && <p className="ln-gift-note ln-gift-warn">{msg}</p>}
    </section>;
}

/* ---------- word requests ---------- */

type Req = { word: string; shown_word: string; status: string; ask_count: number; created_at: string };

export function WordRequest() {
    const [open, setOpen] = useState(false);
    const [word, setWord] = useState('');
    const [nm, setNm] = useState('');
    const [note, setNote] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [rows, setRows] = useState<Req[]>([]);

    const load = async () => {
        const { data } = await sb.from('word_requests_public').select('word,shown_word,status,ask_count,created_at').order('created_at', { ascending: false }).limit(40);
        setRows((data || []) as Req[]);
    };
    useEffect(() => { load(); }, []);

    const send = async () => {
        const w = word.trim();
        if (!w) { setMsg('اكتب الكلمة الأول.'); return; }
        setBusy(true); setMsg('');
        const { data, error } = await sb.rpc('request_word', { p_word: w, p_name: nm.trim() || null, p_note: note.trim() || null });
        setBusy(false);
        if (error) { setMsg('مش عارف أبعت الطلب دلوقتي. جرّب تاني.'); return; }
        const j = data as { ok?: boolean } | null;
        if (!j || !j.ok) { setMsg('اكتب كلمة صح.'); return; }
        setMsg('وصلنا طلبك ✓ الكلمة هتتضاف بعد ما نتأكد من مشهدها.');
        setWord(''); setNote('');
        load();
    };

    return <section className="ln-req">
        <div className="ln-req-head">
            <h3 className="ln-req-h">مش لاقي كلمة؟</h3>
            <button type="button" className="ln-req-btn" onClick={() => { setOpen(!open); setMsg(''); }}>{open ? 'اقفل' : 'ابعت كلمة'}</button>
        </div>
        {open && <div className="ln-req-form">
            <label className="ln-flabel" htmlFor="ln-rw">الكلمة اللي تدور عليها</label>
            <input id="ln-rw" className="ln-finput" dir="auto" value={word} onChange={e => setWord(e.target.value)} maxLength={60} />
            <label className="ln-flabel" htmlFor="ln-rn">اسمك <span className="ln-fopt">(اختياري)</span></label>
            <input id="ln-rn" className="ln-finput" dir="auto" value={nm} onChange={e => setNm(e.target.value)} maxLength={30} />
            <label className="ln-flabel" htmlFor="ln-rc">ملاحظة <span className="ln-fopt">(اختياري)</span></label>
            <input id="ln-rc" className="ln-finput" dir="auto" value={note} onChange={e => setNote(e.target.value)} maxLength={120} />
            <button type="button" className="ln-fbtn" disabled={busy} onClick={send}>{busy ? '…' : 'ابعت الطلب'}</button>
            {msg && <p className="ln-fmsg">{msg}</p>}
            <p className="ln-req-tiny">الكلمة مش بتتضاف على طول. بنتأكد من مشهدها الأول، وبعدها تظهر في الموقع.</p>
        </div>}
        <div className="ln-req-list">
            <div className="ln-req-lh">الطلبات</div>
            {rows.length === 0 && <p className="ln-req-tiny">مفيش طلبات لسه.</p>}
            {rows.map(r => <div className="ln-req-row" key={r.word}>
                <span className="ln-req-w" dir="auto">{r.shown_word || r.word}</span>
                {r.ask_count > 1 && <span className="ln-req-c">×{r.ask_count}</span>}
                <span className={r.status === 'added' ? 'ln-req-ok' : 'ln-req-wait'}>{r.status === 'added' ? 'اتضافت ✓' : 'قيد الانتظار'}</span>
            </div>)}
        </div>
    </section>;
}

/* ---------- owner codes page (no key: his own signed-in account) ---------- */

type CodeRow = { code: string; created_at: string; claimed_by: string | null; claimed_at: string | null; trial_ends_at: string | null; state: string };

export function CodesBox({ signedIn }: { signedIn: boolean }) {
    const [who, setWho] = useState<{ signed: boolean; owner: boolean } | null>(null);
    const [rows, setRows] = useState<CodeRow[]>([]);
    const [newCode, setNewCode] = useState('');
    const [msg, setMsg] = useState('');
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    const check = async () => {
        try {
            const { data, error } = await sb.rpc('owner_whoami');
            if (error) { setWho({ signed: true, owner: false }); return; }
            const j = data as { signed_in?: boolean; owner?: boolean } | null;
            setWho({ signed: !!(j && j.signed_in), owner: !!(j && j.owner) });
            if (j && j.owner) load();
        } catch (e) { setWho({ signed: true, owner: false }); }
    };
    const load = async () => {
        const { data, error } = await sb.rpc('owner_list_codes_uid');
        if (error) return;
        setRows((data || []) as CodeRow[]);
    };
    const gen = async () => {
        setBusy(true); setMsg('');
        const { data, error } = await sb.rpc('owner_generate_code_uid', { p_how_many: 1 });
        setBusy(false);
        if (error) { setMsg('مش عارف أعمل كود دلوقتي. جرّب تاني.'); return; }
        const j = data as { ok?: boolean; codes?: string[]; error?: string } | null;
        if (j && j.ok && j.codes && j.codes[0]) { setNewCode(j.codes[0]); load(); return; }
        setMsg('الحساب ده مش متسجل كمالك.');
    };
    useEffect(() => { check(); }, []);

    if (!who) return null;
    if (!signedIn) return <section className="ln-codes">
        <div className="ln-req-head"><h3 className="ln-req-h">الكودات</h3></div>
        <p className="ln-req-tiny">ادخل بحسابك الأول عشان تفتح صفحة الكودات.</p>
    </section>;
    if (!who.owner) return null;

    return <section className="ln-codes">
        <div className="ln-req-head">
            <h3 className="ln-req-h">الكودات</h3>
            <button type="button" className="ln-req-btn" onClick={() => setOpen(!open)}>{open ? 'اقفل' : 'افتح'}</button>
        </div>
        {open && <>
            <button type="button" className="ln-gift-btn" disabled={busy} onClick={gen}>{busy ? '…' : 'كود جديد +'}</button>
            {newCode && <p className="ln-code-new" dir="ltr">{newCode}</p>}
            {msg && <p className="ln-fmsg">{msg}</p>}
            <div className="ln-req-list">
                {rows.length === 0 && <p className="ln-req-tiny">مفيش كودات لسه.</p>}
                {rows.map(r => <div className="ln-req-row" key={r.code}>
                    <span className="ln-req-w" dir="ltr">{r.code}</span>
                    <span className="ln-req-c">{r.state}</span>
                    {r.trial_ends_at && <span className="ln-req-tiny">لحد {fmt(r.trial_ends_at)}</span>}
                </div>)}
            </div>
        </>}
    </section>;
}

/* ---------- friends + streak ---------- */

type Fr = { friend_id: string; name: string; streak: number; me_today: boolean; them_today: boolean };
type Rq = { request_id: string; from_id: string; from_name: string; created_at: string };

export function Friends({ signedIn }: { signedIn: boolean }) {
    const [code, setCode] = useState('');
    const [friends, setFriends] = useState<Fr[]>([]);
    const [reqs, setReqs] = useState<Rq[]>([]);
    const [inp, setInp] = useState('');
    const [msg, setMsg] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [ready, setReady] = useState(false);
    const [chatReady, setChatReady] = useState(false);
    const [bets, setBets] = useState<Bet[]>([]);
    const [betsReady, setBetsReady] = useState(false);
    const [ask, setAsk] = useState<{ id: string; name: string } | null>(null);
    const [chatsOpen, setChatsOpen] = useState(false);
    const [chatFullReady, setChatFullReady] = useState(false);
    const [me, setMe] = useState('');

    const load = async () => {
        try {
            const c = await myFriendCode();
            setCode(c || '');
            setReady(true);
            setFriends(await myFriends());
            setReqs(await myRequests());
            const u = await sb.auth.getUser();
            setMe(u.data.user?.id || '');
            try { await myThreads(); setChatReady(true); } catch (e) { setChatReady(false); }
            try { setBets(await myBets()); setBetsReady(true); } catch (e) { setBetsReady(false); }
            try { await chatThreads(); setChatFullReady(true); } catch (e) { setChatFullReady(false); }
        } catch (e) { /* tables not installed yet, or offline: section stays hidden */ }
    };
    useEffect(() => { if (signedIn) load(); }, [signedIn]);

    const copy = async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch (e) {}
    };

    const send = async () => {
        const c = inp.trim().toUpperCase();
        if (!c) { setMsg('اكتب كود صاحبك الأول.'); return; }
        setBusy(true); setMsg('');
        try {
            const r = await addFriend(c);
            if (r === 'sent') { setMsg('وصل الطلب ✓ لما يقبله هتبقوا صحاب.'); setInp(''); }
            else if (r === 'no_code') setMsg('مفيش حد بالكود ده. راجع الكود معاه.');
            else if (r === 'self') setMsg('ده كودك انت.');
            else if (r === 'already') setMsg('انتوا صحاب أصلاً.');
            else if (r === 'blocked') setMsg('مش متاح.');
            else setMsg('حصلت مشكلة. جرّب تاني.');
        } catch (e) { setMsg('حصلت مشكلة. جرّب تاني.'); }
        setBusy(false);
        load();
    };

    const respond = async (id: string, ok: boolean) => {
        try { await respondRequest(id, ok); } catch (e) {}
        load();
    };

    const doChallenge = async (id: string, days: number) => {
        setAsk(null);
        try {
            const r = await challengeFriend(id, days);
            if (r === 'sent') setMsg('وصل التحدي ✓');
            else if (r === 'busy') setMsg('فيه تحدي شغال بينكم أصلاً.');
            else if (r === 'not_friends') setMsg('انتوا مش صحاب.');
            else if (r === 'blocked') setMsg('مش متاح.');
            else setMsg('حصلت مشكلة. جرّب تاني.');
        } catch (e) { setMsg('حصلت مشكلة. جرّب تاني.'); }
        load();
    };
    const doBetRespond = async (id: string, ok: boolean) => { try { await respondBet(id, ok); } catch (e) {} load(); };
    const doVote = async (id: string) => { try { await voteEndBet(id); } catch (e) {} load(); };
    const doCancel = async (id: string) => { try { await cancelBet(id); } catch (e) {} load(); };

    const block = async (id: string, name: string) => {
        if (!window.confirm(`تحظر ${name}؟ هتشيله من صحابك ومش هتقدر تبعتله.`)) return;
        try { await blockUser(id); } catch (e) {}
        load();
    };

    if (!signedIn) return <section className="ln-req">
        <div className="ln-req-head"><h3 className="ln-req-h">الصحاب والستريك</h3></div>
        <p className="ln-req-tiny">سجّل دخولك الأول عشان تضيف صحابك وتشوف الستريك بينكم.</p>
    </section>;

    if (!ready) return null;

    if (chatsOpen) return <Chats me={me} onClose={() => { setChatsOpen(false); load(); }} />;

    return <section className="ln-req">
        <div className="ln-req-head">
            <h3 className="ln-req-h">الصحاب والستريك</h3>
            {chatFullReady && <button type="button" className="ln-fr-msg" onClick={() => setChatsOpen(true)}>الرسايل 💬</button>}
            <span className="ln-fr-count">{friends.length} صاحب</span>
        </div>

        <div className="ln-fr-code">
            <span className="ln-fr-codelbl">كودك</span>
            <b className="ln-fr-codev" dir="ltr">{code || '…'}</b>
            <button type="button" className="ln-req-btn" onClick={copy}>{copied ? 'اتنسخ ✓' : 'انسخ'}</button>
        </div>
        <p className="ln-req-tiny">ابعت الكود ده لصاحبك، وهو يحطه عند نفسه.</p>

        <div className="ln-fr-add">
            <input className="ln-finput" dir="ltr" placeholder="كود صاحبك" value={inp}
                onChange={e => setInp(e.target.value.toUpperCase())} maxLength={6} />
            <button type="button" className="ln-fbtn" disabled={busy} onClick={send}>{busy ? '…' : 'ابعت طلب'}</button>
        </div>
        {msg && <p className="ln-fmsg">{msg}</p>}

        {reqs.length > 0 && <div className="ln-req-list">
            <div className="ln-req-lh">طلبات جاية</div>
            {reqs.map(r => <div className="ln-req-row" key={r.request_id}>
                <span className="ln-req-w">{r.from_name}</span>
                <button type="button" className="ln-fr-ok" onClick={() => respond(r.request_id, true)}>قبول</button>
                <button type="button" className="ln-fr-no" onClick={() => respond(r.request_id, false)}>رفض</button>
            </div>)}
        </div>}

        {ask && <div className="ln-bet-ask">
            <span className="ln-bet-note">تحدي {ask.name} كام يوم؟</span>
            <button type="button" className="ln-fr-ok" onClick={() => doChallenge(ask.id, 7)}>7 أيام</button>
            <button type="button" className="ln-fr-ok" onClick={() => doChallenge(ask.id, 30)}>30 يوم</button>
            <button type="button" className="ln-req-btn" onClick={() => setAsk(null)}>إلغاء</button>
        </div>}

        {betsReady && bets.length > 0 && <div className="ln-bet-wrap">
            <div className="ln-req-lh">تحدي الستريك</div>
            {bets.map(b => <BetCard key={b.bet_id} b={b} me={me}
                onRespond={doBetRespond} onVote={doVote} onCancel={doCancel} />)}
        </div>}

        <div className="ln-req-list">
            <div className="ln-req-lh">صحابك</div>
            {friends.length === 0 && <p className="ln-req-tiny">لسه مفيش صحاب. ابعت كودك لأصحابك.</p>}
            {friends.map(f => <div className="ln-req-row" key={f.friend_id}>
                <span className="ln-req-w">{f.name}</span>
                <span className="ln-fr-streak">🔥 {f.streak}</span>
                <span className="ln-fr-today">{f.me_today && f.them_today ? 'اتقابلتوا النهاردة ✓' : f.them_today ? 'هو ذاكر النهاردة' : 'لسه مذاكرش النهاردة'}</span>
                {betsReady && <button type="button" className="ln-fr-bet" onClick={() => setAsk({ id: f.friend_id, name: f.name })}>تحدي</button>}
                <button type="button" className="ln-fr-block" onClick={() => block(f.friend_id, f.name)}>حظر</button>
            </div>)}
        </div>
    </section>;
}

/* ---------- streak bet card ---------- */

function BetCard({ b, me, onRespond, onVote, onCancel }: {
    b: Bet; me: string;
    onRespond: (id: string, ok: boolean) => void;
    onVote: (id: string) => void;
    onCancel: (id: string) => void;
}) {
    const finished = b.status === 'finished';
    const pending = b.status === 'pending';
    const iWon = finished && !!b.winner_id && b.winner_id === me;
    const draw = finished && !b.winner_id;
    const aheadTxt = b.ahead === 'me' ? 'انت متقدم' : b.ahead === 'them' ? `${b.name} متقدم` : 'متعادلين';
    return <div className={`ln-bet${finished ? ' done' : ''}`}>
        <div className="ln-bet-top">
            <b className="ln-bet-name">{b.name}</b>
            <span className="ln-bet-len">{b.length_days} يوم</span>
        </div>

        {!pending && <div className="ln-bet-sides">
            <div className={`ln-bet-side${b.ahead === 'me' ? ' lead' : ''}`}>
                <span className="ln-bet-who">انت</span>
                <span className="ln-bet-run">🔥 {b.my_run}</span>
                <span className="ln-bet-day">{b.my_today ? 'ذاكرت النهاردة' : 'لسه'}</span>
            </div>
            <div className={`ln-bet-side${b.ahead === 'them' ? ' lead' : ''}`}>
                <span className="ln-bet-who">{b.name}</span>
                <span className="ln-bet-run">🔥 {b.their_run}</span>
                <span className="ln-bet-day">{b.their_today ? 'ذاكر النهاردة' : 'لسه'}</span>
            </div>
        </div>}

        {pending && !b.i_challenged && <div className="ln-bet-act">
            <span className="ln-bet-note">بيتحداك {b.length_days} يوم</span>
            <button type="button" className="ln-fr-ok" onClick={() => onRespond(b.bet_id, true)}>اقبل</button>
            <button type="button" className="ln-fr-no" onClick={() => onRespond(b.bet_id, false)}>لأ</button>
        </div>}

        {pending && b.i_challenged && <div className="ln-bet-act">
            <span className="ln-bet-note">مستني رد {b.name}</span>
            <button type="button" className="ln-req-btn" onClick={() => onCancel(b.bet_id)}>الغي</button>
        </div>}

        {b.status === 'active' && <div className="ln-bet-act">
            <span className="ln-bet-note">{aheadTxt} · فاضل {b.days_left} يوم</span>
            {b.my_vote
                ? <span className="ln-bet-note">مستني {b.name} يوافق على الإنهاء</span>
                : <button type="button" className="ln-req-btn" onClick={() => onVote(b.bet_id)}>خلصنا</button>}
        </div>}

        {finished && <div className="ln-bet-act">
            <span className={`ln-bet-res${iWon ? ' win' : ''}`}>
                {iWon ? 'كسبت 🏆' : draw ? 'تعادل' : 'خسرت'} · انت {b.my_run} و{b.name} {b.their_run}
            </span>
        </div>}
    </div>;
}

