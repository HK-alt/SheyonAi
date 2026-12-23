/**
 * Parses Diagram-mode replies that reference a generated PNG in storage.
 * Shape: intro text + ```json { "kind": "diagramImage", "title", "path", "alt" }
 */

export type ParsedDiagramImage = {
  introText: string;
  title: string;
  path: string;
  alt: string;
};

type FenceMatch = {
  body: string;
  start: number;
  lang: string;
};

const FENCE_RE = /```([^\n`]*)\n([\s\S]*?)```/gi;

function extractFences(content: string): FenceMatch[] {
  const fences: FenceMatch[] = [];
  let match: RegExpExecArray | null;
  FENCE_RE.lastIndex = 0;
  while ((match = FENCE_RE.exec(content)) !== null) {
    fences.push({
      lang: (match[1] ?? '').trim().toLowerCase(),
      body: match[2] ?? '',
      start: match.index,
    });
  }
  return fences;
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    const value = JSON.parse(trimmed) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function looksLikeDiagramImage(obj: Record<string, unknown>): boolean {
  if (asString(obj.kind) === 'diagramImage') return true;
  const path = asString(obj.path);
  return (
    path.includes('/diagrams/') &&
    (path.endsWith('.png') || path.endsWith('.webp') || path.endsWith('.jpg') || path.endsWith('.jpeg'))
  );
}

export function tryParseDiagramImage(content: string): ParsedDiagramImage | null {
  if (!content.trim()) return null;
  const fences = extractFences(content);
  const jsonFence = fences.find((f) => {
    const lang = f.lang.split(/\s+/)[0] ?? '';
    if (lang && lang !== 'json') return false;
    const obj = parseJsonObject(f.body);
    return !!obj && looksLikeDiagramImage(obj);
  });
  const loose =
    jsonFence ??
    fences.find((f) => {
      const obj = parseJsonObject(f.body);
      return !!obj && looksLikeDiagramImage(obj);
    });
  if (!loose) return null;
  const obj = parseJsonObject(loose.body);
  if (!obj) return null;

  const path = asString(obj.path);
  if (!path) return null;
  const title = asString(obj.title) || 'Teaching diagram';
  const alt = asString(obj.alt) || title;

  return {
    introText: content.slice(0, loose.start).trim(),
    title,
    path,
    alt,
  };
}

export function isDiagramImagePending(content: string, isStreaming: boolean): boolean {
  if (!isStreaming) return false;
  if (tryParseDiagramImage(content)) return false;
  // While waiting for the server to finish image generation, content may be empty
  // or only a partial intro — keep the pending state.
  const openJson = /```json[^\n]*\n[\s\S]*$/i.test(content);
  const closedJson = /```json[^\n]*\n[\s\S]*```/i.test(content);
  if (openJson && !closedJson) return true;
  return content.trim().length === 0 || !/```json/i.test(content);
}
