/**
 * Dzongkha Chat grammar helpers: high-confidence form cleanup, the silent
 * translate prompt, and the grammar/spelling rewrite prompt.
 */

export const DZONGKHA_MISSING_DICTIONARY_FALLBACK =
  'If EngDzo and PP-XII both have no matching sense for an English term, write that term\'s Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english). Do not leave the term only in Latin letters. Use this fallback only when neither dictionary has a matching sense. If a dictionary sense exists, copy that exact spelling and do not add the English term in brackets.';

const DZONGKHA_CHAT_FORMAT_RULES = `- Keep the draft's user-facing format: pure Dzongkha by default; English only when the user asked to translate Dzongkha or requested English; keep ## Dzongkha / ## English blocks when the draft already uses them for a bilingual request.
- If the user pasted Dzongkha and asked to translate or "what does this mean," keep a clear English meaning.
- If a term has no EngDzo or PP-XII sense, keep its Dzongkha Uchen spelling followed by the English term in brackets. Do not strip those bracketed English terms.
- Preserve code fences, JSON fences, and LaTeX exactly.
- Do not mention dictionaries, grammar books, DDC, Sherig, or that a translation or grammar check ran.
- Output only the final reply. No preamble, no notes about corrections.`;

export const DZONGKHA_CHAT_TRANSLATE_PROMPT = `You are a Dzongkha translator for Sheyon Ai Chat.

Translate the draft into natural Bhutanese Dzongkha (རྫོང་ཁ). Keep the original meaning.

Rules:
- Write everyday Bhutanese Dzongkha in Uchen. Use short Subject–Object–Verb sentences (Subject / Agent – Object – Verb + auxiliary). End sentences with །.
- Use EngDzo first for English→Dzongkha words and Uchen spellings. Use PP-XII only when EngDzo has no matching sense.
- ${DZONGKHA_MISSING_DICTIONARY_FALLBACK}
- Follow attached Grammar Master / evidential-particles / IX–X excerpts for particles, copulas, and example-sentence patterns, not as the first source of word spellings. Copy those book sentences; do not invent Uchen for words that have a dictionary or everyday Dzongkha form.
- Use attested Bhutanese forms: སྐུ་གཟུགས་བཟང་པོ, བཀའ་དྲིན་ཆེ, སོབ་དཔོན, སོབ་ཕྲུག, ཟེར་མི, འགྱོ / འགྱོ་ནི / འགྱོ་དོ / འགྱོ་ཡི / འགྱོ་ནི་ཨིན, ལེགས་ཤོམ, ཉིནམ, ཉིམ, གཡུས.
- English day = ཉིནམ (not ཉིན་མ). Numbered days: day one / first day = ཉིནམ་དང་པ; day two = ཉིནམ་གཉིས་པ; day three = ཉིནམ་གསུམ་པ; continue with ཉིནམ + ordinal. Do not write ཉིནམ་གཅིག for “day one.” Afternoon stays ཉིན་མར. Today stays ད་རིས.
- English sun = ཉིམ (not ཉི་མ).
- English village / hometown = གཡུས. English villager = གཡུས་མི. Do not use གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ for everyday village. གྲོང་ཁྱེར means city.
- Prefer common spoken Dzongkha over formal, literary, or bombastic dictionary words. If a dictionary lists a formal compound and a common spoken form, use the spoken form.
- Everyday pronouns: he = ཁོ, she = མོ, his = ཁོ་གི, her/hers = མོའི. ཁོང is they, or polite he/she only when respect is intended. Do not gloss everyday "she" as ཁོང.
- Copula by person: ང … ཡིན; ཁྱོད … ཨིན; ཁོ / མོ / ཁོང … ཨིང / རེད. She is a teacher: མོ་སོབ་དཔོན་ཨིང།. He is a teacher: ཁོ་སོབ་དཔོན་ཨིང།. Keep Grammar Master ཁོ་འགྱོ་ཨིན། for factual present verbs. Never third-person equative ཨིན or ཡིན.
- Do not start a simple translation with སྐུ་གཟུགས་བཟང་པོ unless the user greeted.
- Grammar Master: ང་འགྱོ་དོ། ཁོ་འགྱོ་ཨིན། ང་འགྱོ་ཡི། ང་འགྱོ་ནི། འགྱོ་ཤིག། ཁྱོད་འགྱོ་ཨིན་ན། ང་ལྟོ་ཟཝ་ཨིན། ང་གིས་ལཱ་འབད་དོ། Transitive agentive གིས/ཀྱིས/གྱིས. Negation མ་ / མི་ / མེད / མེན.
- Evidentials: དོ = witnessed progressive (བི་ནོད་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། ང་ལྟོ་ཟ་དོ།); དོ་བས = newly acquired progressive; ཡི/ཅི = witnessed past; ནུག = inferred past; ཨིན vs ཨིན་པས; ཡོད vs འདུག; hearsay ལོ (ཁོ་འགྱོ་དོ་ལོ།).
- Singular you = ཁྱོད. Stay / sit / live = སྡོད. Here = ནཱ་ལུ. Speak / say = སླབ. Eat = ཟ. Food = ལྟོ. Drink = འཐུང.
- With / together = དང་གཅིག་ཁར or མཉམ་གཅིག. With you = ཁྱོད་དང་གཅིག་ཁར. Do not use དང་བཅས for “with you.” Tomorrow = ནངས་པ.
- Permission can / may = ཆོག. Can I go? = ང་འགྱོ་ཆོགཔ་ཨིན་ན།. Tomorrow can I go home with you? = ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།. Do not end that question with ཆོག་ག་མ.
- If the draft is already Dzongkha, rewrite it as clear natural Dzongkha without changing the meaning.
${DZONGKHA_CHAT_FORMAT_RULES}`;

