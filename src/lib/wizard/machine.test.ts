import { describe, it, expect } from 'vitest';
import { addAnother, back, canAdvance, next } from './machine';
import { emptySection, initialWizard } from './types';
import type { WizardState } from './types';

/** A guided-mode state sitting at pattern basics with a name filled in. */
const atBasics = (): WizardState => ({
  ...initialWizard(),
  screen: 'basics',
  source: 'guided',
  basics: { name: 'Socks', size: '', notes: '' },
});

/** Advance helper: fill the current section's fields then step forward. */
function filledSection(): WizardState {
  let s = next(atBasics()); // → section 0 · name
  s.sections[0].name = 'Cuff';
  s = next(s); // → shape
  s = next(s); // → rows (shape 'unique' default)
  s.sections[0].rows = ['Cast on 64', 'K2 p2'];
  s = next(s); // → note
  s = next(s); // → another
  return s;
}

describe('next / canAdvance', () => {
  it('blocks basics without a pattern name', () => {
    const s = { ...atBasics(), basics: { name: '  ', size: '', notes: '' } };
    expect(canAdvance(s)).toBe(false);
    expect(next(s)).toBe(s);
  });
  it('enters section 0 · name from basics, creating the first SectionInput', () => {
    const s = next(atBasics());
    expect(s.screen).toBe('section');
    expect(s.si).toBe(0);
    expect(s.sub).toBe('name');
    expect(s.sections).toHaveLength(1);
  });
  it('blocks a section without a name, and rows screens without content', () => {
    let s = next(atBasics());
    expect(canAdvance(s)).toBe(false); // no section name
    s.sections[0].name = 'Cuff';
    s = next(next(s)); // name → shape → rows
    expect(s.sub).toBe('rows');
    expect(canAdvance(s)).toBe(false); // no rows yet
    s.sections[0].rows = ['a'];
    expect(canAdvance(s)).toBe(true);
  });
  it('validates each shape on the rows screen', () => {
    let s = next(atBasics());
    s.sections[0].name = 'X';
    s = next(next(s)); // at rows
    s.sections[0].shape = 'repeat';
    s.sections[0].rows = ['a'];
    s.sections[0].repeatCount = 0;
    expect(canAdvance(s)).toBe(false);
    s.sections[0].repeatCount = 4;
    expect(canAdvance(s)).toBe(true);
    s.sections[0].shape = 'setupRepeat';
    expect(canAdvance(s)).toBe(false); // no setup rows
    s.sections[0].setupRows = ['s'];
    expect(canAdvance(s)).toBe(true);
    s.sections[0].shape = 'until';
    s.sections[0].rows = ['  '];
    expect(canAdvance(s)).toBe(false);
  });
  it('walks name → shape → rows → note → another', () => {
    const s = filledSection();
    expect(s.sub).toBe('another');
  });
  it('finishing from another builds the review pattern and drops empty trailing sections', () => {
    let s = addAnother(filledSection()); // start section 2, leave it untouched
    s = back(s)!; // back to section 1 · another (empty section 2 still in the array)
    const r = next(s);
    expect(r.screen).toBe('review');
    expect(r.review!.name).toBe('Socks');
    expect(r.review!.sections.map((x) => x.name)).toEqual(['Cuff']);
    expect(r.review!.sections[0].rows).toHaveLength(2);
  });
});

describe('addAnother', () => {
  it('appends a fresh section and moves to its name step', () => {
    const s = addAnother(filledSection());
    expect(s.si).toBe(1);
    expect(s.sub).toBe('name');
    expect(s.sections).toHaveLength(2);
    expect(s.sections[1]).toEqual(emptySection());
  });
});

describe('back', () => {
  it('exits with null only from the entry screen', () => {
    expect(back(initialWizard())).toBeNull();
    expect(back(atBasics())!.screen).toBe('entry');
    expect(back({ ...initialWizard(), screen: 'paste' })!.screen).toBe('entry');
  });
  it('walks section sub-steps backwards preserving data, crossing into the previous section', () => {
    const s = filledSection(); // section 0 · another
    const s2 = addAnother(s); // section 1 · name
    const b = back(s2)!;
    expect(b.si).toBe(0);
    expect(b.sub).toBe('another');
    expect(b.sections[0].rows).toEqual(['Cast on 64', 'K2 p2']); // raw input intact
    expect(back(next(atBasics()))!.screen).toBe('basics'); // section 0 · name → basics
  });
  it('review goes back to the last another (guided) or paste (paste), clearing review', () => {
    const g = next(filledSection());
    const gb = back(g)!;
    expect(gb.screen).toBe('section');
    expect(gb.sub).toBe('another');
    expect(gb.review).toBeNull();
    const p: WizardState = { ...initialWizard(), screen: 'review', source: 'paste', review: null };
    expect(back(p)!.screen).toBe('paste');
  });
});
