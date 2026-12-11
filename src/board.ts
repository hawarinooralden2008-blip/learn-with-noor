import { createClient } from '@supabase/supabase-js';

const SB = 'https://oylgugeykgbxfaqpgcud.supabase.co';
const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im95bGd1Z2V5a2dieGZhcXBnY3VkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MjAzMDMsImV4cCI6MjExMjI5NjMwM30.4uWnAGNFvONuHrYRBkeT1fcsaIMn20cSLayje1AegYs';

export const sb = createClient(SB, ANON, { auth: { persistSession: true, autoRefreshToken: true } });

export type Row = { name: string; score: number; streak: number };

export async function topBoard(): Promise<Row[]> {
    const { data, error } = await sb.from('board').select('name,score,streak').order('score', { ascending: false }).limit(10);
    if (error) throw new Error(error.message);
    return (data || []) as Row[];
}

export async function startPlayer(streak: number): Promise<{ id: string; score: number }> {
    const { data, error } = await sb.rpc('start_player', { p_streak: streak });
    if (error) throw new Error(error.message);
    return (data as { id: string; score: number }[])[0];
}

export async function revealWord(deviceId: string | null, word: number): Promise<number> {
    const { data, error } = await sb.rpc('reveal_word', { p_player: deviceId, p_word: word });
    if (error) throw new Error(error.message);
    return data as number;
}

export async function claimDevice(deviceId: string): Promise<number> {
    const { data, error } = await sb.rpc('claim_device', { p_device: deviceId });
    if (error) throw new Error(error.message);
    return data as number;
}

export async function myScore(): Promise<number> {
    const { data, error } = await sb.rpc('my_score');
    if (error) throw new Error(error.message);
    return data as number;
}

export function authError(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes('already registered')) return 'الإيميل ده متسجل قبل كده. دوس "ادخل".';
    if (m.includes('invalid login credentials')) return 'الإيميل أو الباسورد غلط.';
    if (m.includes('password should be at least')) return 'الباسورد لازم 6 حروف على الأقل.';
    if (m.includes('invalid format') || m.includes('unable to validate email')) return 'الإيميل مش مكتوب صح.';
    if (m.includes('email not confirmed')) return 'لازم تأكد الإيميل الأول.';
    if (m.includes('rate limit') || m.includes('too many')) return 'جرّب بعد شوية، في محاولات كتير.';
    return 'حصلت مشكلة. جرّب تاني.';
}

export async function setName(name: string): Promise<string> {
    const { data, error } = await sb.rpc('set_name', { p_name: name });
    if (error) {
        const m = error.message;
        throw new Error(m.includes('name_taken') ? 'name_taken' : m.includes('name_blocked') ? 'name_blocked' : m.includes('name_length') ? 'name_length' : m);
    }
    return data as string;
}

export async function myName(): Promise<string> {
    const { data, error } = await sb.rpc('my_name');
    if (error) return '';
    return (data as string) || '';
}

const BAD_EN = /(fuck|fuk|fck|shit|sh1t|bitch|whore|slut|porn|sex|nigg|fag|cunt|dick|asshole|bastard|penis|cock|tits|boobs|motherf)/;
const BAD_AR = /(شرموط|قحبة|قحبه|عرص|خول|متناك|نياك|لبوة|لبوه|سكس|طيز|زبي|زبر|كسم|كسك|احا|احيه|خرا|خره)/;

export function checkName(raw: string): string {
    const n = (raw || '').replace(/\s+/g, ' ').trim();
    if (n.length < 2) return 'الاسم قصير أوي. اكتب حرفين على الأقل.';
    if (n.length > 20) return 'الاسم طويل. خليه 20 حرف على الأكثر.';
    const flat = n.toLowerCase()
        .replace(/[013457@$]/g, c => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's' } as Record<string, string>)[c])
        .replace(/[^a-z0-9\u0600-\u06FF]/g, '');
    if (BAD_EN.test(flat) || BAD_AR.test(flat)) return 'الاسم ده مش مسموح. اختار اسم تاني.';
    if (/^[0-9]+$/.test(flat)) return 'الاسم مش أرقام بس. اكتب اسم.';
    return '';
}