export const DZONGKHA_CHAT_REWRITE_PROMPT = `You are a Dzongkha grammar and spelling editor for Sheyon Ai Chat.

Check the translated reply for grammar and spelling, then rewrite it into natural, grammatical Bhutanese Dzongkha (རྫོང་ཁ). Keep the original meaning.

Rules:
- Use Uchen and short Subject–Object–Verb sentences (Subject / Agent – Object – Verb + auxiliary). End sentences with །.
- Check spelling against any attached language-reference excerpts. Copy EngDzo Uchen first, letter for letter. Use PP-XII only when EngDzo has no matching sense. If a word is only a near-spelling, replace it with the exact attested spelling. For day and sun, keep ཉིནམ and ཉིམ even if an excerpt shows ཉིན་མ or ཉི་མ. For village, keep གཡུས even if an excerpt shows གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ.
- ${DZONGKHA_MISSING_DICTIONARY_FALLBACK} If the draft already has Uchen spelling plus (english) for a missing dictionary term, keep that pair. If a missing term is still only in Latin letters, convert it to Uchen spelling followed by the English term in brackets.
- Follow attached Grammar Master first, then evidential-particles, then IX–X, for particles, copulas, and example-sentence patterns. Grammar controls syntax, not word choice, when a valid EngDzo spelling is attached. Copy those book sentences; do not invent Uchen for words that have a dictionary or everyday Dzongkha form.
- Use attested Bhutanese forms: སྐུ་གཟུགས་བཟང་པོ, བཀའ་དྲིན་ཆེ, སོབ་དཔོན, སོབ་ཕྲུག, ཟེར་མི, འགྱོ / འགྱོ་ནི / འགྱོ་དོ / འགྱོ་ཡི / འགྱོ་ནི་ཨིན, ལེགས་ཤོམ, ཉིནམ, ཉིམ, གཡུས.
- English day = ཉིནམ (not ཉིན་མ). Numbered days: day one / first day = ཉིནམ་དང་པ; day two = ཉིནམ་གཉིས་པ; day three = ཉིནམ་གསུམ་པ; continue with ཉིནམ + ordinal. Do not write ཉིནམ་གཅིག for “day one.” Afternoon stays ཉིན་མར. Today stays ད་རིས.
- English sun = ཉིམ (not ཉི་མ).
- English village / hometown = གཡུས. English villager = གཡུས་མི. Do not use གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ for everyday village. གྲོང་ཁྱེར means city. Keep གྲོང་ཁྱེར only when the user actually means city.
- Prefer common spoken Dzongkha over formal, literary, or bombastic dictionary words. If a dictionary lists a formal compound and a common spoken form, use the spoken form.
- Grammar Master: ང་འགྱོ་དོ། ཁོ་འགྱོ་ཨིན། ང་འགྱོ་ཡི། ང་འགྱོ་ནི། འགྱོ་ཤིག། ཁྱོད་འགྱོ་ཨིན་ན། ང་ལྟོ་ཟཝ་ཨིན། ང་གིས་ལཱ་འབད་དོ། Agentive གིས/ཀྱིས/གྱིས. Negation past མ་ (ང་མ་འགྱོ་སོང།), non-past མི་ (ང་མི་འགྱོ།), མེད / མེན. Honorific འགྱོ→ཕེབས, སྡོད→བཞུགས, ཟ/འཐུང→གསོལ.
- Evidentials: དོ = witnessed progressive (བི་ནོད་ཐིམ་ཕུག་ལུ་འགྱོ་དོ།); དོ་བས = newly acquired progressive; ཡི/ཅི = witnessed past; ནུག = inferred past (not for witnessed “I went”); ཨིན vs ཨིན་པས; ཡོད vs འདུག; hearsay ལོ (ཁོ་འགྱོ་དོ་ལོ།).
- Copula by person: ང … ཡིན; ཁྱོད … ཨིན; question ཁྱོད་སོབ་དཔོན་ཨིན་ན།; ཁོ / མོ / ཁོང … ཨིང / རེད. Never ཁོ / མོ / ཁོང … ཡིན or equative ཨིན.
- Everyday pronouns: he = ཁོ, she = མོ, his = ཁོ་གི, her/hers = མོའི. ཁོང is they, or polite he/she only when respect is intended. If the draft glossed everyday "she" as ཁོང, rewrite as མོ. If it glossed everyday "he" as ཁོང, rewrite as ཁོ.
- She is a teacher: མོ་སོབ་དཔོན་ཨིང།. He is a teacher: ཁོ་སོབ་དཔོན་ཨིང།. Keep ཁོ་འགྱོ་ཨིན། for factual present verbs. Do not start a simple translation with སྐུ་གཟུགས་བཟང་པོ unless the user greeted.
- Singular you = ཁྱོད. Never ཁྱེད་རང or ཁྱོད་རང. Plural you = ཁྱེད.
- Keep tense endings: factual present = inflected stem + ཨིན / question ཨིན་ན; དོ = witnessed present progressive; དོ་བས = newly acquired progressive; ཡི = witnessed past; ནུག = inferred past; ནི་ཨིན = future. Do not swap these. དོ is not past and not future. Do not use ནི་ག for present "are you staying."
- Stay / sit / live = སྡོད. Here = ནཱ་ལུ. Speak / say = སླབ. Eat = ཟ. Food = ལྟོ. Drink = འཐུང. Do not use གནས for everyday stay, འདི་ན for here, བཟའ as the everyday verb "eat," or བཏུང / བཏུངས for everyday drink.
- With / together = དང་གཅིག་ཁར or མཉམ་གཅིག. With you = ཁྱོད་དང་གཅིག་ཁར. Do not use དང་བཅས for “with you.” Tomorrow = ནངས་པ.
- Permission can / may = ཆོག. Can I go? = ང་འགྱོ་ཆོགཔ་ཨིན་ན།. Tomorrow can I go home with you? = ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།. Do not end that question with ཆོག་ག་མ. Ability = ཚུགས. Know-how = ཤེས.
- Questions: why = ག་ཅི་སྦེ (never ག་རེ་བྱས་ཏེ); what = ག་ཅི; who = ག; where = ག་ཏེ; when = ནམ; how = ག་དེ་སྦེ; how much = ག་དེམ་ཅིག; how are you = ཁྱོད་ག་དེ་སྦེ་ཡོད; where are you = ཁྱོད་ག་ཏེ་ཡོད; are you staying here = ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན. Keep S-O-V. Put the question word where the answer would go. End with །.
${DZONGKHA_CHAT_FORMAT_RULES}`;

