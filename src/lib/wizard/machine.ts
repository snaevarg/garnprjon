import { buildPattern } from './expand';
import { emptySection } from './types';
import type { SectionInput, WizardState } from './types';

const SUB_ORDER = ['name', 'shape', 'rows', 'note', 'another'] as const;

const hasContent = (xs: string[]) => xs.some((x) => x.trim() !== '');

const sectionIsEmpty = (s: SectionInput) =>
  s.name.trim() === '' && !hasContent(s.rows) && !hasContent(s.setupRows);

export function canAdvance(s: WizardState): boolean {
  if (s.screen === 'basics') return s.basics.name.trim() !== '';
  if (s.screen !== 'section') return false; // entry/paste/review are not next()-driven
  const sec = s.sections[s.si];
  if (!sec) return false;
  switch (s.sub) {
    case 'name':
      return sec.name.trim() !== '';
    case 'shape':
    case 'note':
    case 'another':
      return true;
    case 'rows':
      switch (sec.shape) {
        case 'unique':
        case 'until':
          return hasContent(sec.rows);
        case 'repeat':
          return hasContent(sec.rows) && sec.repeatCount >= 1;
        case 'setupRepeat':
          return hasContent(sec.setupRows) && hasContent(sec.rows) && sec.repeatCount >= 1;
      }
  }
}

export function next(s: WizardState): WizardState {
  if (!canAdvance(s)) return s;
  if (s.screen === 'basics') {
    const sections = s.sections.length ? s.sections : [emptySection()];
    return { ...s, screen: 'section', si: 0, sub: 'name', sections };
  }
  if (s.sub === 'another') {
    const sections = s.sections.filter((sec) => !sectionIsEmpty(sec));
    return {
      ...s,
      sections,
      si: sections.length - 1,
      screen: 'review',
      review: buildPattern(s.basics, sections),
    };
  }
  return { ...s, sub: SUB_ORDER[SUB_ORDER.indexOf(s.sub) + 1] };
}

export function addAnother(s: WizardState): WizardState {
  if (s.screen !== 'section' || s.sub !== 'another') return s;
  return { ...s, sections: [...s.sections, emptySection()], si: s.si + 1, sub: 'name' };
}

export function back(s: WizardState): WizardState | null {
  switch (s.screen) {
    case 'entry':
      return null;
    case 'basics':
    case 'paste':
      return { ...s, screen: 'entry' };
    case 'section': {
      const i = SUB_ORDER.indexOf(s.sub);
      if (i > 0) return { ...s, sub: SUB_ORDER[i - 1] };
      if (s.si > 0) return { ...s, si: s.si - 1, sub: 'another' };
      return { ...s, screen: 'basics' };
    }
    case 'review':
      if (s.source === 'paste') return { ...s, screen: 'paste', review: null };
      return { ...s, screen: 'section', si: s.sections.length - 1, sub: 'another', review: null };
  }
}
