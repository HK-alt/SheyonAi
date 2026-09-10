/**
 * Load KaTeX CSS via a static <link> so Metro never parses local font url()s
 * ("Importing local resources in CSS is not supported yet").
 * Assets live in public/katex/ (synced from node_modules/katex/dist).
 */
const KATEX_CSS_HREF = '/katex/katex.min.css';
const STYLE_ID = 'katex-stylesheet';

function ensureKatexStylesheet(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;

  const link = document.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = KATEX_CSS_HREF;
  document.head.appendChild(link);
}

ensureKatexStylesheet();
