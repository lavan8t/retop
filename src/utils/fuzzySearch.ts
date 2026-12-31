/**
 * Lightweight multi-tier fuzzy scorer for search suggestions:
 * exact -> prefix -> substring -> multi-token -> subsequence -> typo tolerance
 * (bounded optimal string alignment / Damerau-Levenshtein distance).
 */

function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[m][n];
}

function subsequenceScore(query: string, target: string): number {
  let qi = 0;
  let lastMatch = -2;
  let streak = 0;
  let bonus = 0;

  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) {
      if (ti === lastMatch + 1) {
        streak++;
        bonus += Math.min(streak * 2, 6);
      } else {
        streak = 0;
      }
      if (ti === 0 || target[ti - 1] === ' ' || target[ti - 1] === '-') {
        bonus += 3;
      }
      lastMatch = ti;
      qi++;
    }
  }
  if (qi < query.length) return 0;
  const compactness = query.length / Math.max(target.length, 1);
  return Math.min(64, Math.round(44 + compactness * 10 + bonus));
}

function tokenTypoScore(token: string, words: string[]): number {
  const maxDist = token.length >= 6 ? 2 : token.length >= 3 ? 1 : 0;
  if (maxDist === 0) return 0;

  let best = 0;
  for (const word of words) {
    if (word.startsWith(token)) return 76;
    if (word.includes(token)) {
      best = Math.max(best, 66);
      continue;
    }
    const dist = damerauLevenshtein(token, word, maxDist);
    if (dist <= maxDist) {
      best = Math.max(best, dist === 1 ? 52 : 40);
      continue;
    }
    // Check prefix of longer word so partial mistyped prefixes like "attendnc" still hit.
    if (word.length > token.length) {
      const pDist = damerauLevenshtein(
        token,
        word.slice(0, token.length),
        maxDist,
      );
      if (pDist <= maxDist) {
        best = Math.max(best, pDist === 1 ? 48 : 36);
      }
    }
  }
  return best;
}

export function scoreFuzzyText(rawQuery: string, rawTarget: string): number {
  const q = rawQuery.toLowerCase().trim();
  const t = rawTarget.toLowerCase().trim();
  if (!q || !t) return 0;

  if (t === q) return 100;
  if (t.startsWith(q)) return 88;
  if (t.includes(q)) return 70;

  const qCompact = q.replace(/\s+/g, '');
  const tCompact = t.replace(/\s+/g, '');
  if (tCompact === qCompact) return 96;
  if (tCompact.startsWith(qCompact)) return 84;
  if (tCompact.includes(qCompact)) return 68;

  const qTokens = q.split(/\s+/).filter(Boolean);
  const tWords = t.split(/[^a-z0-9]+/).filter(Boolean);

  if (qTokens.length > 1) {
    let total = 0;
    for (const token of qTokens) {
      const sub = tokenTypoScore(token, tWords) || subsequenceScore(token, t);
      if (sub === 0) return 0;
      total += sub;
    }
    return Math.round(total / qTokens.length);
  }

  const sub = subsequenceScore(qCompact, tCompact);
  const typo = tokenTypoScore(qCompact, tWords);
  return Math.max(sub, typo);
}

export function scoreFuzzyCandidate(
  query: string,
  title: string,
  aliases: string[] = [],
  secondary: string[] = [],
): number {
  let best = scoreFuzzyText(query, title);
  for (const alias of aliases) {
    best = Math.max(best, scoreFuzzyText(query, alias));
  }
  if (best < 65) {
    for (const extra of secondary) {
      const s = scoreFuzzyText(query, extra);
      if (s > 0) best = Math.max(best, Math.round(s * 0.75));
    }
  }
  return best;
}
