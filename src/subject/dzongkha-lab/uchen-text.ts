/** Tibetan/Dzongkha Uchen script range — contiguous runs only (no nested quantifiers). */
const UCHEN_RE = /[\u0F00-\u0FFF]+/g;

export function hasUchen(text: string): boolean {
  return /[\u0F00-\u0FFF]/.test(text);
}

function isUchenChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0x0f00 && code <= 0x0fff;
}

/** Strip fenced code blocks so HTML labs are not copied as source. */
export function stripCodeFences(content: string): string {
  return content.replace(/```[\s\S]*?```/g, ' ').replace(/```[\s\S]*$/g, ' ');
}

/** Extract unique Uchen spans from message text (longest first for stable chips). */
export function extractUchenSpans(content: string, max = 24): string[] {
  const text = stripCodeFences(content);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.matchAll(UCHEN_RE)) {
    const token = match[0].trim();
    if (token.length < 1 || seen.has(token)) continue;
    seen.add(token);
    out.push(token);
    if (out.length >= max) break;
  }
  // Prefer longer tokens first for chip display stability
  out.sort((a, b) => b.length - a.length);
  return out;
}

/** Join Uchen spans for clipboard copy. */
export function extractUchenClipboardText(content: string): string {
  const spans = extractUchenSpans(content, 80);
  return spans.join('\n').trim();
}

export type UchenGloss = {
  uchen: string;
  romanization?: string;
  gloss?: string;
};

/** Walk left from `(` to collect the preceding Uchen run (spaces between syllables OK). */
function uchenBeforeParen(text: string, parenIndex: number): string {
  let i = parenIndex - 1;
  while (i >= 0 && /\s/.test(text[i]!)) i -= 1;
  const end = i + 1;
  if (end <= 0 || !isUchenChar(text[i]!)) return '';

  while (i >= 0) {
    const ch = text[i]!;
    if (isUchenChar(ch)) {
      i -= 1;
      continue;
    }
    if (ch === ' ' || ch === '\u00a0') {
      // Keep scanning only if the char before the space is still Uchen
      if (i > 0 && isUchenChar(text[i - 1]!)) {
        i -= 1;
        continue;
      }
    }
    break;
  }
  return text.slice(i + 1, end).replace(/\s+/g, '').trim();
}

/**
 * Infer romanization/gloss from patterns like:
 * སོབ་དཔོན (sopon) or སོབ་དཔོན (sopon — teacher)
 *
 * Uses parenthesis scan + left walk (avoids catastrophic regex backtracking on long Uchen).
 */
export function buildUchenGlossMap(content: string): Map<string, UchenGloss> {
  const text = stripCodeFences(content);
  const map = new Map<string, UchenGloss>();
  const parenRe = /\(([^)]{1,80})\)/g;
  for (const match of text.matchAll(parenRe)) {
    const inside = match[1].trim();
    if (!inside) continue;
    const parenIndex = match.index ?? -1;
    if (parenIndex < 0) continue;
    const uchen = uchenBeforeParen(text, parenIndex);
    if (!uchen) continue;
    const parts = inside.split(/\s*[—–\-|:]\s*/);
    const romanization = parts[0]?.trim() || undefined;
    const gloss = parts.slice(1).join(' — ').trim() || undefined;
    map.set(uchen, { uchen, romanization, gloss });
  }
  return map;
}

export function lookupUchenGloss(
  content: string,
  uchen: string,
): UchenGloss {
  const map = buildUchenGlossMap(content);
  const key = uchen.replace(/\s+/g, '').trim();
  return map.get(key) ?? { uchen: key };
}
