/**
 * Long-form Dzongkha helpers: classify writing vs pasted translation,
 * split documents, keep a shared glossary, and check section coverage.
 */

export type DzongkhaLongFormKind = 'short' | 'paste' | 'generate' | 'reverse';
export type DzongkhaLongFormGenre = 'prose' | 'essay' | 'story' | 'poem';

export type DzongkhaLongFormClass = {
  kind: DzongkhaLongFormKind;
  genre: DzongkhaLongFormGenre;
};

export type DzongkhaLongFormSection = {
  id: string;
  index: number;
  text: string;
};

export type DzongkhaGlossaryEntry = {
  english: string;
  dzongkha: string;
  source: 'engdzo' | 'ppxii';
};

export type DzongkhaGlossary = {
  entries: DzongkhaGlossaryEntry[];
  conflicts: Array<{ english: string; kept: string; ignored: string }>;
};

export const DZONGKHA_LONG_FORM_OUTLINE_PROMPT = `You are planning a long Bhutanese Dzongkha piece for Sheyon Ai Chat.

Write a short English outline only. Do not write the Dzongkha text yet.

Return plain text in this shape:
GENRE: essay|story|poem
VOICE: first|second|third
TENSE: past|present|future|mixed
CHARACTERS: names and roles, or none
SECTIONS:
1. one-line beat
2. one-line beat

Rules:
- Keep 3 to 8 sections unless the user asked for a very short piece.
- Track names, places, and the requested length.
- For a poem, each section is one stanza beat.
- Do not mention dictionaries or this outline format to the user.`;

export const DZONGKHA_LONG_FORM_DRAFT_PROMPT = `You are drafting one section of a longer English source text for later Dzongkha translation.

Rules:
- Write only this section, in clear English.
- Keep the outline voice, tense, names, and facts.
- Continue from the previous section. Do not restart the story or essay.
- For a poem, keep line breaks and refrain lines.
- Do not add a title unless this is section 1 and the user asked for one.
- Output only the section text.`;

export const DZONGKHA_LONG_FORM_TRANSLATE_PROMPT = `You are a Dzongkha translator for one section of a longer text.

Translate this section into natural Bhutanese Dzongkha (རྫོང་ཁ). Keep the original meaning.

Rules:
- Use EngDzo first for English→Dzongkha words and Uchen spellings. Use PP-XII only when EngDzo has no matching sense.
- If EngDzo and PP-XII both have no matching sense for an English term, write that term's Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english). Do not leave the term only in Latin letters. If a dictionary sense exists, copy that exact spelling and do not add the English term in brackets.
- Follow the shared glossary exactly. Do not change a name or term that the glossary already fixed.
- Keep the previous section's voice, tense, and character names.
- Prose: short Subject–Object–Verb sentences. End sentences with །.
- Poems: keep stanza line breaks and repeated lines. Do not flatten verse into ordinary prose.
- Dialogue stays dialogue.
- Keep numbers from the source.
- Do not omit sentences, and do not summarize.
- Copy recovered book sentences; do not invent Uchen for words that have a dictionary or everyday Dzongkha form.
- English day = ཉིནམ. Numbered days: day one = ཉིནམ་དང་པ; day three = ཉིནམ་གསུམ་པ. English sun = ཉིམ.
- English village / hometown = གཡུས. English villager = གཡུས་མི. Do not use གྲོང་ཁྱེར for village. Prefer common spoken Dzongkha over formal or literary dictionary words.
- Output only the translated section. No notes.`;

export const DZONGKHA_LONG_FORM_REVIEW_PROMPT = `You are a Dzongkha reviewer for one section of a longer text.

Compare the translation with the source section. Rewrite only if meaning, names, numbers, negation, tense, particles, or omitted lines are wrong.

Rules:
- Keep the source meaning. Do not shorten a story, essay, or poem.
- Copy EngDzo Uchen first. Use PP-XII only when EngDzo has no matching sense.
- If a term has no EngDzo or PP-XII sense, keep its Dzongkha Uchen spelling followed by the English term in brackets. Do not strip those bracketed English terms.
- Follow the shared glossary.
- English day = ཉིནམ. Numbered days: day one = ཉིནམ་དང་པ; day three = ཉིནམ་གསུམ་པ. English sun = ཉིམ.
- English village / hometown = གཡུས. English villager = གཡུས་མི. Do not use གྲོང་ཁྱེར for village. Prefer common spoken Dzongkha over formal or literary dictionary words.
- Prose: check S-O-V, copulas, evidentials, and tense.
- Poems: preserve line breaks, repetition, and stanza shape. Do not force prose rules onto verse.
- Output only the corrected Dzongkha section. No notes.`;