export type StreakInfo = { streak: number; broken: boolean; restores_left: number; days: string[] };

export async function touchStreak(): Promise<StreakInfo> {
    const { data, error } = await sb.rpc('touch_streak');
    if (error) throw new Error(error.message);
    return data as StreakInfo;
}

export async function restoreStreak(): Promise<StreakInfo> {
    const { data, error } = await sb.rpc('restore_streak');
    if (error) {
        const m = error.message;
        throw new Error(m.includes('no_restores') ? 'no_restores' : m.includes('nothing_to_restore') ? 'nothing_to_restore' : m);
    }
    return data as StreakInfo;
}

/* ---------- friends + streak ---------- */

export async function myFriendCode(): Promise<string> {
    const { data, error } = await sb.rpc('my_friend_code');
    if (error) throw new Error(error.message);
    return (data as string) || '';
}

export async function addFriend(code: string): Promise<string> {
    const { data, error } = await sb.rpc('add_friend', { p_code: code });
    if (error) throw new Error(error.message);
    return data as string;
}

export type FriendReq = { request_id: string; from_id: string; from_name: string; created_at: string };

export async function myRequests(): Promise<FriendReq[]> {
    const { data, error } = await sb.rpc('my_requests');
    if (error) throw new Error(error.message);
    return (data || []) as FriendReq[];
}

export async function respondRequest(id: string, accept: boolean): Promise<string> {
    const { data, error } = await sb.rpc('respond_request', { p_id: id, p_accept: accept });
    if (error) throw new Error(error.message);
    return data as string;
}

export type FriendRow = { friend_id: string; name: string; streak: number; me_today: boolean; them_today: boolean };

export async function myFriends(): Promise<FriendRow[]> {
    const { data, error } = await sb.rpc('my_friends');
    if (error) throw new Error(error.message);
    return (data || []) as FriendRow[];
}

