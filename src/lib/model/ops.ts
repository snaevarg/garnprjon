import { uid } from './ids';
import type { Pattern, Row } from './types';

const clone = <T>(x: T): T => structuredClone(x);
const freshRow = (text: string): Row => ({ id: uid(), text });
/** Copies the whole row object (future fields survive) with a fresh id. */
const cloneRow = (r: Row): Row => ({ ...structuredClone(r), id: uid() });

export function createPattern(name: string, firstSectionName: string): Pattern {
  return {
    id: uid(),
    name,
    size: '',
    notes: '',
    sections: [{ id: uid(), name: firstSectionName, rows: [] }],
  };
}

export function duplicatePattern(src: Pattern, doneIds: string[], copySuffix: string) {
  const pattern = clone(src);
  const idMap = new Map<string, string>();
  pattern.id = uid();
  pattern.name = src.name + copySuffix;
  for (const s of pattern.sections) {
    s.id = uid();
    for (const r of s.rows) {
      const next = uid();
      idMap.set(r.id, next);
      r.id = next;
    }
  }
  return { pattern, doneIds: doneIds.flatMap((id) => (idMap.has(id) ? [idMap.get(id)!] : [])) };
}

/** "Name" -> "Name (2)"; "Name (2)" -> "Name (3)". Strips one trailing " (N)"
 * to find the base, then picks the smallest counter >= 2 not in `existing`. */
export function copyName(name: string, existing: string[]): string {
  const m = name.match(/^(.*?)\s*\((\d+)\)$/);
  const base = m ? m[1] : name;
  const taken = new Set(existing);
  let n = 2;
  while (taken.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

export function addSection(p: Pattern, name: string): Pattern {
  const q = clone(p);
  q.sections.push({ id: uid(), name, rows: [] });
  return q;
}
export function deleteSection(p: Pattern, si: number): Pattern {
  const q = clone(p);
  q.sections.splice(si, 1);
  return q;
}
export function moveSection(p: Pattern, si: number, dir: -1 | 1): Pattern {
  const j = si + dir;
  if (j < 0 || j >= p.sections.length) return p;
  const q = clone(p);
  [q.sections[si], q.sections[j]] = [q.sections[j], q.sections[si]];
  return q;
}
export function addRow(p: Pattern, si: number): Pattern {
  const q = clone(p);
  q.sections[si].rows.push(freshRow(''));
  return q;
}
export function setRowText(p: Pattern, si: number, ri: number, text: string): Pattern {
  const q = clone(p);
  q.sections[si].rows[ri].text = text;
  return q;
}
export function moveRow(p: Pattern, si: number, ri: number, dir: -1 | 1): Pattern {
  const rows = p.sections[si].rows;
  const j = ri + dir;
  if (j < 0 || j >= rows.length) return p;
  const q = clone(p);
  const r = q.sections[si].rows;
  [r[ri], r[j]] = [r[j], r[ri]];
  return q;
}
export function deleteRow(p: Pattern, si: number, ri: number): Pattern {
  const q = clone(p);
  q.sections[si].rows.splice(ri, 1);
  return q;
}
export function duplicateRow(p: Pattern, si: number, ri: number, copies: number): Pattern {
  const q = clone(p);
  const rows = q.sections[si].rows;
  rows.splice(ri + 1, 0, ...Array.from({ length: copies }, () => cloneRow(rows[ri])));
  return q;
}
export function repeatRows(
  p: Pattern,
  si: number,
  x: number,
  y: number,
  n: number,
): Pattern | null {
  const len = p.sections[si].rows.length;
  if (!x || !y || !n || x < 1 || y < x || y > len || n < 1) return null;
  const q = clone(p);
  const rows = q.sections[si].rows;
  const block = rows.slice(x - 1, y);
  const copies: Row[] = [];
  for (let i = 0; i < n; i++) for (const r of block) copies.push(cloneRow(r));
  rows.splice(y, 0, ...copies);
  return q;
}

/** Moves rows ri.. of section si into a new section named newName inserted
 * after si. Returns null when ri < 1 or ri >= rows.length (nothing to split). */
export function splitSection(p: Pattern, si: number, ri: number, newName: string): Pattern | null {
  const rows = p.sections[si].rows;
  if (ri < 1 || ri >= rows.length) return null;
  const q = clone(p);
  const moved = q.sections[si].rows.splice(ri);
  q.sections.splice(si + 1, 0, { id: uid(), name: newName, rows: moved });
  return q;
}

/** Appends section si+1's rows (ids preserved) to section si, joins both
 * notes with '\n' (skipping empties), removes si+1. Null when si+1 missing. */
export function mergeSectionWithNext(p: Pattern, si: number): Pattern | null {
  if (si < 0 || si + 1 >= p.sections.length) return null;
  const q = clone(p);
  const a = q.sections[si];
  const b = q.sections[si + 1];
  a.rows.push(...b.rows);
  const note = [a.note, b.note].filter(Boolean).join('\n');
  if (note) a.note = note;
  q.sections.splice(si + 1, 1);
  return q;
}
