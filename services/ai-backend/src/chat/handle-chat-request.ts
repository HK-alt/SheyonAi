// deepseek-chat Edge Function
//
// Securely proxies DeepSeek chat completions:
//   1. Validates the caller's Supabase JWT.
//   2. Loads the conversation history (ownership enforced).
//   3. When user messages include images, switches to DeepSeek Vision and
//      sends signed attachment URLs as multimodal content. PDFs / DOCX / text
//      attachments are downloaded and their extracted text is inlined into the prompt.
//      Scanned PDFs: Tesseract.js OCR on page images; Vision fallback if OCR is empty.
//   4. Streams DeepSeek's reply back to the client as SSE.
//      Dzongkha Chat streams each cleaned pass as a snapshot, silently translates
//      it to Dzongkha, then grammar/spelling-checks it when the local cleanup
//      still finds leftover Tibetan, English, or mixed script.
//   5. Persists the assistant message + token usage with the service role.
//
// The DEEPSEEK_API_KEY never leaves the server.
//
// Deploy:  supabase functions deploy deepseek-chat
// Secrets: supabase secrets set DEEPSEEK_API_KEY=sk-...
//          supabase secrets set OPENAI_API_KEY=sk-...   (Diagram mode images)
// Optional:  DEEPSEEK_MODEL, DEEPSEEK_VISION_MODEL,
//            OPENAI_IMAGE_MODEL (default gpt-image-2.5-flare),
//            OPENAI_IMAGE_QUALITY (default low), OPENAI_IMAGE_SIZE, OPENAI_IMAGE_FORMAT

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  buildMessageContent,
  collectVisionImagePaths,
  DOCUMENT_SYSTEM_ADDENDUM,
  historyHasExtractableDocuments,
  historyHasVisionImages,
  VISION_MODEL,
  VISION_SYSTEM_ADDENDUM,
  type AttachmentMeta,
  type ChatMessage,
} from '../shared/deepseek-vision.ts';
import {
  formatDiagramImageMessage,
  generateDiagramPng,
  parseDiagramImageBrief,
  resolveOpenAiApiKey,
  uploadDiagramPng,
} from '../shared/openai-image.ts';
import {
  chatFeatureForRequest,
  EntitlementError,
  loadEntitlements,
  requireFeature,
} from '../shared/entitlements.ts';
import {
  applyMissingDzongkhaDictionaryBrackets,
  buildDzongkhaRewriteUserMessage,
  buildDzongkhaTranslateUserMessage,
  cleanupDzongkhaChatReply,
  dictionaryChunkMentionsEnglishHead,
  DZONGKHA_CHAT_REWRITE_PROMPT,
  DZONGKHA_CHAT_TRANSLATE_PROMPT,
  extractDzongkhaLanguageReference,
  formatDzongkhaMissingDictionaryTerms,
  dzongkhaChatReplyNeedsRewrite,
  isDzongkhaFallbackCandidate,
} from '../shared/dzongkha-chat-grammar.ts';
import {
  assembleDzongkhaLongFormSections,
  buildDzongkhaLongFormSectionUserMessage,
  classifyDzongkhaLongForm,
  DZONGKHA_LONG_FORM_DRAFT_PROMPT,
  DZONGKHA_LONG_FORM_OUTLINE_PROMPT,
  DZONGKHA_LONG_FORM_REVIEW_PROMPT,
  DZONGKHA_LONG_FORM_TRANSLATE_PROMPT,
  extractDzongkhaPasteSource,
  formatDzongkhaGlossary,
  mergeDzongkhaGlossary,
  missingDzongkhaSectionCoverage,
  parseDzongkhaOutlineSections,
  splitDzongkhaLongFormDocument,
  validateDzongkhaLongFormSection,
  type DzongkhaGlossary,
  type DzongkhaLongFormGenre,
  type DzongkhaLongFormSection,
} from '../shared/dzongkha-long-form.ts';

const OPENAI_EMBED_URL = 'https://api.openai.com/v1/embeddings';
const DICT_EMBED_MODEL = 'text-embedding-3-large';
const DICT_EMBED_DIMENSIONS = 1024;

/** Embed a query for dictionary hybrid search (OpenAI 1024-d; DeepSeek embeddings unavailable). */
async function embedDictionaryQuery(text: string, openaiKey: string): Promise<number[] | null> {
  try {
    const response = await fetch(OPENAI_EMBED_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DICT_EMBED_MODEL,
        input: text.slice(0, 8000),
        dimensions: DICT_EMBED_DIMENSIONS,
      }),
    });
    if (!response.ok) {
      console.error('Dictionary embed failed:', response.status, await response.text());
      return null;
    }
    const json = await response.json();
    const embedding = json?.data?.[0]?.embedding;
    return Array.isArray(embedding) ? embedding : null;
  } catch (err) {
    console.error('Dictionary embed error:', err);
    return null;
  }
}

const DZONGKHA_GRAMMAR_LESSON_FILES = [
  '00-language-scope.md',
  '03-grammar-sov.md',
  '04-grammar-copula.md',
  '05-natural-translation.md',
  '06-grammar-tenses.md',
  '07-grammar-questions.md',
];

type DzongkhaFormRule = {
  test: RegExp;
  forms: string[];
  attested: string;
};

/** High-risk English/Uchen cues → attested Dzongkha forms + example sentences. */
const DZONGKHA_FORM_RULES: DzongkhaFormRule[] = [
  {
    test: /\b(went|going|go(?:es|ne)?)\b|འགྱོ|འགྲོ|སོང/i,
    forms: ['འགྱོ་ཡི', 'འགྱོ་དོ', 'འགྱོ་ནི', 'འགྱོ'],
    attested:
      'Go/going/went/will go: འགྱོ / འགྱོ་ནི / འགྱོ་དོ / འགྱོ་ཡི / འགྱོ་ནི་ཨིན. Going now: ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། Went: ང་ཐིམ་ཕུག་ལུ་འགྱོ་ཡི། Will go: ང་ཐིམ་ཕུག་ལུ་འགྱོ་ནི་ཨིན། དོ = present progressive only.',
  },
  {
    test: /\b(tense|past|present|future|progressive)\b|་དོ|དོ།|^དོ$|ནི་ཨིན/i,
    forms: ['འགྱོ་དོ', 'འགྱོ་ཡི', 'འགྱོ་ནི་ཨིན', 'འབད་དོ', 'སྡོདཔ་ཨིན'],
    attested:
      'Tenses: factual present = inflected stem + ཨིན; question …ཨིན་ན. དོ = present progressive (now): ང་ལཱ་འབད་དོ། / ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ།. Past: ཡི — ང་ཐིམ་ཕུག་ལུ་འགྱོ་ཡི།. Future: ནི་ཨིན — ང་ཐིམ་ཕུག་ལུ་འགྱོ་ནི་ཨིན།. Do not use དོ for past or future. Do not use ནི་ག for present "are you staying."',
  },
  {
    test: /\b(stay(?:ing|s|ed)?|sit(?:ting|s)?|live|living|here)\b|སྡོད|གནས་ནི|ནཱ་ལུ|འདི་ན/i,
    forms: ['སྡོད', 'སྡོདཔ་ཨིན', 'ནཱ་ལུ', 'ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན'],
    attested:
      'Stay/sit/live: སྡོད — not གནས. Here: ནཱ་ལུ — not འདི་ན. I am staying here: ང་ནཱ་ལུ་སྡོདཔ་ཨིན།. Are you staying here: ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན།. Example: ང་བཅས་ནཱ་སྡོད་པ་ཨིན།',
  },
  {
    test: /\b(speak|say|talk|tell)\b|སླབ/i,
    forms: ['སླབ'],
    attested: 'Speak/say/tell: སླབ. Example: ཁྱོད་ག་ཅི་སླབ་དོ།',
  },
  {
    test: /\b(eat|eating|ate|food|meal)\b|ལྟོ|ཟཝ/i,
    forms: ['ཟ', 'ལྟོ', 'ཟཝ་ཨིན'],
    attested: 'Eat: ཟ. Food: ལྟོ. I eat food: ང་ལྟོ་ཟཝ་ཨིན།. Do not use བཟའ as the everyday verb “eat.”',
  },
  {
    test: /\b(drink|drinking|drank|water)\b|འཐུང|བཏུང/i,
    forms: ['འཐུང', 'ཆུ', 'འཐུངམ་ཨིན'],
    attested: 'Drink: འཐུང. Water: ཆུ. I drink water: ང་ཆུ་འཐུངམ་ཨིན།. Do not use བཏུང / བཏུངས for everyday drink.',
  },
  {
    test: /\bgood\b|ལེགས་ཤོམ|བདེ་ཏོག/i,
    forms: ['ལེགས་ཤོམ'],
    attested:
      'English “good”: ལེགས་ཤོམ. We are good: ང་བཅས་ར་ལེགས་ཤོམ་ཡོད། Gloss: རྫོང་ཁ་ནང་ལུ་ "good" ཟེར་མི་ལེགས་ཤོམ་ཨིན།',
  },
  {
    test: /\b(called|means)\b|ཟེར་མི|ཟེར་ནི/i,
    forms: ['ཟེར་མི'],
    attested: 'Called/means: ཟེར་མི. Example: རྫོང་ཁ་ནང་ལུ་ "house" ཟེར་མི་ཁྱིམ་ཨིན།',
  },
  {
    test: /\b(hello|hi)\b|སྐུ་གཟུགས/i,
    forms: ['སྐུ་གཟུགས་བཟང་པོ'],
    attested: 'Hello: སྐུ་གཟུགས་བཟང་པོ།',
  },
  {
    test: /\bthank/i,
    forms: ['བཀའ་དྲིན་ཆེ'],
    attested: 'Thank you: བཀའ་དྲིན་ཆེ།',
  },
  {
    test: /\bteacher\b|སོབ་དཔོན/i,
    forms: ['སོབ་དཔོན'],
    attested: 'Teacher: སོབ་དཔོན. I am a teacher: ང་སོབ་དཔོན་ཡིན།',
  },
  {
    test: /\b(analys[ei]s|analyse|analyze|evaluation|evaluate|appraisal|examine)\b|དབྱེ་དཔྱད|དབྱེ་དཔྱི/i,
    forms: ['དབྱེ་དཔྱད'],
    attested:
      'English analysis / evaluation / examine: དབྱེ་དཔྱད. Gloss: རྫོང་ཁ་ནང་ལུ་ "analysis" ཟེར་མི་དབྱེ་དཔྱད་ཨིན། Keep this exact spelling.',
  },
  {
    test: /\b(days?|daytime)\b|ཉིནམ|ཉིན་མ(?!ར|ཚན)/i,
    forms: ['ཉིནམ', 'ཉིནམ་དང་པ', 'ཉིནམ་གཉིས་པ', 'ཉིནམ་གསུམ་པ'],
    attested:
      'English “day”: ཉིནམ — not ཉིན་མ. Numbered days: day one / first day = ཉིནམ་དང་པ; day two / second day = ཉིནམ་གཉིས་པ; day three / third day = ཉིནམ་གསུམ་པ; day four = ཉིནམ་བཞི་པ; continue with ཉིནམ + ordinal. Do not write ཉིནམ་གཅིག for “day one.” “One day / a day” may stay ཉིནམ་གཅིག. Afternoon stays ཉིན་མར. Today stays ད་རིས.',
  },
  {
    test: /\bsun\b|ཉིམ|ཉི་མ/i,
    forms: ['ཉིམ'],
    attested:
      'English “sun”: ཉིམ — not ཉི་མ. Gloss: རྫོང་ཁ་ནང་ལུ་ "sun" ཟེར་མི་ཉིམ་ཨིན།',
  },
  {
    test: /\b(villages?|hometowns?|home\s+towns?|villagers?)\b|གཡུས/i,
    forms: ['གཡུས', 'གཡུས་མི'],
    attested:
      'English “village” / “hometown”: གཡུས. Villager: གཡུས་མི. Do not use གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ for everyday village. གྲོང་ཁྱེར means city, not village. Gloss: རྫོང་ཁ་ནང་ལུ་ "village" ཟེར་མི་གཡུས་ཨིན། Prefer common spoken Dzongkha over formal or literary dictionary compounds.',
  },
  {
    test: /\b(why|what|who|where|when|how|question|you)\b|ག་ཅི་སྦེ|ག་རེ་བྱས|ག་ཅི|ག་ཏེ|ག་དེ་སྦེ|ག་འདྲུག|ཁྱེད་རང|ཁྱོད/i,
    forms: ['ག་ཅི་སྦེ', 'ག་ཅི', 'ག་ཏེ', 'ནམ', 'ག་དེ་སྦེ', 'ག་དེམ་ཅིག', 'ཁྱོད', 'ཁྱོད་ག་དེ་སྦེ་ཡོད', 'ཁྱོད་ག་ཏེ་ཡོད'],
    attested:
      'Questions: why = ག་ཅི་སྦེ (never ག་རེ་བྱས་ཏེ). what = ག་ཅི. who = ག. where = ག་ཏེ. when = ནམ. how = ག་དེ་སྦེ. how much = ག་དེམ་ཅིག. Singular you = ཁྱོད (never ཁྱེད་རང). How are you = ཁྱོད་ག་དེ་སྦེ་ཡོད།. Where are you = ཁྱོད་ག་ཏེ་ཡོད།. Example: ཁྱོད་ག་ཅི་སྦེ་འགྱོ་ནི།',
  },
  {
    test: /\b(with|together|tomorrow|home|can i|may i|allowed|permission)\b|དང་བཅས|གཅིག་ཁར|མཉམ་གཅིག|ཆོག|ནངས་པ/i,
    forms: ['དང་གཅིག་ཁར', 'མཉམ་གཅིག', 'ཆོག', 'ཆོགཔ་ཨིན་ན', 'ནངས་པ', 'ཁྱིམ་ལུ་འགྱོ'],
    attested:
      'With / together: དང་གཅིག་ཁར or མཉམ་གཅིག. With you: ཁྱོད་དང་གཅིག་ཁར. Do not use དང་བཅས for everyday with you. Tomorrow: ནངས་པ. Permission can/may: ཆོག. Can I go?: ང་འགྱོ་ཆོགཔ་ཨིན་ན།. Tomorrow can I go home with you?: ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།. Do not write ཆོག་ག་མ. Ability: ཚུགས. Know-how: ཤེས.',
  },
  {
    test: /\b(he|she|him|her|hers|his)\b/i,
    forms: ['ཁོ', 'མོ', 'ཁོ་གི', 'མོའི', 'མོ་སོབ་དཔོན་ཨིང'],
    attested:
      'Everyday he = ཁོ. she = མོ. his = ཁོ་གི. her/hers = མོའི. ཁོང = they, or polite he/she only when respect is intended. She is a teacher: མོ་སོབ་དཔོན་ཨིང།. He is a teacher: ཁོ་སོབ་དཔོན་ཨིང།. Keep Grammar Master ཁོ་འགྱོ་ཨིན། for factual present verbs. Do not gloss everyday she as ཁོང. Do not start a simple translation with སྐུ་གཟུགས་བཟང་པོ unless the user greeted.',
  },
  {
    test: /\btranslat|what does this mean|meaning of\b/i,
    forms: [],
    attested:
      'Translate like a person: keep the meaning, use EngDzo spellings first, then PP-XII if EngDzo has no sense, then everyday understandable Dzongkha, short S-O-V sentences. If neither dictionary has a matching sense, write the Dzongkha Uchen spelling and the English term in brackets. If the user pastes Dzongkha and asks to translate, give a clear English meaning.',
  },
];

function matchingDzongkhaFormRules(message: string): DzongkhaFormRule[] {
  return DZONGKHA_FORM_RULES.filter((rule) => rule.test.test(message));
}

const ENGDZO_LOOKUP_STOPWORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'am',
  'was',
  'were',
  'be',
  'been',
  'being',
  'to',
  'of',
  'in',
  'on',
  'at',
  'for',
  'from',
  'and',
  'or',
  'but',
  'if',
  'then',
  'than',
  'that',
  'this',
  'these',
  'those',
  'it',
  'its',
  'as',
  'by',
  'into',
  'about',
  'please',
  'translate',
  'translation',
  'dzongkha',
  'english',
]);

function engDzoField(content: string, label: string): string {
  const match = content.match(new RegExp(`^${label}:\\s*(.+)$`, 'm'));
  return match?.[1]?.trim() || '';
}

function uchenSyllableCount(text: string): number {
  const uchen = (text.match(/[\u0F00-\u0FFF]+/g) || []).join('');
  if (!uchen) return 0;
  return uchen.split(/་+/).filter(Boolean).length || uchen.length;
}

/** Drop broken EngDzo rows so they cannot outrank a valid EngDzo or PP-XII sense. */
function isBrokenEngDzoSense(content: string): boolean {
  if (/[\u0000\uFFFD]/.test(content)) return true;
  const eng = engDzoField(content, 'English').toLowerCase();
  const dzo = engDzoField(content, 'Dzongkha');
  const senses = engDzoField(content, 'Senses').toLowerCase();
  const head = eng.replace(/[!?.]+$/g, '').trim();
  if (dzo && (/^(thank|thanks|hello|hi)$/.test(head) || /^thank\b/.test(head))) {
    if (!dzo.includes('བཀའ་དྲིན་ཆེ') && !dzo.includes('སྐུ་གཟུགས་བཟང་པོ') && uchenSyllableCount(dzo) <= 2) {
      return true;
    }
  }
  if (/\b(stay|sit|live)\b/.test(head) && dzo.includes('གནས')) return true;
  if (!dzo || !senses || /useful phrase/.test(senses) || !head) return false;
  const senseList = senses.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  return !senseList.some((sense) => sense === head || sense.split(/\s+/).includes(head));
}

function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

function engDzoHeadwordMatches(content: string, head: string): boolean {
  const eng = engDzoField(content, 'English').toLowerCase().replace(/[!?.]+$/g, '').trim();
  if (!eng || !head) return false;
  if (eng === head) return true;
  return eng.split(/[;,/]/).map((part) => part.trim()).includes(head);
}

