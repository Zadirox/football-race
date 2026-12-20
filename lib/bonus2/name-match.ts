/**
 * B2 name normalization + fuzzy scoring (no external deps).
 * Conservative by design: fuzzy match is a candidate signal, not auto-confirmation.
 */

const CHAR_MAP: Record<string, string> = {'ø':'o','æ':'ae','å':'a','ß':'ss','ð':'d','þ':'th','ł':'l','ı':'i','đ':'d','ħ':'h','œ':'oe'};
export function stripDiacritics(s: string): string {
  let t = s.normalize('NFD').replace(/\p{Diacritic}+/gu, '').replace(/[\u0300-\u036f]/g, '');
  t = t.replace(/[øæåßðþłıđħœØÆÅÐÞŁİĐĦŒ]/g, ch => CHAR_MAP[ch.toLowerCase()] || ch);
  return t;
}

const CYR_TO_LAT: Record<string, string> = {
  'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya',
  'А':'A','Б':'B','В':'V','Г':'G','Д':'D','Е':'E','Ё':'E','Ж':'Zh','З':'Z','И':'I','Й':'Y','К':'K','Л':'L','М':'M','Н':'N','О':'O','П':'P','Р':'R','С':'S','Т':'T','У':'U','Ф':'F','Х':'Kh','Ц':'Ts','Ч':'Ch','Ш':'Sh','Щ':'Shch','Ъ':'','Ы':'Y','Ь':'','Э':'E','Ю':'Yu','Я':'Ya'
};

export function translitCyrillic(s: string): string {
  return s.replace(/[А-Яа-яЁё]/g, (ch) => CYR_TO_LAT[ch] ?? ch);
}

export function normName(s: string | null | undefined): string {
  if (!s) return '';
  let t = translitCyrillic(String(s));
  t = stripDiacritics(t).toLowerCase();
  t = t.replace(/[^a-z0-9\s'-]/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

export function nameTokens(s: string | null | undefined): string[] {
  const n = normName(s);
  if (!n) return [];
  return n.split(' ').map(x => x.trim()).filter(x => x.length > 0 && !['jr','sr','ii','iii','iv'].includes(x));
}

export function sortedTokenKey(s: string | null | undefined): string {
  return nameTokens(s).sort().join(' ');
}

export function lastName(s: string | null | undefined): string {
  const t = nameTokens(s);
  return t[t.length - 1] ?? '';
}

export function firstName(s: string | null | undefined): string {
  const t = nameTokens(s);
  return t[0] ?? '';
}

export function initials(s: string | null | undefined): string[] {
  return nameTokens(s).map(t => t[0] ?? '').filter(Boolean);
}

// Levenshtein distance
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const v0 = Array.from({ length: b.length + 1 }, (_, i) => i);
  const v1 = Array.from({ length: b.length + 1 }, () => 0);
  for (let i = 0; i < a.length; i++) {
    v1[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const cost = a[i] === b[j] ? 0 : 1;
      v1[j + 1] = Math.min((v1[j] ?? 0) + 1, (v0[j + 1] ?? 0) + 1, (v0[j] ?? 0) + cost);
    }
    for (let j = 0; j <= b.length; j++) v0[j] = v1[j] ?? 0;
  }
  return v0[b.length] ?? 0;
}

export function ratio(a: string, b: string): number {
  if (!a && !b) return 100;
  if (!a || !b) return 0;
  const d = levenshtein(a, b);
  const m = Math.max(a.length, b.length);
  return m === 0 ? 100 : Math.round((1 - d / m) * 1000) / 10;
}

export function tokenSortRatio(a: string, b: string): number {
  return ratio(sortedTokenKey(a), sortedTokenKey(b));
}

export function partialTokenRatio(a: string, b: string): number {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return ratio(normName(a), normName(b));
  // compare shorter token list against windows of longer
  const [shorter, longer] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  let best = 0;
  for (let i = 0; i <= longer.length - shorter.length; i++) {
    const window = longer.slice(i, i + shorter.length).join(' ');
    best = Math.max(best, ratio(shorter.join(' '), window));
  }
  // also compare last names and first+last
  best = Math.max(best, ratio(shorter.join(' '), longer.join(' ')));
  return best;
}

export function nameScore(a: string | null | undefined, b: string | null | undefined): { score: number; exact: boolean; tokenSort: number; lastNameExact: boolean } {
  const na = normName(a);
  const nb = normName(b);
  if (!na || !nb) return { score: 0, exact: false, tokenSort: 0, lastNameExact: false };
  const exact = na === nb;
  const ts = tokenSortRatio(na, nb);
  const pr = partialTokenRatio(na, nb);
  const lnA = lastName(na);
  const lnB = lastName(nb);
  const lastNameExact = !!lnA && lnA === lnB;
  const firstA = firstName(na);
  const firstB = firstName(nb);
  const initialsA = initials(na);
  const initialsB = initials(nb);
  let score = Math.max(ts, pr);

  // Boost for "B. Saka" vs "Bukayo Saka" style
  const aIsInitial = firstA.length === 1;
  const bIsInitial = firstB.length === 1;
  if (lastNameExact && (aIsInitial || bIsInitial)) {
    const longFirst = aIsInitial ? firstB : firstA;
    const shortFirst = aIsInitial ? firstA : firstB;
    if (longFirst.startsWith(shortFirst)) score = Math.max(score, 92);
  }
  // Same last name + same first initial
  if (lastNameExact && firstA && firstB && firstA[0] === firstB[0]) {
    score = Math.max(score, 86);
  }
  // All tokens of shorter name present in longer
  const ta = nameTokens(na);
  const tb = nameTokens(nb);
  const shorter = ta.length <= tb.length ? ta : tb;
  const longerSet = new Set(ta.length <= tb.length ? tb : ta);
  if (shorter.length >= 2 && shorter.every(t => longerSet.has(t))) {
    score = Math.max(score, 96);
  }
  if (exact) score = 100;
  return { score, exact, tokenSort: ts, lastNameExact };
}

export function normalizeDob(s: string | null | undefined): string | null {
  if (!s) return null;
  const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(String(s));
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

export function dobMatch(a: string | null | undefined, b: string | null | undefined): 'exact' | 'year' | 'none' | 'unknown' {
  const da = normalizeDob(a);
  const db = normalizeDob(b);
  if (!da || !db) return 'unknown';
  if (da === db) return 'exact';
  if (da.slice(0, 4) === db.slice(0, 4)) return 'year';
  return 'none';
}
