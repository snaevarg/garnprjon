import { uid } from './ids';
import type { Section } from './types';

// Port of DESIGN parsePaste (lines 534–548). Rows carry no done state —
// progress lives in the separate ProgressMap.
export function parsePaste(text: string, fallbackSectionName: string): Section[] {
  const secs: Section[] = [];
  let cur: Section | null = null;
  for (let line of text.split(/\r?\n/)) {
    line = line.trim();
    if (!line) continue;
    const m = line.match(/^([^:]{1,48}):\s*$/);
    if (m) {
      cur = { id: uid(), name: m[1].trim(), rows: [] };
      secs.push(cur);
      continue;
    }
    if (!cur) {
      cur = { id: uid(), name: fallbackSectionName, rows: [] };
      secs.push(cur);
    }
    const t = line.replace(/^(row|umferð|rząd)\s*\d+\s*[:.)\-]?\s*/i, '');
    cur.rows.push({ id: uid(), text: t || line });
  }
  return secs;
}