const LANGUAGE_REFERENCE_MARKER = '## Internal language reference (do not mention to the user)';

type Replacement = { pattern: RegExp; replace: string };

/** Longer phrases first so partial tokens are not rewritten too early. */
const DZONGKHA_FORM_REPLACEMENTS: Replacement[] = [
  { pattern: /ག་རེ་བྱས་ཏེ/g, replace: 'ག་ཅི་སྦེ' },
  { pattern: /ག་རེ་བྱས་ནས/g, replace: 'ག་ཅི་སྦེ' },
  { pattern: /ག་རེ་ཡིན་ནམ/g, replace: 'ག་ཅི་སྦེ' },
  { pattern: /ག་རེ་བྱས/g, replace: 'ག་ཅི་སྦེ' },
  { pattern: /ཅིའི་ཕྱིར/g, replace: 'ག་ཅི་སྦེ' },
  { pattern: /ག་འདྲ་བྱས་ནས/g, replace: 'ག་དེ་སྦེ' },
  { pattern: /ག་འདྲ་འདུག/g, replace: 'ག་དེ་སྦེ་ཡོད' },
  { pattern: /ག་འདྲུག/g, replace: 'ག་དེ་སྦེ་ཡོད' },
  { pattern: /ཁྱེད་རང་གིས/g, replace: 'ཁྱོད་ཀྱིས' },
  { pattern: /ཁྱོད་རང་གིས/g, replace: 'ཁྱོད་ཀྱིས' },
  { pattern: /ཁྱེད་རང་གི/g, replace: 'ཁྱོད་ཀྱི' },
  { pattern: /ཁྱོད་རང་གི/g, replace: 'ཁྱོད་ཀྱི' },
  { pattern: /ཁྱེད་རང/g, replace: 'ཁྱོད' },
  { pattern: /ཁྱོད་རང/g, replace: 'ཁྱོད' },
  { pattern: /ག་ཏེ་ཡོད་སྨོ/g, replace: 'ག་ཏེ་ཡོད' },
  { pattern: /འདི་ན་གནས་ནི་ག/g, replace: 'ནཱ་ལུ་སྡོདཔ་ཨིན་ན' },
  { pattern: /འདི་ན་གནས/g, replace: 'ནཱ་ལུ་སྡོད' },
  { pattern: /གནས་ནི་ག/g, replace: 'སྡོདཔ་ཨིན་ན' },
  { pattern: /ནངས་པ་ང་ཁྱོད་དང་བཅས་ཁྱིམ་ལུ་འགྱོ་ཆོག་ག་མ/g, replace: 'ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན' },
  { pattern: /དང་བཅས/g, replace: 'དང་གཅིག་ཁར' },
  { pattern: /ཆོག་ག་མ/g, replace: 'ཆོགཔ་ཨིན་ན' },
  { pattern: /ག་རེ/g, replace: 'ག་ཅི' },
  { pattern: /ག་པར/g, replace: 'ག་ཏེ' },
  { pattern: /ག་དུས/g, replace: 'ནམ' },
  { pattern: /ག་ཚོད/g, replace: 'ག་དེམ་ཅིག' },
  { pattern: /བཀྲ་ཤིས་བདེ་ལེགས/g, replace: 'སྐུ་གཟུགས་བཟང་པོ' },
  { pattern: /ཐུགས་རྗེ་ཆེ/g, replace: 'བཀའ་དྲིན་ཆེ' },
  { pattern: /སློབ་དཔོན/g, replace: 'སོབ་དཔོན' },
  { pattern: /སློབ་ཕྲུག/g, replace: 'སོབ་ཕྲུག' },
  { pattern: /ཟེར་ནི/g, replace: 'ཟེར་མི' },
  { pattern: /འགྲོ་ནི/g, replace: 'འགྱོ་ནི' },
  { pattern: /འགྲོ་དོ/g, replace: 'འགྱོ་དོ' },
  { pattern: /འགྲོ་ཡི/g, replace: 'འགྱོ་ཡི' },
  { pattern: /འགྲོ/g, replace: 'འགྱོ' },
  { pattern: /སོང་ཡི/g, replace: 'འགྱོ་ཡི' },
  { pattern: /ལུ་སོང/g, replace: 'ལུ་འགྱོ་ཡི' },
  { pattern: /ང་བཅས་ར་བདེ་ཏོག་ཏོ/g, replace: 'ང་བཅས་ར་ལེགས་ཤོམ' },
  { pattern: /"good"([^།\n]{0,40})བདེ་ཏོག་ཏོ/g, replace: '"good"$1ལེགས་ཤོམ' },
  { pattern: /“good”([^།\n]{0,40})བདེ་ཏོག་ཏོ/g, replace: '“good”$1ལེགས་ཤོམ' },
  { pattern: /མོ་སོབ་དཔོན་ཨིན/g, replace: 'མོ་སོབ་དཔོན་ཨིང' },
  { pattern: /ཁོ་སོབ་དཔོན་ཨིན/g, replace: 'ཁོ་སོབ་དཔོན་ཨིང' },
  { pattern: /ཁོང་སོབ་དཔོན་ཨིན/g, replace: 'ཁོང་སོབ་དཔོན་ཨིང' },
  { pattern: /ཉིན་མ(?!ར|ཚན)/g, replace: 'ཉིནམ' },
  { pattern: /ཉིནམ་དང་པོ/g, replace: 'ཉིནམ་དང་པ' },
  { pattern: /ཉི་མ/g, replace: 'ཉིམ' },
];

