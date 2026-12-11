/* Real pronunciation clips, generated offline (Piper) and shipped as mp3.
   The phone only has to play a file, which works on iOS even when the built-in
   speech voices are missing. speechSynthesis stays as the fallback. */

const BASE = (import.meta as any).env?.BASE_URL || '/';
const cache = new Map<string, HTMLAudioElement>();

export function clipSlug(word: string): string {
    return (word || '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

export function clipUrl(word: string): string {
    const s = clipSlug(word);
    if (!s) return '';
    const dir = s.length > 1 ? s.slice(0, 2) : s[0] + '_';
    return `${BASE}audio/${dir}/${s}.mp3`;
}

/* Resolves true when a clip actually played, false when there is none (then the
   caller falls back to the browser voice). */
export function playClip(word: string): Promise<boolean> {
    const url = clipUrl(word);
    if (!url || typeof Audio === 'undefined') return Promise.resolve(false);
    return new Promise<boolean>(resolve => {
        let a = cache.get(url);
        if (!a) {
            a = new Audio(url);
            a.preload = 'auto';
            cache.set(url, a);
        }
        let done = false;
        const finish = (ok: boolean) => {
            if (done) return;
            done = true;
            a!.onended = null;
            a!.onerror = null;
            window.clearTimeout(t);
            resolve(ok);
        };
        const t = window.setTimeout(() => finish(true), 9000);
        a.onended = () => finish(true);
        a.onerror = () => { cache.delete(url); finish(false); };
        try { a.currentTime = 0; } catch (e) { /* not loaded yet */ }
        try {
            const p = a.play();
            if (p && typeof p.catch === 'function') p.catch(() => finish(false));
        } catch (e) { finish(false); }
    });
}

/* Word first (real clip), then the browser voice only if the clip is missing. */
export async function sayWordClip(word: string, speak: (w: string) => void): Promise<void> {
    const ok = await playClip(word);
    if (!ok) speak(word);
}
