import { useEffect, useRef, useState } from 'react';
import {
    sb, chatThreads, chatThread, chatSend, chatDelete, chatTypingSet, chatTypingGet,
    markThreadRead, blockUser, reportDm, uploadMedia, mediaUrl,
    type ThreadRow, type ChatMsg,
} from './board';

/* ---------- helpers ---------- */

function preview(kind: string, body: string): string {
    if (kind === 'image') return '📷 صورة';
    if (kind === 'voice') return '🎤 رسالة صوتية';
    return body || '';
}

function clock(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const now = new Date();
    const same = d.toDateString() === now.toDateString();
    if (same) return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'numeric' });
}

async function shrink(file: File): Promise<Blob> {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return file;
    const max = 1200;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 400 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', 0.82));
    return blob || file;
}

/* ---------- the chat page ---------- */

export function Chats({ me, onClose }: { me: string; onClose: () => void }) {
    const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
    if (open) return <ChatRoom me={me} other={open.id} name={open.name}
        onBack={() => setOpen(null)} onGone={() => { setOpen(null); }} />;
    return <ThreadList me={me} onOpen={(id, name) => setOpen({ id, name })} onClose={onClose} />;
}

function ThreadList({ me, onOpen, onClose }: { me: string; onOpen: (id: string, name: string) => void; onClose: () => void }) {
    const [rows, setRows] = useState<ThreadRow[]>([]);
    const [msg, setMsg] = useState('');

    const load = async () => {
        try { setRows(await chatThreads()); }
        catch (e) { setMsg('مش قادر أجيب الرسايل دلوقتي.'); }
    };
    useEffect(() => { load(); const t = window.setInterval(load, 6000); return () => window.clearInterval(t); }, []);

    return <div className="lnc-p">
        <div className="lnc-p-head">
            <button type="button" className="lnc-p-back" onClick={onClose}>رجوع</button>
            <b className="lnc-p-title">الرسايل</b>
            <span className="lnc-p-sp" />
        </div>
        <div className="lnc-p-body">
            {msg && <p className="ln-fmsg">{msg}</p>}
            {rows.length === 0 && <p className="ln-req-tiny">لسه مفيش صحاب. ضيف صاحبك من «الصحاب» الأول.</p>}
            {rows.map(r => <button type="button" className="lnc-tl-row" key={r.other_id} onClick={() => onOpen(r.other_id, r.name)}>
                <span className="lnc-tl-av">{r.name.slice(0, 1)}</span>
                <span className="lnc-tl-mid">
                    <span className="lnc-tl-top">
                        <b className="lnc-tl-name">{r.name}</b>
                        <span className="lnc-tl-time">{clock(r.last_at)}</span>
                    </span>
                    <span className="lnc-tl-last">
                        {r.last_at ? (r.last_mine ? 'انت: ' : '') + preview(r.last_kind, r.last_body) : 'لسه مفيش رسايل'}
                    </span>
                </span>
                <span className="lnc-tl-right">
                    <span className="lnc-tl-streak">🔥 {r.streak}</span>
                    {r.unread > 0 && <span className="lnc-tl-unread">{r.unread}</span>}
                </span>
            </button>)}
        </div>
    </div>;
}