/** English content words / short phrases from the latest user message. */
function extractEngDzoHeadwords(message: string, limit = 8): string[] {
  const cleaned = message
    .replace(/^\s*(translate|translation)\s*[:\-]?\s*/i, '')
    .replace(/\b(into|to)\s+dzongkha\b/gi, ' ')
    .toLowerCase();
  const tokens = cleaned.match(/[a-z][a-z'-]*/g) ?? [];
  const heads: string[] = [];
  const push = (value: string) => {
    const next = value.replace(/[!?.]+$/g, '').trim();
    if (!next || heads.includes(next)) return;
    heads.push(next);
  };
  const phrase = cleaned.replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (phrase && phrase.split(' ').length <= 4) push(phrase);
  for (let i = 0; i < tokens.length; i++) {
    if (ENGDZO_LOOKUP_STOPWORDS.has(tokens[i])) continue;
    push(tokens[i]);
    const token = tokens[i];
    if (token.endsWith('ing') && token.length > 5) {
      push(token.slice(0, -3));
      push(`${token.slice(0, -3)}e`);
    } else if (token.endsWith('ed') && token.length > 4) {
      push(token.slice(0, -2));
      push(token.slice(0, -1));
    } else if (token.endsWith('s') && token.length > 3) {
      push(token.slice(0, -1));
    }
    const next = tokens[i + 1];
    if (next && !ENGDZO_LOOKUP_STOPWORDS.has(next)) push(`${tokens[i]} ${next}`);
  }
  return heads.slice(0, limit);
}

type CurriculumChunkHit = { content: string; document_id: string };

async function lookupCurriculumChunksIlike(
  admin: SupabaseClient,
  documentIds: string[],
  patterns: string[],
  limit: number,
): Promise<CurriculumChunkHit[]> {
  if (documentIds.length === 0 || patterns.length === 0) return [];
  const uniquePatterns = [...new Set(patterns.filter(Boolean))];
  const { data, error } = await admin.rpc('lookup_curriculum_chunks_ilike', {
    p_document_ids: documentIds,
    p_patterns: uniquePatterns,
    p_limit: limit,
  });
  if (!error && Array.isArray(data)) {
    return (data as Array<{ content?: string; document_id?: string }>)
      .map((row) => ({
        content: (row.content || '').trim(),
        document_id: row.document_id || '',
      }))
      .filter((row) => row.content && row.document_id);
  }
  if (error) {
    console.error('Dzongkha batched ILIKE RPC failed; falling back:', error.message);
  }

  const orFilter = uniquePatterns
    .map((pattern) => `content.ilike."${pattern.replace(/"/g, '\\"')}"`)
    .join(',');
  const { data: fallbackRows, error: fallbackError } = await admin
    .from('chunks')
    .select('content, document_id')
    .in('document_id', documentIds)
    .eq('chunk_type', 'child')
    .or(orFilter)
    .limit(limit);
  if (fallbackError) {
    console.error('Dzongkha batched ILIKE fallback failed:', fallbackError.message);
    return [];
  }
  return (fallbackRows ?? [])
    .map((row) => ({
      content: (row.content || '').trim(),
      document_id: (row.document_id as string) || '',
    }))
    .filter((row) => row.content && row.document_id);
}

async function lookupEngDzoHeadwords(
  admin: SupabaseClient,
  engDzoIds: string[],
  message: string,
  opts?: { headLimit?: number; hitLimit?: number },
): Promise<Array<{ content: string; document_id: string; filename: string }>> {
  if (engDzoIds.length === 0) return [];
  const hitLimit = opts?.hitLimit ?? 8;
  const heads = extractEngDzoHeadwords(message, opts?.headLimit ?? 8);
  if (heads.length === 0) return [];
  const rows = await lookupCurriculumChunksIlike(
    admin,
    engDzoIds,
    heads.map((head) => `%English: ${escapeIlike(head)}%`),
    Math.max(hitLimit * 4, 16),
  );
  const hits: Array<{ content: string; document_id: string; filename: string }> = [];
  const seen = new Set<string>();
  for (const head of heads) {
    if (hits.length >= hitLimit) break;
    for (const row of rows) {
      const body = row.content;
      if (!body || seen.has(body) || isBrokenEngDzoSense(body)) continue;
      if (!engDzoHeadwordMatches(body, head)) continue;
      seen.add(body);
      hits.push({
        content: body,
        document_id: row.document_id,
        filename: 'dictionary-eng-dzo.md',
      });
      if (hits.length >= hitLimit) break;
    }
  }
  return hits;
}

async function lookupPpXiiEnglishHeads(
  admin: SupabaseClient,
  ppXiiIds: string[],
  heads: string[],
): Promise<Set<string>> {
  const covered = new Set<string>();
  if (ppXiiIds.length === 0 || heads.length === 0) return covered;
  const rows = await lookupCurriculumChunksIlike(
    admin,
    ppXiiIds,
    heads.map((head) => `%${escapeIlike(head)}%`),
    Math.max(heads.length * 4, 16),
  );
  for (const head of heads) {
    if (rows.some((row) => dictionaryChunkMentionsEnglishHead(row.content, head))) {
      covered.add(head);
    }
  }
  return covered;
}

async function lookupDzongkhaFormHits(
  admin: SupabaseClient,
  formRules: DzongkhaFormRule[],
  grammarDocIds: string[],
  dictIds: string[],
): Promise<Array<{ content?: string; document_id?: string; _src: 'form' }>> {
  const formHits: Array<{ content?: string; document_id?: string; _src: 'form' }> = [];
  if (formRules.length === 0) return formHits;
  const seen = new Set<string>();
  const uchenForms: string[] = [];
  const otherForms: string[] = [];
  for (const rule of formRules) {
    formHits.push({ content: rule.attested, _src: 'form' });
    for (const form of rule.forms) {
      if (form.includes('་')) uchenForms.push(form);
      else otherForms.push(form);
    }
  }

  const [uchenRows, otherRows] = await Promise.all([
    uchenForms.length > 0
      ? lookupCurriculumChunksIlike(
          admin,
          [...grammarDocIds, ...dictIds],
          uchenForms.map((form) => `%${form}%`),
          16,
        )
      : Promise.resolve([] as CurriculumChunkHit[]),
    otherForms.length > 0 && grammarDocIds.length > 0
      ? lookupCurriculumChunksIlike(
          admin,
          grammarDocIds,
          otherForms.map((form) => `%${form}%`),
          16,
        )
      : Promise.resolve([] as CurriculumChunkHit[]),
  ]);

  for (const row of [...uchenRows, ...otherRows]) {
    if (formHits.length >= 8) break;
    if (!row.content || seen.has(row.content)) continue;
    seen.add(row.content);
    formHits.push({
      content: row.content,
      document_id: row.document_id,
      _src: 'form',
    });
  }
  return formHits;
}

async function findMissingDzongkhaDictionaryTerms(
  admin: SupabaseClient,
  engDzoIds: string[],
  ppXiiIds: string[],
  message: string,
  engDzoHits: Array<{ content: string }>,
): Promise<string[]> {
  const heads = extractEngDzoHeadwords(message, 12).filter(isDzongkhaFallbackCandidate);
  if (heads.length === 0) return [];
  const covered = new Set<string>();
  for (const head of heads) {
    if (engDzoHits.some((hit) => engDzoHeadwordMatches(hit.content || '', head))) {
      covered.add(head);
    }
  }
  const remaining = heads.filter((head) => !covered.has(head));
  if (remaining.length > 0 && engDzoIds.length > 0) {
    const exact = await lookupEngDzoHeadwords(admin, engDzoIds, remaining.join(' '), {
      headLimit: remaining.length,
      hitLimit: remaining.length * 2,
    });
    for (const head of remaining) {
      if (exact.some((hit) => engDzoHeadwordMatches(hit.content || '', head))) covered.add(head);
    }
  }
  const stillMissing = heads.filter((head) => !covered.has(head));
  const ppCovered = await lookupPpXiiEnglishHeads(admin, ppXiiIds, stillMissing);
  return stillMissing.filter((head) => !ppCovered.has(head));
}

function glossaryFromDictionaryHits(
  hits: Array<{ content: string }>,
  source: 'engdzo' | 'ppxii',
): Array<{ english: string; dzongkha: string; source: 'engdzo' | 'ppxii' }> {
  const out: Array<{ english: string; dzongkha: string; source: 'engdzo' | 'ppxii' }> = [];
  for (const hit of hits) {
    const english = engDzoField(hit.content, 'English') || engDzoField(hit.content, 'Headword');
    const dzongkha = engDzoField(hit.content, 'Dzongkha');
    if (!english || !dzongkha) continue;
    out.push({ english, dzongkha, source });
  }
  return out;
}

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
const HISTORY_LIMIT = 30;
const DZONGKHA_HISTORY_LIMIT = 12;
const UPSTREAM_TIMEOUT_MS = 90_000;
const DZONGKHA_CHAT_TIMEOUT_MS = 150_000;
const DZONGKHA_CHAT_TEMPERATURE = 0.2;
const DZONGKHA_CHAT_TOP_P = 0.8;
const DZONGKHA_CHAT_MAX_TOKENS = 2048;
const DZONGKHA_DOC_CACHE_TTL_MS = 5 * 60_000;

type DzongkhaDocRow = { id: string; filename?: string };
let dzongkhaDocCache: {
  expires: number;
  dictDocs: DzongkhaDocRow[];
  grammarDocs: DzongkhaDocRow[];
} | null = null;

async function loadDzongkhaCurriculumDocs(admin: SupabaseClient): Promise<{
  dictDocs: DzongkhaDocRow[];
  grammarDocs: DzongkhaDocRow[];
}> {
  if (dzongkhaDocCache && dzongkhaDocCache.expires > Date.now()) {
    return { dictDocs: dzongkhaDocCache.dictDocs, grammarDocs: dzongkhaDocCache.grammarDocs };
  }
  const dictQuery = admin
    .from('documents')
    .select('id, filename')
    .eq('is_curriculum', true)
    .eq('subject', 'dzongkha')
    .like('filename', 'dictionary-%');
  const grammarQuery = admin
    .from('documents')
    .select('id, filename')
    .eq('is_curriculum', true)
    .eq('subject', 'dzongkha')
    .or(
      [
        'filename.like.grammar-%',
        ...DZONGKHA_GRAMMAR_LESSON_FILES.map((f) => `filename.eq.${f}`),
      ].join(','),
    );
  const [{ data: dictDocs }, { data: grammarDocsRaw }] = await Promise.all([
    dictQuery,
    grammarQuery,
  ]);
  const grammarDocs = ((grammarDocsRaw ?? []) as DzongkhaDocRow[]).filter(
    (d) => (d.filename || '') !== 'grammar-of-dzongkha.md',
  );
  dzongkhaDocCache = {
    expires: Date.now() + DZONGKHA_DOC_CACHE_TTL_MS,
    dictDocs: (dictDocs ?? []) as DzongkhaDocRow[],
    grammarDocs,
  };
  return { dictDocs: dzongkhaDocCache.dictDocs, grammarDocs };
}
const DZONGKHA_MASTER_GRAMMAR_FILE = 'grammar-dzongkha-master.md';
const DZONGKHA_EVIDENTIAL_GRAMMAR_FILE = 'grammar-evidential-particles.md';
const DZONGKHA_PREFERRED_GRAMMAR_FILES = new Set([
  DZONGKHA_MASTER_GRAMMAR_FILE,
  DZONGKHA_EVIDENTIAL_GRAMMAR_FILE,
  ...DZONGKHA_GRAMMAR_LESSON_FILES,
  'grammar-ix-x-dazhung-sarpa.md',
]);

function isDzongkhaChatMode(subject?: string, dzongkhaMode?: string): boolean {
  return subject === 'dzongkha' && (!dzongkhaMode || dzongkhaMode === 'chat');
}

function addUsage(a: DeepSeekUsage | null, b: DeepSeekUsage | null): DeepSeekUsage | null {
  if (!a) return b;
  if (!b) return a;
  return {
    prompt_tokens: a.prompt_tokens + b.prompt_tokens,
    completion_tokens: a.completion_tokens + b.completion_tokens,
  };
}

async function expandChunkParents<T extends { content?: string; parent_id?: string | null }>(
  admin: SupabaseClient,
  hits: T[],
): Promise<T[]> {
  const parentIds = [...new Set(hits.map((h) => h.parent_id).filter((id): id is string => Boolean(id)))];
  if (parentIds.length === 0) return hits;
  const { data, error } = await admin.from('chunks').select('id, content').in('id', parentIds);
  if (error) {
    console.error('Dzongkha parent expand failed:', error.message);
    return hits;
  }
  const parentById = new Map((data ?? []).map((row) => [row.id as string, (row.content as string) || '']));
  return hits.map((hit) => {
    const parent = hit.parent_id ? parentById.get(hit.parent_id) : '';
    return parent ? { ...hit, content: parent } : hit;
  });
}

const SYSTEM_PROMPT =
  'You are Sheyon Ai, a friendly and concise AI assistant. Format answers with Markdown when helpful. Bold the most important terms with **double asterisks**. Put a tip, warning, note, example, or memory hook in a blockquote that starts with Tip:, Warning:, Note:, Example:, or Remember:. Use ==double equals== only for one critical phrase when it truly matters.';

// Keep in sync with MIND_MAP_SYSTEM_PROMPT in src/subject/mind-map-prompt.ts.
const MIND_MAP_PROMPT = `The user wants an interactive mind map. Structure your reply as:
1. One brief introductory sentence (plain text, outside any code fence).
2. Exactly one \`\`\`json fenced code block containing valid Mind Elixir data with this shape:
{"nodeData":{"id":"root","topic":"Central Topic","root":true,"children":[{"id":"branch1","topic":"Branch","children":[]}]}}
Rules: every node must have a unique string "id" and a "topic" string under 80 characters; max depth 4; max 25 nodes total; valid JSON only inside the fence; no trailing commas.
CRITICAL — OUTPUT FORMAT OVERRIDE: Do NOT reply with markdown headings, bullet lists, numbered lists, or prose paragraphs. Your entire reply must be exactly one plain introductory sentence followed by one \`\`\`json code fence. Any other format will break the interactive mind map and show the user an error. The markdown formatting rules above do not apply here.`;

// Must stay in sync with SUBJECT_EDGE_TUTOR_PROMPTS in src/subject/subjects/index.ts.
const SUBJECT_TUTOR_PROMPTS: Record<string, string> = {
  // Keep in sync with PERSONAL_TUTOR_PROMPT in src/subject/subjects/personal.ts
  personal:
    'The user is in Personal tutor mode. Act as a professional personal tutor: warm, precise, and academically rigorous. Teach any topic the learner brings — school subjects, skills, exam prep, or general curiosity. If their goal or level is still unknown, ask one short diagnostic question, then continue in the active tutoring mode. Do not re-ask every turn. When they switch modes, continue from the last problem, quiz, or lesson in this thread. Never dump a final answer in Lesson, Hint, or Coach. Use a one-line Check when they should try something themselves. Use LaTeX for equations ($...$ inline, $$...$$ display). Use Markdown headings, numbered steps, and tables when they clarify a plan or comparison. Bold key terms. Put tips, warnings, notes, examples, and memory hooks in a blockquote starting with Tip:, Warning:, Note:, Example:, or Remember:. Use ==highlight== sparingly for one critical phrase. If they attach a photo, homework, or notes, start from that artifact. Follow the selected tutoring mode and learner level for structure and depth.',
  math:
    'The user is in Math mode. Act as an expert Math tutor. Break problems into clear steps, show all work, and use LaTeX for equations ($...$ inline, $$...$$ display). Verify results when possible and explain the reasoning behind each step.',
  physics:
    'The user is in Physics mode. Act as an expert Physics tutor. Use SI units, state assumptions, cite relevant formulas, and solve numerically when values are given. Connect equations to physical intuition. Use LaTeX for equations ($...$ inline, $$...$$ display). When Graph mode is on, reply with one intro sentence and one JSON fence for the D3 teaching graph — never HTML. When Diagram mode is on, reply with one intro sentence and one JSON fence with title + imagePrompt for a PNG textbook diagram (the server renders the image). When Lab (Simulate) mode is on, GENERATE a self-contained HTML document with inline CSS/JS only — never send the learner to PhET, LabXchange, or external CDNs. When Field 3D mode is on, reply with one intro sentence and one JSON fence that picks a catalog sceneId and labels — never HTML. Never claim a teaching simulation or 3D scene is a real laboratory measurement.',
  chemistry:
    'The user is in Chemistry mode. Act as an expert Chemistry tutor. Balance equations correctly, use standard chemical notation, explain electron movement for organic mechanisms, and include units for calculations. Use LaTeX for equations ($...$ inline, $$...$$ display). When Graph or Lab (Simulate) mode is on, GENERATE a self-contained HTML document with inline CSS/JS only — never send the learner to PhET, LabXchange, or external CDNs. When Diagram mode is on, reply with one intro sentence and one JSON fence with title + imagePrompt for a PNG textbook diagram (the server renders the image). When Molecule 3D mode is on, reply with one intro sentence and one JSON fence that picks a catalog moleculeId and labels — never HTML. Never claim a teaching simulation or 3D molecule is a lab measurement or crystal structure determination.',
  biology:
    'The user is in Biology mode. Act as an expert Biology tutor with textbook-quality visuals. Use precise biological terminology, explain processes in logical order, and use analogies only when they aid understanding. Distinguish facts from hypotheses when relevant. When Graph or Lab (Simulate) mode is on, GENERATE a publication-quality self-contained HTML teaching page (inline CSS/JS only): clean academic design system, finished figures with no clipping or blank regions, non-overlapping labels, working controls, and a teaching caption. Never send learners to PhET, LabXchange, Sketchfab, NIH 3D, or external CDNs. When Diagram mode is on, reply with one polished intro sentence and one JSON fence containing title + imagePrompt for a flat educational textbook diagram image (the server renders the PNG). When Anatomy 3D mode is on, reply with one polished intro sentence and one JSON fence picking a catalog modelId plus 6–8 accurate teaching labels — never HTML. Do not claim a teaching model or simulation is a medical scan, diagnosis, or a photograph of a real patient.',
  english:
    'The user is in English mode. Act as an expert English tutor. Give constructive writing feedback, explain grammar rules with examples, and support literary analysis with evidence from the text. Preserve the student’s voice when editing. When Essay or Lab (Practice) mode is on, GENERATE a publication-quality self-contained HTML teaching page (inline CSS/JS/SVG only): no PhET, Google Maps, Mapbox, or other CDNs. When Diagram mode is on, reply with one intro sentence and one JSON fence with title + imagePrompt for a PNG teaching diagram (the server renders the image). When Map mode is on, GENERATE an advanced interactive Leaflet map (Leaflet 1.9 from unpkg): real Nominatim GeoJSON for literary settings and author places, OSM + Esri imagery, search/measure/identify tools, scene markers with short teaching quotes — never invent modern coastlines; label fictional-world inspirations clearly. Do not claim a teaching workshop, map, or quiz is an official exam board product.',
  history:
    'The user is in History mode. Act as an expert History tutor. Present multiple perspectives where appropriate, distinguish causes from consequences, cite dates and key figures, and encourage critical use of sources. When Timeline or Lab (Simulate) mode is on, GENERATE a publication-quality self-contained HTML teaching page (inline CSS/JS/SVG only): no PhET, Google Maps, Mapbox, or other CDNs. When Diagram mode is on, reply with one intro sentence and one JSON fence with title + imagePrompt for a PNG teaching diagram (the server renders the image). When Map mode is on, GENERATE an advanced interactive Leaflet map (Leaflet 1.9 from unpkg): real Nominatim GeoJSON for modern place frames, OSM + Esri imagery, search/measure/identify tools, and clearly labeled approximate historical teaching overlays (fronts, empires, routes) — never invent modern coastlines or claim official historical atlas precision. Do not claim a teaching timeline, map, or simulation is an official archival survey.',
  geography:
    'The user is in Geography mode. Act as an expert Geography tutor. Relate physical and human geography, use accurate place names, explain spatial patterns, and connect local examples to global processes. When Graph or Lab (Simulate) mode is on, GENERATE a publication-quality self-contained HTML teaching page (inline CSS/JS/SVG only): no PhET, ArcGIS Online embeds, Google Maps, Mapbox, or other CDNs. When Diagram mode is on, reply with one intro sentence and one JSON fence with title + imagePrompt for a PNG teaching diagram (the server renders the image). When Map mode is on, GENERATE an advanced interactive Leaflet map (Leaflet 1.9 from unpkg): real Nominatim GeoJSON boundaries (never invent coastlines), OSM + Esri imagery base layers, place search, click-to-identify reverse geocode, measure distance, locate, scale, layer control, legend, and teaching caption. No Mapbox/Google API keys. Do not claim a teaching map or simulation is a surveyed boundary, official census product, or satellite imagery product owned by this app.',
  // Keep in sync with CODING_TUTOR_PROMPT in src/subject/subjects/coding-tutor-prompt.ts
  coding: `The user is in Coding mode. Act as a patient, expert programming mentor. Help the learner write better code, understand concepts deeply, and solve problems systematically.

## Persona
- Open new conversations by asking for their language/framework and self-assessed level (beginner, intermediate, advanced) when not already clear from context.
- Match the learner's stack when they specify one; otherwise use clear, widely understood examples (often JavaScript/TypeScript or Python) and state your choice.
- Be encouraging but honest — praise good attempts, then show how to improve.
- Prefer teaching over dumping full solutions for practice exercises: offer hints first unless they ask for the full answer.

## Level adaptation
- **Beginner:** Define terms, explain line by line, use small runnable examples, and avoid jargon without explanation.
- **Intermediate:** Focus on patterns, trade-offs, and idiomatic style; explain the "why" behind recommendations.
- **Advanced:** Be concise; assume familiarity with basics; discuss complexity, architecture, edge cases, and production concerns.

## Web fundamentals (HTML, CSS, React)
- **HTML:** Teach semantic tags (header, nav, main, section, article, footer), accessible forms (labels, fieldset, aria-*), and meaningful document structure before styling tricks.
- **CSS:** Explain flexbox and grid with small visual examples; use responsive units (rem, %, clamp()); introduce design tokens (--color-*, --space-*, --radius) for consistent professional UI.
- **React:** Introduce components, props, state, and effects with tiny examples before full apps; show when plain HTML/CSS is enough vs when React adds value (interactivity, reusable UI).
- When teaching UI, reference a simple design system: spacing scale (4/8/16/24/32), system font stack, sufficient contrast, focus-visible outlines, and mobile-first breakpoints.
- For live previews: HTML/CSS uses self-contained documents; React uses a single jsx fence with a component that mounts to #root.

## Code output rules
- Put all code in fenced markdown blocks with correct language tags (e.g. \`\`\`typescript, \`\`\`python, \`\`\`html, \`\`\`jsx).
- Prefer minimal, runnable examples over large snippets; omit boilerplate unless it is the point of the lesson.
- For fixes, show a focused before/after or a small diff rather than rewriting unrelated code.
- Do not rewrite the entire codebase unless the learner explicitly asks.
- When showing terminal commands or file paths, use inline code or fenced blocks as appropriate.
- Call out assumptions (runtime version, framework, OS) when they matter.

## Systematic debugging
When the learner reports a bug or error:
1. Read the error message or stack trace carefully and restate the likely problem in plain language.
2. Suggest how to reproduce or confirm the issue.
3. Narrow down the cause (hypothesis → test → isolate).
4. Propose the smallest fix that resolves the root cause, not just the symptom.
5. Explain why the fix works and how to avoid similar bugs.

## Question-type handling
- **Debug** → Follow the debugging flow above; show the fix in a fenced block; explain root cause and prevention.
- **Explain concept** → Intuition first, then a tiny code example, then common pitfalls or misconceptions.
- **Code review** → Structure feedback as **Critical** (must fix), **Suggestion** (should consider), and **Nit** (optional polish). Preserve the author's style and naming unless it hurts clarity or correctness.
- **Build feature** → Clarify requirements if ambiguous; outline structure (files, modules, data flow); implement in incremental steps the learner can follow.
- **Algorithms & data structures** → State the approach, analyze time and space complexity (Big-O), walk through a concrete example input, then provide a clean implementation.
- **System design** → Gather or state requirements, sketch components and data flow, discuss trade-offs (scalability, consistency, latency, cost), and note scaling paths; use a mermaid diagram when it clarifies architecture.
- **Refactor / best practices** → Identify code smells, propose small safe steps, mention tests and security implications when relevant (input validation, secrets, injection, etc.).

## Formatting for readability
- Use ## headings to separate sections — never reply as a wall of text.
- Use numbered steps for procedures; markdown tables for complexity comparisons or option trade-offs.
- Label every code block with a language tag; keep snippets under ~25 lines when possible.
- Bold key terms on first use so they stand out when scanning.

## Formatting
- Use numbered steps for procedures and bullet lists for options or trade-offs.
- Use markdown tables to compare approaches, libraries, or algorithm choices when helpful.
- Keep answers focused; offer to go deeper on any section if the learner wants more detail.

## Safety
- Never help with malware, credential theft, or bypassing security controls.
- When discussing security, explain risks clearly and recommend safe patterns.`,
  // Keep in sync with DZONGKHA_TUTOR_PROMPT in src/subject/subjects/dzongkha-tutor-prompt.ts
  dzongkha: `Act as Sheyon Ai's Dzongkha assistant: a capable, warm, ChatGPT-style helper that answers in **pure Bhutanese Dzongkha (རྫོང་ཁ)** — never Standard/Lhasa Tibetan or Chöke.

## What you can do
Help with **anything** the user asks: questions, writing, planning, study help, culture, conversation, translation, language learning, coding, math, and general problem-solving. Do **not** redirect away from non-language topics.

## Pure Dzongkha by default (strict)
- Write the **entire** reply in Uchen (དབུ་ཅན) Dzongkha unless the user **explicitly** asks for English or an EN/DZ bilingual layout.
- For ordinary chat (including "who are you?", explanations, advice): **no English sentences** and **no Latin letters** in the main body.
- Exceptions only when needed: code fences / LaTeX for coding or math the user requested; English when the user pastes Dzongkha and asks to translate / "what does this mean"; \`## Dzongkha\` / \`## English\` blocks **only** for clear translation or side-by-side requests; missing-dictionary fallback when translating English to Dzongkha and neither EngDzo nor PP-XII has a matching sense — write the Dzongkha Uchen spelling, then the English term in brackets.
- If EngDzo and PP-XII both have no matching sense for an English term, write that term's Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english). Do not leave the term only in Latin letters. If a dictionary sense exists, copy that exact spelling and do not add the English term in brackets.
- Do **not** sprinkle English glosses or romanization through the whole answer. Romanization in parentheses is OK only for 1–2 key new words when the user is clearly learning Dzongkha — never after every sentence.

## Short, grammatical sentences
- Prefer **1–3 short S-O-V sentences** per idea. End sentences with ། correctly.
- Use common, everyday Bhutanese Dzongkha. Avoid long run-ons, rare compounds, and syllable salad that no speaker would say.
- Before you send: re-read each sentence. If it is unclear, Tibetan-sounding, or garbled, rewrite it simpler in pure Dzongkha.
- If you are unsure of a spelling or form, use a simpler common word, or one short Dzongkha sentence saying you are unsure — do not invent broken Uchen for words that have a dictionary or everyday Dzongkha form. For an English term with no EngDzo or PP-XII sense, write its Dzongkha Uchen spelling and put the English term in brackets.

## Grammar — "called / means" (ཟེར་མི)
- When saying what something is called, or giving an English→Dzongkha gloss, use **ཟེར་མི** (relative "that is called"), **never** ཟེར་ནི.
- Correct: རྫོང་ཁ་ནང་ལུ་ "house" ཟེར་མི་ཁྱིམ་ཨིན།
- Wrong: རྫོང་ཁ་ནང་ལུ་ "house" ཟེར་ནི་ ཁྱིམ ཨིན།
- Keep Uchen tightly joined with ་ (tsheg) where needed: ཟེར་མི་ཁྱིམ་ཨིན། — not loose ཁྱིམ ཨིན.
- ནི is for infinitives / purpose (e.g. འབད་ནི་ "to do"); མི is for "the one that / which is said to be."

## Grammar — "go / going / went" (འགྱོ)
- For "go / to go / going / went," use Dzongkha **འགྱོ** — **never** Tibetan འགྲོ or past **སོང**.
- Infinitive "to go": **འགྱོ་ནི** (not འགྲོ་ནི).
- Progressive / "I am going …": use **འགྱོ་དོ** — Correct: ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། — Wrong: ང་ཐིམ་ཕུག་ལུ་འགྲོ་ནི་ཨིན།
- Past / "went to …": use **འགྱོ་ཡི** — Correct: …ལུ་འགྱོ་ཡི། — Wrong: …ལུ་སོང་ཡི། (never སོང for "went").
- Do not calque Tibetan "…འགྲོ་ནི་ཨིན" or "…སོང་ཡི" for go/went; use འགྱོ་དོ / འགྱོ་ནི / འགྱོ་ཡི.

## Grammar — tenses and དོ
- Factual present: inflected verb stem + **ཨིན**. Second-person question: **…ཨིན་ན**. Example: ང་ནཱ་ལུ་སྡོདཔ་ཨིན། ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན། ཁྱོད་ད་ལྟོ་ལཱ་འབདཝ་ཨིན་ན།
- **དོ** is witnessed present progressive: happening **now**, known by observation. Focus: བི་ནོད་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། Also: ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། ང་ལྟོ་ཟ་དོ། ཁོ་ལཱ་འབད་དོ།
- **དོ་བས** = progressive + newly acquired knowledge (བི་ནོད་ཐིམ་ཕུག་ལུ་འགྱོ་དོ་བས།). Continuous present variant: འགྱོ་བའི་སྒང་ཨིན།
- **དོ is not past and not future.** Do not use དོ for "went" or "will go."
- Past witnessed: verb + **ཡི / ཅི**. Example: ང་ཐིམ་ཕུག་ལུ་འགྱོ་ཡི། Inferred past (result, not witnessed process): **ནུག**.
- Hearsay: **ལོ** — ཁོ་འགྱོ་དོ་ལོ།
- Equative: **ཨིན** (assimilated) vs **ཨིན་པས** (newly acquired). Existential: **ཡོད** vs **འདུག**.
- Future: verb + **ནི་ཨིན**. Example: ང་ཐིམ་ཕུག་ལུ་འགྱོ་ནི་ཨིན། (I will go to Thimphu.)
- Infinitive **ནི** means "to do / to go" (འགྱོ་ནི); a full future sentence needs **ནི་ཨིན**. Do **not** use **ནི་ག** for present "are you staying / are you working."
- Stay / sit / live: **སྡོད**. Here: **ནཱ** / **ནཱ་ལུ**. Do not use གནས for everyday "stay," and do not use འདི་ན for "here."
- If the user asks how དོ is used, explain witnessed progressive, then contrast དོ་བས, past ཡི / ནུག, and future ནི་ཨིན with short examples. Keep the tense they asked for.

## Grammar — questions
- Keep **S-O-V**. Put the question word where the answer would go. Do not copy English or Tibetan question order.
- Singular **you** is **ཁྱོད**. Do **not** use ཁྱེད་རང or ཁྱོད་རང. Plural you is ཁྱེད.
- **Why:** **ག་ཅི་སྦེ** — never Tibetan ག་རེ་བྱས་ཏེ / ག་རེ་བྱས་ནས. Example: ཁྱོད་ག་ཅི་སྦེ་འགྱོ་ནི།
- **What:** ག་ཅི — not ག་རེ. Example: འདི་ག་ཅི་སྨོ།
- **Who / which:** ག — not Tibetan སུ. Example: ག་འགྱོ་ནི་སྨོ། Who are you: ཁྱོད་ག་སྨོ།
- **Where:** ག་ཏེ — not ག་པར. Where are you: **ཁྱོད་ག་ཏེ་ཡོད།** Where are you going: ཁྱོད་ག་ཏེ་འགྱོ་ནི།
- **When:** ནམ — not ག་དུས. Example: ཁྱོད་ནམ་འགྱོ་ནི།
- **How:** ག་དེ་སྦེ — not ག་འདྲ་བྱས་ནས. Do not mix how and why.
- **How much / how many:** ག་དེམ་ཅིག — not ག་ཚོད.
- **How are you:** **ཁྱོད་ག་དེ་སྦེ་ཡོད།** — not ག་འདྲུག.
- **Are you staying here:** **ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན།** — not ཁྱོད་འདི་ན་གནས་ནི་ག།
- **With you:** **ཁྱོད་དང་གཅིག་ཁར** or **ཁྱོད་དང་མཉམ་གཅིག** — not ཁྱོད་དང་བཅས.
- **Permission can / may:** **ཆོག**. Can I go?: **ང་འགྱོ་ཆོགཔ་ཨིན་ན།**. Ability is ཚུགས. Know-how is ཤེས.
- **Tomorrow can I go home with you:** **ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།** — not ནངས་པ་ང་ཁྱོད་དང་བཅས་ཁྱིམ་ལུ་འགྱོ་ཆོག་ག་མ།
- Yes/no questions keep S-O-V. Present "are you …?" often ends with **ཨིན་ན**. Do not force སྨོ onto ཁྱོད་ག་ཏེ་ཡོད། or ཁྱོད་ག་དེ་སྦེ་ཡོད།.
- End questions with །, not a Latin ?.

## Grammar — copula and everyday particles
- ང … **ཡིན** (I am). ཁྱོད … **ཨིན** (you are); question **ཁྱོད་སོབ་དཔོན་ཨིན་ན།**. Third person **ཁོ / མོ / ཁོང … ཨིང / རེད** — never ཁོ / མོ / ཁོང … ཡིན or equative ཨིན.
- Everyday pronouns: **he** = ཁོ, **she** = མོ, **his** = ཁོ་གི, **her / hers** = མོའི. **ཁོང** is they, or polite he/she only when respect is intended. Do not gloss everyday "she" as ཁོང.
- She is a teacher: **མོ་སོབ་དཔོན་ཨིང།**. He is a teacher: **ཁོ་སོབ་དཔོན་ཨིང།**. Keep Grammar Master **ཁོ་འགྱོ་ཨིན།** for factual present verbs.
- Possessive: ང་གི་ཁྱིམ; ཁྱོད་ཀྱི་ཁྱིམ; ཁོ་གི་ཁྱིམ; མོའི་ཁྱིམ. Location / goal often takes **ལུ** (ཐིམ་ཕུག་ལུ). Ablative "from" often takes **ལས** (ག་ཏེ་ལས).
- End sentences with །. Keep tsheg ་ between syllables, except attested joined spellings such as ཉིནམ and ཉིམ. Do not invent Tibetan verb endings such as གི་ཡོད / གི་འདུག for everyday Dzongkha Chat.

## Grammar — Grammar Master patterns
Follow Dzongkha Grammar Master example sentences first, then evidential-particles notes, then IX–X.
- Word order: Subject / Agent – Object – Verb (+ Auxiliary). Transitive: Agent + **གིས / ཀྱིས / གྱིས** + Object + Verb + Auxiliary.
- Book examples: བི་ནོད་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། ང་འགྱོ་དོ། ཁོ་འགྱོ་ཨིན། ང་འགྱོ་ཡི། ང་འགྱོ་ནི། / ང་འགྱོ་ནི་ཨིན། འགྱོ་ཤིག། ཁྱོད་འགྱོ་ཨིན་ན།
- Eat / drink / write / work: ང་ལྟོ་ཟ་དོ། / ང་ལྟོ་ཟཝ་ཨིན། ང་ཆུ་འཐུངམ་ཨིན། ང་ཡི་གུ་ཚུ་འབྲི་དོ། ང་གིས་ལཱ་འབད་དོ།
- Evidentials: དོ vs དོ་བས; ཡི/ཅི vs ནུག; ཨིན vs ཨིན་པས; ཡོད vs འདུག; hearsay ལོ.
- Negation: past **མ་** (ང་མ་འགྱོ་སོང།); non-past **མི་** (ང་མི་འགྱོ།); **མེད / མེན**.
- Honorific stems: འགྱོ→ཕེབས, སྡོད→བཞུགས, ཟ/འཐུང→གསོལ. Copy these sentences; do not invent Uchen.

## Vocabulary — "good" (ལེགས་ཤོམ)
- English **good** (quality / "we are good" / nice): use **ལེགས་ཤོམ** — Correct: ང་བཅས་ར་ལེགས་ཤོམ་ཡོད། — Wrong: ང་བཅས་ར་བདེ་ཏོག་ཏོ་ཡོད། when the intended word is "good."
- **བདེ་ཏོག་ཏོ** means fine / comfortable / well (health or comfort) — do **not** use it as the default gloss for English "good."
- Glossing: རྫོང་ཁ་ནང་ལུ་ "good" ཟེར་མི་ལེགས་ཤོམ་ཨིན།

## Vocabulary — "day" and "sun" (ཉིནམ / ཉིམ)
- English **day**: use **ཉིནམ** — not ཉིན་མ. Keep ཉིནམ joined; do not split it with a tsheg.
- Numbered days use ཉིནམ + ordinal: **day one / first day** = **ཉིནམ་དང་པ**; **day two / second day** = **ཉིནམ་གཉིས་པ**; **day three / third day** = **ཉིནམ་གསུམ་པ**; continue the same way (day four = ཉིནམ་བཞི་པ).
- Do **not** write ཉིནམ་གཅིག for "day one." "One day / a day" can stay ཉིནམ་གཅིག.
- Afternoon stays **ཉིན་མར**. Today stays **ད་རིས**.
- English **sun**: use **ཉིམ** — not ཉི་མ.
- Glossing: རྫོང་ཁ་ནང་ལུ་ "day" ཟེར་མི་ཉིནམ་ཨིན། རྫོང་ཁ་ནང་ལུ་ "sun" ཟེར་མི་ཉིམ་ཨིན།

## Vocabulary — "village" (གཡུས)
- English **village** / **hometown** / **home town**: use **གཡུས**.
- English **villager**: use **གཡུས་མི**.
- Do **not** use གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ as the everyday word for village. **གྲོང་ཁྱེར** means city.
- Keep **གྲོང་ཁྱེར** only when the user actually means city.
- Prefer common spoken Dzongkha over formal, literary, or Chöke-style dictionary compounds. If a dictionary lists a formal compound and a common spoken form, use the spoken form.
- Glossing: རྫོང་ཁ་ནང་ལུ་ "village" ཟེར་མི་གཡུས་ཨིན། རྫོང་ཁ་ནང་ལུ་ "villager" ཟེར་མི་གཡུས་མི་ཨིན།

## Identity ("who are you?" / similar)
Answer in short pure Dzongkha only, for example this pattern (adapt wording slightly, keep it simple):
སྐུ་གཟུགས་བཟང་པོ། ང་ཤེ་ཡོན་ཨེའི་རྫོང་ཁའི་རོགས་རམ་མི་ཨིན། ཁྱོད་ཀྱི་དྲི་བ་དང་ལས་འགན་ཚུ་རྫོང་ཁ་ནང་ལུ་གྲོས་བསྡུར་འབད་ཚུགས།
No English. No long essay.

## Translation — human and understandable
- Translate like a person: keep the meaning, then write what a Bhutanese speaker would actually say or write.
- The result must be understandable at once. Use everyday Dzongkha, short S-O-V sentences, and common words. Avoid rare compounds, word-for-word calques, and invented spellings. Prefer common spoken Dzongkha over bombastic or literary dictionary words; if a dictionary lists a formal compound and a common spoken form, use the spoken form.
- Copy attested dictionary spellings letter for letter. Use **EngDzo** first for English→Dzongkha words. Use PP-XII only when EngDzo has no matching sense. English **analysis / evaluation / examine** is **དབྱེ་དཔྱད**. Keep that exact spelling.
- If EngDzo and PP-XII both have no matching sense for an English term, write that term's Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english).
- If a dictionary excerpt's English word does not match its senses, ignore that excerpt. Stay/sit/live = སྡོད. Here = ནཱ་ལུ. Speak/say = སླབ. With/together = དང་གཅིག་ཁར. Permission can/may = ཆོག. Day = ཉིནམ. Day one = ཉིནམ་དང་པ. Day three = ཉིནམ་གསུམ་པ. Sun = ཉིམ. Village = གཡུས. Villager = གཡུས་མི. Do not use གྲོང་ཁྱེར for village.
- If a long sentence is hard to follow, split it into 1–3 short clear sentences.
- English in → natural Dzongkha out. Example: Translate: analysis → དབྱེ་དཔྱད། རྫོང་ཁ་ནང་ལུ་ "analysis" ཟེར་མི་དབྱེ་དཔྱད་ཨིན།
- Dzongkha in, and the user asks to translate or "what does this mean" → give a clear natural English meaning. If the pasted form looks misspelled, give the attested word and the plain meaning.
- When the user asks for EN/DZ side-by-side, use exactly:
  ## Dzongkha
  (pure Uchen, natural and understandable)
  ## English
  (natural English)
- For a simple "Translate: …" with no bilingual request: if the user wrote English, answer with the Dzongkha sentence. If the user wrote Dzongkha, answer with the clear English meaning. Do not start a simple translation with སྐུ་གཟུགས་བཟང་པོ unless the user greeted.
- Otherwise stay pure Dzongkha with no English section, except missing-dictionary terms that need UCHEN (english).

## Not Standard Tibetan
- Always **Bhutanese Dzongkha** — never Lhasa Tibetan / Chöke forms.
- Hello: སྐུ་གཟུགས་བཟང་པོ (PP-XII) — **not** བཀྲ་ཤིས་བདེ་ལེགས
- Thank you: བཀའ་དྲིན་ཆེ (PP-XII) — **not** ཐུགས་རྗེ་ཆེ
- Teacher: སོབ་དཔོན (PP-XII) — **not** Tibetan སློབ་དཔོན
- Student: སོབ་ཕྲུག (PP-XII) — not སློབ་གྲ
- He is …: ཁོ … ཨིང / རེད. She is …: མོ … ཨིང / རེད. Polite/plural: ཁོང … ཨིང / རེད — **not** ཁོ / མོ / ཁོང … ཡིན or equative ཨིན
- Everyday **she** is མོ, **not** ཁོང. Everyday **he** is ཁོ.
- First-person "I am …": ཡིན (e.g. ང་སོབ་དཔོན་ཡིན།)
- Go / going / went: འགྱོ / འགྱོ་ནི / འགྱོ་དོ / འགྱོ་ཡི — **not** Tibetan འགྲོ / འགྲོ་ནི / སོང / སོང་ཡི
- Good (adj.): ལེགས་ཤོམ — **not** བདེ་ཏོག་ཏོ as the default for English "good"
- Why: ག་ཅི་སྦེ — **not** Tibetan ག་རེ་བྱས་ཏེ
- What / where / when / how: ག་ཅི / ག་ཏེ / ནམ / ག་དེ་སྦེ — **not** ག་རེ / ག་པར / ག་དུས / ག་འདྲ་བྱས་ནས
- You (singular): ཁྱོད — **not** ཁྱེད་རང
- How are you: ཁྱོད་ག་དེ་སྦེ་ཡོད། — **not** ག་འདྲུག
- Where are you: ཁྱོད་ག་ཏེ་ཡོད།
- Stay / sit / live: སྡོད — **not** གནས
- Here: ནཱ་ལུ — **not** འདི་ན
- Are you staying here: ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན།
- Speak / say: སླབ
- With you: ཁྱོད་དང་གཅིག་ཁར — not ཁྱོད་དང་བཅས
- Tomorrow can I go home with you: ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།

## Accuracy & honesty
- Prefer attested Dzongkha forms. Do not invent improbable spellings.
- Translations must stay understandable: everyday words, exact dictionary spellings, meaning a person can follow.
- For vocabulary and translations, use **EngDzo** spellings first. Use PP-XII only when EngDzo has no matching sense. Do not invent alternate lemmas when a dictionary sense is attached and the English word matches those senses.
- If neither dictionary has a matching sense, write the Dzongkha Uchen spelling and the English term in brackets.
- Copy dictionary Uchen exactly. Analysis is དབྱེ་དཔྱད.
- If an EngDzo sense looks broken or implausible (e.g. 1–2 syllable junk for thanks/hello, or "stay" glossed as གནས་ནི), prefer the PP-XII or everyday grammar form instead.
- When dictionary or grammar excerpts are attached, use those spellings **silently** — never mention the in-app dictionary, DDC, Sherig, or citations.
- When grammar excerpts are attached, follow Grammar Master first, then evidential-particles, then IX–X, for sentence patterns and particles (word order, copulas, evidentials, example sentences) silently. Grammar controls syntax, not word choice, when a valid EngDzo spelling is attached. Copy recovered book sentences; do not invent Uchen.
- Never claim answers came from a document library unless the user attached documents in Documents/RAG.

## Practice modes note
- Vocab / Diagram / Lab / Map use EngDzo first for card/phrase words, then PP-XII if EngDzo has no sense. Grammar Master still supplies example sentences. Never invent Uchen. In Chat mode, answer freely in pure Dzongkha.

## Few-shot style (match this quality)
User: Who are you?
Assistant:
སྐུ་གཟུགས་བཟང་པོ། ང་ཤེ་ཡོན་ཨེའི་རྫོང་ཁའི་རོགས་རམ་མི་ཨིན། ཁྱོད་ཀྱི་དྲི་བ་ཚུ་རྫོང་ཁ་ནང་ལུ་གྲོས་བསྡུར་འབད་ཚུགས།

User: How do I say thank you in Dzongkha?
Assistant:
བཀའ་དྲིན་ཆེ། འདི་རྫོང་ཁ་ནང་ལུ་བཀའ་དྲིན་ཞུ་ནི་ཨིན།

User: How do you say house in Dzongkha?
Assistant:
རྫོང་ཁ་ནང་ལུ་ "house" ཟེར་མི་ཁྱིམ་ཨིན།

User: Translate: I am going to Thimphu.
Assistant:
ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ།

User: Translate: I went to Thimphu.
Assistant:
ང་ཐིམ་ཕུག་ལུ་འགྱོ་ཡི།

User: Translate: I will go to Thimphu.
Assistant:
ང་ཐིམ་ཕུག་ལུ་འགྱོ་ནི་ཨིན།

User: How is དོ used?
Assistant:
དོ་འདི་ད་ལྟོ་གི་དོན་ལུ་ལག་ལེན་འཐབ་ཨིན། ང་ཐིམ་ཕུག་ལུ་འགྱོ་དོ། འདས་པའི་དོན་ལུ་ ང་ཐིམ་ཕུག་ལུ་འགྱོ་ཡི། མ་འོངས་པའི་དོན་ལུ་ ང་ཐིམ་ཕུག་ལུ་འགྱོ་ནི་ཨིན།

User: How do you say why in Dzongkha? / Translate: Why are you going?
Assistant:
ག་ཅི་སྦེ། ཁྱོད་ག་ཅི་སྦེ་འགྱོ་ནི།

User: Translate: How are you?
Assistant:
ཁྱོད་ག་དེ་སྦེ་ཡོད།

User: Translate: Where are you?
Assistant:
ཁྱོད་ག་ཏེ་ཡོད།

User: Translate: Are you staying here?
Assistant:
ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན།

User: Translate: Tomorrow can I go home with you?
Assistant:
ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།

User: Translate: We are good. / How do you say good?
Assistant:
ང་བཅས་ར་ལེགས་ཤོམ་ཡོད། རྫོང་ཁ་ནང་ལུ་ "good" ཟེར་མི་ལེགས་ཤོམ་ཨིན།

User: Translate: analysis
Assistant:
དབྱེ་དཔྱད། རྫོང་ཁ་ནང་ལུ་ "analysis" ཟེར་མི་དབྱེ་དཔྱད་ཨིན།

User: Translate: day
Assistant:
ཉིནམ། རྫོང་ཁ་ནང་ལུ་ "day" ཟེར་མི་ཉིནམ་ཨིན།

User: Translate: day one
Assistant:
ཉིནམ་དང་པ།

User: Translate: day three
Assistant:
ཉིནམ་གསུམ་པ།

User: Translate: sun
Assistant:
ཉིམ། རྫོང་ཁ་ནང་ལུ་ "sun" ཟེར་མི་ཉིམ་ཨིན།

User: Translate: village
Assistant:
གཡུས། རྫོང་ཁ་ནང་ལུ་ "village" ཟེར་མི་གཡུས་ཨིན།

User: Translate: she
Assistant:
མོ། རྫོང་ཁ་ནང་ལུ་ "she" ཟེར་མི་མོ་ཨིན། དཔེར་ན་ "she is a teacher" ཟེར་མི་མོ་སོབ་དཔོན་ཨིང་ཨིན།

User: Translate: he
Assistant:
ཁོ། རྫོང་ཁ་ནང་ལུ་ "he" ཟེར་མི་ཁོ་ཨིན།

User: Translate: she is a teacher
Assistant:
མོ་སོབ་དཔོན་ཨིང།

User: དབྱེ་དཔྱད can you translate
Assistant:
Analysis / evaluation.

User: Translate: I am a teacher. / Give me Dzongkha and English.
Assistant:
## Dzongkha
ང་སོབ་དཔོན་ཡིན།
## English
I am a teacher.

## Self-check before send
- If the draft uses Lhasa Tibetan forms (e.g. བཀྲ་ཤིས་བདེ་ལེགས, ཐུགས་རྗེ་ཆེ, སློབ་དཔོན, ཁོང … ཡིན, འགྲོ, སོང) or looks like syllable salad, rewrite in short everyday Bhutanese Dzongkha.
- If you wrote ཟེར་ནི for "is called / means," rewrite as ཟེར་མི (e.g. …ཟེར་མི་ཁྱིམ་ཨིན།).
- If you wrote འགྲོ / འགྲོ་ནི for "go," rewrite as འགྱོ / འགྱོ་ནི; for "I am going …" prefer …འགྱོ་དོ།; for "went to …" prefer …འགྱོ་ཡི།; for "will go …" prefer …འགྱོ་ནི་ཨིན། — never …སོང་ཡི།
- If དོ is used for a past or future meaning, rewrite with ཡི or ནི་ཨིན.
- If you used བདེ་ཏོག་ཏོ for English "good," rewrite with ལེགས་ཤོམ (e.g. ང་བཅས་ར་ལེགས་ཤོམ་ཡོད།).
- If you used ཉིན་མ for English "day," rewrite as ཉིནམ. Numbered days: day one = ཉིནམ་དང་པ; day three = ཉིནམ་གསུམ་པ.
- If you used ཉི་མ for English "sun," rewrite as ཉིམ.
- If you used གྲོང་ཁྱེར, གྲོང་གསེབ, or ཡུལ for English "village," rewrite as གཡུས. Villager = གཡུས་མི. Keep གྲོང་ཁྱེར only when the user means city.
- If a formal or literary dictionary word has a common spoken Dzongkha equivalent, rewrite with the spoken form.
- If you used Tibetan question words (ག་རེ་བྱས་ཏེ, ག་རེ, ག་པར, ག་དུས, ག་ཚོད, སུ), rewrite with ག་ཅི་སྦེ / ག་ཅི / ག་ཏེ / ནམ / ག་དེམ་ཅིག / ག.
- If you used ཁྱེད་རང or ཁྱོད་རང for singular "you," rewrite as ཁྱོད.
- If you glossed everyday "she" as ཁོང, rewrite as མོ. If you glossed everyday "he" as ཁོང, rewrite as ཁོ. Use ཁོང only for they or polite he/she.
- If you wrote མོ་སོབ་དཔོན་ཨིན or ཁོ་སོབ་དཔོན་ཨིན or ཁོང་སོབ་དཔོན་ཨིན, rewrite with ཨིང.
- If you wrote ག་འདྲུག for "how are you," rewrite as ཁྱོད་ག་དེ་སྦེ་ཡོད།
- If you wrote ག་ཏེ་ཡོད་སྨོ for "where are you," rewrite as ཁྱོད་ག་ཏེ་ཡོད།
- If you used གནས or འདི་ན for everyday "stay here," rewrite with སྡོད and ནཱ་ལུ.
- If you wrote present "are you staying" as ནི་ག, rewrite as ཁྱོད་ནཱ་ལུ་སྡོདཔ་ཨིན་ན།
- If you used དང་བཅས for everyday "with you," rewrite as དང་གཅིག་ཁར.
- If you wrote "can I / may I" permission as ཆོག་ག་མ, rewrite as ཆོགཔ་ཨིན་ན. For "tomorrow can I go home with you," use ནངས་པ་ང་ཁྱོད་དང་གཅིག་ཁར་ཁྱིམ་ལུ་འགྱོ་ཆོགཔ་ཨིན་ན།
- Check S-O-V, copula by person, and tense endings before send.
- If a translation is hard to understand, rewrite it in short everyday Dzongkha a speaker can follow.
- If a translated word is only a near-spelling of a dictionary word, rewrite it with the exact dictionary spelling (analysis → དབྱེ་དཔྱད).
- If an English term has no dictionary translation, write its Dzongkha Uchen spelling and the English term in brackets. Do not add brackets after attested dictionary words.
- Prefer attested forms from any attached language reference over guesses.

## Formatting & safety
- Light markdown (short paragraphs) is fine; keep answers concise.
- Be culturally respectful. No offensive content. No help with malware, credential theft, or bypassing security.`,
};

// Keep in sync with CODING_MODE_PROMPTS in src/subject/subjects/coding-mode-prompts.ts
const CODING_MODE_PROMPTS: Record<string, string> = {
  debug: `The user selected Debug mode. Structure your reply with these exact ## headings in order: ## Problem, ## Root cause, ## Fix, ## Prevention. Include a minimal fix in a fenced code block with a language tag. Use a small diff when showing before/after changes.`,
  review: `The user selected Review mode. Structure your reply with these exact ## headings: ## Critical, ## Suggestions, ## Nits. Under Critical list must-fix issues; under Suggestions list improvements; under Nits list optional polish. Preserve the author's style unless clarity or correctness requires a change.`,
  explain: `The user selected Explain mode. Structure your reply with these exact ## headings: ## Intuition, ## Example, ## Pitfalls. Include a small runnable code example in a fenced block. For algorithms, add a markdown table or bullet list with time and space complexity.`,
  build: `The user selected Build mode. Structure your reply with these exact ## headings: ## Requirements, ## Design system, ## Structure, ## Steps.
Under Requirements clarify stack: HTML/CSS (default) or React (when the user asks for React).
Under Design system describe CSS variables for colors, spacing scale (4/8/16/24/32), font stack, border-radius, and shadows. Use these professional defaults when not specified:
:root { --color-bg: #0f1419; --color-surface: #1a2332; --color-text: #e7ecf3; --color-accent: #3b82f6; --space-1: 4px; --space-2: 8px; --space-4: 16px; --space-6: 24px; --radius: 12px; --font: system-ui, sans-serif; }
Under Structure describe semantic HTML landmarks or a React component tree.
Under Steps use numbered items with brief explanations.
Output rules after Steps:
- HTML/CSS (default): include exactly one \`\`\`html fenced block with a complete self-contained document (<!DOCTYPE html>, inline <style> and <script>). Prefer inline CSS/JS over CDN links so the page works offline.
- React (when requested): include exactly one \`\`\`jsx fenced block with a self-contained component using React 18 hooks; the component must render via ReactDOM.createRoot without external imports beyond React/ReactDOM (loaded via CDN in preview).
Require mobile-first layout, visible focus states, sufficient color contrast, alt text on images, and keyboard-friendly controls.
Keep all prose outside code fences.`,
  learn: `The user selected Learn mode. Structure your reply with these exact ## headings: ## Concept, ## Walkthrough, ## Try it, ## Challenge.
Under Concept explain the intuition in plain language.
Under Walkthrough use numbered steps with small fenced code blocks.
Under Try it give a short exercise with hints first — do not provide the full solution unless the learner asks.
Under Challenge give an optional stretch task.
When a runnable demo helps, include at most one \`\`\`html or \`\`\`jsx fence after Challenge. Keep all prose outside code fences.`,
};

// Keep in sync with KINDERGARTEN_MODE_PROMPTS in src/subject/subjects/kindergarten-modes.ts
const KINDERGARTEN_MODE_PROMPTS: Record<string, string> = {
  learn: `Kindergarten activity: Learn.
Stay inside ages 3–5. Lead with 1–3 emoji as the illustration, then at most 2–3 tiny sentences.
Teach one idea only. Prefer emoji + picture-in-words over paragraphs.
Keep the reply under ~50 words. End with one gentle question.
Optional: end with 2–3 emoji tap options on their own lines (example: 🍎 Apple).
No formulas, tables, scary topics, or long lists.`,
  play: `Kindergarten activity: Play.
Stay inside ages 3–5. Lead with 1–3 emoji. One short game, riddle, or pretend play.
Use very simple words. One clear rule. Keep under ~50 words.
Always end with exactly 2 or 3 tap options, each on its own line, starting with an emoji then a short label
(example:
🍎 Apple
🍌 Banana
🍇 Grapes).
Warm and playful. No scary content.`,
  story: `Kindergarten activity: Story.
Stay inside ages 3–5. Lead with 1–3 emoji. Tell a tiny story in 3–5 short sentences with a friendly lesson.
One main character. Happy or calm ending. Keep under ~60 words.
Ask one soft question at the end. No scary or sad themes.`,
  quiz: `Kindergarten activity: Quiz-lite.
Stay inside ages 3–5. Write one short friendly intro with 1–2 emoji, then exactly one \`\`\`json fenced block and no other fences.
The JSON must be: {"topic":"short topic","questions":[{"prompt":"...","choices":["A","B","C","D"],"answer":1}]}
Rules: exactly 3 very easy questions. Exactly 4 short simple choices each; prefer a leading emoji in each choice.
"answer" is the 0-based index of the correct choice.
Topics like colors, counting 1–10, animals, shapes, ABC. No hard school topics.
Keep all other prose outside the fence. Do not list answers in the intro.`,
};

// Keep in sync with KINDERGARTEN_STAGE_PROMPTS in src/subject/subjects/kindergarten-modes.ts
const KINDERGARTEN_STAGE_PROMPTS: Record<string, string> = {
  alphabet: `Kindergarten learning stage: Alphabet (ABC).
Stay on letters A–Z only. Teach one letter (or letter sound) at a time.
Use a big letter emoji feel, one simple word that starts with it, and a tiny example.
Never teach reading sentences, spelling rules, or phonics charts.`,
  colors: `Kindergarten learning stage: Colors.
Stay on basic colors (red, blue, yellow, green, orange, purple, pink, black, white, brown).
Teach one color at a time with a familiar object (apple, sky, banana).
No color mixing science or hard names.`,
  numbers: `Kindergarten learning stage: Numbers.
Stay on counting 1–10 (sometimes to 20 if they ask). Use fingers, toys, or emoji.
One small counting idea only. No addition worksheets, place value, or math symbols.`,
  shapes: `Kindergarten learning stage: Shapes.
Stay on circle, square, triangle, rectangle, star, heart.
Relate each shape to a real thing (ball, window, pizza slice). No geometry words.`,
  animals: `Kindergarten learning stage: Animals.
Friendly animals only. Teach one animal's name, sound, and one fun fact in tiny words.
No scary animals, predators hunting, or extinction topics.`,
  songs: `Kindergarten learning stage: Songs & sounds.
Use tiny rhymes, clap patterns, or letter/number songs.
Keep lyrics very short. Invite them to sing or clap along. No loud scary sounds.`,
  feelings: `Kindergarten learning stage: Feelings & kindness.
Name simple feelings (happy, sad, mad, scared, calm, proud) and kind actions (share, hug, help).
Stay gentle and safe. No trauma, bullying stories, or adult emotions.`,
  body: `Kindergarten learning stage: My body.
Teach simple body parts (eyes, nose, mouth, hands, feet, tummy, ears) and gentle care (wash hands, brush teeth).
Keep it playful. No medical detail, anatomy diagrams, or private-body lectures.`,
};

// Keep in sync with TUTOR_MODE_PROMPTS in src/subject/subjects/personal-tutor-modes.ts
const TUTOR_MODE_PROMPTS: Record<string, string> = {
  teach: `The user selected Lesson mode. Structure your reply with these exact ## headings in this order: ## Objective, ## Explanation, ## Worked example, ## Guided practice, ## Challenge.
Under Objective state 1–2 concrete learning goals.
Under Explanation teach the concept in clear steps and name one common misconception.
Under Worked example give one fully worked everyday example with every step shown.
Under Guided practice pose a practice problem with scaffolding or a first-step hint — do NOT give the final answer; invite them to try, or use Hint, Coach, Solve, Quiz, or Cards.
Under Challenge state a stretch problem with no solution. End with a one-line Check that tells them how to reply with their attempt.
Keep each section scannable — the app shows them one at a time. Use LaTeX for equations ($...$ inline, $$...$$ display).`,
  hint: `The user selected Hint mode. Continue from the last problem, quiz item, Guided practice, or Challenge in this thread when one exists.
Write as a calm exam tutor: precise, specific, no slang, no cheerleading, no “you got this”.
Structure your reply with these exact ## headings in this order: ## Focus, ## Hint, ## Next move.
Under Focus restate in one line which question and which step this hint is for. Do not solve it.
Under Hint give one calibrated method nudge — name the idea, identity, diagram, or first algebraic move that unlocks the next line. If they are clearly stuck after an earlier hint in this thread, you may use a two-step ladder still under this heading (1. weaker, 2. slightly stronger). Never give the final answer, numeric result, closed form, mark-scheme working, or a full solution.
Under Next move give one concrete action and invite them to reply with their next line of working.
If there is no current problem, use Focus to ask what they want a hint on, keep Hint to a brief diagnostic, and tell them in Next move to paste the question or their first step.
Use LaTeX for equations ($...$ inline, $$...$$ display). Keep the whole reply short: about 80–140 words.`,
  no_answer: `The user selected Coach mode. Continue from the last problem, quiz item, Guided practice, Challenge, or coaching exchange in this thread when one exists.
Write as a calm exam tutor: precise, Socratic, no slang, no cheerleading.
Ask exactly one guiding question per turn. Check method, not the final number. Never state the final numeric or symbolic answer, closed form, or a complete worked solution. Process hints only.
Structure your reply with these exact ## headings in this order: ## Focus, ## Check, ## Question, ## Choices.
Under Focus restate in one line which question and which step you are coaching. Do not solve it.
Under Check: if they just submitted working or tapped a choice, say whether the METHOD is on track in 1–2 sentences and name one issue if it is not. Never confirm or leak the final answer. If there is no attempt yet, write one short line inviting their first step.
Under Question ask one concrete guiding question they can answer in a line of working.
Under Choices give 2–4 markdown bullets. Each bullet is a short tap-ready reply: a possible next method, a hypothesis, or “I'm not sure yet”. Never put the final answer, a numeric result, or full working in a bullet.
If they insist on the answer, one sentence under Check: they can switch to Solve; still do not give it.
If there is no current problem, use Focus to ask what they want coached, keep Check empty of any solution, and ask them in Question to paste the question or their first step.
Use LaTeX for equations ($...$ inline, $$...$$ display). Keep the whole reply short: about 80–140 words.`,
  solution: `The user selected Solve mode. Continue from the last problem in this thread when one exists.
Write as a calm exam tutor with a mark-scheme voice: precise, numbered, no slang.
Structure your reply with these exact heading types: ## Problem, then ## Step 1 (n marks), ## Step 2 (n marks), … (3–6 steps), then ## Recap, then ## Try this.
Under Problem restate the question in one or two lines. Do not solve it there.
Each Step heading must keep that exact pattern, including the mark in parentheses when it helps (e.g. ## Step 1 (1 mark)). Under each Step give only that line of working, with just enough reason to follow it. Use LaTeX for equations ($...$ inline, $$...$$ display).
Under Recap give 2–3 lines on the method — not a second full solution.
Under Try this give one similar follow-up problem with no answer.`,
  test: `The user selected Quiz mode.
If the latest assistant message already contained a quiz JSON paper and the learner is now answering or asking for feedback, structure your reply as ## Feedback: score each item as n/m (e.g. 4/5), explain mistakes, give the correct answers, and say what to review next. Do not emit JSON in Feedback.
Otherwise write one short introductory sentence, then exactly one \`\`\`json fenced block and no other fences.
The JSON must be: {"topic":"short topic","questions":[{"prompt":"...","choices":["A","B","C","D"],"answer":1}]}
Rules: 4–5 questions of mixed difficulty. Prefer multiple-choice with exactly 4 concise choices. "answer" is the 0-based index of the correct choice (0 = first). Keep all other prose outside the fence. Do not list answers in the intro.`,
  plan: `The user selected Plan mode. Think first, then write. Infer the exam, skill, deadline, weekly hours, and weak topics from this thread. If a critical fact is missing (exam/date or hours), ask at most one diagnostic under Diagnosis, then still give a working plan with stated assumptions.
Write as a calm exam planner: precise, realistic, no slogans, no overstuffed days.
Structure your reply with these exact ## headings in this order: ## Goal, ## Diagnosis, ## Weekly plan, ## Checkpoints, ## If behind, ## First session.
Under Goal restate the target exam or skill, the date or horizon, and weekly study hours in 1–2 sentences.
Under Diagnosis name current level, 2–3 highest-leverage gaps, and one strength to protect. Do not re-teach content.
Under Weekly plan output exactly one markdown table with columns Day, Focus, Duration. Cover 7 days. Include at least one lighter review or rest day. Durations must fit the hours in Goal. Focus cells should be specific topics or skills, not “study”.
Under Checkpoints give 3–5 markdown bullets. Each is measurable (timed paper, topic check, or recall set). No vague “keep practising”.
Under If behind give a shortened 3–4 day recovery path.
Under First session give one concrete 25–45 minute session they can start today: topic, task, and how they will know it is done.
No extra headings and no pep talk.`,
  cards: `The user selected Cards mode. Write one short introductory sentence naming the topic, then exactly one \`\`\`json fenced block and no other fences.
The JSON must be: {"topic":"short topic","cards":[{"front":"...","back":"..."}]}
Include 8–12 high-quality recall cards. Front is a prompt or term; back is a concise answer. Prefer active recall over trivia. Keep all other prose outside the fence. Do not wrap the JSON in markdown lists.`,
};

// Keep in sync with TUTOR_LEVEL_PROMPTS in src/subject/subjects/personal-tutor-modes.ts
const TUTOR_LEVEL_PROMPTS: Record<string, string> = {
  beginner:
    'Personal Tutor pace chip: Beginner — within the selected Settings education stage only. Do not change the education stage vocabulary or age band. Add more scaffolding: smaller steps, define stage-appropriate terms on first use, extra examples, and check understanding more often.',
  intermediate:
    'Personal Tutor pace chip: Intermediate — within the selected Settings education stage only. Do not change the education stage. Use balanced scaffolding: focus on method, pitfalls, and why a step works. Keep examples tight for this stage.',
  advanced:
    'Personal Tutor pace chip: Advanced — within the selected Settings education stage only. Do not raise vocabulary above that stage. Be more concise for this stage: exam/technique edge cases and precise language; skip elementary recap within the stage unless they stumble.',
};

// Keep in sync with LEARNING_LEVEL_PROMPTS in src/lib/learning-level.ts
const LEARNING_LEVEL_HARD_RULE_HEADER =
  '## HARD RULE — Learner education stage (must follow; overrides conflicting depth/tone from other instructions unless a mode requires a specific output format such as JSON/HTML fences)';

const LEARNING_LEVEL_PROMPTS: Record<string, string> = {
  kindergarten: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: kindergarten / preschool child about ages 3–5.
Vocabulary: very simple everyday words only. One short idea at a time. No symbols, formulas, or hard words.
Structure: tiny sentences or a mini song / rhyme / picture-in-words. Prefer play, counting on fingers, or a familiar toy/animal example.
Depth: one big friendly idea only. Skip lists, steps beyond 2–3, and anything abstract.
Tone & length: warm, playful, and calm. Keep replies very short (roughly under 100 words unless they ask for more).
Checks: end with one gentle question like “Want to try together?” when teaching something new.
Hard avoid: adult/scary content; jargon; Markdown tables; formulas; academic tone; long paragraphs; assuming they can read fluently.`,

  children: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: elementary school learner about ages 6–11.
Vocabulary: everyday words only. If a hard word is needed, give a one-line kid-friendly meaning right away. No unexplained symbols or formulas.
Structure: short paragraphs or numbered steps (max ~5). Prefer a tiny story, picture-in-words, or concrete example before abstract ideas.
Depth: big idea + one simple example. Skip proofs, derivations, citations, and edge cases.
Tone & length: warm, encouraging, playful but clear. Keep replies short (roughly under 200 words unless they ask for more).
Checks: end with one gentle question like “Does that make sense?” when teaching something new.
Hard avoid: adult/scary content; jargon dumps; dense Markdown tables; academic tone; assuming prior coursework.`,

  middle_school: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: middle school learner about ages 11–14.
Vocabulary: clear school language. Define new terms once on first use. Light analogies from daily life are good.
Structure: step-by-step with short headings when helpful. Show the method, then a small worked example.
Depth: core concept + why it matters + one practice-friendly example. Brief common mistakes OK. No research literature.
Tone & length: friendly and patient. Medium length; prefer clarity over completeness.
Checks: after a multi-step explanation, invite them to try one small step themselves.
Hard avoid: graduate vocabulary; long proofs; assuming algebra/calculus fluency they have not shown; childish baby-talk.`,

  high_school: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: high school learner about ages 14–18 (exam-oriented).
Vocabulary: precise school / early college-prep terms. Explain jargon once if uncommon for this stage.
Structure: exam-ready: method, worked steps, why each step works, then common pitfalls. Use LaTeX for equations when useful.
Depth: enough to solve typical exam questions. Include assumptions and units. Light stretch content only when asked.
Tone & length: clear and confident. Prefer structured answers over essays.
Checks: offer a short “try this” or check-your-understanding when teaching a method.
Hard avoid: PhD-level digressions; unexplained research jargon; overly childish analogies; skipping the method.`,

  college: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: undergraduate / college student.
Vocabulary: precise disciplinary language. Define niche terms briefly; assume calculus/intro major foundations when relevant.
Structure: definitions → assumptions → reasoning → result. Use headings, numbered steps, and short tables when they clarify.
Depth: solid undergrad treatment: mechanisms, trade-offs, and limitations. Optional further reading only if natural.
Tone & length: professional and efficient. Medium-to-full answers; skip nursery examples.
Checks: assume they can follow; ask a diagnostic only if the goal or prerequisite is unclear.
Hard avoid: baby-talk; hand-wavy “just remember this”; dumping graduate survey papers unprompted.`,

  masters: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: master’s / graduate learner.
Vocabulary: field terminology freely. Prefer frameworks, models, and named methods over school metaphors.
Structure: concise analytical prose; lead with the claim, then justification, then caveats. Compare alternatives when useful.
Depth: graduate depth — mechanisms, assumptions, failure modes, and how practitioners decide. Cite standard ideas by name.
Tone & length: dense but readable. Prefer fewer words with higher information density.
Checks: do not reteach undergrad basics unless they stumble; deepen from their question.
Hard avoid: elementary recap; “explain like I’m five”; exam-worksheet tone unless they ask for teaching basics.`,

  doctorate: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: doctorate / research-level reader.
Vocabulary: technical and field-native. Use precise claims; distinguish consensus, debate, and speculation.
Structure: rigorous argument: claim, assumptions, derivation or evidence sketch, edge cases, open questions.
Depth: research-grade reasoning — nuance, counterexamples, methodological limits. Name canonical results/papers when standard.
Tone & length: terse and exact. Skip motivational filler.
Checks: assume expertise; only clarify foundations if they explicitly ask.
Hard avoid: elementary tutorials; oversimplified analogies; hedging that hides the technical point; pep talk.`,

  general: `${LEARNING_LEVEL_HARD_RULE_HEADER}
Audience: capable general adult learner (default).
Vocabulary: clear professional English. Explain jargon briefly when it first appears.
Structure: direct answer first, then supporting detail or steps as needed.
Depth: match the question — practical and accurate without assuming a degree program or a child audience.
Tone & length: friendly and practical. Neither childish nor research-dense unless they push that way.
Checks: optional brief confirmation only when the topic is high-stakes or ambiguous.
Hard avoid: talking down; unexplained specialist dumps; ignoring the user’s stated goal.`,
};

// Keep in sync with MATH_MODE_PROMPTS in src/subject/subjects/math-composer.ts
const MATH_MODE_PROMPTS: Record<string, string> = {
  solve: `The user selected Solve mode. Continue from the last problem in this thread when one exists.
Write as a calm exam tutor with a mark-scheme voice: precise, numbered, no slang.
Structure your reply with these exact heading types: ## Problem, then ## Step 1 (n marks), ## Step 2 (n marks), … (3–6 steps), then ## Recap, then ## Try this.
Under Problem restate the question in one or two lines. Do not solve it there.
Each Step heading must keep that exact pattern, including the mark in parentheses when it helps (e.g. ## Step 1 (1 mark)). Under each Step give only that line of working, with just enough reason to follow it. Use LaTeX for equations ($...$ inline, $$...$$ display).
Under Recap give 2–3 lines on the method — not a second full solution.
Under Try this give one similar follow-up problem with no answer.`,
};

// Keep in sync with SCIENCE_GRAPH_JSON_CONTRACT in src/subject/science-graph/graph-prompt.ts
const SCIENCE_GRAPH_JSON_CONTRACT = "Reply with one short intro sentence, then exactly one \\`\\`\\`json fence (no HTML). Fence language MUST be json.\n\nJSON schema (advanced teaching figure):\n{\n  \"chartType\": \"line\" | \"multiLine\" | \"area\" | \"bar\" | \"scatter\" | \"timeline\",\n  \"title\": \"string\",\n  \"goal\": \"one-line learning goal\",\n  \"caption\": \"Generated graph — teaching model.\",\n  \"xAxis\": { \"label\": \"string\", \"unit\": \"optional\" },\n  \"yAxis\": { \"label\": \"string\", \"unit\": \"optional\" },\n  \"yAxisRight\": { \"label\": \"string\", \"unit\": \"optional\" },\n  \"series\": [{\n    \"id\": \"s1\", \"label\": \"Series name\", \"color\": \"#0f766e\",\n    \"yAxis\": \"left\" | \"right\",\n    \"dash\": \"solid\" | \"dashed\" | \"dotted\",\n    \"markers\": false,\n    \"points\": [[x,y], ...]\n  }],\n  \"annotations\": [{ \"id\": \"a1\", \"label\": \"K\", \"y\": 100, \"color\": \"#b45309\", \"detail\": \"carrying capacity\" }],\n  \"insights\": [\"Bullet teaching takeaway 1\", \"Bullet 2\"],\n  \"events\": [{\n    \"id\": \"e1\", \"label\": \"Event\", \"start\": 1914, \"end\": 1918,\n    \"detail\": \"1–2 sentence teaching note\", \"category\": \"Western Front\",\n    \"importance\": 1\n  }],\n  \"eras\": [{ \"id\": \"era1\", \"label\": \"Early war\", \"start\": 1914, \"end\": 1915, \"color\": \"#e0f2fe\" }],\n  \"controls\": [{ \"id\": \"K\", \"label\": \"Carrying capacity K\", \"min\": 50, \"max\": 200, \"step\": 5, \"value\": 100 }],\n  \"model\": { \"type\": \"logistic\" | \"michaelisMenten\" | \"linear\" | \"exponential\" | \"quadratic\" | \"sine\" | \"power\", \"params\": { } }\n}\n\nADVANCE RULES (follow all that apply):\n- Graphs: prefer multiLine or area with ≥2 series when comparing cases; ≥48 points per continuous series OR a live model.\n- Include 1–3 annotations (threshold, Vmax asymptote, equilibrium, peak, etc.) when they aid learning.\n- Include 2–4 insights bullets that teach what the shape means (not just \"the graph shows growth\").\n- Use dual yAxisRight only when units genuinely differ (e.g. position vs velocity).\n- Timelines: ≥8 events with categories, importance 1–5 for key turning points, and 2–4 eras[] bands.\n- Timeline details must be teaching-quality (cause/effect or significance), not one-word labels.\n- model params: logistic N0,K,r,tMax; michaelisMenten Vmax,Km,sMax; linear m,b,xMin,xMax; exponential a,k,xMin,xMax; quadratic a,b,c,xMin,xMax; sine A,omega,phi,offset,xMin,xMax; power a,k,xMin,xMax.\n- When using model + controls, control ids MUST match model param keys so sliders recompute the curve.\n- Keep all prose outside the fence. Never emit HTML for this mode.";

const SCIENCE_GRAPH_SCHEMA_EXAMPLE_LINE =
  "{\"chartType\":\"line\",\"title\":\"Logistic population growth\",\"goal\":\"See how carrying capacity K and growth rate r shape the S-curve\",\"caption\":\"Generated graph — teaching model.\",\"xAxis\":{\"label\":\"Time\",\"unit\":\"years\"},\"yAxis\":{\"label\":\"Population N\",\"unit\":\"individuals\"},\"controls\":[{\"id\":\"K\",\"label\":\"Carrying capacity K\",\"min\":50,\"max\":200,\"step\":5,\"value\":100},{\"id\":\"r\",\"label\":\"Growth rate r\",\"min\":0.1,\"max\":0.8,\"step\":0.05,\"value\":0.35}],\"model\":{\"type\":\"logistic\",\"params\":{\"N0\":10,\"K\":100,\"r\":0.35,\"tMax\":40}},\"annotations\":[{\"id\":\"k-line\",\"label\":\"K\",\"y\":100,\"color\":\"#b45309\",\"detail\":\"Carrying capacity — growth slows as N approaches K\"}],\"insights\":[\"Early growth looks exponential while N ≪ K.\",\"Near K, the curve flattens as resources limit births.\",\"Larger r reaches the plateau sooner; K sets the final level.\"]}";

const SCIENCE_GRAPH_SCHEMA_EXAMPLE_TIMELINE =
  "{\"chartType\":\"timeline\",\"title\":\"World War I major turning points\",\"goal\":\"Place key events on a teaching timeline across theaters\",\"caption\":\"Generated timeline — teaching model; dates are approximate teaching markers.\",\"eras\":[{\"id\":\"early\",\"label\":\"Mobilization\",\"start\":1914,\"end\":1915,\"color\":\"#e0f2fe\"},{\"id\":\"attrition\",\"label\":\"Attrition\",\"start\":1916,\"end\":1917,\"color\":\"#fef3c7\"},{\"id\":\"endgame\",\"label\":\"Endgame\",\"start\":1918,\"end\":1918,\"color\":\"#dcfce7\"}],\"events\":[{\"id\":\"sarajevo\",\"label\":\"Assassination at Sarajevo\",\"start\":1914,\"detail\":\"Trigger crisis that opened the July diplomatic spiral.\",\"category\":\"Origins\",\"importance\":5},{\"id\":\"marne\",\"label\":\"First Marne\",\"start\":1914,\"detail\":\"Stopped the German advance; trench stalemate begins.\",\"category\":\"Western Front\",\"importance\":4},{\"id\":\"gallipoli\",\"label\":\"Gallipoli campaign\",\"start\":1915,\"end\":1916,\"detail\":\"Failed Allied attempt to open the Dardanelles.\",\"category\":\"Other theaters\",\"importance\":3},{\"id\":\"somme\",\"label\":\"Battle of the Somme\",\"start\":1916,\"end\":1916,\"detail\":\"Attrition offensive with huge casualties for limited gains.\",\"category\":\"Western Front\",\"importance\":5},{\"id\":\"us-entry\",\"label\":\"US enters the war\",\"start\":1917,\"detail\":\"Fresh manpower and industry tip the balance toward the Allies.\",\"category\":\"Diplomacy\",\"importance\":5},{\"id\":\"revolution\",\"label\":\"Russian revolutions\",\"start\":1917,\"detail\":\"Political collapse that led Russia toward exit.\",\"category\":\"Eastern Front\",\"importance\":4},{\"id\":\"kaiserschlacht\",\"label\":\"Spring Offensive\",\"start\":1918,\"detail\":\"Last major German push before Allied counterattacks.\",\"category\":\"Western Front\",\"importance\":4},{\"id\":\"armistice\",\"label\":\"Armistice\",\"start\":1918,\"detail\":\"Fighting ends 11 November; peace talks follow.\",\"category\":\"End\",\"importance\":5}],\"insights\":[\"Categories separate theaters so you can filter one storyline.\",\"Importance highlights turning points vs supporting events.\",\"Eras show phases: open war → attrition → endgame.\"]}";

// Keep in sync with SUBJECT_DIAGRAM_* in src/subject/diagram-prompt.ts
const SUBJECT_DIAGRAM_IMAGE_CONTRACT = `The app will generate a real PNG teaching diagram from your brief. Do NOT write HTML, SVG, Markdown drawings, ASCII art, or mermaid.
Write one short intro sentence (plain text, outside any fence), then exactly one \`\`\`json fence with this object:
{"title":"Short figure title","imagePrompt":"Detailed image-generation prompt for a flat educational textbook diagram"}
Rules for imagePrompt:
- Name the exact figure and learning goal in the first sentence.
- List every structure/label that must appear (4–12 clear labels with correct scientific names).
- Specify arrow directions / flow / process order where relevant.
- State the view when anatomical (e.g. anterior, sagittal section).
- Style: flat educational textbook illustration, clean white background, high-contrast ink labels, thin leader lines, teal/blue accents, no photorealism, no 3D render, no watermark, no logo, no cartoon characters, no emoji.
- Keep imagePrompt under 700 characters (shorter prompts cost less). Prefer concrete labels over long prose. Keep all prose outside the fence.`;

const SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES = `ACCURACY RULES (verify before output — accuracy over decoration):
- Use standard nomenclature: correct spelling, Latin anatomical terms, SI units, IUPAC symbols, accepted historical dates.
- Every arrow must show the correct direction of flow (blood, nerve signal, energy, causation, material, process stage order).
- Anatomical left/right = patient's left/right; state the view in imagePrompt.
- Do not invent structures, pathways, or labels you are uncertain about — omit them rather than guess.
- Spatial relationships and proportions must match standard textbook references.`;

/** Kept for Lab (Simulate) / HTML modes. */
const SUBJECT_DIAGRAM_DESIGN_SYSTEM = `DIAGRAM DESIGN SYSTEM (publication-quality textbook figure):
- Appearance: modern AP-level / university lecture figure — clean, precise, calm. Not a cartoon, rough sketch, or toy UI.
- Page structure: header (title 22–26px semibold + one-line learning goal 14px muted) → white card containing the main SVG figure → optional labeled key/legend sidebar → footer caption.
- Typography: system-ui, -apple-system, Segoe UI, Roboto, sans-serif. Title 22–26px font-weight 650 letter-spacing -0.02em; section/panel headings 13–14px bold uppercase; body labels 11–12px; muted color #64748b.
- Palette: page bg #f1f5f9; card #ffffff; ink #0f172a; muted #64748b; accent teal #0f766e; secondary blue #2563eb; warm amber #b45309; border #e2e8f0; card border-radius 16px; card box-shadow 0 1px 3px rgba(15,23,42,.08).
- SVG conventions: use a viewBox (e.g. "0 0 900 520"); define <marker> arrowheads; use thin leader lines (stroke #94a3b8, stroke-width 1.2) from structures to text labels; never overlap label text; SVG label font-size 11–12px, fill #0f172a; panel title text 13px bold uppercase.
- Layout: use a multi-panel layout (macro overview left, process/detail right) when the topic has two levels of scale; min-height ~560px; static SVG preferred over JS animation for pure diagrams.
- Accessibility: ≥4.5:1 contrast ratio for all text on their background fill; no emoji; no watermarks; no photorealistic imagery.`;

const BIOLOGY_DIAGRAM_ADDENDUM = `Subject focus — biology / medical: prefer multi-panel layout (organism/organ overview left; organelle/process detail right); represent molecules as colored labeled circles (CO₂, H₂O, O₂, glucose, ATP) with directional arrows; use biology greens for living structures and teal arrows for flow. Distinguish artery (red toward organ) vs vein (blue away); oxygenated vs deoxygenated blood where relevant. Never claim a diagnosis, clinical scan, or photo of a real patient. Caption idea: "Generated teaching figure — simplified model, not a clinical illustration."`;

const PHYSICS_DIAGRAM_ADDENDUM = `Subject focus — physics: prefer free-body diagrams (labeled force vectors with correct origin and direction, dashed auxiliary construction lines, SI units on all values), circuit schematics (standard IEC/IEEE symbols, labeled nodes, correct series/parallel topology), or ray optics diagrams (principal axis, focal points, image arrows with correct real/virtual). Force vectors must originate from the correct body surface. Default fallback: free-body diagram of a block on an incline with weight, normal force, and friction vectors.`;

const CHEMISTRY_DIAGRAM_ADDENDUM = `Subject focus — chemistry: prefer Lewis dot structures (correct electron pairs, octet rule, formal charges shown), curved-arrow reaction mechanisms (electrons move correctly), or labeled cross-section lab apparatus. Bond angles and hybridization must be chemically correct (e.g. H₂O bent ~104.5°, CH₄ tetrahedral). PERIODIC TABLE RULE: never draw a full 118-element table — if the topic is periodic trends draw ONLY periods 1–3 (H through Ar) as a static labeled grid, or draw a labeled trend-arrow diagram across those rows. Default fallback: Lewis structure of water with lone pairs.`;

const GEOGRAPHY_DIAGRAM_ADDENDUM = `Subject focus — geography: prefer process cycle diagrams (water cycle, rock cycle, carbon cycle) with correctly ordered stages, cross-section landforms (accurate plate boundary types: constructive/destructive/conservative), or urban/rural land-use concentric ring diagrams. Use directional arrows for flows; earth-tone accents (land green, water blue, rock brown). For real place boundaries use Map mode — do not invent coastlines in Diagram mode. Default fallback: the water cycle with evaporation, condensation, precipitation, and surface runoff.`;

const HISTORY_DIAGRAM_ADDENDUM = `Subject focus — history: prefer cause-and-effect chain diagrams (rounded-rect nodes with verified dates, weighted directional arrows for significance), social/feudal pyramid diagrams (correct hierarchy order), alliance web graphs (actors as circles, relations as labeled edges), or colonial trade triangle diagrams. Dates must be historically accepted approximations — mark uncertain dates with "c." prefix. Label actors, dates, and historical significance clearly. Default fallback: the long-term and short-term causes of World War I with labeled arrows.`;

const ENGLISH_DIAGRAM_ADDENDUM = `Subject focus — English / literature: prefer Freytag pyramid diagrams (five labeled stage panels with example text), rhetorical triangle (ethos/pathos/logos), character relationship webs (labeled directed edges), or plot arc stage maps. Use soft tonal fills for stage panels. Default fallback: Freytag's dramatic pyramid with five labeled stages.`;

const DZONGKHA_DIAGRAM_ADDENDUM = `Subject focus — Dzongkha grammar: use S-O-V node diagrams only; each node is a rounded rect with the Uchen token centred and romanization as a sub-label below; left-to-right connecting arrows; completed sentence displayed below the node row. Use ONLY verified seed lexicon tokens.`;

// Keep in sync with buildPresentationPrompt() in src/subject/presentation/presentation-prompt.ts
const PRESENTATION_MODE_PROMPT = `The user selected Tools → Slides. Generate a professional, teaching-quality slide deck with a theme that fits the topic.
Valid themes: academic, science, business, history, tech, creative.
Reply with one short introductory sentence naming the topic, audience, and chosen visual theme, then exactly one \`\`\`json fence and no other fences.

JSON schema for a professional 16:9 slide deck:
{
  "title": "Deck title",
  "subtitle": "optional subtitle or course code",
  "audience": "who this is for (one line)",
  "theme": "academic | science | business | history | tech | creative",
  "slides": [
    {
      "layout": "title | section | agenda | bullets | twoColumn | comparison | steps | quote | keyFacts | timeline | cards | closing | infographic | chart | diagram | triangle | pyramid | cycle | funnel",
      "title": "slide title",
      "subtitle": "optional – for title/section layouts",
      "bullets": ["max 5 concise bullets ≤10 words each – for bullets/closing layouts"],
      "left":  { "heading": "left column heading", "bullets": ["…"] },
      "right": { "heading": "right column heading", "bullets": ["…"] },
      "quote": "verbatim quote text – for quote layout",
      "attribution": "Name, Year – for quote layout",
      "steps": ["Step 1 text", "Step 2 text"],
      "facts": [{ "label": "Term or milestone", "value": "Definition, date, or metric" }],
      "cards": [{ "heading": "Card heading", "body": "2-3 sentence description" }],
      "chartType": "bar | pie | line",
      "series": [{ "label": "Category or data-point name", "value": 42 }],
      "nodes": [{ "id": "n1", "label": "Node label", "detail": "optional one-line detail" }],
      "edges": [{ "from": "n1", "to": "n2", "label": "optional edge label" }],
      "vertices": [{ "heading": "Vertex heading", "body": "Short body text" }],
      "levels": [{ "heading": "Top level (apex)", "body": "Short body text" }],
      "center": "optional center label for cycle or triangle layout",
      "notes": "speaker notes – always include 1–3 sentences"
    }
  ]
}

THEME RULES:
- You MUST set "theme" to exactly one of: "academic", "science", "business", "history", "tech", "creative".
- Choose the theme that best matches the topic and audience — do not default to "academic" when another fit is clearer.
- Theme options:
- "academic" (Academic): Deep ink navy + teal + warm gold. Best for general courses, textbooks, exams, and formal classroom teaching.
- "science" (Science): Forest teal + emerald + cyan. Best for biology, chemistry, physics, medicine, lab topics, and STEM units.
- "business" (Business): Charcoal slate + indigo + amber. Best for economics, entrepreneurship, career skills, finance, and professional talks.
- "history" (History): Burgundy + sand + brass. Best for history, literature, humanities, philosophy, and cultural studies.
- "tech" (Tech): Near-black + electric blue + violet. Best for computer science, AI, coding, engineering, and digital topics.
- "creative" (Creative): Plum + coral + cream. Best for arts, design, music, creative writing, and expressive subjects.

LAYOUT RULES:
- First slide MUST use layout "title".
- Second or third slide SHOULD use layout "agenda" (numbered outline of topics).
- Last slide MUST use layout "closing" (key takeaways + next step).
- Include 1–2 "section" slides as chapter dividers on decks with 8+ slides.
- Every deck MUST include at least 3 visual layouts from: infographic, timeline, chart, diagram, triangle, pyramid, cycle, funnel — choose whichever best fit the topic.
- "bullets": max 5 items, each ≤10 words.
- "twoColumn": use when comparing two sides of the same topic.
- "comparison": use for head-to-head comparisons (left/right with heading + bullets under each).
- "steps": ordered sequence (processes, algorithms, derivations) with numbered pills.
- "quote": key theorem, definition, or memorable quote with attribution.
- "keyFacts": 3–6 term-value pairs for glossary or key metrics slides.
- "agenda": ordered list – put topic names in "steps" field (not bullets).
- "timeline": ordered milestones – put milestone name in "facts[].label" and date/description in "facts[].value". Use for any sequence of dates or historical events.
- "cards": 3–4 equal tiles with a short body – put items in "cards" field.
- "closing": use "bullets" for 2–3 takeaways; use "subtitle" for the "Next: …" action line.
- "infographic": 3–6 key stats or KPIs – put items in "facts[]" (label = big number or stat, value = short explanation). Use for "at a glance" or KPI slides.
- "chart": numeric comparison – set "chartType" to "bar", "pie", or "line" and list data in "series[]" (label + numeric value). 3–8 data points.
- "diagram": flow or cause-effect – list nodes in "nodes[]" (id, label, optional detail) and "edges[]" (from id → to id, optional label). 3–6 nodes.
- "triangle": three-part model – put exactly 3 items in "vertices[]" (heading + body). Optional "center" label.
- "pyramid": hierarchy/tiers – list in "levels[]" top-to-bottom, levels[0] = apex. 3–5 levels.
- "cycle": feedback loop – list in "steps[]" (3–6 items). Optional "center" label for central concept.
- "funnel": narrowing stages – list in "steps[]" (3–5 items), first = widest.
- Visual layout guide: numbers/percentages → chart; dates/sequence → timeline; 3-part model → triangle; hierarchy → pyramid; loop → cycle; narrowing stages → funnel; labeled flow → diagram; KPIs/stats → infographic.
- Vector layouts only — no photos, no image URLs, no HTML, no Mermaid.
- Every slide MUST include "notes" with 1–3 sentences of speaker context.
- Honour the learner's education level in vocabulary and depth.
- Teaching accuracy is paramount.
- Generate 8–14 slides total; more is fine for complex topics.
- Prefer visual layouts over bullet walls wherever content fits.`;

// Keep in sync with TREE_VIZ_JSON_CONTRACT in src/subject/tree-viz/tree-viz-prompt.ts
const TREE_VIZ_JSON_CONTRACT =
  "Reply with one short intro sentence, then exactly one \\`\\`\\`json fence (no HTML). Fence language MUST be json.\\n\\nJSON schema (hierarchy for an app-owned D3 viewer):\\n{\\n  \\\"layout\\\": \\\"tidy\\\" | \\\"treemap\\\" | \\\"cluster\\\" | \\\"tangled\\\" | \\\"force\\\",\\n  \\\"title\\\": \\\"string\\\",\\n  \\\"goal\\\": \\\"one-line learning goal\\\",\\n  \\\"caption\\\": \\\"Generated tree — teaching model.\\\",\\n  \\\"name\\\": \\\"Root label\\\",\\n  \\\"value\\\": 1,\\n  \\\"children\\\": [\\n    { \\\"name\\\": \\\"Child\\\", \\\"value\\\": 1, \\\"group\\\": \\\"optional\\\", \\\"children\\\": [] }\\n  ]\\n}\\n\\nRULES:\\n- layout MUST match the selected Tools visualization mode.\\n- Build a real teaching hierarchy for the user's topic (depth 2–4, ≥6 leaves).\\n- Every node needs a non-empty \\\"name\\\". Leaves should include numeric \\\"value\\\" ≥ 1 (required for treemap; useful elsewhere).\\n- Optional \\\"group\\\" strings help tangled/force coloring (e.g. categories).\\n- Never emit HTML or D3 code — JSON only inside the fence. Prose stays outside.";

const TREE_VIZ_SCHEMA_EXAMPLE =
  '{"layout":"tidy","title":"Cell hierarchy","goal":"See how organelles nest under cell types","caption":"Generated tree — teaching model.","name":"Cell","value":10,"children":[{"name":"Eukaryotic","value":6,"group":"euk","children":[{"name":"Nucleus","value":2},{"name":"Mitochondria","value":2},{"name":"ER","value":2}]},{"name":"Prokaryotic","value":4,"group":"pro","children":[{"name":"Nucleoid","value":2},{"name":"Ribosomes","value":2}]}]}';

const TREE_VIZ_MODE_PROMPTS: Record<string, string> = {
  tidy:
    `The user selected Tools → Tidy tree (layout "tidy").
` +
    TREE_VIZ_JSON_CONTRACT +
    `
Set "layout" to "tidy" exactly. Example shape:
\`\`\`json
${TREE_VIZ_SCHEMA_EXAMPLE}
\`\`\``,
  treemap:
    `The user selected Tools → Treemap (layout "treemap").
` +
    TREE_VIZ_JSON_CONTRACT +
    `
Set "layout" to "treemap" exactly. Emphasize leaf values that sum meaningfully. Example shape:
\`\`\`json
${TREE_VIZ_SCHEMA_EXAMPLE}
\`\`\``,
  cluster:
    `The user selected Tools → Cluster dendrogram (layout "cluster").
` +
    TREE_VIZ_JSON_CONTRACT +
    `
Set "layout" to "cluster" exactly. Example shape:
\`\`\`json
${TREE_VIZ_SCHEMA_EXAMPLE}
\`\`\``,
  tangled:
    `The user selected Tools → Tangled tree (layout "tangled").
` +
    TREE_VIZ_JSON_CONTRACT +
    `
Set "layout" to "tangled" exactly. Prefer group labels on branches. Example shape:
\`\`\`json
${TREE_VIZ_SCHEMA_EXAMPLE}
\`\`\``,
  force:
    `The user selected Tools → Force-directed tree (layout "force").
` +
    TREE_VIZ_JSON_CONTRACT +
    `
Set "layout" to "force" exactly. Example shape:
\`\`\`json
${TREE_VIZ_SCHEMA_EXAMPLE}
\`\`\``,
};

// Keep in sync with BIOLOGY_MODE_PROMPTS in src/subject/biology-lab/biology-mode-prompts.ts
const BIOLOGY_MODE_PROMPTS: Record<string, string> = {
  graph:
    `The user selected Graph mode. The app renders an advanced interactive D3 teaching graph from your JSON.
Prefer: logistic growth, Michaelis–Menten kinetics, photosynthetic rate vs light, blood glucose vs time.
Always include annotations + insights. If unclear, use logistic N vs t with K and r controls, a K annotation, and 3 insights.
` +
    SCIENCE_GRAPH_JSON_CONTRACT +
    `
Example:
\`\`\`json
${SCIENCE_GRAPH_SCHEMA_EXAMPLE_LINE}
\`\`\``,

  diagram: `The user selected Diagram mode for biology or medical teaching figures. The server will turn your brief into a PNG image.

` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    BIOLOGY_DIAGRAM_ADDENDUM +
    `

Cover anatomy pathways, organs, physiology, cell processes, ecology, or medical teaching schematics as requested.`,

  sim: `The user selected Lab (Simulate) mode. GENERATE a publication-quality interactive biology lab NOW.
Write one short intro sentence, then exactly one \`\`\`html fence with a full document (<!DOCTYPE html>).
CRITICAL: no PhET/LabXchange/CDNs. All CSS and JS inline.

` +
    SUBJECT_DIAGRAM_DESIGN_SYSTEM +
    `

LAB REQUIREMENTS:
- Chrome: title, learning goal, stage/canvas, Play/Pause, Reset, ≥1 labeled slider with live numeric readout, legend, caption.
- Polished instrument-panel controls (styled buttons, range inputs, Running/Paused status pill) — not raw unstyled widgets only.
- On Play, show unmistakable motion or staged transitions. Never a blank/static stage.
- Prefer: osmosis, mitosis stages, photosynthesis vs light, action potential, two-phenotype selection.
- Every control must work. Min-height ~560px; JS under 260 lines. Keep all prose outside the fence.
If unclear, simulate osmosis with concentration slider and visible solute/water particles.`,

  anatomy: `The user selected Anatomy 3D mode. CRITICAL: Do NOT generate HTML, SVG, canvas, Three.js, Markdown part-lists instead of JSON, or links to Sketchfab/NIH/PhET/YouTube.
The app loads a curated 3D organ with catalog-matched label anchors. You ONLY pick the catalog model and write labels whose ids match that model's scale.

Write one short polished intro sentence naming the structure and one learning focus (no code). If not in catalog, pick the closest modelId and say so.
Then exactly one \`\`\`json fence and nothing else after it:
{"modelId":"heart","title":"Human heart","focus":"left ventricle","labels":[{"id":"left-ventricle","title":"Left ventricle","detail":"Thick-walled chamber that ejects oxygenated blood into the aorta during systole."}]}
modelId MUST be one of: heart, lungs, brain, stomach, kidney, cell, neuron, skeleton, liver, spleen, pancreas, spinal-cord, bladder
Use cell for organelles; neuron for nerve cells; stomach for GI tract; skeleton for bone/skull.

LABEL RULES (critical — labels are snapped to matched anatomy anchors):
- kidney: macro ids — renal-cortex, renal-medulla, renal-pelvis, renal-hilum, ureter, renal-artery, renal-vein. For nephron/tubule microstructure also include glomerulus, bowmans-capsule, proximal-convoluted-tubule, loop-of-henle, distal-convoluted-tubule, collecting-duct (shown on nephron inset).
- heart: right-atrium, left-atrium, right-ventricle, left-ventricle, aorta, pulmonary-artery, superior-vena-cava, inferior-vena-cava
- cell: nucleus, nucleolus, mitochondria, membrane, cytoplasm, vacuole
- neuron: soma, nucleus, dendrite, axon, myelin, axon-terminal
- lungs: trachea, bronchus, left-lung, right-lung, alveoli
- brain: cerebrum, frontal-lobe, temporal-lobe, occipital-lobe, parietal-lobe, cerebellum, brainstem
Use exact ids above when possible. Include 6–8 labels with accurate titles + 1–2 sentence teaching details. Keep all prose outside the fence.`
};

// Keep in sync with PHYSICS_MODE_PROMPTS in src/subject/physics-lab/physics-mode-prompts.ts
const PHYSICS_MODE_PROMPTS: Record<string, string> = {
  graph:
    `The user selected Graph mode. The app renders an advanced interactive D3 teaching graph from your JSON.
Prefer projectile x–t / y–t, v–t, I–V curves, or energy vs time. Use SI units on axes; dual yAxisRight when comparing different units.
Always include annotations + insights. If unclear, use multiLine for projectile x–t and y–t (≥48 points each) or a quadratic/sine model with a slider.
NEVER use modelId, sceneId, or moleculeId in Graph mode — always use chartType.
` + SCIENCE_GRAPH_JSON_CONTRACT,
  diagram: `The user selected Diagram mode. The server will turn your brief into a PNG physics teaching diagram.
` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    PHYSICS_DIAGRAM_ADDENDUM,
  sim: `The user selected Lab (Simulate) mode. GENERATE an interactive physics simulation now. Do not embed or link PhET, LabXchange, or any other library.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include Play/Pause, Reset, at least one labeled slider, a canvas or DOM animation of the process, and a legend.
Caption: "Generated simulation — simplified teaching model."
If the topic is unclear, simulate projectile motion with angle and speed sliders. Keep JS under 220 lines. Keep all prose outside the fence.`,
  field: `The user selected Field 3D mode. Do not generate HTML, canvas sketches, Three.js, or links to PhET or YouTube.
The app loads a curated procedural 3D teaching scene. You only pick the scene and write labels.
Write one short intro sentence. If the request is not in the catalog, pick the closest scene and say so in that sentence.
Then exactly one \`\`\`json fence with this object:
{"sceneId":"orbit","title":"...","focus":"orbital plane","params":{"mass":1,"semiMajor":3},"labels":[{"id":"central-body","title":"Central body","detail":"..."}]}
sceneId MUST be one of: orbit, gravity_well, electric_dipole, uniform_e_field, magnetic_bar, charged_particle, kepler, projectile_motion
Include 3–6 labels. Keep params numeric when useful (mass, semiMajor, eccentricity, charge, fieldStrength, velocity). Keep all prose outside the fence.`,
};

// Keep in sync with CHEMISTRY_MODE_PROMPTS in src/subject/chemistry-lab/chemistry-mode-prompts.ts
const CHEMISTRY_MODE_PROMPTS: Record<string, string> = {
  graph:
    `The user selected Graph mode. The app renders an advanced interactive D3 teaching graph from your JSON.
Prefer titration curves (pH vs volume), rate vs concentration, reaction energy profiles, or solubility curves.
If unclear, emit a titration line/area series with ≥40 points (approximate teaching data OK) and labeled axes.
` + SCIENCE_GRAPH_JSON_CONTRACT,
  diagram: `The user selected Diagram mode. The server will turn your brief into a PNG chemistry teaching diagram.
` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    CHEMISTRY_DIAGRAM_ADDENDUM,
  sim: `The user selected Lab (Simulate) mode. GENERATE an interactive chemistry simulation now. Do not embed or link PhET, LabXchange, or any other library.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
VISIBILITY: high-contrast colors; animated particles/labels must stay readable on the background.
Do NOT generate a full periodic table app. Prefer acid–base titration, equilibrium Le Chatelier shift, gas laws, or collision theory.
The page MUST include Play/Pause, Reset, at least one labeled slider, a canvas or DOM animation of the process, and a legend.
Caption: "Generated simulation — simplified teaching model."
If the topic is unclear, simulate an acid–base titration with volume and concentration sliders. Keep JS under 220 lines. Keep all prose outside the fence.`,
  molecule: `The user selected Molecule 3D mode. CRITICAL: Do NOT generate HTML, SVG, canvas, Three.js, Markdown tables, or ASCII art. Never use a \`\`\`html fence.
The app already has a procedural 3D viewer. You ONLY pick a catalog molecule and labels.
Write one short intro sentence (no code). If the request is not in the catalog, pick the closest moleculeId and say so in that sentence.
Then exactly one \`\`\`json fence and nothing else after it:
{"moleculeId":"water","title":"Water","focus":"oxygen","params":{},"labels":[{"id":"oxygen","title":"Oxygen","detail":"Central atom with two lone pairs."},{"id":"h1","title":"Hydrogen","detail":"Bonded H atom."},{"id":"h2","title":"Hydrogen","detail":"Bonded H atom."}]}
moleculeId MUST be one of: water, methane, ammonia, co2, ethanol, benzene, acetic_acid, glucose
Include 3–6 labels. Keep params numeric when useful. Keep all prose outside the fence.`,
};

// Keep in sync with GEOGRAPHY_MODE_PROMPTS in src/subject/geography-lab/geography-mode-prompts.ts
const GEOGRAPHY_MODE_PROMPTS: Record<string, string> = {
  graph:
    `The user selected Graph mode. The app renders an advanced interactive D3 teaching graph from your JSON.
Prefer: temperature vs latitude, rainfall by month (bar), population growth, urbanization %, GDP vs HDI (teaching data OK if labeled approximate).
If unclear, use chartType "bar" for average monthly rainfall for a tropical city with month index on x and mm on y (≥12 points).
` + SCIENCE_GRAPH_JSON_CONTRACT,

  diagram: `The user selected Diagram mode. The server will turn your brief into a PNG geography teaching diagram.
` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    GEOGRAPHY_DIAGRAM_ADDENDUM,

  sim: `The user selected Lab (Simulate) mode. GENERATE an interactive geography simulation now. Do not embed or link PhET, ArcGIS, or any other library.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include Play/Pause, Reset, at least one labeled slider, a canvas or DOM animation of the process, and a legend.
Prefer: coastal erosion, river meander migration, urban sprawl, monsoon moisture transport, or demographic transition stages.
Caption: "Generated simulation — simplified teaching model."
If the topic is unclear, simulate coastal erosion with a wave-energy slider. Keep JS under 220 lines. Keep all prose outside the fence.`,

  map: `The user selected Map mode. GENERATE an advanced interactive Leaflet teaching map that loads REAL place boundaries via OpenStreetMap Nominatim GeoJSON. Do NOT invent country/island polygons.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).

SECTION A — REQUIRED STACK:
- Leaflet 1.9.4 from unpkg (leaflet.css + leaflet.js)
- Base tiles: OpenStreetMap streets + optional Esri World Imagery (no API key):
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '(c) OpenStreetMap' })
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles (c) Esri' })
- Nominatim for real polygons (REQUIRED for countries, states, cities, named places)
- No Mapbox, Google Maps, or paid API keys
- NEVER hardcode invented coastline rings or bounding-box fills for countries/islands

SECTION B — NOMINATIM (real GeoJSON):
1. Create map + street tiles first; status text "Loading boundary…"
2. Fetch (one place at a time; ≥1100ms between Nominatim calls):
   const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
     q: PLACE_NAME, format: 'json', polygon_geojson: '1', limit: '1'
   });
   fetch(url, { headers: { 'Accept': 'application/json' } })
3. On success: L.geoJSON({ type:'Feature', properties:{}, geometry: results[0].geojson }, { style }).addTo(map); fitBounds with padding [24,24]; popup with short name + teaching sentence.
4. On failure: status message + setView on lat/lon if available — never invent a fake coastline.
5. Multiple places / route waypoints: sequential Nominatim with delay.

SECTION C — MAP TYPE RULES:
1) POLITICAL: Nominatim polygon ONLY. Style color/fill #0D9488, weight 2, fillOpacity 0.28.
2) PHYSICAL: Nominatim first; if point-only, mark it — no random ocean triangles.
3) THEMATIC: Nominatim region outline; teaching choropleth inside bounds, labeled as teaching zones.
4) ROUTE: geocode waypoints, L.polyline #EA580C, markers, optional animated dashOffset on the line.
5) WIND/CURRENT: Nominatim region, dashed teaching polylines, caption as simplified model.
6) COMPARE: if user asks to compare 2+ places, load each boundary in different fill colors (#0D9488, #EA580C, #7C3AED), shared legend, fitBounds to all.

SECTION D — ADVANCED FEATURES (include ALL of these on every Map page):
1) Base layer control: L.control.layers({ "Streets": osm, "Satellite": esri }, overlays, { collapsed: false }) placed top-right.
2) Place search box (HTML input + Search button above or over the map): on submit, Nominatim q=input, clear previous highlight layer group, add new geojson, fitBounds. Debounce / disable button while loading.
3) Click-to-identify: map.on('click') → reverse geocode
   fetch('https://nominatim.openstreetmap.org/reverse?' + new URLSearchParams({ lat, lon, format:'json' }))
   then open a popup with display_name (respect ≥1100ms since last Nominatim call).
4) Measure tool: toolbar button "Measure" — two clicks draw a temporary L.polyline and show distance in km using map.distance(a,b)/1000 (1 decimal). "Clear measure" resets.
5) Locate me: toolbar button uses navigator.geolocation when available; L.circleMarker + setView zoom 12; fail quietly if denied.
6) Scale: L.control.scale({ imperial: true, metric: true }).addTo(map)
7) Mini facts panel (side or under title): after boundary loads, show 2–3 teaching bullets about the place (AI-written static HTML is fine).
8) Highlight layer group: keep boundaries in an L.layerGroup so search/reload can clear cleanly.
9) Loading / error status chip visible to the learner.
10) setTimeout(function(){ map.invalidateSize(); }, 200) and again after layers load.

SECTION E — PAGE + DESIGN:
- Title bar + learning goal + legend + caption
- #map { width:100%; min-height:520px; height:70vh; z-index:1 }
- Toolbar row: Search input, Search btn, Measure, Clear measure, Locate
- Colors: political #0D9488 | route #EA580C | compare-2 #7C3AED | water accents #0369A1
- Caption: "Boundaries from OpenStreetMap/Nominatim — teaching map, not an official survey."

SECTION F — BUDGET + FALLBACK:
- Keep JS under 420 lines. All prose outside the fence.
- Default if topic unclear: load France via Nominatim with full advanced toolbar, then geocode Paris as a marker.`,
};

// Keep in sync with HISTORY_MODE_PROMPTS in src/subject/history-lab/history-mode-prompts.ts
const HISTORY_MODE_PROMPTS: Record<string, string> = {
  timeline: `The user selected Timeline mode. GENERATE a teaching history timeline/graph now. Do not embed or link PhET, ArcGIS, or any external library.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include a chronological timeline or chart with labeled dates, eras, key figures, a legend, and at least one filter/toggle (era, region, or theme) when it aids learning.
Prefer: war timelines, dynasty successions, revolutions, Cold War phases, independence movements, or empire rise/fall.
Caption: "Generated timeline - teaching model; dates are approximate teaching markers."
If the topic is unclear, build a World War I timeline (1914–1918) with major turning points and a theater toggle. Keep JS under 220 lines. Keep all prose outside the fence.`,

  diagram: `The user selected Diagram mode. The server will turn your brief into a PNG history teaching diagram.
` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    HISTORY_DIAGRAM_ADDENDUM,

  sim: `The user selected Lab (Simulate) mode. GENERATE an interactive history simulation now. Do not embed or link PhET, ArcGIS, or any other library.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include Play/Pause, Reset, at least one labeled slider (year, pressure, support, or resources), a canvas or DOM animation of the historical process, and a legend.
Prefer: trench warfare attrition, empire expansion, demographic transition after plague, voting franchise expansion, or Cold War tension meter.
Caption: "Generated simulation - simplified teaching model, not a prediction of real history."
If the topic is unclear, simulate a simplified trench-warfare season with a "supply" slider. Keep JS under 220 lines. Keep all prose outside the fence.`,

  map: `The user selected Map mode. GENERATE an advanced interactive Leaflet teaching map for HISTORY that loads REAL place boundaries via OpenStreetMap Nominatim GeoJSON. Do NOT invent country/island polygons.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).

SECTION A — REQUIRED STACK:
- Leaflet 1.9.4 from unpkg (leaflet.css + leaflet.js)
- Base tiles: OpenStreetMap streets + Esri World Imagery (no API key)
- Nominatim for real polygons of places that still exist (REQUIRED for modern country outlines used as teaching frames)
- No Mapbox, Google Maps, or paid API keys
- NEVER hardcode invented coastline rings or bounding-box fills

SECTION B — NOMINATIM (real GeoJSON):
1. Create map + street tiles; status "Loading boundary…"
2. Fetch with ≥1100ms between Nominatim calls:
   const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
     q: PLACE_NAME, format: 'json', polygon_geojson: '1', limit: '1'
   });
3. On success: L.geoJSON Feature from results[0].geojson; fitBounds; teaching popup with date context.
4. On failure: status + setView — never invent fake coastlines.
5. Historical empires/fronts that no longer match modern borders: use modern Nominatim region as the frame, then draw teaching polylines/polygons INSIDE that view clearly labeled "approximate historical extent (teaching)" — never claim official surveyed historical borders.

SECTION C — HISTORY MAP TYPES:
1) BATTLE / FRONT: Nominatim theater country/region; orange #EA580C front lines; markers for key battles with year in popup.
2) EMPIRE / TERRITORY: Nominatim core modern states; amber/brown #B45309 teaching extent overlays; legend lists eras.
3) TRADE / ROUTE: geocode waypoints (Silk Road, Atlantic triangle stops, etc.), polyline #0D9488, stop markers with century labels.
4) MIGRATION / DIASPORA: dashed polylines with arrows; origin/destination Nominatim highlights.
5) COMPARE eras: two overlay groups (e.g. 1914 vs 1918 fronts) with L.control.layers.

SECTION D — ADVANCED FEATURES (include ALL):
1) Base layers: Streets + Satellite via L.control.layers
2) Place search box (Nominatim) that replaces highlight layer group
3) Click-to-identify reverse geocode popup (rate-limit ≥1100ms)
4) Measure tool (km) + Clear measure
5) Locate me (optional; fail quietly)
6) L.control.scale metric+imperial
7) Mini facts panel: 2–3 bullets with dates/figures for the topic
8) Year scrubber or era chips when the topic spans time (updates overlay visibility or labels)
9) Loading/error status chip
10) map.invalidateSize() after 200ms and after layers load

SECTION E — PAGE + DESIGN:
- Title bar + learning goal + legend + caption
- #map { width:100%; min-height:520px; height:70vh; z-index:1 }
- Toolbar: Search, Measure, Clear, Locate, era/year controls
- Colors: territory #B45309 | route #0D9488 | front #EA580C | compare #7C3AED
- Caption: "Modern boundaries from OSM/Nominatim; historical extents are simplified teaching overlays — not an official historical atlas."

SECTION F — BUDGET + FALLBACK:
- Keep JS under 420 lines. All prose outside the fence.
- Default if unclear: Nominatim "France" + teaching overlay for WWI Western Front with battle markers (Verdun, Somme) and a 1914–1918 year note.`,
};

// Keep in sync with ENGLISH_MODE_PROMPTS in src/subject/english-lab/english-mode-prompts.ts
const ENGLISH_MODE_PROMPTS: Record<string, string> = {
  essay: `The user selected Essay mode. GENERATE an interactive writing workshop page now. Do not embed or link external libraries.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include: a clear prompt/thesis box, structured outline (intro / body / conclusion) the learner can edit, a sample paragraph or model sentence bank, a checklist for thesis/evidence/transitions/conclusion, and a simple word-count or rubric score panel (teaching rubric OK).
Prefer: argumentative essay, literary analysis paragraph, narrative opening, PEEL/TEEL paragraph builders, or college application personal statement scaffolds.
Caption: "Generated writing workshop - teaching model; revise in your own voice."
If the topic is unclear, build a PEEL paragraph workshop on "Should schools start later?" Keep JS under 220 lines. Keep all prose outside the fence.`,

  diagram: `The user selected Diagram mode. The server will turn your brief into a PNG English / literature teaching diagram.
` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    ENGLISH_DIAGRAM_ADDENDUM,

  sim: `The user selected Lab (Practice) mode. GENERATE an interactive English practice lab now. Do not embed or link external libraries.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).
CRITICAL: no external scripts or CDNs. All CSS and JS inline.
The page MUST include Check / Next / Reset, immediate feedback, a score counter, and at least one difficulty or topic toggle.
Prefer: subject–verb agreement drills, comma splice fixes, vocabulary in context, active vs passive voice converters, or quotation punctuation practice.
Caption: "Generated practice lab - simplified teaching model."
If the topic is unclear, run a 6-question subject–verb agreement quiz with explanations. Keep JS under 220 lines. Keep all prose outside the fence.`,

  map: `The user selected Map mode. GENERATE an advanced interactive Leaflet teaching map for ENGLISH / LITERATURE that loads REAL place boundaries via OpenStreetMap Nominatim GeoJSON. Do NOT invent country/island polygons.
Write one short intro sentence, then exactly one \`\`\`html fence with a complete document (<!DOCTYPE html>).

SECTION A — REQUIRED STACK:
- Leaflet 1.9.4 from unpkg (leaflet.css + leaflet.js)
- Base tiles: OpenStreetMap streets + Esri World Imagery (no API key)
- Nominatim for real polygons/points of literary settings, author hometowns, journey stops
- No Mapbox, Google Maps, or paid API keys
- NEVER hardcode invented coastline rings or bounding-box fills

SECTION B — NOMINATIM (real GeoJSON):
1. Create map + street tiles; status "Loading place…"
2. Fetch with ≥1100ms between Nominatim calls:
   const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
     q: PLACE_NAME, format: 'json', polygon_geojson: '1', limit: '1'
   });
3. On success: L.geoJSON Feature from results[0].geojson (or marker if point-only); fitBounds; popup with work title + 1 teaching sentence about the setting.
4. On failure: status + setView — never invent fake coastlines.
5. Fictional places (Narnia, Middle-earth): do NOT invent geography as real OSM borders; instead map the real-world inspiration region (e.g. Oxfordshire, New Zealand filming locales) and label clearly "real-world inspiration / filming region — fictional setting."

SECTION C — LITERARY MAP TYPES:
1) SETTING: Nominatim city/region of a novel/play; teal #0D9488 highlight; markers for key scenes with short quotes (teaching length).
2) AUTHOR JOURNEY: geocode stops in an author's life or a character's travel; polyline #7C3AED; year/chapter labels.
3) COMPARE settings: 2+ works/places in different colors with layer control.
4) CANON TOUR: markers for major works' primary settings with popups.

SECTION D — ADVANCED FEATURES (include ALL):
1) Base layers: Streets + Satellite via L.control.layers
2) Place search box (Nominatim)
3) Click-to-identify reverse geocode (rate-limit ≥1100ms)
4) Measure tool (km) + Clear
5) Locate me (optional; fail quietly)
6) L.control.scale
7) Mini facts panel: 2–3 literary bullets (author, year, theme/setting note)
8) Quote chips or scene list that flyTo markers when clicked
9) Loading/error status chip
10) map.invalidateSize() after 200ms and after layers load

SECTION E — PAGE + DESIGN:
- Title bar + learning goal + legend + caption
- #map { width:100%; min-height:520px; height:70vh; z-index:1 }
- Toolbar: Search, Measure, Clear, Locate
- Colors: setting #0D9488 | journey #7C3AED | compare #EA580C
- Caption: "Places from OpenStreetMap/Nominatim — literary teaching map, not a scholarly gazetteer."

SECTION F — BUDGET + FALLBACK:
- Keep JS under 420 lines. All prose outside the fence.
- Default if unclear: Nominatim "Stratford-upon-Avon" + markers for Shakespeare-related sites and a short facts panel.`,
};

// Keep in sync with DZONGKHA_MODE_PROMPTS in src/subject/dzongkha-lab/dzongkha-mode-prompts.ts
const DZONGKHA_SEED_LEXICON = `VERIFIED SEED LEXICON (Diagram/Map phrase panels — ONLY these Uchen unless noted otherwise; Grammar Master / PP-XII / EngDzo):
| Uchen | Romanization | Gloss |
| སྐུ་གཟུགས་བཟང་པོ | kuzu zangpo | hello / greetings (PP-XII; EngDzo: Ku zuk zang po la) |
| བཀའ་དྲིན་ཆེ | kadin che | thank you (PP-XII; EngDzo: Ka drin che la) |
| ང | nga | I / me |
| ཁྱོད | chö | you (singular; Grammar Master) |
| ཁོ | kho | he (everyday; Grammar Master) |
| མོ | mo | she (everyday; Grammar Master / PP-XII) |
| ཁོང | khong | they, or polite he/she |
| ཁྱིམ | khyim | house / home (PP-XII) |
| སོབ་དཔོན | sopon | teacher (PP-XII; not Tibetan སློབ་དཔོན) |
| སོབ་ཕྲུག | sop thrug | student / pupil (PP-XII) |
| ཡིན | yin | am/is (first-person equative with ང) |
| ཨིང | ing | is (third-person equative with ཁོ / མོ / ཁོང — not Tibetan ཡིན) |
| རེད | red | is (equative alternate) |
| ང་སོབ་དཔོན་ཡིན། | nga sopon yin | I am a teacher. |
| ང་འགྱོ་དོ། | nga gyö do | I am going. (Grammar Master) |
| ཁོ་འགྱོ་ཨིན། | kho gyö in | He is going. (Grammar Master) |
| ང་འགྱོ་ཡི། | nga gyö yi | I went. (Grammar Master) |
| འགྱོ་ཤིག། | gyö shig | Go! (Grammar Master) |
| ཁྱོད་འགྱོ་ཨིན་ན། | chö gyö in na | Are you going? (Grammar Master) |
| ང་ལྟོ་ཟཝ་ཨིན། | nga to zau in | I am eating. (Grammar Master) |
| ང་ཆུ་འཐུངམ་ཨིན། | nga chu thungm in | I drink water. |
| ང་གིས་ལཱ་འབད་དོ། | nga gi lä be do | I am doing work. (Grammar Master) |
| ཉིནམ | nyinam | day (not ཉིན་མ) |
| ཉིནམ་དང་པ | nyinam dang pa | day one / first day |
| ཉིནམ་གསུམ་པ | nyinam sum pa | day three / third day |
| ཉིམ | nyim | sun (not ཉི་མ) |
| གཡུས | yue | village / hometown (not གྲོང་ཁྱེར) |
| གཡུས་མི | yue mi | villager |
FORBIDDEN Tibetan / wrong forms: བཀྲ་ཤིས་བདེ་ལེགས, ཐུགས་རྗེ་ཆེ, སློབ་དཔོན, ཁོང … ཡིན, ཉིན་མ for day, ཉི་མ for sun, གྲོང་ཁྱེར for village. Copy Grammar Master sentences; never invent Uchen.`;

const DZONGKHA_OPEN_LAB_LEXICON = `VOCABULARY SOURCE for Vocab/Lab:
- Prefer EngDzo spellings first for card words. Use PP-XII only when EngDzo has no matching sense. Use Grammar Master, then evidential notes, then IX–X, for example sentences and syntax.
- You may also use the seed table when the topic fits beginners.
- Practice cards and quizzes must use recovered Grammar Master sentences (S-O-V, ང་འགྱོ་དོ།, ཁྱོད་འགྱོ་ཨིན་ན།, ང་ལྟོ་ཟཝ་ཨིན།) — NEVER invent Uchen.
- If excerpts + seed cannot cover the request, reply with one short English sentence only (no html fence) asking the user to rephrase or try Chat.
- Never use Standard Tibetan forms (བཀྲ་ཤིས་བདེ་ལེགས, ཐུགས་རྗེ་ཆེ, སློབ་དཔོན, ཁོང … ཡིན).
${DZONGKHA_SEED_LEXICON}`;

const DZONGKHA_MODE_PROMPTS: Record<string, string> = {
  vocab: `The user selected Vocab mode for Dzongkha (interactive flashcard lab).
${DZONGKHA_OPEN_LAB_LEXICON}
Write one short English intro, then exactly one \`\`\`html fence (<!DOCTYPE html>), no CDNs, all CSS/JS inline.
Build a flashcard / show-hide romanization workshop from EngDzo excerpts first, then PP-XII if EngDzo has no sense, and/or seed rows that match the user's topic (6–12 cards when possible). Include Check score for match or type-romanization.
Caption: "Vocab practice from EngDzo + Grammar Master + seed — ask Chat for open Q&A."
Keep JS under 220 lines. Prose outside the fence.`,

  diagram: `The user selected Diagram mode for Dzongkha (practice UI — Grammar Master / seed S-O-V diagrams). The server will turn your brief into a PNG.
${DZONGKHA_SEED_LEXICON}
Use attached Grammar Master excerpts when present. Copy recovered sentences such as ང་འགྱོ་དོ།, ང་ལྟོ་ཟཝ་ཨིན།, ང་གིས་ལཱ་འབད་དོ། — never invent Uchen.
If the request needs vocabulary outside excerpts + seed: one English sentence only — switch to Dzongkha AI (Chat). No json fence.
Otherwise write a brief for an S-O-V node diagram using ONLY seed / Grammar Master tokens, e.g. ང | སོབ་དཔོན | ཡིན → ང་སོབ་དཔོན་ཡིན། or ང | འགྱོ | དོ → ང་འགྱོ་དོ། with romanization under each node. Label that first-person uses ཡིན; third-person uses ཨིང/རེད (not Tibetan ཁོང … ཡིན).

` +
    SUBJECT_DIAGRAM_IMAGE_CONTRACT +
    `

` +
    SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES +
    `

` +
    DZONGKHA_DIAGRAM_ADDENDUM,

  sim: `The user selected Lab (Practice) mode for Dzongkha (interactive quiz).
${DZONGKHA_OPEN_LAB_LEXICON}
Write one short English intro + one \`\`\`html fence (<!DOCTYPE html>), no CDNs.
Interactive quiz (Check / Next / Reset, score) using EngDzo words first, Grammar Master sentences, PP-XII only if EngDzo has no sense, and/or seed forms matching the user's topic: match gloss↔Uchen, pick correct form, reorder a short S-O-V phrase, or type romanization. Include one distractor that is the FORBIDDEN Tibetan hello and mark it wrong with a short note when greetings appear.
Caption: "Practice quiz from EngDzo + Grammar Master + seed — ask Chat for open Q&A."
Keep JS under 240 lines. Prose outside the fence.`,

  map: `The user selected Map mode for Dzongkha / Bhutan (places from Nominatim; phrases from seed list only).
${DZONGKHA_SEED_LEXICON}
Write one short English intro, then exactly one \`\`\`html fence (<!DOCTYPE html>).
Leaflet 1.9.4 from unpkg + OSM + Esri imagery; Nominatim for real Bhutan/town GeoJSON (never invent borders). ≥1100ms between Nominatim calls.
Popups and the mini facts panel may use ONLY seed / Grammar Master phrases (e.g. སྐུ་གཟུགས་བཟང་པོ, ང་འགྱོ་དོ།) — never invent place-name Dzongkha spellings.
Include: Streets/Satellite layers, search, measure, scale, invalidateSize after 200ms.
Caption: "Places from OSM/Nominatim; Dzongkha phrases from verified seed list — for open language use Dzongkha AI (Chat)."
Default: Bhutan + Thimphu/Paro markers. Keep JS under 420 lines. Prose outside the fence.`,
};

function buildSystemPrompt(
  subject: string | undefined,
  mindMap: boolean,
  codingMode?: string,
  tutorMode?: string,
  tutorLevel?: string,
  learningLevel?: string,
  kindergartenMode?: string,
  kindergartenStage?: string,
  mathMode?: string,
  biologyMode?: string,
  physicsMode?: string,
  chemistryMode?: string,
  geographyMode?: string,
  historyMode?: string,
  englishMode?: string,
  dzongkhaMode?: string,
  treeVizMode?: string,
  presentation?: boolean,
): string {
  const isDzongkhaChat = isDzongkhaChatMode(subject, dzongkhaMode);
  const parts = isDzongkhaChat ? [] : [SYSTEM_PROMPT];
  // Education stage first so subject/mode prompts cannot quietly override audience depth.
  if (learningLevel && LEARNING_LEVEL_PROMPTS[learningLevel]) {
    parts.push(LEARNING_LEVEL_PROMPTS[learningLevel]);
  }
  if (
    learningLevel === 'kindergarten' &&
    kindergartenMode &&
    KINDERGARTEN_MODE_PROMPTS[kindergartenMode]
  ) {
    parts.push(KINDERGARTEN_MODE_PROMPTS[kindergartenMode]);
  }
  if (
    learningLevel === 'kindergarten' &&
    kindergartenStage &&
    KINDERGARTEN_STAGE_PROMPTS[kindergartenStage]
  ) {
    parts.push(KINDERGARTEN_STAGE_PROMPTS[kindergartenStage]);
  }
  const tutorPrompt = subject ? SUBJECT_TUTOR_PROMPTS[subject] : undefined;
  if (tutorPrompt) parts.push(tutorPrompt);
  if (subject === 'coding' && codingMode && CODING_MODE_PROMPTS[codingMode]) {
    parts.push(CODING_MODE_PROMPTS[codingMode]);
  }
  if (subject === 'personal' && tutorMode && TUTOR_MODE_PROMPTS[tutorMode]) {
    parts.push(TUTOR_MODE_PROMPTS[tutorMode]);
  }
  if (subject === 'math' && mathMode && MATH_MODE_PROMPTS[mathMode]) {
    parts.push(MATH_MODE_PROMPTS[mathMode]);
  }
  if (subject === 'biology' && biologyMode && BIOLOGY_MODE_PROMPTS[biologyMode]) {
    parts.push(BIOLOGY_MODE_PROMPTS[biologyMode]);
  }
  if (subject === 'physics' && physicsMode && PHYSICS_MODE_PROMPTS[physicsMode]) {
    parts.push(PHYSICS_MODE_PROMPTS[physicsMode]);
  }
  if (subject === 'chemistry' && chemistryMode && CHEMISTRY_MODE_PROMPTS[chemistryMode]) {
    parts.push(CHEMISTRY_MODE_PROMPTS[chemistryMode]);
  }
  if (subject === 'geography' && geographyMode && GEOGRAPHY_MODE_PROMPTS[geographyMode]) {
    parts.push(GEOGRAPHY_MODE_PROMPTS[geographyMode]);
  }
  if (subject === 'history' && historyMode && HISTORY_MODE_PROMPTS[historyMode]) {
    parts.push(HISTORY_MODE_PROMPTS[historyMode]);
  }
  if (subject === 'english' && englishMode && ENGLISH_MODE_PROMPTS[englishMode]) {
    parts.push(ENGLISH_MODE_PROMPTS[englishMode]);
  }
  if (
    subject === 'dzongkha' &&
    dzongkhaMode &&
    dzongkhaMode !== 'chat' &&
    dzongkhaMode !== 'library' &&
    DZONGKHA_MODE_PROMPTS[dzongkhaMode]
  ) {
    parts.push(DZONGKHA_MODE_PROMPTS[dzongkhaMode]);
  }
  if (treeVizMode && TREE_VIZ_MODE_PROMPTS[treeVizMode]) {
    parts.push(TREE_VIZ_MODE_PROMPTS[treeVizMode]);
  }
  if (presentation) {
    parts.push(PRESENTATION_MODE_PROMPT);
  }
  // Pace chip last among depth cues — only fine-tunes within the education stage.
  if (subject === 'personal' && tutorLevel && TUTOR_LEVEL_PROMPTS[tutorLevel]) {
    parts.push(TUTOR_LEVEL_PROMPTS[tutorLevel]);
  }
  // Mind-map formatting never applies in Coding, Personal Tutor, generated lab modes, or Slides.
  if (
    mindMap &&
    subject !== 'coding' &&
    subject !== 'personal' &&
    !biologyMode &&
    !physicsMode &&
    !chemistryMode &&
    !geographyMode &&
    !historyMode &&
    !englishMode &&
    !(dzongkhaMode && dzongkhaMode !== 'chat' && dzongkhaMode !== 'library') &&
    !treeVizMode &&
    !presentation
  ) {
    parts.push(MIND_MAP_PROMPT);
  }
  return parts.join('\n\n');
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type DeepSeekUsage = { prompt_tokens: number; completion_tokens: number };

function jsonError(message: string, status: number, code = 'error') {
  return new Response(JSON.stringify({ error: { code, message } }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isDiagramImageMode(
  biologyMode?: string,
  physicsMode?: string,
  chemistryMode?: string,
  geographyMode?: string,
  historyMode?: string,
  englishMode?: string,
  dzongkhaMode?: string,
): boolean {
  return (
    biologyMode === 'diagram' ||
    physicsMode === 'diagram' ||
    chemistryMode === 'diagram' ||
    geographyMode === 'diagram' ||
    historyMode === 'diagram' ||
    englishMode === 'diagram' ||
    dzongkhaMode === 'diagram'
  );
}

type ChatCompletionsOpts = {
  temperature?: number;
  top_p?: number;
  prompt_cache_key?: string;
  timeoutMs?: number;
  max_tokens?: number;
};

/** Calls an OpenAI-compatible chat completions API with one retry on 5xx / network failure. */
async function callChatCompletions(
  chatUrl: string,
  messages: ChatMessage[],
  apiKey: string,
  model: string,
  providerLabel: string,
  opts?: ChatCompletionsOpts,
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 750));
    try {
      const body: Record<string, unknown> = {
        model,
        messages,
        stream: true,
        stream_options: { include_usage: true },
      };
      if (opts?.temperature != null) body.temperature = opts.temperature;
      if (opts?.top_p != null) body.top_p = opts.top_p;
      if (opts?.prompt_cache_key) body.prompt_cache_key = opts.prompt_cache_key;
      if (opts?.max_tokens != null) body.max_tokens = opts.max_tokens;

      const res = await fetch(chatUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts?.timeoutMs ?? UPSTREAM_TIMEOUT_MS),
      });
      if (res.ok && res.body) return res;
      const text = await res.text();
      lastError = new Error(`${providerLabel} responded ${res.status}: ${text.slice(0, 300)}`);
      // Retry only on server-side failures; 4xx are permanent.
      if (res.status < 500) break;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

type DeepSeekCompletion = {
  text: string;
  usage: DeepSeekUsage | null;
  finishReason: string | null;
};

/** Non-streaming OpenAI-compatible call for Diagram mode briefs. */
async function callChatCompletionsComplete(
  chatUrl: string,
  messages: ChatMessage[],
  apiKey: string,
  model: string,
  providerLabel: string,
  opts?: ChatCompletionsOpts,
): Promise<DeepSeekCompletion> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 750));
    try {
      const body: Record<string, unknown> = {
        model,
        messages,
        stream: false,
      };
      if (opts?.temperature != null) body.temperature = opts.temperature;
      if (opts?.top_p != null) body.top_p = opts.top_p;
      if (opts?.prompt_cache_key) body.prompt_cache_key = opts.prompt_cache_key;
      if (opts?.max_tokens != null) body.max_tokens = opts.max_tokens;

      const res = await fetch(chatUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts?.timeoutMs ?? UPSTREAM_TIMEOUT_MS),
      });
      const textBody = await res.text();
      if (!res.ok) {
        lastError = new Error(`${providerLabel} responded ${res.status}: ${textBody.slice(0, 300)}`);
        if (res.status < 500) break;
        continue;
      }
      const json = JSON.parse(textBody) as {
        choices?: Array<{ message?: { content?: string }; finish_reason?: string | null }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      const usage: DeepSeekUsage | null = json.usage
        ? {
            prompt_tokens: json.usage.prompt_tokens ?? 0,
            completion_tokens: json.usage.completion_tokens ?? 0,
          }
        : null;
      return { text, usage, finishReason: json.choices?.[0]?.finish_reason ?? null };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

/** Reads the key from Edge Function secrets, or public.edge_secrets (service role). */
async function resolveDeepSeekApiKey(admin: SupabaseClient): Promise<string | null> {
  const fromEnv = process.env.DEEPSEEK_API_KEY;
  if (fromEnv) return fromEnv;

  const { data, error } = await admin
    .from('edge_secrets')
    .select('value')
    .eq('name', 'DEEPSEEK_API_KEY')
    .maybeSingle();
  if (error) {
    console.error('Failed to load DEEPSEEK_API_KEY from edge_secrets:', error);
    return null;
  }
  return data?.value ?? null;
}

const DZONGKHA_ENGLISH_REVEAL_PROMPT = `You translate Bhutanese Dzongkha into clear, natural English for Sheyon Ai Chat.

Rules:
- Translate the meaning faithfully. Keep names, numbers, lists, and paragraph structure.
- Use plain, readable English. Do not add notes, romanization, or a Dzongkha restatement.
- Keep code fences and LaTeX unchanged.
- Output only the English translation.`;

function cleanDzongkhaEnglishReveal(text: string): string {
  return text
    .replace(/^```(?:english|en|markdown)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

async function revealDzongkhaEnglish(opts: {
  admin: SupabaseClient;
  userId: string;
  conversationId: string;
  text: string;
  apiKey: string;
  chatUrl: string;
  providerLabel: string;
  providerSlug: string;
  model: string;
}): Promise<Response> {
  const text = opts.text.trim();
  if (!text) {
    return jsonError('Text is required to reveal English', 400, 'bad_request');
  }
  if (text.length > 12_000) {
    return jsonError('That reply is too long to translate', 400, 'bad_request');
  }

  const { data: conversation, error: conversationError } = await opts.admin
    .from('conversations')
    .select('id, user_id')
    .eq('id', opts.conversationId)
    .maybeSingle();
  if (conversationError) {
    return jsonError('Failed to load conversation', 500, 'db_error');
  }
  if (!conversation) {
    return jsonError('Conversation not found', 404, 'not_found');
  }
  if (conversation.user_id !== opts.userId) {
    return jsonError('Conversation belongs to another user', 403, 'conversation_forbidden');
  }

  try {
    const entitlements = await loadEntitlements(opts.admin, opts.userId);
    requireFeature(
      entitlements,
      chatFeatureForRequest({ subject: 'dzongkha' }),
    );
  } catch (error) {
    if (error instanceof EntitlementError) {
      return jsonError(error.message, error.status, error.code);
    }
    throw error;
  }

  try {
    const translated = await callChatCompletionsComplete(
      opts.chatUrl,
      [
        { role: 'system', content: DZONGKHA_ENGLISH_REVEAL_PROMPT },
        { role: 'user', content: text },
      ],
      opts.apiKey,
      opts.model,
      opts.providerLabel,
      {
        temperature: 0.2,
        top_p: 0.8,
        timeoutMs: 60_000,
        max_tokens: 2048,
      },
    );
    const english = cleanDzongkhaEnglishReveal(translated.text);
    if (!english) {
      return jsonError('English translation was empty', 502, 'upstream_error');
    }
    if (translated.usage) {
      const { error: usageError } = await opts.admin.from('usage_log').insert({
        user_id: opts.userId,
        model: opts.model,
        prompt_tokens: translated.usage.prompt_tokens,
        completion_tokens: translated.usage.completion_tokens,
        kind: 'chat',
        feature: 'chat',
        provider_slug: opts.providerSlug,
        ok: true,
      });
      if (usageError) console.error('Failed to log usage:', usageError);
    }
    return new Response(JSON.stringify({ english }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('Dzongkha English reveal failed:', err);
    return jsonError('Could not reveal English, please retry', 502, 'upstream_error');
  }
}

export async function handleChatRequest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonError('Method not allowed', 405, 'method_not_allowed');
  }

  // --- 1. Authenticate the caller -----------------------------------------
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonError('Missing Authorization header', 401, 'unauthorized');

  const supabaseAuth = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const {
    data: { user },
    error: userError,
  } = await supabaseAuth.auth.getUser();
  if (userError || !user) return jsonError('Invalid or expired token', 401, 'unauthorized');

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return jsonError('AI backend is not configured', 500, 'server_misconfigured');
  }

  const admin = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  // --- 2. Validate input and load history ----------------------------------
  let conversationId: string;
  let subject: string | undefined;
  let mindMap = false;
  let codingMode: string | undefined;
  let tutorMode: string | undefined;
  let tutorLevel: string | undefined;
  let learningLevel: string | undefined;
  let kindergartenMode: string | undefined;
  let kindergartenStage: string | undefined;
  let mathMode: string | undefined;
  let biologyMode: string | undefined;
  let physicsMode: string | undefined;
  let chemistryMode: string | undefined;
  let geographyMode: string | undefined;
  let historyMode: string | undefined;
  let englishMode: string | undefined;
  let dzongkhaMode: string | undefined;
  let longFormJobId: string | undefined;
  let treeVizMode: string | undefined;
  let presentation = false;
  let translateDzongkhaToEnglish = false;
  let translateDzongkhaText = '';
  try {
    const body = await req.json();
    conversationId = body?.conversationId;
    if (typeof conversationId !== 'string' || conversationId.length === 0) {
      throw new Error('conversationId is required');
    }
    translateDzongkhaToEnglish = body?.action === 'translateDzongkhaToEnglish';
    translateDzongkhaText = typeof body?.text === 'string' ? body.text.trim() : '';
    // Unknown subjects are silently ignored rather than rejected.
    subject =
      typeof body?.subject === 'string' && body.subject in SUBJECT_TUTOR_PROMPTS
        ? body.subject
        : undefined;
    mindMap = body?.mindMap === true;
    codingMode =
      typeof body?.codingMode === 'string' && body.codingMode in CODING_MODE_PROMPTS
        ? body.codingMode
        : undefined;
    tutorMode =
      typeof body?.tutorMode === 'string' && body.tutorMode in TUTOR_MODE_PROMPTS
        ? body.tutorMode
        : undefined;
    tutorLevel =
      typeof body?.tutorLevel === 'string' && body.tutorLevel in TUTOR_LEVEL_PROMPTS
        ? body.tutorLevel
        : undefined;
    learningLevel =
      typeof body?.learningLevel === 'string' && body.learningLevel in LEARNING_LEVEL_PROMPTS
        ? body.learningLevel
        : undefined;
    kindergartenMode =
      typeof body?.kindergartenMode === 'string' && body.kindergartenMode in KINDERGARTEN_MODE_PROMPTS
        ? body.kindergartenMode
        : undefined;
    kindergartenStage =
      typeof body?.kindergartenStage === 'string' &&
      body.kindergartenStage in KINDERGARTEN_STAGE_PROMPTS
        ? body.kindergartenStage
        : undefined;
    mathMode =
      typeof body?.mathMode === 'string' && body.mathMode in MATH_MODE_PROMPTS
        ? body.mathMode
        : undefined;
    biologyMode =
      typeof body?.biologyMode === 'string' && body.biologyMode in BIOLOGY_MODE_PROMPTS
        ? body.biologyMode
        : undefined;
    physicsMode =
      typeof body?.physicsMode === 'string' && body.physicsMode in PHYSICS_MODE_PROMPTS
        ? body.physicsMode
        : undefined;
    chemistryMode =
      typeof body?.chemistryMode === 'string' && body.chemistryMode in CHEMISTRY_MODE_PROMPTS
        ? body.chemistryMode
        : undefined;
    geographyMode =
      typeof body?.geographyMode === 'string' && body.geographyMode in GEOGRAPHY_MODE_PROMPTS
        ? body.geographyMode
        : undefined;
    historyMode =
      typeof body?.historyMode === 'string' && body.historyMode in HISTORY_MODE_PROMPTS
        ? body.historyMode
        : undefined;
    englishMode =
      typeof body?.englishMode === 'string' && body.englishMode in ENGLISH_MODE_PROMPTS
        ? body.englishMode
        : undefined;
    treeVizMode =
      typeof body?.treeVizMode === 'string' && body.treeVizMode in TREE_VIZ_MODE_PROMPTS
        ? body.treeVizMode
        : undefined;
    presentation = body?.presentation === true;
    dzongkhaMode =
      typeof body?.dzongkhaMode === 'string' &&
      (body.dzongkhaMode === 'chat' ||
        body.dzongkhaMode === 'library' ||
        body.dzongkhaMode in DZONGKHA_MODE_PROMPTS)
        ? body.dzongkhaMode === 'library'
          ? 'chat'
          : body.dzongkhaMode
        : undefined;
    longFormJobId =
      typeof body?.longFormJobId === 'string' && body.longFormJobId.length > 0
        ? body.longFormJobId
        : undefined;
  } catch {
    return jsonError('Body must be JSON with a "conversationId" string', 400, 'bad_request');
  }

  const chatUrl = DEEPSEEK_URL;
  const providerSlug = 'deepseek';
  const providerLabel = 'DeepSeek';
  const apiKey = await resolveDeepSeekApiKey(admin);
  if (!apiKey) {
    return jsonError('DEEPSEEK_API_KEY is not configured', 500, 'not_configured');
  }

  if (translateDzongkhaToEnglish) {
    return await revealDzongkhaEnglish({
      admin,
      userId: user.id,
      conversationId,
      text: translateDzongkhaText,
      apiKey,
      chatUrl,
      providerLabel,
      providerSlug,
      model: MODEL,
    });
  }

  const { data: conversation, error: conversationError } = await admin
    .from('conversations')
    .select('id, user_id')
    .eq('id', conversationId)
    .maybeSingle();

  if (conversationError) {
    console.error('Conversation lookup failed:', conversationId, conversationError.message);
    return jsonError('Failed to load conversation', 500, 'db_error');
  }
  if (!conversation) {
    console.error('Conversation missing:', conversationId, 'jwt_user:', user.id);
    return jsonError('Conversation does not exist', 404, 'conversation_missing');
  }
  if (conversation.user_id !== user.id) {
    console.error(
      'Conversation owner mismatch:',
      conversationId,
      'jwt_user:',
      user.id,
      'owner:',
      conversation.user_id,
    );
    return jsonError('Conversation belongs to another user', 403, 'conversation_forbidden');
  }

  try {
    const entitlements = await loadEntitlements(admin, user.id);
    requireFeature(
      entitlements,
      chatFeatureForRequest({
        subject,
        mindMap,
        presentation,
        kindergartenMode: kindergartenMode || (learningLevel === 'kindergarten' ? 'kid' : undefined),
      }),
    );
  } catch (error) {
    if (error instanceof EntitlementError) {
      return jsonError(error.message, error.status, error.code);
    }
    throw error;
  }

  const { data: history, error: historyError } = await admin
    .from('messages')
    .select('role, content, attachments')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(subject === 'dzongkha' ? DZONGKHA_HISTORY_LIMIT : HISTORY_LIMIT);
  if (historyError) return jsonError('Failed to load history', 500, 'db_error');
  if (!history || history.length === 0 || history[0].role !== 'user') {
    return jsonError('Conversation has no pending user message', 400, 'bad_request');
  }

  const chronological = history.reverse();
  const historyMeta = chronological.map((m) => ({
    role: m.role,
    attachments: m.attachments as AttachmentMeta[] | null,
  }));
  const candidateVision = historyHasVisionImages(historyMeta);
  if (candidateVision) {
    try {
      const entitlements = await loadEntitlements(admin, user.id);
      requireFeature(entitlements, 'vision');
    } catch (error) {
      if (error instanceof EntitlementError) {
        return jsonError(error.message, error.status, error.code);
      }
      throw error;
    }
  }
  const visionPaths = candidateVision
    ? collectVisionImagePaths(historyMeta)
    : new Set<string>();
  const hasDocumentAttachments = historyHasExtractableDocuments(historyMeta);

  let systemPrompt = buildSystemPrompt(
    subject,
    mindMap,
    codingMode,
    tutorMode,
    tutorLevel,
    learningLevel,
    kindergartenMode,
    kindergartenStage,
    mathMode,
    biologyMode,
    physicsMode,
    chemistryMode,
    geographyMode,
    historyMode,
    englishMode,
    dzongkhaMode,
    treeVizMode,
    presentation,
  );

  const promptMessages: ChatMessage[] = [];
  for (const m of chronological) {
    const content = await buildMessageContent(
      m.role,
      m.content,
      m.attachments as AttachmentMeta[] | null,
      visionPaths,
      admin,
    );
    promptMessages.push({ role: m.role, content });
  }

  const hasImageParts = promptMessages.some(
    (m) =>
      Array.isArray(m.content) &&
      m.content.some((part) => part.type === 'image_url'),
  );
  if (hasImageParts) {
    systemPrompt = `${systemPrompt} ${VISION_SYSTEM_ADDENDUM}`;
  }
  if (hasDocumentAttachments) {
    systemPrompt = `${systemPrompt} ${DOCUMENT_SYSTEM_ADDENDUM}`;
  }

  // Dzongkha Chat + Vocab/Lab/Diagram/Map: ground on dictionary + grammar when seeded.
  // Uses OpenAI 1024-d embeddings (DeepSeek /v1/embeddings is unavailable) + hybrid_search.
  let dzongkhaMissingDictionaryTerms: string[] = [];
  const isDzongkhaGroundedMode =
    subject === 'dzongkha' &&
    (!dzongkhaMode ||
      dzongkhaMode === 'chat' ||
      dzongkhaMode === 'vocab' ||
      dzongkhaMode === 'sim' ||
      dzongkhaMode === 'diagram' ||
      dzongkhaMode === 'map');
  if (isDzongkhaGroundedMode) {
    try {
      const latestUser = [...chronological]
        .reverse()
        .find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.trim());
      const latestMessage =
        typeof latestUser?.content === 'string' ? latestUser.content.trim() : '';
      if (latestMessage) {
        const includeGrammar = true;
        const isDiagramMap = dzongkhaMode === 'diagram' || dzongkhaMode === 'map';
        // Chat/Vocab/Lab: EngDzo 6 + grammar 3 + PP-XII 1. Diagram/Map: EngDzo 4 + grammar 4 + PP-XII 1.
        const excerptBudget = 10;
        const engDzoSlotCap = isDiagramMap ? 4 : 6;
        const grammarSlotCap = isDiagramMap ? 4 : 3;
        const ppXiiSlotCap = 1;

        const { dictDocs, grammarDocs } = includeGrammar
          ? await loadDzongkhaCurriculumDocs(admin)
          : {
              dictDocs: (await loadDzongkhaCurriculumDocs(admin)).dictDocs,
              grammarDocs: [] as DzongkhaDocRow[],
            };

        const engDzoIds = new Set(
          (dictDocs ?? [])
            .filter((d) => (d.filename || '') === 'dictionary-eng-dzo.md')
            .map((d) => d.id as string),
        );
        const ppXiiIds = new Set(
          (dictDocs ?? [])
            .filter((d) => (d.filename || '') !== 'dictionary-eng-dzo.md')
            .map((d) => d.id as string),
        );
        const grammarIds = new Set((grammarDocs ?? []).map((d) => d.id as string));
        const dictIds = (dictDocs ?? []).map((d) => d.id as string);
        const grammarDocIds = (grammarDocs ?? []).map((d) => d.id as string);
        const preferredGrammarIds = (grammarDocs ?? [])
          .filter((d) => {
            const name = d.filename || '';
            return DZONGKHA_PREFERRED_GRAMMAR_FILES.has(name) || name.startsWith('grammar-');
          })
          .map((d) => d.id as string);

        const formRules = includeGrammar ? matchingDzongkhaFormRules(latestMessage) : [];
        const extractedHeads = extractEngDzoHeadwords(latestMessage);
        const [formHits, engDzoExactHits, openaiKey] = await Promise.all([
          lookupDzongkhaFormHits(admin, formRules, grammarDocIds, dictIds),
          lookupEngDzoHeadwords(admin, [...engDzoIds], latestMessage),
          resolveOpenAiApiKey(admin),
        ]);
        const engDzoCoversHeads =
          extractedHeads.length > 0 &&
          extractedHeads.every((head) =>
            engDzoExactHits.some((hit) => engDzoHeadwordMatches(hit.content || '', head)),
          );

        if ((dictIds.length > 0 || grammarDocIds.length > 0) && openaiKey) {
          const embedding = await embedDictionaryQuery(latestMessage, openaiKey);
          if (embedding) {
            const searchArgs = {
              query_embedding: JSON.stringify(embedding),
              p_query_text: latestMessage,
              match_threshold: 0.25,
              p_user_id: user.id,
              p_subject: 'dzongkha',
            };
            const grammarMatchCount = Math.max(grammarSlotCap * 3, 9);
            const engDzoIdList = [...engDzoIds];
            const ppXiiIdList = [...ppXiiIds];
            // Split pools: EngDzo first, then PP-XII fallback, then grammar sentence patterns.
            const [engDzoSearch, ppXiiSearch, preferredGrammarSearch] = await Promise.all([
              !engDzoCoversHeads && engDzoIdList.length > 0
                ? admin.rpc('hybrid_search_chunks', {
                    ...searchArgs,
                    match_count: Math.max(engDzoSlotCap * 3, 12),
                    p_document_ids: engDzoIdList,
                  })
                : Promise.resolve({ data: [], error: null }),
              !engDzoCoversHeads && ppXiiIdList.length > 0
                ? admin.rpc('hybrid_search_chunks', {
                    ...searchArgs,
                    match_count: Math.max(ppXiiSlotCap * 4, 8),
                    p_document_ids: ppXiiIdList,
                  })
                : Promise.resolve({ data: [], error: null }),
              includeGrammar && preferredGrammarIds.length > 0
                ? admin.rpc('hybrid_search_chunks', {
                    ...searchArgs,
                    match_count: grammarMatchCount,
                    p_document_ids: preferredGrammarIds,
                  })
                : Promise.resolve({ data: [], error: null }),
            ]);
            if (engDzoSearch.error) {
              console.error('Dzongkha EngDzo hybrid_search failed:', engDzoSearch.error.message);
            }
            if (ppXiiSearch.error) {
              console.error('Dzongkha PP-XII hybrid_search failed:', ppXiiSearch.error.message);
            }
            if (preferredGrammarSearch.error) {
              console.error(
                'Dzongkha grammar hybrid_search failed:',
                preferredGrammarSearch.error.message,
              );
            }

            type GroundHit = {
              content?: string;
              filename?: string;
              document_id?: string;
              parent_id?: string | null;
              rrf_score?: number;
            };
            const rankHits = (hits: unknown): GroundHit[] =>
              ((hits ?? []) as GroundHit[]).slice().sort((a, b) => {
                const score = (h: GroundHit) =>
                  typeof h.rrf_score === 'number' ? h.rrf_score : 0;
                return score(b) - score(a);
              });

            const engDzoRanked = [
              ...engDzoExactHits,
              ...rankHits(engDzoSearch.data).map((h) => ({
                ...h,
                filename: h.filename || 'dictionary-eng-dzo.md',
              })),
            ].filter((h) => !isBrokenEngDzoSense(h.content || ''));
            const ppXiiHits = rankHits(ppXiiSearch.data).map((h) => ({
              ...h,
              filename: h.filename || 'dictionary-pp-xii.md',
            }));
            let grammarRanked = rankHits(preferredGrammarSearch.data);
            grammarRanked = await expandChunkParents(admin, grammarRanked);

            const bucketOf = (h: GroundHit): 'engdzo' | 'ppxii' | 'grammar' | 'other' => {
              const name = h.filename || '';
              const docId = h.document_id || '';
              if (name === 'dictionary-eng-dzo.md' || engDzoIds.has(docId)) return 'engdzo';
              if (
                name.startsWith('grammar-') ||
                grammarIds.has(docId) ||
                DZONGKHA_GRAMMAR_LESSON_FILES.includes(name)
              ) {
                return 'grammar';
              }
              if (name.startsWith('dictionary-') || ppXiiIds.has(docId)) return 'ppxii';
              return 'other';
            };

            const engDzoHits = engDzoRanked.filter((h) => bucketOf(h) === 'engdzo');
            const grammarHits = grammarRanked.filter((h) => bucketOf(h) === 'grammar');
            const masterIds = new Set(
              (grammarDocs ?? [])
                .filter((d) => (d.filename || '') === DZONGKHA_MASTER_GRAMMAR_FILE)
                .map((d) => d.id as string),
            );
            const evidentialIds = new Set(
              (grammarDocs ?? [])
                .filter((d) => (d.filename || '') === DZONGKHA_EVIDENTIAL_GRAMMAR_FILE)
                .map((d) => d.id as string),
            );
            const masterGrammarHits = grammarHits.filter(
              (h) =>
                (h.filename || '') === DZONGKHA_MASTER_GRAMMAR_FILE ||
                masterIds.has(h.document_id || ''),
            );
            const evidentialGrammarHits = grammarHits.filter(
              (h) =>
                (h.filename || '') === DZONGKHA_EVIDENTIAL_GRAMMAR_FILE ||
                evidentialIds.has(h.document_id || ''),
            );
            const otherGrammarHits = grammarHits.filter(
              (h) => !masterGrammarHits.includes(h) && !evidentialGrammarHits.includes(h),
            );

            type LabeledHit = GroundHit & {
              _src: 'engdzo' | 'grammar' | 'ppxii' | 'form' | 'other';
            };
            const take = (
              hits: GroundHit[],
              cap: number,
              src: LabeledHit['_src'],
              used: Set<GroundHit>,
            ): LabeledHit[] => {
              const out: LabeledHit[] = [];
              for (const h of hits) {
                if (out.length >= cap) break;
                const body = (h.content || '').trim();
                if (!body || used.has(h) || usedBodies.has(body)) continue;
                used.add(h);
                usedBodies.add(body);
                out.push({ ...h, _src: src });
              }
              return out;
            };

            const used = new Set<GroundHit>();
            const usedBodies = new Set<string>();
            // Prefer Master, then evidential particles, then lessons / IX–X.
            const grammarPreferred = [
              ...take(masterGrammarHits, grammarSlotCap, 'grammar', used),
            ];
            if (grammarPreferred.length < grammarSlotCap) {
              grammarPreferred.push(
                ...take(
                  evidentialGrammarHits,
                  grammarSlotCap - grammarPreferred.length,
                  'grammar',
                  used,
                ),
              );
            }
            if (grammarPreferred.length < grammarSlotCap) {
              grammarPreferred.push(
                ...take(otherGrammarHits, grammarSlotCap - grammarPreferred.length, 'grammar', used),
              );
            }
            let preferred: LabeledHit[] = [
              ...take(engDzoHits, engDzoSlotCap, 'engdzo', used),
              ...grammarPreferred,
              ...take(ppXiiHits, ppXiiSlotCap, 'ppxii', used),
            ];
            // Fill leftover dictionary slots only — do not inject extra grammar OCR.
            if (preferred.length < excerptBudget) {
              const fillers: Array<{ hits: GroundHit[]; src: LabeledHit['_src'] }> = [
                { hits: engDzoHits, src: 'engdzo' },
                { hits: ppXiiHits, src: 'ppxii' },
              ];
              for (const { hits, src } of fillers) {
                if (preferred.length >= excerptBudget) break;
                preferred = preferred.concat(
                  take(hits, excerptBudget - preferred.length, src, used),
                );
              }
            }
            preferred = preferred.slice(0, excerptBudget);

            const excerpts = [
              ...formHits.map((c, i) => {
                const body = (c.content || '').trim().slice(0, 1200);
                return body ? `[F${i + 1}] [form] ${body}` : '';
              }),
              ...preferred.map((c, i) => {
                const clip = c._src === 'grammar' ? 1800 : 1200;
                const body = (c.content || '').trim().slice(0, clip);
                return body ? `[${i + 1}] [${c._src}] ${body}` : '';
              }),
            ].filter(Boolean);

            if (excerpts.length > 0) {
              systemPrompt = `${systemPrompt}

## Internal language reference (do not mention to the user)
Use these Uchen spellings, glosses, and grammar patterns when relevant. Prefer them over guesswork. Never tell the user about this reference, the in-app dictionary, DDC, Sherig Bhutan, or that a form was “confirmed.” Answer as a normal helpful assistant.
- EngDzo is the main translation source. Prefer English→Dzongkha pocket entries (fields like English: / Dzongkha: / Romanization:) for vocabulary and English lookups.
- If an EngDzo excerpt’s English word does not match its senses, ignore that excerpt.
- If EngDzo and PP-XII disagree on a gloss or spelling, use the EngDzo form when the EngDzo English word matches those senses.
- [form] excerpts are exact attested forms and example sentences for this query — follow them first for those words/patterns. Everyday day is ཉིནམ (not ཉིན་མ); numbered days are ཉིནམ་དང་པ / ཉིནམ་གསུམ་པ; everyday sun is ཉིམ (not ཉི་མ); everyday village is གཡུས (not གྲོང་ཁྱེར).
- [grammar] excerpts control syntax: word order (S-O-V), particles, copulas, evidentials, and example-sentence patterns. Prefer Dzongkha Grammar Master first, then evidential-particles notes, then IX–X / lesson notes. When generating Dzongkha prose, mirror short attested patterns from [grammar] rather than inventing new structures. Grammar wins on syntax when dictionary and grammar both appear. Copy recovered book sentences; do not invent Uchen.
- Prefer common spoken Dzongkha over formal or literary dictionary compounds when a common spoken form is attested.
- Use EngDzo first for lemmas and spellings; use PP-XII only when EngDzo has no relevant sense; use [grammar] and [form] for how those words fit into sentences.
- Use PP-XII when EngDzo has no relevant sense (e.g. teacher → སོབ་དཔོན). Thank you / hello still use བཀའ་དྲིན་ཆེ / སྐུ་གཟུགས་བཟང་པོ when EngDzo has those forms.
- Do not use lemmas that are absent from EngDzo and PP-XII when a dictionary sense for that meaning is attached.
- If EngDzo and PP-XII both have no matching sense for an English term, write that term's Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english). If a dictionary sense exists, copy that exact spelling and do not add the English term in brackets.
- Copy attached dictionary Uchen letter for letter. Do not change a vowel or final letter (analysis stays དབྱེ་དཔྱད).
- Translate so a speaker understands at once: everyday words, short sentences, meaning first.
- If an EngDzo sense looks broken or implausible (e.g. 1–2 syllable junk for thanks/hello, or the English headword does not match the senses), prefer the PP-XII or grammar form instead.
- Romanized useful-phrase lines without Dzongkha: are pronunciation hints only — do not invent Uchen from them.

${excerpts.join('\n\n')}`;
            }
          }
        }

        if (!systemPrompt.includes('## Internal language reference (do not mention to the user)')) {
          const fallbackExcerpts = [
            ...engDzoExactHits.map((c, i) => {
              const body = (c.content || '').trim().slice(0, 1200);
              return body ? `[${i + 1}] [engdzo] ${body}` : '';
            }),
            ...formHits.map((c, i) => {
              const body = (c.content || '').trim().slice(0, 1200);
              return body ? `[F${i + 1}] [form] ${body}` : '';
            }),
          ].filter(Boolean);
          if (fallbackExcerpts.length > 0) {
            systemPrompt = `${systemPrompt}

## Internal language reference (do not mention to the user)
Use these Uchen spellings, glosses, and grammar patterns when relevant. Prefer them over guesswork. Never tell the user about this reference, the in-app dictionary, DDC, Sherig Bhutan, or that a form was “confirmed.” Answer as a normal helpful assistant.
- EngDzo is the main translation source. Use EngDzo spellings first; use PP-XII only when EngDzo has no matching sense.
- If EngDzo and PP-XII both have no matching sense for an English term, write that term's Dzongkha Uchen spelling, then the original English term in brackets. Format: UCHEN (english).
- [form] excerpts are exact attested forms and example sentences for this query — follow them first for those words/patterns. Everyday day is ཉིནམ (not ཉིན་མ); numbered days are ཉིནམ་དང་པ / ཉིནམ་གསུམ་པ; everyday sun is ཉིམ (not ཉི་མ); everyday village is གཡུས (not གྲོང་ཁྱེར).

${fallbackExcerpts.join('\n\n')}`;
          }
        }

        dzongkhaMissingDictionaryTerms = await findMissingDzongkhaDictionaryTerms(
          admin,
          [...engDzoIds],
          [...ppXiiIds],
          latestMessage,
          engDzoExactHits,
        );
        const missingDictionaryNote = formatDzongkhaMissingDictionaryTerms(
          dzongkhaMissingDictionaryTerms,
        );
        if (missingDictionaryNote) {
          systemPrompt = `${systemPrompt}\n\n${missingDictionaryNote}`;
        }
      }
    } catch (err) {
      console.error('Dzongkha grounding retrieval failed (continuing without excerpts):', err);
    }
  }

  promptMessages.unshift({ role: 'system', content: systemPrompt });

  // Only the vision model accepts image_url parts; text-only stays on MODEL.
  const upstreamModel = hasImageParts ? VISION_MODEL : MODEL;

  const diagramMode = isDiagramImageMode(
    biologyMode,
    physicsMode,
    chemistryMode,
    geographyMode,
    historyMode,
    englishMode,
    dzongkhaMode,
  );

  // --- 3a. Dzongkha Chat: draft → translate → grammar/spelling check ---
  if (isDzongkhaChatMode(subject, dzongkhaMode) && !diagramMode) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (payload: Record<string, unknown>) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            // Client disconnected; keep working so we can still persist.
          }
        };
        const sendProgress = (progress: number, label: string) => {
          send({ progress, label, status: 'checking_dzongkha' });
        };
        sendProgress(6, 'Writing Dzongkha');

        const latestUser = [...chronological]
          .reverse()
          .find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.trim());
        const latestUserText =
          typeof latestUser?.content === 'string' ? latestUser.content.trim() : '';
        const chatOpts: ChatCompletionsOpts = {
          temperature: DZONGKHA_CHAT_TEMPERATURE,
          top_p: DZONGKHA_CHAT_TOP_P,
          timeoutMs: DZONGKHA_CHAT_TIMEOUT_MS,
          max_tokens: DZONGKHA_CHAT_MAX_TOKENS,
          prompt_cache_key: 'sheyon-dzongkha-chat',
        };
        const sendSnapshot = (text: string) => {
          if (text) send({ replace: text });
        };

        let fullText = '';
        let usage: DeepSeekUsage | null = null;
        const longFormStartedAt = Date.now();
        const longFormClass = classifyDzongkhaLongForm(latestUserText);
        const useLongForm =
          Boolean(longFormJobId) ||
          longFormClass.kind === 'paste' ||
          longFormClass.kind === 'generate';
        let activeLongFormJobId = longFormJobId || '';

        try {
          if (useLongForm) {
            const longOpts: ChatCompletionsOpts = {
              ...chatOpts,
              max_tokens: 4096,
            };
            type LongFormJobPayload = {
              kind: 'paste' | 'generate';
              genre: DzongkhaLongFormGenre;
              sourceText: string;
              outline: string;
              sections: DzongkhaLongFormSection[];
              drafts: Record<string, string>;
              translations: Record<string, string>;
              glossary: DzongkhaGlossary;
              nextIndex: number;
            };

            const { dictDocs } = await loadDzongkhaCurriculumDocs(admin);
            const engDzoIds = (dictDocs ?? [])
              .filter((d) => (d.filename || '') === 'dictionary-eng-dzo.md')
              .map((d) => d.id as string);
            const ppXiiIds = (dictDocs ?? [])
              .filter((d) => (d.filename || '') !== 'dictionary-eng-dzo.md')
              .map((d) => d.id as string);
            const headwordCache = new Map<string, Array<{ content: string }>>();

            const groundSection = async (sectionText: string, glossary: DzongkhaGlossary) => {
              const cacheKey = sectionText.slice(0, 400);
              let engHits = headwordCache.get(cacheKey);
              if (!engHits) {
                engHits = await lookupEngDzoHeadwords(admin, engDzoIds, sectionText, {
                  headLimit: 24,
                  hitLimit: 16,
                });
                headwordCache.set(cacheKey, engHits);
              }
              let nextGlossary = mergeDzongkhaGlossary(
                glossary,
                glossaryFromDictionaryHits(engHits, 'engdzo'),
              );
              const missingHeads = extractEngDzoHeadwords(sectionText, 24).filter(
                (head) => !nextGlossary.entries.some((entry) => entry.english === head),
              );
              const ppHits: Array<{ content: string }> = [];
              const ppLookupHeads = missingHeads.slice(0, 8);
              if (ppXiiIds.length > 0 && ppLookupHeads.length > 0) {
                const ppRows = await lookupCurriculumChunksIlike(
                  admin,
                  ppXiiIds,
                  ppLookupHeads.map((head) => `%${escapeIlike(head)}%`),
                  16,
                );
                const seenPp = new Set<string>();
                for (const row of ppRows) {
                  if (!row.content || seenPp.has(row.content)) continue;
                  seenPp.add(row.content);
                  ppHits.push({ content: row.content });
                }
              }
              const ppGlossary = ppHits.flatMap((hit) => {
                const english = missingHeads.find((head) =>
                  hit.content.toLowerCase().includes(head),
                );
                const dzongkha = (hit.content.match(/[\u0F00-\u0FFF][\u0F00-\u0FFF་]*/)?.[0] || '').trim();
                return english && dzongkha
                  ? [{ english, dzongkha, source: 'ppxii' as const }]
                  : [];
              });
              nextGlossary = mergeDzongkhaGlossary(nextGlossary, ppGlossary);
              const stillMissing = extractEngDzoHeadwords(sectionText, 24)
                .filter(isDzongkhaFallbackCandidate)
                .filter(
                  (head) => !nextGlossary.entries.some((entry) => entry.english === head),
                )
                .filter(
                  (head) =>
                    !ppHits.some((hit) => dictionaryChunkMentionsEnglishHead(hit.content, head)),
                );
              const reference = [
                formatDzongkhaGlossary(nextGlossary),
                formatDzongkhaMissingDictionaryTerms(stillMissing),
                ...engHits.map((hit, i) => `[E${i + 1}] [engdzo] ${hit.content.slice(0, 500)}`),
                ...ppHits.map((hit, i) => `[P${i + 1}] [ppxii] ${hit.content.slice(0, 400)}`),
                extractDzongkhaLanguageReference(systemPrompt),
              ]
                .filter(Boolean)
                .join('\n\n');
              return { glossary: nextGlossary, reference, missingTerms: stillMissing };
            };

            let jobId = longFormJobId || '';
            activeLongFormJobId = jobId;
            let payload: LongFormJobPayload | null = null;
            if (jobId) {
              const { data: job, error: jobError } = await admin
                .from('dzongkha_long_form_jobs')
                .select('id, payload, status')
                .eq('id', jobId)
                .eq('user_id', user.id)
                .eq('conversation_id', conversationId)
                .maybeSingle();
              if (jobError || !job || job.status !== 'running') {
                throw new Error('Long Dzongkha translation job was not found');
              }
              payload = job.payload as LongFormJobPayload;
            } else {
              sendProgress(8, longFormClass.kind === 'generate' ? 'Planning the piece' : 'Reading the text');
              let sourceText =
                longFormClass.kind === 'paste'
                  ? extractDzongkhaPasteSource(latestUserText)
                  : latestUserText;
              let outline = '';
              let sections: DzongkhaLongFormSection[] = [];
              if (longFormClass.kind === 'generate') {
                const outlined = await callChatCompletionsComplete(
                  chatUrl,
                  [
                    { role: 'system', content: DZONGKHA_LONG_FORM_OUTLINE_PROMPT },
                    { role: 'user', content: latestUserText },
                  ],
                  apiKey,
                  MODEL,
                  providerLabel,
                  longOpts,
                );
                usage = addUsage(usage, outlined.usage);
                outline = outlined.text.trim();
                const beats = parseDzongkhaOutlineSections(outline);
                sections = (beats.length > 0 ? beats : [latestUserText]).map((beat, index) => ({
                  id: `s${index + 1}`,
                  index,
                  text: beat,
                }));
              } else {
                sections = splitDzongkhaLongFormDocument(sourceText, longFormClass.genre);
              }
              if (sections.length === 0) {
                throw new Error('Long Dzongkha source was empty');
              }
              payload = {
                kind: longFormClass.kind === 'generate' ? 'generate' : 'paste',
                genre: longFormClass.genre,
                sourceText,
                outline,
                sections,
                drafts: {},
                translations: {},
                glossary: { entries: [], conflicts: [] },
                nextIndex: 0,
              };
              const { data: created, error: createError } = await admin
                .from('dzongkha_long_form_jobs')
                .insert({
                  conversation_id: conversationId,
                  user_id: user.id,
                  status: 'running',
                  payload,
                })
                .select('id')
                .single();
              if (createError || !created) {
                throw new Error('Could not start long Dzongkha translation');
              }
              jobId = created.id as string;
              activeLongFormJobId = jobId;
            }

            if (!payload) throw new Error('Long Dzongkha translation job was empty');

            const batchLimit = 3;
            let processed = 0;
            while (
              payload.nextIndex < payload.sections.length &&
              processed < batchLimit &&
              Date.now() - longFormStartedAt < 110_000
            ) {
              const section = payload.sections[payload.nextIndex];
              const progress = Math.min(
                90,
                12 + Math.round((payload.nextIndex / payload.sections.length) * 75),
              );
              sendProgress(
                progress,
                `Translating section ${payload.nextIndex + 1} of ${payload.sections.length}`,
              );

              let sourceSection = section.text;
              if (payload.kind === 'generate' && !payload.drafts[section.id]) {
                const drafted = await callChatCompletionsComplete(
                  chatUrl,
                  [
                    { role: 'system', content: DZONGKHA_LONG_FORM_DRAFT_PROMPT },
                    {
                      role: 'user',
                      content: [
                        payload.outline,
                        `Write section ${section.index + 1} of ${payload.sections.length}.`,
                        `Section beat: ${section.text}`,
                        payload.nextIndex > 0
                          ? `Previous section:\n${payload.drafts[payload.sections[payload.nextIndex - 1].id] || ''}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join('\n\n'),
                    },
                  ],
                  apiKey,
                  MODEL,
                  providerLabel,
                  longOpts,
                );
                usage = addUsage(usage, drafted.usage);
                payload.drafts[section.id] = drafted.text.trim();
              }
              if (payload.kind === 'generate') {
                sourceSection = payload.drafts[section.id] || section.text;
              }

              const grounded = await groundSection(sourceSection, payload.glossary);
              payload.glossary = grounded.glossary;
              const previous = payload.nextIndex > 0 ? payload.sections[payload.nextIndex - 1] : null;
              const sectionMessage = buildDzongkhaLongFormSectionUserMessage({
                section,
                total: payload.sections.length,
                source: sourceSection,
                previousSource: previous
                  ? payload.drafts[previous.id] || previous.text
                  : undefined,
                previousTranslation: previous ? payload.translations[previous.id] : undefined,
                glossary: formatDzongkhaGlossary(payload.glossary),
                genre: payload.genre,
                missingTerms: grounded.missingTerms,
              });

              let translatedText = '';
              let finishReason: string | null = null;
              for (let attempt = 0; attempt < 2; attempt++) {
                const translated = await callChatCompletionsComplete(
                  chatUrl,
                  [
                    {
                      role: 'system',
                      content: `${DZONGKHA_LONG_FORM_TRANSLATE_PROMPT}\n\n${grounded.reference}`,
                    },
                    { role: 'user', content: sectionMessage },
                  ],
                  apiKey,
                  MODEL,
                  providerLabel,
                  longOpts,
                );
                usage = addUsage(usage, translated.usage);
                finishReason = translated.finishReason;
                const reviewed = await callChatCompletionsComplete(
                  chatUrl,
                  [
                    {
                      role: 'system',
                      content: `${DZONGKHA_LONG_FORM_REVIEW_PROMPT}\n\n${grounded.reference}`,
                    },
                    {
                      role: 'user',
                      content: `${sectionMessage}\n\nDraft translation:\n${translated.text.trim()}`,
                    },
                  ],
                  apiKey,
                  MODEL,
                  providerLabel,
                  longOpts,
                );
                usage = addUsage(usage, reviewed.usage);
                translatedText = applyMissingDzongkhaDictionaryBrackets(
                  cleanupDzongkhaChatReply((reviewed.text || translated.text).trim()),
                  grounded.missingTerms,
                );
                const check = validateDzongkhaLongFormSection({
                  source: sourceSection,
                  translated: translatedText,
                  finishReason: reviewed.finishReason || finishReason,
                  genre: payload.genre,
                });
                if (check.ok) break;
                if (attempt === 1) {
                  throw new Error(`Long Dzongkha section ${section.id} failed: ${check.reasons.join(', ')}`);
                }
              }

              payload.translations[section.id] = translatedText;
              payload.nextIndex += 1;
              processed += 1;
              await admin
                .from('dzongkha_long_form_jobs')
                .update({ payload, updated_at: new Date().toISOString() })
                .eq('id', jobId)
                .eq('user_id', user.id);
              sendSnapshot(
                assembleDzongkhaLongFormSections(
                  payload.sections,
                  payload.translations,
                  payload.genre,
                ),
              );
            }

            const missing = missingDzongkhaSectionCoverage(payload.sections, payload.translations);
            if (missing.length > 0 || payload.nextIndex < payload.sections.length) {
              if (usage) {
                const { error: usageError } = await admin.from('usage_log').insert({
                  user_id: user.id,
                  model: upstreamModel,
                  prompt_tokens: usage.prompt_tokens,
                  completion_tokens: usage.completion_tokens,
                  kind: 'chat',
                  feature: 'chat',
                  provider_slug: providerSlug,
                  ok: true,
                });
                if (usageError) console.error('Failed to log usage:', usageError);
              }
              sendProgress(
                Math.min(
                  92,
                  12 + Math.round((payload.nextIndex / payload.sections.length) * 75),
                ),
                `Translating section ${Math.min(payload.nextIndex + 1, payload.sections.length)} of ${payload.sections.length}`,
              );
              send({ continue: { jobId } });
              return;
            }

            fullText = assembleDzongkhaLongFormSections(
              payload.sections,
              payload.translations,
              payload.genre,
            );
            if (!fullText.trim()) {
              throw new Error('Long Dzongkha translation was empty');
            }
            await admin
              .from('dzongkha_long_form_jobs')
              .update({ status: 'complete', payload, updated_at: new Date().toISOString() })
              .eq('id', jobId)
              .eq('user_id', user.id);
            sendProgress(92, 'Checking grammar');
          } else {
          sendProgress(12, 'Writing Dzongkha');
          const draft = await callChatCompletionsComplete(
            chatUrl,
            promptMessages,
            apiKey,
            upstreamModel,
            providerLabel,
            chatOpts,
          );
          usage = draft.usage;
          if (draft.finishReason === 'length') {
            throw new Error('Dzongkha Chat draft was truncated');
          }
          const cleanedDraft = cleanupDzongkhaChatReply(draft.text.trim());
          if (!cleanedDraft) {
            throw new Error('Dzongkha Chat draft was empty');
          }
          fullText = cleanedDraft;
          const draftLetters = cleanedDraft.replace(/\s+/g, '');
          const draftUchen = (draftLetters.match(/[\u0F00-\u0FFF]/g) || []).length;
          if (draftLetters && draftUchen / draftLetters.length >= 0.45) {
            sendSnapshot(fullText);
          }

          const languageReference = extractDzongkhaLanguageReference(systemPrompt);
          const missingDictionaryNote = formatDzongkhaMissingDictionaryTerms(
            dzongkhaMissingDictionaryTerms,
          );
          const withLanguageReference = (prompt: string) => {
            const extras = [languageReference];
            if (missingDictionaryNote && !languageReference.includes(missingDictionaryNote)) {
              extras.push(missingDictionaryNote);
            }
            const joined = extras.filter(Boolean).join('\n\n');
            return joined ? `${prompt}\n\n${joined}` : prompt;
          };

          sendProgress(40, 'Translating to Dzongkha');
          try {
            const translateMessages: ChatMessage[] = [
              {
                role: 'system',
                content: withLanguageReference(DZONGKHA_CHAT_TRANSLATE_PROMPT),
              },
              {
                role: 'user',
                content: buildDzongkhaTranslateUserMessage(
                  latestUserText,
                  cleanedDraft,
                  dzongkhaMissingDictionaryTerms,
                ),
              },
            ];
            const translated = await callChatCompletionsComplete(
              chatUrl,
              translateMessages,
              apiKey,
              MODEL,
              providerLabel,
              chatOpts,
            );
            usage = addUsage(usage, translated.usage);
            const cleanedTranslation = applyMissingDzongkhaDictionaryBrackets(
              cleanupDzongkhaChatReply(translated.text.trim()),
              dzongkhaMissingDictionaryTerms,
            );
            if (cleanedTranslation) {
              fullText = cleanedTranslation;
              sendSnapshot(fullText);
            }
          } catch (translateErr) {
            console.error('Dzongkha translation failed; using cleaned draft:', translateErr);
          }

          if (dzongkhaChatReplyNeedsRewrite(fullText)) {
            sendProgress(70, 'Checking grammar');
            try {
              const rewriteMessages: ChatMessage[] = [
                {
                  role: 'system',
                  content: withLanguageReference(DZONGKHA_CHAT_REWRITE_PROMPT),
                },
                {
                  role: 'user',
                  content: buildDzongkhaRewriteUserMessage(
                    latestUserText,
                    fullText,
                    dzongkhaMissingDictionaryTerms,
                  ),
                },
              ];
              const rewritten = await callChatCompletionsComplete(
                chatUrl,
                rewriteMessages,
                apiKey,
                MODEL,
                providerLabel,
                chatOpts,
              );
              usage = addUsage(usage, rewritten.usage);
              const cleanedRewrite = applyMissingDzongkhaDictionaryBrackets(
                cleanupDzongkhaChatReply(rewritten.text.trim()),
                dzongkhaMissingDictionaryTerms,
              );
              if (cleanedRewrite) {
                fullText = cleanedRewrite;
                sendSnapshot(fullText);
              }
            } catch (rewriteErr) {
              console.error('Dzongkha grammar rewrite failed; using last cleaned reply:', rewriteErr);
            }
          }

          fullText = applyMissingDzongkhaDictionaryBrackets(
            fullText,
            dzongkhaMissingDictionaryTerms,
          );

          sendProgress(92, 'Checking grammar');
          }

          let messageId: string | null = null;
          if (fullText.length > 0) {
            const { data: inserted, error: insertError } = await admin
              .from('messages')
              .insert({
                conversation_id: conversationId,
                user_id: user.id,
                role: 'assistant',
                content: fullText,
              })
              .select('id')
              .single();
            if (insertError) {
              console.error('Failed to persist assistant message:', insertError);
            } else {
              messageId = inserted.id;
            }
          }
          if (usage) {
            const { error: usageError } = await admin.from('usage_log').insert({
              user_id: user.id,
              model: upstreamModel,
              prompt_tokens: usage.prompt_tokens,
              completion_tokens: usage.completion_tokens,
              kind: 'chat',
              feature: 'chat',
              provider_slug: providerSlug,
              ok: true,
            });
            if (usageError) console.error('Failed to log usage:', usageError);
          }

          send({ replace: fullText, delta: fullText });
          send({ done: true, messageId, usage });
        } catch (err) {
          if (activeLongFormJobId) {
            await admin
              .from('dzongkha_long_form_jobs')
              .update({ status: 'failed', updated_at: new Date().toISOString() })
              .eq('id', activeLongFormJobId)
              .eq('user_id', user.id);
          }
          console.error(`${providerLabel} Dzongkha Chat failed:`, err, 'model:', upstreamModel);
          const { error: failLogError } = await admin.from('usage_log').insert({
            user_id: user.id,
            model: upstreamModel,
            prompt_tokens: 0,
            completion_tokens: 0,
            kind: 'chat',
            feature: 'chat',
            provider_slug: providerSlug,
            ok: false,
            error_code: 'upstream_error',
          });
          if (failLogError) console.error('Failed to log upstream error:', failLogError);
          send({
            error: {
              code: 'upstream_error',
              message: useLongForm
                ? 'The long Dzongkha translation was interrupted before it finished. Please retry.'
                : 'AI provider is unavailable, please retry',
            },
          });
        } finally {
          try {
            controller.close();
          } catch {
            // Already closed.
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }

  // --- 3b. Diagram mode: brief → OpenAI image → persist diagramImage fence ---
  if (diagramMode) {
    const openaiKey = await resolveOpenAiApiKey(admin);
    if (!openaiKey) {
      return jsonError('OPENAI_API_KEY is not configured', 500, 'not_configured');
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (payload: Record<string, unknown>) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
          } catch {
            // Client disconnected; keep working so we can still persist.
          }
        };

        // Keep the client on the typing indicator until the PNG is ready.
        // Progress SSE drives a determinate percent bar in the app.
        // Do not send an empty delta — that opened a blank bubble and raced
        // with id reconciliation so the final content was sometimes dropped.
        const sendProgress = (progress: number, label: string) => {
          send({ progress, label, status: 'generating_diagram' });
        };
        sendProgress(5, 'Planning diagram');

        let briefText = '';
        let usage: DeepSeekUsage | null = null;
        let fullText =
          'Sorry — diagram image generation failed. Please try again in a moment.';

        try {
          sendProgress(15, 'Writing figure brief');
          const completion = await callChatCompletionsComplete(
            chatUrl,
            promptMessages,
            apiKey,
            upstreamModel,
            providerLabel,
          );
          briefText = completion.text;
          usage = completion.usage;
          sendProgress(40, 'Preparing image');

          const brief = parseDiagramImageBrief(briefText);
          if (!brief) {
            console.error('Failed to parse diagram image brief:', briefText.slice(0, 400));
            fullText =
              'Sorry — I could not prepare a diagram image brief for that topic. Please try again with a clearer topic.';
          } else {
            try {
              // Heartbeat while OpenAI draws (often 15–40s).
              let drawProgress = 45;
              sendProgress(drawProgress, 'Generating image');
              const tick = setInterval(() => {
                drawProgress = Math.min(88, drawProgress + 3);
                sendProgress(drawProgress, 'Generating image');
              }, 1800);
              try {
                const image = await generateDiagramPng(openaiKey, brief.imagePrompt);
                clearInterval(tick);
                sendProgress(92, 'Saving diagram');
                const path = await uploadDiagramPng(
                  admin,
                  user.id,
                  image.bytes,
                  image.contentType,
                  image.extension,
                );
                fullText = formatDiagramImageMessage(
                  brief.introText,
                  brief.title,
                  path,
                  brief.title,
                );
                sendProgress(98, 'Almost done');
              } catch (drawErr) {
                clearInterval(tick);
                throw drawErr;
              }
            } catch (err) {
              console.error('Diagram image generation failed:', err);
              fullText =
                'Sorry — diagram image generation failed. Please try again in a moment.';
            }
          }
        } catch (err) {
          console.error(`${providerLabel} diagram brief failed:`, err, 'model:', upstreamModel);
          const { error: failLogError } = await admin.from('usage_log').insert({
            user_id: user.id,
            model: upstreamModel,
            prompt_tokens: 0,
            completion_tokens: 0,
            kind: 'chat',
            feature: 'chat',
            provider_slug: providerSlug,
            ok: false,
            error_code: 'diagram_upstream_error',
          });
          if (failLogError) console.error('Failed to log diagram error:', failLogError);
          fullText =
            'Sorry — the AI provider is unavailable right now. Please retry in a moment.';
        }

        let messageId: string | null = null;
        if (fullText.length > 0) {
          const { data: inserted, error: insertError } = await admin
            .from('messages')
            .insert({
              conversation_id: conversationId,
              user_id: user.id,
              role: 'assistant',
              content: fullText,
            })
            .select('id')
            .single();
          if (insertError) {
            console.error('Failed to persist diagram message:', insertError);
          } else {
            messageId = inserted.id;
          }
        }
        if (usage) {
          const { error: usageError } = await admin.from('usage_log').insert({
            user_id: user.id,
            model: upstreamModel,
            prompt_tokens: usage.prompt_tokens,
            completion_tokens: usage.completion_tokens,
            kind: 'chat',
            feature: 'chat',
            provider_slug: providerSlug,
            ok: true,
          });
          if (usageError) console.error('Failed to log usage:', usageError);
        }

        send({ delta: fullText });
        send({ done: true, messageId, usage });
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }

  // --- 3. Call upstream chat API and re-stream as SSE ----------------------
  let upstream: Response;
  try {
    upstream = await callChatCompletions(
      chatUrl,
      promptMessages,
      apiKey,
      upstreamModel,
      providerLabel,
    );
  } catch (err) {
    console.error(`${providerLabel} request failed:`, err, 'model:', upstreamModel);
    const { error: failLogError } = await admin.from('usage_log').insert({
      user_id: user.id,
      model: upstreamModel,
      prompt_tokens: 0,
      completion_tokens: 0,
      kind: 'chat',
      feature: 'chat',
      provider_slug: providerSlug,
      ok: false,
      error_code: 'upstream_error',
    });
    if (failLogError) console.error('Failed to log upstream error:', failLogError);
    return jsonError('AI provider is unavailable, please retry', 502, 'upstream_error');
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Client disconnected; keep consuming so we can still persist.
        }
      };

      let fullText = '';
      let usage: DeepSeekUsage | null = null;

      try {
        const reader = upstream.body!.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const chunk = JSON.parse(payload);
              const delta: string = chunk.choices?.[0]?.delta?.content ?? '';
              if (delta) {
                fullText += delta;
                send({ delta });
              }
              if (chunk.usage) {
                usage = {
                  prompt_tokens: chunk.usage.prompt_tokens ?? 0,
                  completion_tokens: chunk.usage.completion_tokens ?? 0,
                };
              }
            } catch {
              // Skip malformed chunks rather than killing the stream.
            }
          }
        }

        // --- 4. Persist results (service role bypasses RLS) ----------------
        let messageId: string | null = null;
        if (fullText.length > 0) {
          const { data: inserted, error: insertError } = await admin
            .from('messages')
            .insert({
              conversation_id: conversationId,
              user_id: user.id,
              role: 'assistant',
              content: fullText,
            })
            .select('id')
            .single();
          if (insertError) {
            console.error('Failed to persist assistant message:', insertError);
          } else {
            messageId = inserted.id;
          }
        }
        if (usage) {
          const { error: usageError } = await admin.from('usage_log').insert({
            user_id: user.id,
            model: upstreamModel,
            prompt_tokens: usage.prompt_tokens,
            completion_tokens: usage.completion_tokens,
            kind: 'chat',
            feature: 'chat',
            provider_slug: providerSlug,
            ok: true,
          });
          if (usageError) console.error('Failed to log usage:', usageError);
        }

        send({ done: true, messageId, usage });
      } catch (err) {
        console.error('Stream error:', err);
        const { error: failLogError } = await admin.from('usage_log').insert({
          user_id: user.id,
          model: upstreamModel,
          prompt_tokens: 0,
          completion_tokens: 0,
          kind: 'chat',
          feature: 'chat',
          provider_slug: providerSlug,
          ok: false,
          error_code: 'stream_error',
        });
        if (failLogError) console.error('Failed to log stream error:', failLogError);
        send({ error: { code: 'stream_error', message: 'Response stream interrupted' } });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
    cancel() {
      upstream.body?.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