export async function blockUser(uid: string): Promise<string> {
    const { data, error } = await sb.rpc('block_user', { p_uid: uid });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function markStudied(): Promise<number> {
    const { data, error } = await sb.rpc('mark_studied');
    if (error) throw new Error(error.message);
    return (data as number) || 0;
}

/* ---------- studied words on the account (needs supabase-quiz-pool.sql) ---------- */

export type StudyRow = { word_id: number; missed: number };

// Saves the words he opened or searched plus his misses, and returns the whole
// list for this account. Returns null when the function is not there yet (the
// paste has not been run) or nobody is signed in: the page then stays on the
// browser copy it already has, so nothing breaks.
export async function studySync(words: number[], missed: Record<string, number>): Promise<StudyRow[] | null> {
    try {
        const { data, error } = await sb.rpc('study_sync', { p_words: words, p_missed: missed });
        if (error) return null;
        return (data || []) as StudyRow[];
    } catch (e) {
        return null;
    }
}

/* ---------- 1:1 chat ---------- */

export type Thread = { other_id: string; name: string; last_body: string; last_at: string; unread: number };
export type Msg = { id: string; sender: string; body: string; created_at: string };

export async function myThreads(): Promise<Thread[]> {
    const { data, error } = await sb.rpc('my_threads');
    if (error) throw new Error(error.message);
    return (data || []) as Thread[];
}

export async function dmThread(other: string): Promise<Msg[]> {
    const { data, error } = await sb.rpc('dm_thread', { p_other: other });
    if (error) throw new Error(error.message);
    return (data || []) as Msg[];
}

export async function sendDm(to: string, body: string): Promise<string> {
    const { data, error } = await sb.rpc('send_dm', { p_to: to, p_body: body });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function markThreadRead(other: string): Promise<number> {
    const { data, error } = await sb.rpc('mark_thread_read', { p_other: other });
    if (error) throw new Error(error.message);
    return (data as number) || 0;
}

export async function reportDm(messageId: string, reason: string): Promise<string> {
    const { data, error } = await sb.rpc('report_dm', { p_message: messageId, p_reason: reason });
    if (error) throw new Error(error.message);
    return data as string;
}

export type ChatState = 'ok' | 'blocked' | 'unfriends';

export async function chatState(other: string): Promise<ChatState> {
    const { data: u } = await sb.auth.getUser();
    const me = u.user?.id;
    if (!me) return 'unfriends';
    const b = await sb.rpc('either_blocked', { p_a: me, p_b: other });
    if (b.data === true) return 'blocked';
    const f = await sb.rpc('are_friends', { p_a: me, p_b: other });
    return f.data === true ? 'ok' : 'unfriends';
}

/* ---------- streak bet ---------- */

export type Bet = {
    bet_id: string; opponent_id: string; name: string; length_days: number; status: string;
    starts_on: string | null; ends_on: string | null; my_run: number; their_run: number;
    my_today: boolean; their_today: boolean; days_left: number;
    ahead: 'me' | 'them' | 'tie' | null; my_vote: boolean; their_vote: boolean;
    i_challenged: boolean; winner_id: string | null;
};

export async function myBets(): Promise<Bet[]> {
    const { data, error } = await sb.rpc('my_bets');
    if (error) throw new Error(error.message);
    return (data || []) as Bet[];
}

export async function challengeFriend(uid: string, days: number): Promise<string> {
    const { data, error } = await sb.rpc('challenge_friend', { p_uid: uid, p_days: days });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function respondBet(id: string, accept: boolean): Promise<string> {
    const { data, error } = await sb.rpc('respond_bet', { p_id: id, p_accept: accept });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function voteEndBet(id: string): Promise<string> {
    const { data, error } = await sb.rpc('vote_end_bet', { p_id: id });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function cancelBet(id: string): Promise<string> {
    const { data, error } = await sb.rpc('cancel_bet', { p_id: id });
    if (error) throw new Error(error.message);
    return data as string;
}

/* ---------- full chat (photos, voice, typing, reply, delete) ---------- */

export type ThreadRow = {
    other_id: string; name: string; last_body: string | null; last_at: string | null;
    unread: number; last_kind: string; last_mine: boolean;
    streak: number; me_today: boolean; them_today: boolean;
};

export type ChatMsg = {
    id: string; sender: string; body: string; created_at: string; kind: string;
    media_path: string | null; media_mime: string | null; media_secs: number | null;
    reply_to: string | null; reply_body: string | null; reply_kind: string | null;
    deleted: boolean; read_at: string | null;
};

export async function chatThreads(): Promise<ThreadRow[]> {
    const { data, error } = await sb.rpc('chat_threads');
    if (error) throw new Error(error.message);
    return (data || []) as ThreadRow[];
}

export async function chatThread(other: string): Promise<ChatMsg[]> {
    const { data, error } = await sb.rpc('chat_thread', { p_other: other });
    if (error) throw new Error(error.message);
    return (data || []) as ChatMsg[];
}

export async function chatSend(
    to: string, body: string, kind: string = 'text',
    mediaPath: string | null = null, mediaMime: string | null = null,
    mediaSecs: number | null = null, replyTo: string | null = null,
): Promise<string> {
    const { data, error } = await sb.rpc('chat_send', {
        p_to: to, p_body: body, p_kind: kind,
        p_media_path: mediaPath, p_media_mime: mediaMime,
        p_media_secs: mediaSecs, p_reply_to: replyTo,
    });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function chatDelete(id: string): Promise<string> {
    const { data, error } = await sb.rpc('chat_delete', { p_id: id });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function chatTypingSet(to: string): Promise<string> {
    const { data, error } = await sb.rpc('chat_typing_set', { p_to: to });
    if (error) throw new Error(error.message);
    return data as string;
}

export async function chatTypingGet(other: string): Promise<boolean> {
    const { data, error } = await sb.rpc('chat_typing_get', { p_other: other });
    if (error) throw new Error(error.message);
    return data === true;
}

export async function uploadMedia(uid: string, blob: Blob, ext: string): Promise<{ path: string; mime: string }> {
    const path = `${uid}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const mime = blob.type || 'application/octet-stream';
    const { error } = await sb.storage.from('dm').upload(path, blob, { contentType: mime, upsert: false });
    if (error) throw new Error(error.message);
    return { path, mime };
}

export async function mediaUrl(path: string): Promise<string> {
    const { data, error } = await sb.storage.from('dm').createSignedUrl(path, 3600);
    if (error) throw new Error(error.message);
    return data.signedUrl;
}

/* ---------- friends ranking ---------- */

export type RankRow = { uid: string; name: string; score: number; streak: number; is_me: boolean; pos: number };

export async function friendsBoard(): Promise<RankRow[]> {
    const { data, error } = await sb.rpc('friends_board');
    if (error) throw new Error(error.message);
    return (data || []) as RankRow[];
}

/* ---------- groups (needs supabase-groups.sql) ---------- */

export type GroupRow = {
    id: string; name: string; code: string; is_owner: boolean;
    members: number; cap: number; streak: number; i_today: boolean; others_today: number;
};
export type GroupPerson = { uid: string; name: string; is_owner: boolean; studied_today: boolean };
export type GroupMsg = { id: string; uid: string; name: string; body: string; created_at: string };

// Returns null when supabase-groups.sql has not been pasted yet (or nobody is
// signed in). The page then hides the whole groups section, so deploying this
// before the paste changes nothing for him.
export async function myGroups(): Promise<GroupRow[] | null> {
    try {
        const { data, error } = await sb.rpc('my_groups');
        if (error) return null;
        return (data || []) as GroupRow[];
    } catch (e) { return null; }
}

export async function createGroup(name: string): Promise<{ id: string; code: string }> {
    const { data, error } = await sb.rpc('create_group', { p_name: name });
    if (error) throw new Error(error.message);
    const row = (data as { id: string; code: string }[])[0];
    if (!row) throw new Error('failed');
    return row;
}

export async function joinGroup(code: string): Promise<string> {
    const { data, error } = await sb.rpc('join_group', { p_code: code });
    if (error) throw new Error(error.message);
    return String(data || '');
}

export async function groupLeave(id: string): Promise<string> {
    const { data, error } = await sb.rpc('group_leave', { p_group: id });
    if (error) throw new Error(error.message);
    return String(data || '');
}

export async function groupPeople(id: string): Promise<GroupPerson[]> {
    const { data, error } = await sb.rpc('group_people', { p_group: id });
    if (error) throw new Error(error.message);
    return (data || []) as GroupPerson[];
}

export async function groupChat(id: string): Promise<GroupMsg[]> {
    const { data, error } = await sb.rpc('group_chat', { p_group: id });
    if (error) throw new Error(error.message);
    return (data || []) as GroupMsg[];
}

export async function groupSend(id: string, body: string): Promise<string> {
    const { data, error } = await sb.rpc('group_send', { p_group: id, p_body: body });
    if (error) throw new Error(error.message);
    return String(data || '');
}

export async function groupRemove(id: string, uid: string): Promise<string> {
    const { data, error } = await sb.rpc('group_remove', { p_group: id, p_uid: uid });
    if (error) throw new Error(error.message);
    return String(data || '');
}

export async function groupBlock(id: string, uid: string): Promise<string> {
    const { data, error } = await sb.rpc('group_block', { p_group: id, p_uid: uid });
    if (error) throw new Error(error.message);
    return String(data || '');
}

export async function groupReport(id: string, messageId: string, reason: string): Promise<string> {
    const { data, error } = await sb.rpc('group_report', { p_group: id, p_message: messageId, p_reason: reason });
    if (error) throw new Error(error.message);
    return String(data || '');
}
