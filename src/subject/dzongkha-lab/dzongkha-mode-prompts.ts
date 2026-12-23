import type { DzongkhaMode } from '@/types/chat';
import type { SubjectPrompts } from '@/subject/subjects/types';
import {
  DZONGKHA_DIAGRAM_ADDENDUM,
  SUBJECT_DIAGRAM_IMAGE_ACCURACY_RULES,
  SUBJECT_DIAGRAM_IMAGE_CONTRACT,
} from '@/subject/diagram-prompt';

/**
 * Fallback beginner seed — Diagram/Map stay seed-limited.
 * Vocab/Lab may use dictionary excerpts attached by the server.
 * Keep in sync with DZONGKHA_MODE_PROMPTS in supabase/functions/deepseek-chat/index.ts
 */
const SEED_LEXICON = `VERIFIED SEED LEXICON (Diagram/Map phrase panels — ONLY these Uchen unless noted otherwise; Grammar Master / PP-XII / EngDzo):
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

const OPEN_LAB_LEXICON = `VOCABULARY SOURCE for Vocab/Lab:
- Prefer EngDzo spellings first for card words. Use PP-XII only when EngDzo has no matching sense. Use Grammar Master, then evidential notes, then IX–X, for example sentences and syntax.
- You may also use the seed table when the topic fits beginners.
- Practice cards and quizzes must use recovered Grammar Master sentences (S-O-V, ང་འགྱོ་དོ།, ཁྱོད་འགྱོ་ཨིན་ན།, ང་ལྟོ་ཟཝ་ཨིན།) — NEVER invent Uchen.
- If excerpts + seed cannot cover the request, reply with one short English sentence only (no html fence) asking the user to rephrase or try Chat.
- Never use Standard Tibetan forms (བཀྲ་ཤིས་བདེ་ལེགས, ཐུགས་རྗེ་ཆེ, སློབ་དཔོན, ཁོང … ཡིན).
${SEED_LEXICON}`;

/**
 * Dzongkha generate modes - keep in sync with DZONGKHA_MODE_PROMPTS in
 * supabase/functions/deepseek-chat/index.ts
 * Note: `chat` is general assistant (no HTML generate prompt here).
 */
export const DZONGKHA_MODE_PROMPTS: Record<Exclude<DzongkhaMode, 'chat'>, string> = {
  vocab: `The user selected Vocab mode for Dzongkha (interactive flashcard lab).
${OPEN_LAB_LEXICON}
Write one short English intro, then exactly one \`\`\`html fence (<!DOCTYPE html>), no CDNs, all CSS/JS inline.
Build a flashcard / show-hide romanization workshop from EngDzo excerpts first, then PP-XII if EngDzo has no sense, and/or seed rows that match the user's topic (6–12 cards when possible). Include Check score for match or type-romanization.
Caption: "Vocab practice from EngDzo + Grammar Master + seed — ask Chat for open Q&A."
Keep JS under 220 lines. Prose outside the fence.`,

  diagram: `The user selected Diagram mode for Dzongkha (practice UI — Grammar Master / seed S-O-V diagrams). The server will turn your brief into a PNG.
${SEED_LEXICON}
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
${OPEN_LAB_LEXICON}
Write one short English intro + one \`\`\`html fence (<!DOCTYPE html>), no CDNs.
Interactive quiz (Check / Next / Reset, score) using EngDzo words first, Grammar Master sentences, PP-XII only if EngDzo has no sense, and/or seed forms matching the user's topic: match gloss↔Uchen, pick correct form, reorder a short S-O-V phrase, or type romanization. Include one distractor that is the FORBIDDEN Tibetan hello and mark it wrong with a short note when greetings appear.
Caption: "Practice quiz from EngDzo + Grammar Master + seed — ask Chat for open Q&A."
Keep JS under 240 lines. Prose outside the fence.`,

  map: `The user selected Map mode for Dzongkha / Bhutan (places from Nominatim; phrases from seed list only).
${SEED_LEXICON}
Write one short English intro, then exactly one \`\`\`html fence (<!DOCTYPE html>).
Leaflet 1.9.4 from unpkg + OSM + Esri imagery; Nominatim for real Bhutan/town GeoJSON (never invent borders). ≥1100ms between Nominatim calls.
Popups and the mini facts panel may use ONLY seed / Grammar Master phrases (e.g. སྐུ་གཟུགས་བཟང་པོ, ང་འགྱོ་དོ།) — never invent place-name Dzongkha spellings.
Include: Streets/Satellite layers, search, measure, scale, invalidateSize after 200ms.
Caption: "Places from OSM/Nominatim; Dzongkha phrases from verified seed list — for open language use Dzongkha AI (Chat)."
Default: Bhutan + Thimphu/Paro markers. Keep JS under 420 lines. Prose outside the fence.`,
};

export const DZONGKHA_MODE_PLACEHOLDERS: Record<DzongkhaMode, string> = {
  chat: 'Ask anything in Dzongkha…',
  vocab: 'Flashcards from dictionary (e.g. family, food, travel)…',
  diagram: 'Seed S-O-V diagram only — or use Chat…',
  sim: 'Quiz from dictionary (e.g. greetings, school words)…',
  map: 'Bhutan map + seed greetings — language via Chat…',
};

export const DZONGKHA_EMPTY_STATE_HINTS: Record<DzongkhaMode, string> = {
  chat:
    'Dzongkha AI: ask anything — explain, write, plan, code, math, or translate (replies in Dzongkha by default). Use the English toggle to reveal a translation; tap Uchen words for glosses.',
  vocab:
    'Vocab lab: flashcards from the in-app dictionary + beginner seed. Ask for a topic (family, food, school…).',
  diagram:
    'Practice UI only (seed S-O-V). For open grammar help, switch to Chat.',
  sim: 'Lab quiz: drills from the in-app dictionary + beginner seed. Ask for a topic to practice.',
  map: 'Real Bhutan map + seed greetings only. For open language, switch to Chat.',
};

export const DZONGKHA_MODE_STARTERS: Record<DzongkhaMode, SubjectPrompts> = {
  chat: [
    'Explain photosynthesis in Dzongkha (simple)',
    'Draft a polite Dzongkha email asking for leave from school',
    'Translate: How are you? into Dzongkha',
    'Help me plan a weekend trip to Paro (reply in Dzongkha)',
  ],
  vocab: [
    'Flashcards: family words',
    'Flashcards: food and drink',
    'Flashcards: school / classroom',
    'Flashcards: greetings and thank-you',
  ],
  diagram: [
    'Diagram seed S-O-V: ང་སོབ་དཔོན་ཡིན།',
    'Show ང | སོབ་དཔོན | ཡིན as a sentence tree',
    'Label first-person ཡིན vs forbidden Tibetan ཁོང … ཡིན',
    'Diagram seed tokens only for word order',
  ],
  sim: [
    'Quiz: greetings (spot the Tibetan fake)',
    'Quiz: school vocabulary',
    'Quiz: match glosses to Uchen (food)',
    'Quiz: family words romanization',
  ],
  map: [
    'Highlight Bhutan and label Thimphu',
    'Map Paro with seed greeting in the facts panel',
    'Thimphu → Paro journey + seed thank-you phrase',
    'Bhutan map with seed hello in popups only',
  ],
};

/** Default Dzongkha chip — Chat is a general Dzongkha assistant (not translation-only). */
export const DEFAULT_DZONGKHA_MODE: DzongkhaMode = 'chat';
