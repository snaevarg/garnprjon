import { uid } from './ids';
import type { Library, ProgressMap, Row } from './types';

/** Test-only sample data (a shrunken remnant of the pre-v3.5 demo patterns).
 * Production code must never import this file. */
export function sampleData(): { library: Library; progress: ProgressMap } {
  const row = (text: string): Row => ({ id: uid(), text });
  const sock = {
    id: uid(),
    name: 'Winter Socks',
    size: 'EU 38–40',
    notes: 'Fingering weight wool',
    sections: [
      {
        id: uid(),
        name: 'Cuff',
        rows: [row('Cast on 64 sts'), row('K2, p2 rib to end')],
      },
      { id: uid(), name: 'Leg', rows: [row('Knit all sts')] },
    ],
  };
  const hat = {
    id: uid(),
    name: 'Chunky Ribbed Beanie',
    size: 'Adult M (56 cm)',
    notes: 'Bulky wool',
    sections: [{ id: uid(), name: 'Brim', rows: [row('Cast on 72 sts')] }],
  };
  return {
    library: { patterns: [sock, hat], activePatternId: sock.id },
    progress: { [sock.id]: [sock.sections[0].rows[0].id], [hat.id]: [] },
  };
}
