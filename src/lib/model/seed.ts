import { uid } from './ids';
import type { Library, ProgressMap, Row, Section } from './types';

// Port of DESIGN seed() (lines 433–469). DESIGN stored `done` as a boolean on each
// row; here done rows' ids are collected into the separate ProgressMap instead.
type SeedRow = [text: string, done: number | boolean];

export function seed(): { library: Library; progress: ProgressMap } {
  const doneIds: string[] = [];
  const rows = (arr: SeedRow[]): Row[] =>
    arr.map(([text, done]) => {
      const r = { id: uid(), text };
      if (done) doneIds.push(r.id);
      return r;
    });
  const rep = (t: string, n: number, doneN = 0): SeedRow[] =>
    Array.from({ length: n }, (_, i) => [t, i < doneN]);
  const alt = (a: string, b: string, n: number, doneN = 0): SeedRow[] =>
    Array.from({ length: n }, (_, i) => [i % 2 === 0 ? a : b, i < doneN]);
  const sec = (name: string, rs: SeedRow[]): Section => ({ id: uid(), name, rows: rows(rs) });

  const sockDone: string[] = [];
  const hatDone: string[] = [];

  const collect = (into: string[], build: () => Section[]): Section[] => {
    doneIds.length = 0;
    const sections = build();
    into.push(...doneIds);
    return sections;
  };

  const sock = {
    id: uid(),
    name: 'Winter Socks',
    size: 'EU 38–40',
    notes: 'Fingering weight wool · US 1 (2.25 mm) DPNs · 64 sts',
    sections: collect(sockDone, () => [
      sec(
        'Cuff',
        ([['Cast on 64 sts; join to work in the round', 1]] as SeedRow[]).concat(
          rep('K2, p2 rib to end of round', 11, 11),
        ),
      ),
      sec('Leg', rep('Knit all sts', 24, 18)),
      sec('Heel flap', alt('Sl1, k1; repeat across 32 heel sts', 'Sl1, purl to end', 16, 0)),
      sec(
        'Heel turn',
        (
          [
            ['Sl1, k17, ssk, k1, turn', 0],
            ['Sl1, p6, p2tog, p1, turn', 0],
          ] as SeedRow[]
        ).concat(
          alt(
            'Sl1, knit to 1 st before gap, ssk, k1, turn',
            'Sl1, purl to 1 st before gap, p2tog, p1, turn',
            8,
            0,
          ),
        ),
      ),
      sec(
        'Gusset',
        ([['Pick up 16 sts along heel flap; knit across instep', 0]] as SeedRow[]).concat(
          alt(
            'Knit to 3 sts before gap, k2tog, k1; knit instep; k1, ssk, knit to end',
            'Knit all sts',
            13,
            0,
          ),
        ),
      ),
      sec('Foot', rep('Knit all sts', 30, 0)),
      sec(
        'Toe',
        alt(
          'Decrease rnd: k1, ssk, knit to 3 sts before marker, k2tog, k1 — twice',
          'Knit all sts',
          11,
          0,
        ).concat([['Graft remaining sts with Kitchener stitch', 0]] as SeedRow[]),
      ),
    ]),
  };
  const hat = {
    id: uid(),
    name: 'Chunky Ribbed Beanie',
    size: 'Adult M (56 cm)',
    notes: 'Bulky wool · US 10 (6 mm) circulars · 72 sts',
    sections: collect(hatDone, () => [
      sec(
        'Brim',
        ([['Cast on 72 sts; join in the round', 1]] as SeedRow[]).concat(
          rep('K2, p2 rib to end', 7, 7),
        ),
      ),
      sec('Body', rep('Knit all sts', 22, 6)),
      sec('Crown', [
        ['K7, k2tog; repeat to end (64 sts)', 0],
        ['Knit all sts', 0],
        ['K6, k2tog; repeat to end (56 sts)', 0],
        ['Knit all sts', 0],
        ['K5, k2tog; repeat to end (48 sts)', 0],
        ['K4, k2tog; repeat to end (40 sts)', 0],
        ['K3, k2tog; repeat to end (32 sts)', 0],
        ['K2, k2tog; repeat to end (24 sts)', 0],
        ['K1, k2tog; repeat to end (16 sts)', 0],
        ['K2tog to end (8 sts)', 0],
        ['Break yarn, thread through remaining sts, cinch closed', 0],
      ]),
    ]),
  };

  return {
    library: { patterns: [sock, hat], activePatternId: sock.id },
    progress: { [sock.id]: sockDone, [hat.id]: hatDone },
  };
}
