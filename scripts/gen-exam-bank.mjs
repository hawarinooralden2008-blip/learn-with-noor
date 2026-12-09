// Builds src/exam-bank.ts: the sentence-with-a-blank questions for «زي الوزارة».
//
// Run: node scripts/gen-exam-bank.mjs
//
// Where the sentences come from: only sentences that already live on the site.
//   - src/data.ts  (general entries: the film/cartoon line or the simple example)
//   - src/book.ts  is used only as a source of word types (its printed `pos`),
//                  never for sentences, so book meanings stay untouched.
// A sentence is used only when the blanked word is the answer for the slot the
// sentence puts it in (after "the/a/my..." = noun, after "is/was/very" =
// adjective, after can/will/must = verb). The three wrong options are real
// words of the same type taken from the book's own vocabulary, so the question
// reads like the ministry's: four words of one kind, only one fits.
//
// Hand-checked once (9 Dec 2026) by reading the generated list. Anything that
// came out wrong is either vetoed by a rule below or listed in DROP.

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// data.ts / book.ts are plain array literals behind a type annotation.
const loadArray = (file, name) => {
    const src = read(file);
    const at = src.indexOf(`export const ${name}`);
    const arr = src.slice(src.indexOf('[', at));
    return eval(arr);
};

const general = loadArray('src/data.ts', 'entries');
const book = loadArray('src/book.ts', 'book');

const bare = (w) => (w || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Function words never become the answer and never become an option.
const FUNC = new Set(('a an the this that these those my your his her its our their some any no every each another one two three many much more most few several all both about above across after again against ago almost along already also although always among and any anybody anyone anything anywhere around as at back because before behind below beside between but by down during either else enough even ever everybody everyone everything everywhere except far first for from further had has have having here how however if inside instead into it its just keep last least less like little lot maybe might mine near need neither never next nobody none nor not nothing now off often once only onto or other others otherwise out outside over own past perhaps quite rather really same since so somebody someone something sometimes soon still such than then there therefore these though through thus too toward under until upon us use used via well what whatever when where whether which while who whom why with within without yes yet').split(' '));

const MODAL = new Set(['can', 'could', 'will', 'would', 'may', 'might', 'must', 'shall', 'should', 'cannot', "can't", "won't", "don't", "doesn't", "didn't", 'please', "let's"]);
const BE = new Set(['is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'feel', 'feels', 'felt', 'look', 'looks', 'looked', 'seem', 'seems', 'seemed', 'become', 'became', 'becomes', 'get', 'gets', 'got', 'stay', 'stays', 'remain', 'remains']);
const ADVW = new Set(['very', 'so', 'too', 'quite', 'really', 'extremely', 'rather', 'pretty', 'fairly', 'most', 'more']);
const DET = new Set(['a', 'an', 'the', 'this', 'that', 'these', 'those', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any', 'no', 'every', 'each', 'another', 'one', 'two', 'three', 'many', 'much', 'more', 'most', 'few', 'several', 'all', 'both']);
const ADJSUF = /(ous|ful|ive|able|ible|al|ic|less|ary|ent|ant|ish|y)$/;
const NSUF = /(tion|sion|ment|ness|ity|ance|ence|ship|hood|ism|ist)$/;

// Words the rules below let through but that read wrong as a question.
const DROP = new Set([1371, 60, 95, 104, 137, 139, 226, 270, 291, 383, 418, 721, 903, 1387]);

const bookPos = { n: [], adj: [], v: [], adv: [] };
const bookMeaning = {};
for (const e of book) {
    const p = e.pos || '';
    const w = bare(e.word);
    if (!w) continue;
    if (!bookMeaning[w]) bookMeaning[w] = e.meaning;
    if (w.includes(' ') || w.length < 3) continue;
    for (const k of ['n', 'adj', 'v', 'adv']) {
        if (p.split(/[/-]/).includes(k) && !bookPos[k].includes(w)) bookPos[k].push(w);
    }
}

function slotOf(line, word) {
    const w = bare(word);
    if (!w || w.includes(' ') || FUNC.has(w)) return null;
    const m = line.toLowerCase().match(new RegExp('\\b' + esc(w) + '\\b'));
    if (!m) return null;
    const i = m.index;
    const before = line.slice(0, i).trim().toLowerCase().split(/\s+/).filter(Boolean);
    const after = line.slice(i + w.length).trim().toLowerCase().split(/\s+/).filter(Boolean);
    const prev = before[before.length - 1] || '';
    const next = after[0] || '';
    if (w.length < 3 || line.trim().split(/\s+/).length < 5 || line.length < 22) return null;

    let slot = null;
    if (BE.has(prev)) slot = 'adj';
    else if (ADVW.has(prev)) slot = 'adj';
    else if (DET.has(prev)) slot = ADJSUF.test(w) ? null : 'n';
    else if (next === 'of') slot = ['are', 'is', 'was', 'were', 'you', 'i', 'we', 'they', 'he', 'she', 'be'].includes(prev) ? null : 'n';
    else if (MODAL.has(prev)) slot = 'v';
    else if (prev === 'to' && bookPos.v.includes(w)) slot = 'v';
    else if (prev === '' && (NSUF.test(w) || bookPos.n.includes(w))) slot = 'n';
    if (!slot) return null;

    // the answer itself must not look like the other type
    if (slot === 'n' && ADJSUF.test(w) && !bookPos.n.includes(w)) return null;
    if (slot === 'n' && /(ing|ed)$/.test(w) && !bookPos.n.includes(w)) return null;
    if (slot === 'n' && bookPos.adj.includes(w) && !bookPos.n.includes(w)) return null;
    if (slot === 'adj' && NSUF.test(w) && !bookPos.adj.includes(w)) return null;
    if (slot === 'adj' && !ADJSUF.test(w) && !bookPos.adj.includes(w)) return null;
    if (slot === 'v' && NSUF.test(w) && !bookPos.v.includes(w)) return null;
    return { slot, idx: i };
}

let seed = 20261209;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const pick = (arr, n) => { const a = arr.slice(); const out = []; while (out.length < n && a.length) { out.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); } return out; };

const bank = [];
for (const e of general) {
    const s = slotOf(e.line || '', e.word);
    if (!s || DROP.has(e.id)) continue;
    const w = bare(e.word);
    const sent = (e.line || '').toLowerCase();
    const ar = (bookMeaning[w] || '').trim();
    const pool = (bookPos[s.slot] || []).filter((c) =>
        c !== w &&
        Math.abs(c.length - w.length) <= 4 &&
        !sent.includes(c) &&
        !FUNC.has(c) &&
        (bookMeaning[c] || '') !== ar
    );
    if (pool.length < 3) continue;
    const opts = [w, ...pick(pool, 3)];
    for (let i = opts.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rnd() * (i + 1));
        const t = opts[i]; opts[i] = opts[j]; opts[j] = t;
    }
    bank.push({
        id: e.id,
        pre: e.line.slice(0, s.idx),
        post: e.line.slice(s.idx + w.length),
        o: opts,
        a: opts.indexOf(w),
        ar: e.meaning,
        w,
        slot: s.slot,
    });
}

const out = `// Generated by scripts/gen-exam-bank.mjs — do not hand-edit.
export type BankItem = { id: number; pre: string; post: string; o: string[]; a: number; ar: string; w: string; slot: string };
export const BANK: BankItem[] = ${JSON.stringify(bank)};
`;
fs.writeFileSync(path.join(root, 'src/exam-bank.ts'), out);
const by = {};
for (const b of bank) by[b.slot] = (by[b.slot] || 0) + 1;
console.log('bank items:', bank.length, by);
