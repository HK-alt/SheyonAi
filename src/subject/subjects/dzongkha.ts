import { DZONGKHA_TUTOR_PROMPT } from '@/subject/subjects/dzongkha-tutor-prompt';
import type { SubjectDefinition } from '@/subject/subjects/types';

export const DZONGKHA_LAB_TUTOR_BLURB =
  ' Dzongkha AI (Chat) is the default path: a general ChatGPT-style assistant in Bhutanese Dzongkha for any topic — never use Standard/Lhasa Tibetan. ' +
  'Vocab, Diagram, Lab, and Map use EngDzo first for words, then PP-XII if EngDzo has no sense, and Grammar Master sentences for syntax; never invent Uchen. ' +
  'Map mode may use Nominatim for Bhutan places but may only show seed / Grammar Master Dzongkha phrases in popups/facts. ';

export const dzongkhaSubject = {
  id: 'dzongkha',
  label: 'Dzongkha',
  greeting: 'སྐུ་གཟུགས་བཟང་པོ',
  greetingRomanization: 'kuzu zangpo',
  placeholder: 'Ask anything in Dzongkha…',
  modeHint: 'Dzongkha AI chat · seed practice labs · Bhutan maps',
  prompts: [
    'Explain photosynthesis in Dzongkha (simple)',
    'Draft a polite Dzongkha email asking for leave',
    'Translate: How are you? into Dzongkha',
    'Help me plan a weekend trip to Paro (in Dzongkha)',
  ],
  tutorPrompt: DZONGKHA_TUTOR_PROMPT + DZONGKHA_LAB_TUTOR_BLURB,
  icon: {
    ios: 'character.book.closed.fill',
    android: 'translate',
    web: 'translate',
  },
} as const satisfies SubjectDefinition;
