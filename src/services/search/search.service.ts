/**
 * Keyword search over diary text: pure functions, no database (see search.repository.ts).
 *
 * - Case- and accent-insensitive ("cafe" finds "Café").
 * - Words match anywhere inside words ("bridg" finds "bridges"); every word must appear.
 * - "Quoted text" must appear as that exact phrase. Runs of spaces and line breaks count as one
 *   space, so a phrase still matches where the writing wrapped onto a new line.
 * Matches are reported as ranges in the original text, for highlighting.
 */

export interface ParsedQuery {
  /** Normalized needles: each must occur at least once. */
  needles: string[];
}

export interface TextRange {
  start: number;
  end: number;
}

export interface ExcerptSegment {
  text: string;
  match: boolean;
}

/** Folds case and accents, and collapses whitespace; keeps a map back to original indices. */
export function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  let lastWasSpace = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i] ?? '';
    if (/\s/u.test(char)) {
      if (!lastWasSpace) {
        folded += ' ';
        map.push(i);
      }
      lastWasSpace = true;
      continue;
    }
    lastWasSpace = false;
    const f = char.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
    for (const piece of f) {
      folded += piece;
      for (let k = 0; k < piece.length; k++) map.push(i);
    }
  }
  map.push(text.length);
  return { folded, map };
}

export const fold = (text: string): string => foldWithMap(text).folded;

/** Splits a query into needles: quoted phrases kept whole, other words separately. */
export function parseQuery(query: string): ParsedQuery {
  const needles: string[] = [];
  const rest = query.replace(/["“”]([^"“”]*)["“”]?/gu, (_, phrase: string) => {
    const f = fold(phrase).trim();
    if (f) needles.push(f);
    return ' ';
  });
  for (const word of fold(rest).split(' ')) if (word) needles.push(word);
  return { needles: [...new Set(needles)] };
}

/**
 * Where the query occurs in `text`, as sorted, non-overlapping ranges of the original string.
 * Null if any needle is missing (or the query is empty).
 */
export function findMatches(text: string, query: ParsedQuery): TextRange[] | null {
  if (query.needles.length === 0 || !text) return null;
  const { folded, map } = foldWithMap(text);
  const ranges: TextRange[] = [];
  for (const needle of query.needles) {
    let from = folded.indexOf(needle);
    if (from === -1) return null;
    while (from !== -1) {
      ranges.push({ start: map[from] ?? 0, end: map[from + needle.length] ?? text.length });
      from = folded.indexOf(needle, from + needle.length);
    }
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: TextRange[] = [];
  for (const r of ranges) {
    const last = merged.at(-1);
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else merged.push({ ...r });
  }
  return merged;
}

/**
 * A short passage around the first match, cut at word boundaries, with every match inside it
 * marked. Ellipses show where the passage was cut.
 */
export function buildExcerpt(text: string, ranges: readonly TextRange[], radius = 70): ExcerptSegment[] {
  const first = ranges[0];
  if (!first) return [{ text: text.slice(0, radius * 2).replace(/\s+/gu, ' '), match: false }];
  let start = Math.max(0, first.start - radius);
  let end = Math.min(text.length, first.end + radius);
  if (start > 0) {
    const space = text.indexOf(' ', start);
    if (space !== -1 && space < first.start) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(' ', end);
    if (space > first.end) end = space;
  }
  const segments: ExcerptSegment[] = [];
  const push = (s: string, match: boolean) => {
    const clean = s.replace(/\s+/gu, ' ');
    if (clean) segments.push({ text: clean, match });
  };
  if (start > 0) push('… ', false);
  let cursor = start;
  for (const r of ranges) {
    if (r.end <= start || r.start >= end) continue;
    push(text.slice(cursor, Math.max(cursor, r.start)), false);
    push(text.slice(Math.max(r.start, cursor), Math.min(r.end, end)), true);
    cursor = Math.min(r.end, end);
  }
  push(text.slice(cursor, end), false);
  if (end < text.length) push(' …', false);
  return segments;
}
