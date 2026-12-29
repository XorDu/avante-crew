/**
 * Build static GitHub Pages bundle in ./dist-pages/
 * - Copies ./public/* cleanly into ./dist-pages/
 * - Places ./public/html/index.html at ./dist-pages/index.html & ./dist-pages/404.html
 * - Injects <meta name="avante-mode" content="static" /> (zero inline script, pure CSP!)
 * - Creates ./dist-pages/.nojekyll
 */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PUBLIC_DIR = join(ROOT, 'public');
const OUT_DIR = join(ROOT, 'dist-pages');
const SOURCE_HTML = join(PUBLIC_DIR, 'html', 'index.html');

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

cpSync(PUBLIC_DIR, OUT_DIR, { recursive: true });

// Remove redundant html/ subfolder in dist-pages
const copiedHtmlDir = join(OUT_DIR, 'html');
if (existsSync(copiedHtmlDir)) {
  rmSync(copiedHtmlDir, { recursive: true, force: true });
}

let html = readFileSync(SOURCE_HTML, 'utf8');
if (!html.includes('name="avante-mode"')) {
  html = html.replace(
    '<meta name="theme-color"',
    '<meta name="avante-mode" content="static" />\n  <meta name="theme-color"'
  );
}

writeFileSync(join(OUT_DIR, 'index.html'), html, 'utf8');
writeFileSync(join(OUT_DIR, '404.html'), html, 'utf8');
writeFileSync(join(OUT_DIR, '.nojekyll'), '', 'utf8');

console.log('AVANTE Crew GitHub Pages bundle built at:', OUT_DIR);
