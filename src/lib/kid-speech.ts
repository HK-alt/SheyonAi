/**
 * Strip markdown / code fences so TTS reads kid-friendly plain words.
 */
export function textForKidSpeech(raw: string): string {
  let text = raw;

  // Drop fenced code / quiz JSON — kids hear the intro prose only.
  text = text.replace(/```[\s\S]*?```/g, ' ');
  // Images / links
  text = text.replace(/!\[[^\]]*]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)]\([^)]*\)/g, '$1');
  // Headings / emphasis / lists
  text = text.replace(/^#{1,6}\s+/gm, '');
  text = text.replace(/[*_~`]+/g, '');
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');
  // Soften emoji clusters so TTS doesn't spell them out awkwardly
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ');
  // Keep normal punctuation — extra "..." made many TTS engines trail off quietly.
  // Collapse whitespace
  text = text.replace(/\s+/g, ' ').trim();

  // Soft length cap for TTS engines
  if (text.length > 900) {
    text = `${text.slice(0, 900).trim()}…`;
  }
  return text;
}

type VoiceLike = {
  identifier: string;
  name: string;
  language: string;
  quality?: string;
};

/** Prefer warm / clear English voices that tend to sound better for kids. */
const PREFERRED_NAME_BITS = [
  'samantha',
  'karen',
  'moira',
  'fiona',
  'tessa',
  'veena',
  'aria',
  'jenny',
  'sara',
  'zira',
  'susan',
  'hazel',
  'catherine',
  'serena',
  'google uk english female',
  'google us english',
  'microsoft aria',
  'microsoft jenny',
  'enhanced',
  'premium',
  'neural',
];

const AVOID_NAME_BITS = ['compact', 'whisper', 'novelty', 'bad news', 'pipes', 'zarvox', 'trinoids'];

function scoreVoice(voice: VoiceLike): number {
  const name = voice.name.toLowerCase();
  const lang = voice.language.toLowerCase();
  let score = 0;

  if (lang.startsWith('en-us')) score += 40;
  else if (lang.startsWith('en-gb')) score += 35;
  else if (lang.startsWith('en')) score += 25;
  else return -100;

  if (voice.quality === 'Enhanced') score += 30;

  for (const bit of PREFERRED_NAME_BITS) {
    if (name.includes(bit)) score += 20;
  }
  for (const bit of AVOID_NAME_BITS) {
    if (name.includes(bit)) score -= 50;
  }

  if (/\b(female|woman|girl)\b/.test(name)) score += 15;

  return score;
}

/**
 * Pick the friendliest available on-device English voice for kindergarten TTS.
 */
export function pickKidFriendlyVoice(voices: VoiceLike[]): VoiceLike | null {
  if (!voices.length) return null;
  let best: VoiceLike | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const score = scoreVoice(voice);
    if (score > bestScore) {
      best = voice;
      bestScore = score;
    }
  }
  return bestScore >= 0 ? best : null;
}

/** Clear, loud defaults for ages 3–5 (device TTS). */
export const KID_SPEECH_OPTIONS = {
  language: 'en-US',
  rate: 0.82,
  pitch: 1.08,
  /** Max utterance volume (0–1). */
  volume: 1,
  /** iOS: dedicated speech session so read-aloud is not ducked/quiet. */
  useApplicationAudioSession: false,
} as const;