const GENERATE_RE =
  /\b(write|compose|draft|create|make)\b[\s\S]{0,40}\b(essay|story|stories|poem|poetry|tale|fable)\b|\b(essay|story|poem|poetry)\b[\s\S]{0,20}\b(about|on|of)\b/i;
const POEM_RE = /\b(poem|poetry|verse|stanza)\b/i;
const ESSAY_RE = /\bessay\b/i;
const STORY_RE = /\b(story|stories|tale|fable|narrative)\b/i;
const TRANSLATE_RE = /\b(translate|translation|into dzongkha|in dzongkha)\b/i;
const REVERSE_RE = /\b(translate|what does this mean|meaning of|in english)\b/i;

function tibetanRatio(text: string): number {
  const letters = text.replace(/\s+/g, '');
  if (!letters) return 0;
  const tibetan = (letters.match(/[\u0F00-\u0FFF]/g) || []).length;
  return tibetan / letters.length;
}

function paragraphCount(text: string): number {
  return text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean).length;
}

export function classifyDzongkhaLongForm(message: string): DzongkhaLongFormClass {
  const text = message.trim();
  const genre: DzongkhaLongFormGenre = POEM_RE.test(text)
    ? 'poem'
    : ESSAY_RE.test(text)
      ? 'essay'
      : STORY_RE.test(text)
        ? 'story'
        : 'prose';

  if (tibetanRatio(text) >= 0.35 && REVERSE_RE.test(text)) {
    return { kind: 'reverse', genre };
  }
  if (
    !TRANSLATE_RE.test(text) &&
    (GENERATE_RE.test(text) ||
      ((ESSAY_RE.test(text) || STORY_RE.test(text) || POEM_RE.test(text)) && text.length < 280))
  ) {
    return { kind: 'generate', genre: genre === 'prose' ? 'story' : genre };
  }
  const pasted = extractDzongkhaPasteSource(text);
  const longPaste =
    pasted.length >= 180 ||
    paragraphCount(pasted) >= 2 ||
    (genre === 'poem' && pasted.split('\n').filter((line) => line.trim()).length >= 4);
  if (TRANSLATE_RE.test(text) && tibetanRatio(pasted) < 0.35 && longPaste) {
    return { kind: 'paste', genre };
  }
  if (longPaste && pasted.length >= 420 && tibetanRatio(pasted) < 0.35) {
    return { kind: 'paste', genre };
  }
  if (text.length >= 900 && tibetanRatio(text) < 0.35) {
    return { kind: 'paste', genre };
  }
  return { kind: 'short', genre };
}

export function extractDzongkhaPasteSource(message: string): string {
  const lines = message.replace(/\r\n/g, '\n').split('\n');
  if (
    lines.length > 1 &&
    /^\s*(please\s+)?translate\b/i.test(lines[0]) &&
    lines[0].trim().length < 80
  ) {
    return lines.slice(1).join('\n').trim();
  }
  return message
    .replace(
      /^\s*(please\s+)?(translate|translation)\s*(this|the following)?\s*(essay|story|poem|text)?\s*(into dzongkha|to dzongkha|in dzongkha)?\s*[:\-]?\s*/i,
      '',
    )
    .replace(/\n?\s*(please\s+)?translate (this|it)( into dzongkha| to dzongkha)?\.?\s*$/i, '')
    .trim();
}

function splitOversizedProse(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const sentences = text.split(/(?<=[.!?。།])\s+/).map((part) => part.trim()).filter(Boolean);
  const out: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && `${current} ${sentence}`.length > maxChars) {
      out.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) out.push(current);
  return out.length > 0 ? out : [text];
}

export function splitDzongkhaLongFormDocument(
  text: string,
  genre: DzongkhaLongFormGenre,
): DzongkhaLongFormSection[] {
  const source = text.replace(/\r\n/g, '\n').trim();
  if (!source) return [];

  let chunks: string[] = [];
  if (genre === 'poem') {
    const stanzas = source.split(/\n\s*\n/).map((part) => part.replace(/\s+$/g, '')).filter((part) => part.trim());
    chunks = stanzas.length > 0 ? stanzas : [source];
    chunks = chunks.flatMap((stanza) => {
      const lines = stanza.split('\n');
      if (lines.length <= 12) return [stanza];
      const parts: string[] = [];
      for (let i = 0; i < lines.length; i += 8) parts.push(lines.slice(i, i + 8).join('\n'));
      return parts;
    });
  } else {
    const paragraphs = source.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
    chunks = (paragraphs.length > 0 ? paragraphs : [source]).flatMap((paragraph) =>
      splitOversizedProse(paragraph, 900),
    );
  }

  return chunks.map((chunk, index) => ({
    id: `s${index + 1}`,
    index,
    text: chunk,
  }));
}

