import { uid } from './ids';
import type { Pattern, Row } from './types';

const clone = <T>(x: T): T => structuredClone(x);
const freshRow = (text: string): Row => ({ id: uid(), text });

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
  rows.splice(ri + 1, 0, ...Array.from({ length: copies }, () => freshRow(rows[ri].text)));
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
  for (let i = 0; i < n; i++) for (const r of block) copies.push(freshRow(r.text));
  rows.splice(y, 0, ...copies);
  return q;
}
