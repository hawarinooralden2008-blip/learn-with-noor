import { useEffect, useState } from 'react';
import { friendsBoard, type RankRow } from './board';

/* friends leaderboard: me + my friends, ranked by the points the site already counts */
export function Rank({ signedIn, onBack }: { signedIn: boolean; onBack: () => void }) {
    const [rows, setRows] = useState<RankRow[] | null>(null);
    const [err, setErr] = useState('');

    const load = async () => {
        setErr('');
        try { setRows(await friendsBoard()); }
        catch (e) { setRows(null); setErr('الترتيب مش جاهز دلوقتي. اعمل تحديث للصفحة بعد شوية.'); }
    };
    useEffect(() => { if (signedIn) load(); }, [signedIn]);

    return <div className="ln-me ln-dark">
        <div className="ln-dk-top">
            <div className="ln-dk-who">
                <div className="ln-dk-av">🏆</div>
                <div>
                    <div className="ln-dk-nm">الترتيب</div>
                    <div className="ln-dk-sub">صحابك بالنقط</div>
                </div>
            </div>
            <button type="button" className="ln-back" onClick={onBack}>صفحتي ←</button>
        </div>

        {!signedIn
            ? <section className="ln-card">
                <p className="ln-me-p">سجّل دخولك من صفحتي عشان تشوف ترتيبك انت وصحابك.</p>
                <button type="button" className="ln-btn ln-btn-primary ln-btn-c" onClick={onBack}>روح لصفحتي</button>
            </section>
            : err
                ? <p className="ln-dk-tiny">{err}</p>
                : !rows
                    ? <p className="ln-dk-tiny">بنجهز الترتيب…</p>
                    : <>
                        <ol className="ln-rk-list">
                            {rows.map(r => <li key={r.uid} className={`ln-rk-row${r.is_me ? ' on' : ''}`}>
                                <span className="ln-rk-pos">{r.pos}</span>
                                <span className="ln-rk-nm">{r.name || (r.is_me ? 'إنت' : 'صاحبك')}{r.is_me ? <em className="ln-rk-you">إنت</em> : null}</span>
                                {r.streak > 0 ? <span className="ln-rk-str">🔥 {r.streak}</span> : null}
                                <span className="ln-rk-sc">{r.score}<small>نقطة</small></span>
                            </li>)}
                        </ol>
                        {rows.length <= 1 ? <p className="ln-dk-tiny ln-rk-note">لسه مفيش صحاب في الترتيب. ضيف صحابك من صفحتي وترتيبكم يبان هنا.</p> : null}
                    </>}
        <p className="ln-dk-tiny ln-rk-note">كل كلمة تفتحها بتاخد نقطة. الترتيب من الأعلى للأقل.</p>
    </div>;
}
