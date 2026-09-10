/**
 * Sync KaTeX CSS + fonts into public/ so web can load them without Metro
 * resolving local url() fonts (unsupported).
 *
 * Run after upgrading katex: node scripts/sync-katex-assets.mjs
 */
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'katex', 'dist');
const dest = join(root, 'public', 'katex');

rmSync(dest, { recursive: true, force: true });
mkdirSync(join(dest, 'fonts'), { recursive: true });
cpSync(join(src, 'katex.min.css'), join(dest, 'katex.min.css'));
cpSync(join(src, 'fonts'), join(dest, 'fonts'), { recursive: true });

console.log('Synced KaTeX assets to public/katex');
