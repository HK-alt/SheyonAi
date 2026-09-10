/**
 * Parse trailing emoji tap options from kindergarten Play/Learn replies.
 * Lines like "🍎 Apple" near the end of the message become big buttons.
 */
const EMOJI_OPTION =
  /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s+(.+)$/u;

export function parseKidChoices(content: string): string[] {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const choices: string[] = [];
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    // Stop once we leave the trailing option block.
    if (!EMOJI_OPTION.test(line)) {
      if (choices.length > 0) break;
      continue;
    }
    choices.unshift(line);
    if (choices.length >= 4) break;
  }

  return choices.length >= 2 ? choices : [];
}

export function stripKidChoices(content: string, choices: string[]): string {
  if (choices.length === 0) return content;
  const choiceSet = new Set(choices);
  const lines = content.split(/\r?\n/);
  // Remove trailing matching choice lines (and blank lines immediately above them).
  let end = lines.length;
  while (end > 0) {
    const line = lines[end - 1].trim();
    if (!line) {
      end -= 1;
      continue;
    }
    if (choiceSet.has(line)) {
      end -= 1;
      continue;
    }
    break;
  }
  return lines.slice(0, end).join('\n').trimEnd();
}
