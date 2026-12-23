import { tryParseBilingualReply } from '@/subject/dzongkha-lab/parse-bilingual-reply';
import { hasUchen, stripCodeFences } from '@/subject/dzongkha-lab/uchen-text';

const ENGLISH_OPEN = '<!--sheyon-english-->';
const ENGLISH_CLOSE = '<!--/sheyon-english-->';
const ENGLISH_BLOCK_RE =
  /\n*<!--sheyon-english-->\s*([\s\S]*?)\s*<!--\/sheyon-english-->\s*$/;

export type DzongkhaEnglishSplit = {
  visible: string;
  english: string | null;
};

/** Split a stored Dzongkha reply from an optional hidden English block. */
export function splitDzongkhaEnglishReveal(content: string): DzongkhaEnglishSplit {
  if (!content) return { visible: content, english: null };
  const match = content.match(ENGLISH_BLOCK_RE);
  if (!match || match.index == null) {
    return { visible: content, english: null };
  }
  const english = match[1].trim();
  return {
    visible: content.slice(0, match.index).trimEnd(),
    english: english.length > 0 ? english : null,
  };
}

export function stripDzongkhaEnglishReveal(content: string): string {
  return splitDzongkhaEnglishReveal(content).visible;
}

export function attachDzongkhaEnglishReveal(visible: string, english: string): string {
  const body = stripDzongkhaEnglishReveal(visible).trimEnd();
  const translation = english.trim();
  if (!translation) return body;
  return `${body}\n\n${ENGLISH_OPEN}\n${translation}\n${ENGLISH_CLOSE}`;
}

function latinLetterCount(text: string): number {
  return (text.match(/[A-Za-z]/g) || []).length;
}

function uchenCount(text: string): number {
  return (text.match(/[\u0F00-\u0FFF]/g) || []).length;
}

/**
 * Offer the English toggle on Dzongkha assistant replies that are mainly Uchen.
 * Skip bilingual layouts (English is already shown) and English-only translations.
 */
export function shouldOfferDzongkhaEnglishReveal(content: string): boolean {
  const visible = stripDzongkhaEnglishReveal(content);
  if (!visible.trim() || !hasUchen(visible)) return false;
  if (tryParseBilingualReply(visible)) return false;

  const prose = stripCodeFences(visible);
  const uchen = uchenCount(prose);
  const latin = latinLetterCount(prose);
  if (uchen < 4) return false;
  if (latin > uchen * 2 && latin > 48) return false;
  return true;
}

export function englishRevealSourceText(content: string): string {
  const visible = stripDzongkhaEnglishReveal(content);
  const bilingual = tryParseBilingualReply(visible);
  if (bilingual) return bilingual.dzongkha;
  return visible;
}