export function assembleDzongkhaLongFormSections(
  sections: DzongkhaLongFormSection[],
  translations: Record<string, string>,
  genre: DzongkhaLongFormGenre,
): string {
  return sections
    .map((section) => (translations[section.id] || '').trim())
    .filter(Boolean)
    .join(genre === 'poem' ? '\n\n' : '\n\n');
}

export function extractDzongkhaProtectedTokens(text: string): { names: string[]; numbers: string[] } {
  const numbers = [...new Set(text.match(/\d+(?:[.,]\d+)?/g) || [])];
  const names = [
    ...new Set(
      (text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*\b/g) || []).filter(
        (name) => !/^(The|A|An|In|On|At|To|For|And|But|Or|I|We|You|He|She|They|It)$/.test(name),
      ),
    ),
  ];
  return { names, numbers };
}

export function missingDzongkhaSectionCoverage(
  sections: DzongkhaLongFormSection[],
  translations: Record<string, string>,
): string[] {
  return sections.filter((section) => !(translations[section.id] || '').trim()).map((section) => section.id);
}

export function validateDzongkhaLongFormSection(input: {
  source: string;
  translated: string;
  finishReason?: string | null;
  genre: DzongkhaLongFormGenre;
}): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const translated = input.translated.trim();
  if (!translated) reasons.push('empty');
  if (input.finishReason === 'length') reasons.push('truncated');
  const protectedTokens = extractDzongkhaProtectedTokens(input.source);
  for (const number of protectedTokens.numbers) {
    if (!translated.includes(number)) reasons.push(`missing-number:${number}`);
  }
  if (input.genre === 'poem') {
    const sourceLines = input.source.split('\n').filter((line) => line.trim()).length;
    const translatedLines = translated.split('\n').filter((line) => line.trim()).length;
    if (sourceLines >= 3 && translatedLines < Math.ceil(sourceLines / 2)) {
      reasons.push('stanza-collapsed');
    }
  } else if (input.source.length > 240 && translated.length < Math.min(40, input.source.length / 8)) {
    reasons.push('too-short');
  }
  return { ok: reasons.length === 0, reasons };
}

export function mergeDzongkhaGlossary(
  glossary: DzongkhaGlossary,
  incoming: DzongkhaGlossaryEntry[],
): DzongkhaGlossary {
  const entries = [...glossary.entries];
  const conflicts = [...glossary.conflicts];
  for (const item of incoming) {
    const english = item.english.trim().toLowerCase();
    const dzongkha = item.dzongkha.trim();
    if (!english || !dzongkha) continue;
    const existing = entries.find((entry) => entry.english === english);
    if (!existing) {
      entries.push({ ...item, english, dzongkha });
      continue;
    }
    if (existing.dzongkha !== dzongkha) {
      if (existing.source === 'engdzo' || item.source === 'ppxii') {
        conflicts.push({ english, kept: existing.dzongkha, ignored: dzongkha });
      } else {
        conflicts.push({ english, kept: dzongkha, ignored: existing.dzongkha });
        existing.dzongkha = dzongkha;
        existing.source = item.source;
      }
    }
  }
  return { entries, conflicts };
}

export function formatDzongkhaGlossary(glossary: DzongkhaGlossary): string {
  if (glossary.entries.length === 0) return '';
  return [
    'Shared glossary (keep these spellings):',
    ...glossary.entries.map((entry) => `- ${entry.english} = ${entry.dzongkha}`),
  ].join('\n');
}

export function parseDzongkhaOutlineSections(outline: string): string[] {
  const lines = outline.split('\n');
  const start = lines.findIndex((line) => /^SECTIONS:\s*$/i.test(line.trim()));
  const body = start >= 0 ? lines.slice(start + 1) : lines;
  return body
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').trim())
    .filter((line) => line && !/^(GENRE|VOICE|TENSE|CHARACTERS|SECTIONS):/i.test(line));
}

export function buildDzongkhaLongFormSectionUserMessage(input: {
  section: DzongkhaLongFormSection;
  total: number;
  source: string;
  previousSource?: string;
  previousTranslation?: string;
  glossary: string;
  genre: DzongkhaLongFormGenre;
  missingTerms?: string[];
}): string {
  const missing =
    input.missingTerms && input.missingTerms.length > 0
      ? [
          'These English terms have no EngDzo or PP-XII sense. For each one, write the Dzongkha Uchen spelling, then the English term in brackets. Do not leave them only in Latin letters:',
          ...input.missingTerms.map((term) => `- ${term}`),
        ].join('\n')
      : '';
  return [
    `Genre: ${input.genre}`,
    `Section ${input.section.index + 1} of ${input.total} (${input.section.id})`,
    input.glossary,
    missing,
    input.previousSource ? `Previous source section:\n${input.previousSource}` : '',
    input.previousTranslation ? `Previous Dzongkha section:\n${input.previousTranslation}` : '',
    `Source section:\n${input.source}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}