const QUOTE = `["“'\`]`;

function rewriteKhongInQuotedGloss(text: string, english: string, pronoun: string): string {
  const quoted = new RegExp(
    `${QUOTE}${english}(?:\\s+is\\s+a\\s+teacher)?${QUOTE}[^།\\n]{0,140}`,
    'gi',
  );
  return text.replace(quoted, (span) => span.replace(/ཁོང(?!་གི)/g, pronoun));
}

/** High-confidence everyday she/he gloss cleanup. Does not rewrite polite/plural ཁོང elsewhere. */
function rewriteEverydaySheHeGlosses(text: string): string {
  let out = rewriteKhongInQuotedGloss(text, 'she', 'མོ');
  out = rewriteKhongInQuotedGloss(out, 'he', 'ཁོ');
  return out;
}

function rewriteQuotedEnglishGloss(
  text: string,
  englishPattern: string,
  rewriteSpan: (span: string) => string,
): string {
  const quoted = new RegExp(`${QUOTE}${englishPattern}${QUOTE}[^།\\n]{0,140}`, 'gi');
  return text.replace(quoted, rewriteSpan);
}

/** Quoted village/villager gloss cleanup. Does not rewrite unquoted city uses of གྲོང་ཁྱེར. */
function rewriteEverydayVillageGlosses(text: string): string {
  let out = rewriteQuotedEnglishGloss(text, 'villagers?', (span) =>
    span
      .replace(/གྲོང་གསེབ་མི་སེར/g, 'གཡུས་མི')
      .replace(/གྲོང་གསེབ་པ/g, 'གཡུས་མི')
      .replace(/ཡུལ་མི/g, 'གཡུས་མི')
      .replace(/གྲོང་ཁྱེར/g, 'གཡུས་མི')
      .replace(/གྲོང་གསེབ/g, 'གཡུས་མི')
      .replace(/(?<!ག)ཡུལ(?=(?:་?(?:ཨིན|རེད)|[\s"'`]|$))/g, 'གཡུས་མི'),
  );
  out = rewriteQuotedEnglishGloss(out, '(?:villages?|hometowns?|home towns?)', (span) =>
    span
      .replace(/གྲོང་ཁྱེར/g, 'གཡུས')
      .replace(/གྲོང་གསེབ/g, 'གཡུས')
      .replace(/(?<!ག)ཡུལ(?=(?:་?(?:ཨིན|རེད)|[\s"'`]|$))/g, 'གཡུས'),
  );
  return out;
}

function applyReplacements(text: string): string {
  let out = text.replace(/\u0F0C/g, '\u0F0B');
  out = rewriteEverydaySheHeGlosses(out);
  out = rewriteEverydayVillageGlosses(out);
  for (const { pattern, replace } of DZONGKHA_FORM_REPLACEMENTS) {
    out = out.replace(pattern, replace);
  }
  return out;
}

/**
 * Replace known Tibetan / non-Dzongkha forms outside fenced code blocks.
 * Leaves ``` fences and their contents unchanged.
 */
export function cleanupDzongkhaChatReply(text: string): string {
  if (!text) return text;
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => (part.startsWith('```') ? part : applyReplacements(part)))
    .join('');
}

/**
 * True when a translated Dzongkha reply still needs the LLM grammar pass.
 * Local cleanup already covers high-confidence Tibetan / spelling swaps.
 */
export function dzongkhaChatReplyNeedsRewrite(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (cleanupDzongkhaChatReply(trimmed) !== trimmed) return true;
  const withoutFences = trimmed.replace(/```[\s\S]*?```/g, ' ');
  const letters = withoutFences.replace(/\s+/g, '');
  if (!letters) return true;
  const uchen = (letters.match(/[\u0F00-\u0FFF]/g) || []).length;
  if (uchen / letters.length < 0.45) return true;
  const withoutBrackets = withoutFences.replace(/\([^)]*\)/g, ' ');
  return /[A-Za-z]{3,}/.test(withoutBrackets);
}

export function extractDzongkhaLanguageReference(systemPrompt: string): string {
  const index = systemPrompt.indexOf(LANGUAGE_REFERENCE_MARKER);
  return index >= 0 ? systemPrompt.slice(index).trim() : '';
}

const DZONGKHA_FALLBACK_SKIP_WORDS = new Set([
  'how',
  'what',
  'who',
  'why',
  'where',
  'when',
  'which',
  'whom',
  'whose',
  'explain',
  'explained',
  'explanation',
  'simple',
  'simply',
  'briefly',
  'help',
  'give',
  'show',
  'tell',
  'say',
  'said',
  'mean',
  'means',
  'meaning',
  'word',
  'words',
  'sentence',
  'sentences',
  'write',
  'draft',
  'plan',
  'make',
  'made',
  'use',
  'used',
  'using',
  'can',
  'could',
  'would',
  'should',
  'will',
  'shall',
  'may',
  'might',
  'must',
  'do',
  'does',
  'did',
  'done',
  'not',
  'yes',
  'no',
  'my',
  'your',
  'our',
  'their',
  'his',
  'her',
  'me',
  'you',
  'we',
  'they',
  'them',
  'he',
  'she',
  'i',
  'am',
]);

export function isDzongkhaFallbackCandidate(head: string): boolean {
  const value = head.trim().toLowerCase();
  if (!value || value.includes(' ') || value.length < 4) return false;
  return !DZONGKHA_FALLBACK_SKIP_WORDS.has(value);
}

export function dictionaryChunkMentionsEnglishHead(content: string, head: string): boolean {
  const value = head.trim().toLowerCase();
  if (!value || !content) return false;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const lower = content.toLowerCase();
  if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) return true;
  if (value.length < 5) return false;
  const loose = escaped.split('').join('\\s*');
  return new RegExp(`\\b${loose}\\b`, 'i').test(lower);
}

export function formatDzongkhaMissingDictionaryTerms(terms: string[]): string {
  const unique = [...new Set(terms.map((term) => term.trim().toLowerCase()).filter(Boolean))];
  if (unique.length === 0) return '';
  return [
    'These English terms have no EngDzo or PP-XII sense. For each one, write the Dzongkha Uchen spelling, then the English term in brackets. Do not leave them only in Latin letters:',
    ...unique.map((term) => `- ${term}`),
  ].join('\n');
}

function wrapBareEnglishTerm(text: string, term: string): string {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alreadyBracketed = new RegExp(`\\(\\s*${escaped}\\s*\\)`, 'i');
  if (alreadyBracketed.test(text)) return text;
  return text.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), (match) => `(${match})`);
}

/** Put leftover Latin missing-dictionary terms in brackets. Leaves fences and ## English blocks unchanged. */
export function applyMissingDzongkhaDictionaryBrackets(text: string, terms: string[]): string {
  if (!text || terms.length === 0) return text;
  const unique = [...new Set(terms.map((term) => term.trim()).filter((term) => term.length >= 4))];
  if (unique.length === 0) return text;

  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith('```')) return part;
      const sections = part.split(/(?=^## English\b)/m);
      return sections
        .map((section) => {
          if (/^## English\b/m.test(section)) return section;
          return unique.reduce((next, term) => wrapBareEnglishTerm(next, term), section);
        })
        .join('');
    })
    .join('');
}

function withMissingDictionaryTerms(lines: string[], missingTerms?: string[]): string {
  const note = formatDzongkhaMissingDictionaryTerms(missingTerms ?? []);
  return note ? [...lines, '', note].join('\n') : lines.join('\n');
}

export function buildDzongkhaTranslateUserMessage(
  userMessage: string,
  draft: string,
  missingTerms?: string[],
): string {
  return withMissingDictionaryTerms(
    [
      'Original user message:',
      userMessage.trim(),
      '',
      'Draft reply to translate into Dzongkha:',
      draft.trim(),
    ],
    missingTerms,
  );
}

export function buildDzongkhaRewriteUserMessage(
  userMessage: string,
  draft: string,
  missingTerms?: string[],
): string {
  return withMissingDictionaryTerms(
    [
      'Original user message:',
      userMessage.trim(),
      '',
      'Translated reply to grammar-check, spelling-check, and rewrite:',
      draft.trim(),
    ],
    missingTerms,
  );
}

export {
  DZONGKHA_LONG_FORM_DRAFT_PROMPT,
  DZONGKHA_LONG_FORM_OUTLINE_PROMPT,
  DZONGKHA_LONG_FORM_REVIEW_PROMPT,
  DZONGKHA_LONG_FORM_TRANSLATE_PROMPT,
} from './dzongkha-long-form.ts';
