import { uid } from '../model/ids';
import type { Pattern, Row, Section } from '../model/types';
import type { SectionInput, WizardBasics } from './types';

const rowsFrom = (texts: string[]): Row[] =>
  texts
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => ({ id: uid(), text }));

export function expandSection(input: SectionInput): Section {
  const section: Section = { id: uid(), name: input.name.trim(), rows: [] };
  const note = input.note.trim();
  if (note) section.note = note;
  switch (input.shape) {
    case 'unique':
    case 'until':
      section.rows = rowsFrom(input.rows);
      break;
    case 'repeat':
      for (let i = 0; i < input.repeatCount; i++) section.rows.push(...rowsFrom(input.rows));
      break;
    case 'setupRepeat':
      section.rows = rowsFrom(input.setupRows);
      for (let i = 0; i < input.repeatCount; i++) section.rows.push(...rowsFrom(input.rows));
      break;
  }
  return section;
}

export function buildPattern(basics: WizardBasics, sections: SectionInput[]): Pattern {
  return {
    id: uid(),
    name: basics.name.trim(),
    size: basics.size.trim(),
    notes: basics.notes.trim(),
    sections: sections.map(expandSection),
  };
}
