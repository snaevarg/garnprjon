import { totals } from './progress';
import type { Library, MetaMap, Pattern, ProgressMap } from './types';

interface Snap {
  library: Library;
  progress: ProgressMap;
}

const fingerprint = (p: Pattern, prog: ProgressMap) => JSON.stringify([p, prog[p.id] ?? []]);
const isComplete = (p: Pattern, prog: ProgressMap) => {
  const t = totals(p, new Set(prog[p.id] ?? []));
  return t.total > 0 && t.done === t.total;
};

/** Pure. Returns a NEW MetaMap reflecting `after`, bumping updatedAt (to `now`)
 * only for patterns whose content or progress actually changed vs `before`.
 * Rules per pattern in `after`:
 *  - changed or new  -> updatedAt = now
 *  - progress nonempty and no startedAt -> startedAt = now
 *  - all rows done (total > 0)          -> completedAt = now (kept if already set)
 *  - not all done                       -> completedAt removed
 * Patterns absent from `after` are dropped. localOnly is preserved. */
export function reconcileMeta(before: Snap, after: Snap, meta: MetaMap, now: string): MetaMap {
  const prevById = new Map(before.library.patterns.map((p) => [p.id, p]));
  const next: MetaMap = {};
  for (const p of after.library.patterns) {
    const old = meta[p.id];
    const prev = prevById.get(p.id);
    const changed = !prev || fingerprint(prev, before.progress) !== fingerprint(p, after.progress);
    const m = { ...old, updatedAt: changed || !old ? now : old.updatedAt };
    if (!m.startedAt && (after.progress[p.id] ?? []).length > 0) m.startedAt = now;
    if (isComplete(p, after.progress)) {
      if (!m.completedAt) m.completedAt = now;
    } else {
      delete m.completedAt;
    }
    next[p.id] = m;
  }
  return next;
}

/** Pure. Ids of patterns that just transitioned to complete (for the overlay). */
export function newlyCompleted(before: Snap, after: Snap): string[] {
  const prevById = new Map(before.library.patterns.map((p) => [p.id, p]));
  return after.library.patterns
    .filter((p) => {
      const prev = prevById.get(p.id);
      const wasComplete = prev ? isComplete(prev, before.progress) : false;
      return !wasComplete && isComplete(p, after.progress);
    })
    .map((p) => p.id);
}
