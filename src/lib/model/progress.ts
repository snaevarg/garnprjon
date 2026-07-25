import type { Pattern, Section } from './types';

export interface RowPos {
  si: number;
  ri: number;
  sectionId: string;
  rowId: string;
}
export interface Totals {
  done: number;
  total: number;
  pct: number;
}

export function currentPos(p: Pattern, done: ReadonlySet<string>): RowPos | null {
  for (let si = 0; si < p.sections.length; si++) {
    const s = p.sections[si];
    for (let ri = 0; ri < s.rows.length; ri++) {
      if (!done.has(s.rows[ri].id)) return { si, ri, sectionId: s.id, rowId: s.rows[ri].id };
    }
  }
  return null;
}

function count(rows: { id: string }[], done: ReadonlySet<string>): Totals {
  const total = rows.length;
  const doneCount = rows.filter((r) => done.has(r.id)).length;
  return { done: doneCount, total, pct: total ? Math.round((doneCount / total) * 100) : 0 };
}

export function totals(p: Pattern, done: ReadonlySet<string>): Totals {
  return count(
    p.sections.flatMap((s) => s.rows),
    done,
  );
}

export function sectionTotals(
  s: Section,
  done: ReadonlySet<string>,
): Totals & { complete: boolean } {
  const t = count(s.rows, done);
  return { ...t, complete: t.total > 0 && t.done === t.total };
}

/** Returns doneIds minus rowId and every row at-or-after it in pattern order
 * (across sections). Null when rowId isn't in the pattern or isn't done. */
export function frogBackTo(p: Pattern, doneIds: string[], rowId: string): string[] | null {
  if (!doneIds.includes(rowId)) return null;
  const order = p.sections.flatMap((s) => s.rows.map((r) => r.id));
  const at = order.indexOf(rowId);
  if (at === -1) return null;
  const cut = new Set(order.slice(at));
  return doneIds.filter((id) => !cut.has(id));
}

/** Returns doneIds plus every not-yet-done row from pattern start through rowId
 * inclusive, in pattern order (across sections) — the inverse of frogBackTo.
 * Null when rowId isn't in the pattern or is already done. */
export function markThroughTo(p: Pattern, doneIds: string[], rowId: string): string[] | null {
  if (doneIds.includes(rowId)) return null;
  const order = p.sections.flatMap((s) => s.rows.map((r) => r.id));
  const at = order.indexOf(rowId);
  if (at === -1) return null;
  const done = new Set(doneIds);
  return [...doneIds, ...order.slice(0, at + 1).filter((id) => !done.has(id))];
}

export function pruneDone(p: Pattern, doneIds: string[]): string[] {
  const present = new Set(p.sections.flatMap((s) => s.rows.map((r) => r.id)));
  return doneIds.filter((id) => present.has(id));
}
