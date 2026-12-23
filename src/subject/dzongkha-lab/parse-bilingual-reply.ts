export type BilingualReply = {
  dzongkha: string;
  english: string;
  /** Remaining prose (intro) before the bilingual sections, if any. */
  intro?: string;
};

function sectionBody(content: string, heading: RegExp): string | null {
  const match = content.match(heading);
  if (!match || match.index == null) return null;
  const start = match.index + match[0].length;
  const rest = content.slice(start);
  const nextHeading = rest.search(/\n#{1,3}\s+/);
  const body = (nextHeading === -1 ? rest : rest.slice(0, nextHeading)).trim();
  return body.length > 0 ? body : null;
}

/**
 * Detect ## Dzongkha / ## English (or ###) bilingual replies for side-by-side UI.
 */
export function tryParseBilingualReply(content: string): BilingualReply | null {
  if (!content || content.includes('```')) return null;

  const dzongkha = sectionBody(
    content,
    /^#{1,3}\s*Dzongkha\s*$/im,
  );
  const english = sectionBody(
    content,
    /^#{1,3}\s*English\s*$/im,
  );
  if (!dzongkha || !english) return null;

  const firstHeading = content.search(/^#{1,3}\s*(Dzongkha|English)\s*$/im);
  const intro =
    firstHeading > 0 ? content.slice(0, firstHeading).trim() : undefined;

  return {
    dzongkha,
    english,
    intro: intro || undefined,
  };
}