function ChatRoom({ me, other, name, onBack, onGone }: {
    me: string; other: string; name: string; onBack: () => void; onGone: () => void;
}) {
    const [rows, setRows] = useState<ChatMsg[]>([]);
    const [txt, setTxt] = useState('');
    const [msg, setMsg] = useState('');
    const [typing, setTyping] = useState(false);
    const [reply, setReply] = useState<{ id: string; body: string; kind: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [urls, setUrls] = useState<Record<string, string>>({});
    const urlsRef = useRef<Record<string, string>>({});
    const [rec, setRec] = useState<{ on: boolean; secs: number }>({ on: false, secs: 0 });
    const boxRef = useRef<HTMLDivElement | null>(null);
    const fileRef = useRef<HTMLInputElement | null>(null);
    const audioRef = useRef<HTMLInputElement | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<BlobPart[]>([]);
    const lastTyped = useRef(0);
    const timerRef = useRef<number | null>(null);

    const load = async () => {
        try {
            const r = await chatThread(other);
            setRows(r.slice().reverse());
            markThreadRead(other).catch(() => {});
            const need = r.filter(m => m.media_path && !urlsRef.current[m.media_path]);
            if (need.length) {
                const add: Record<string, string> = {};
                for (const m of need) {
                    try { add[m.media_path as string] = await mediaUrl(m.media_path as string); } catch (e) {}
                }
                if (Object.keys(add).length) {
                    urlsRef.current = { ...urlsRef.current, ...add };
                    setUrls(urlsRef.current);
                }
            }
        } catch (e) { setMsg('مش قادر أفتح الرسايل دلوقتي.'); }
        try { setTyping(await chatTypingGet(other)); } catch (e) {}
    };

    useEffect(() => { load(); const t = window.setInterval(load, 4000); return () => window.clearInterval(t); }, [other]);
    useEffect(() => { const b = boxRef.current; if (b) b.scrollTop = b.scrollHeight; }, [rows.length]);

    const onType = (v: string) => {
        setTxt(v);
        const now = Date.now();
        if (now - lastTyped.current > 3000) { lastTyped.current = now; chatTypingSet(other).catch(() => {}); }
    };

    const sendText = async () => {
        const b = txt.trim();
        if (!b || busy) return;
        setBusy(true); setMsg('');
        try { await chatSend(other, b, 'text', null, null, null, reply?.id || null); setTxt(''); setReply(null); await load(); }
        catch (e) { setMsg('الرسالة مبعتتش. جرّب تاني.'); }
        setBusy(false);
    };

    const sendMedia = async (blob: Blob, kind: 'image' | 'voice', secs: number | null, ext: string) => {
        setBusy(true); setMsg('');
        try {
            const up = await uploadMedia(me, blob, ext);
            await chatSend(other, '', kind, up.path, up.mime, secs, reply?.id || null);
            setReply(null);
            await load();
        } catch (e) { setMsg('الملف مبعتش. جرّب تاني.'); }
        setBusy(false);
    };

    const pickPhoto = async (f: File | null) => {
        if (!f) return;
        const blob = await shrink(f);
        await sendMedia(blob, 'image', null, 'jpg');
    };

    const pickAudio = async (f: File | null) => {
        if (!f) return;
        await sendMedia(f, 'voice', null, (f.name.split('.').pop() || 'webm'));
    };

    const startRec = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4'
                : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
            const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
            chunksRef.current = [];
            rec.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
            rec.onstop = async () => {
                stream.getTracks().forEach(t => t.stop());
                const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
                const secs = rec.secs;
                setRec({ on: false, secs: 0 });
                if (blob.size > 800) await sendMedia(blob, 'voice', secs, rec.mimeType.includes('mp4') ? 'm4a' : 'webm');
            };
            (rec as any).secs = 0;
            recorderRef.current = rec;
            rec.start();
            setRec({ on: true, secs: 0 });
            timerRef.current = window.setInterval(() => {
                setRec(r => {
                    const s = r.secs + 1;
                    (rec as any).secs = s;
                    if (s >= 60) { try { rec.stop(); } catch (e) {} }
                    return { on: true, secs: s };
                });
            }, 1000);
        } catch (e) {
            setMsg('مش قادر أسجل. يتيمه تختار ملف صوت من الموبايل.');
            audioRef.current?.click();
        }
    };

    const stopRec = () => {
        if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
        try { recorderRef.current?.stop(); } catch (e) {}
    };

    const del = async (id: string) => {
        if (!window.confirm('تشيل الرسالة دي؟')) return;
        try { await chatDelete(id); } catch (e) {}
        await load();
    };

    const report = async (id: string) => {
        if (!window.confirm('تبلّغ عن الرسالة دي؟')) return;
        try { await reportDm(id, 'reported from chat'); setMsg('وصلنا البلاغ.'); }
        catch (e) { setMsg('البلاغ مبعتش. جرّب تاني.'); }
    };

    const block = async () => {
        if (!window.confirm(`تحظر ${name}؟ مش هتقدر تكمّلوا كلام.`)) return;
        try { await blockUser(other); onGone(); } catch (e) {}
    };

    const lastMineRead = [...rows].reverse().find(m => m.sender === me && m.read_at);

    return <div className="lnc-p">
        <div className="lnc-p-head">
            <button type="button" className="lnc-p-back" onClick={onBack}>رجوع</button>
            <b className="lnc-p-title">{name}</b>
            <button type="button" className="lnc-p-block" onClick={block}>حظر</button>
        </div>

        <div className="lnc-p-body" ref={boxRef}>
            {rows.length === 0 && <p className="ln-req-tiny">مفيش رسايل لسه. ابدأ انت.</p>}
            {rows.map(m => {
                const mine = m.sender === me;
                return <div className={`lnc-msg${mine ? ' mine' : ''}`} key={m.id}>
                    {m.reply_to && <div className="lnc-msg-rep">
                        <span className="lnc-msg-repl">رد على</span>
                        <span className="lnc-msg-rept">{m.reply_kind ? preview(m.reply_kind, m.reply_body || '') : (m.reply_body || 'رسالة')}</span>
                    </div>}
                    {m.deleted
                        ? <div className="lnc-bub del">اتشالت</div>
                        : <div className="lnc-bub">
                            {m.kind === 'image' && (urls[m.media_path || ''] ? <img className="lnc-msg-img" src={urls[m.media_path || '']} alt="" /> : <span className="lnc-msg-load">…</span>)}
                            {m.kind === 'voice' && (urls[m.media_path || ''] ? <audio className="lnc-msg-aud" controls src={urls[m.media_path || '']} /> : <span className="lnc-msg-load">…</span>)}
                            {m.body && <span className="lnc-bub-t">{m.body}</span>}
                        </div>}
                    <div className="lnc-msg-bar">
                        <span className="lnc-msg-time">{clock(m.created_at)}</span>
                        {mine && !m.deleted && <span className="lnc-msg-seen">{m.read_at ? 'تم الفتح ✓✓' : 'اتبعتت ✓'}</span>}
                        {!m.deleted && <button type="button" className="lnc-msg-act" onClick={() => setReply({ id: m.id, body: m.body, kind: m.kind })}>رد</button>}
                        {mine && !m.deleted && <button type="button" className="lnc-msg-act" onClick={() => del(m.id)}>شيل</button>}
                        {!mine && !m.deleted && <button type="button" className="lnc-msg-act" onClick={() => report(m.id)}>بلّغ</button>}
                    </div>
                </div>;
            })}
            {typing && <p className="lnc-typing">{name} بيكتب…</p>}
        </div>

        {reply && <div className="lnc-rep-bar">
            <span className="lnc-rep-t">بترد على: {reply.kind ? preview(reply.kind, reply.body) : reply.body}</span>
            <button type="button" className="lnc-rep-x" onClick={() => setReply(null)}>✕</button>
        </div>}

        <div className="lnc-p-in">
            <button type="button" className="lnc-p-ico" onClick={() => fileRef.current?.click()} disabled={busy}>📷</button>
            <button type="button" className={`lnc-p-ico${rec.on ? ' rec' : ''}`} onClick={rec.on ? stopRec : startRec} disabled={busy}>
                {rec.on ? `${rec.secs}⏹` : '🎤'}
            </button>
            <input className="lnc-p-file" ref={fileRef} type="file" accept="image/*" onChange={e => { pickPhoto(e.target.files?.[0] || null); e.currentTarget.value = ''; }} />
            <input className="lnc-p-file" ref={audioRef} type="file" accept="audio/*" onChange={e => { pickAudio(e.target.files?.[0] || null); e.currentTarget.value = ''; }} />
            <input className="ln-finput lnc-p-txt" dir="auto" value={txt} maxLength={500} placeholder="اكتب رسالة"
                onChange={e => onType(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') sendText(); }} />
            <button type="button" className="ln-fbtn" disabled={busy} onClick={sendText}>{busy ? '…' : 'ابعت'}</button>
        </div>
        {msg && <p className="ln-fmsg lnc-p-msg">{msg}</p>}
        {lastMineRead && <span className="lnc-p-seen">آخر رسالة ليك اتفتحت</span>}
    </div>;
}
