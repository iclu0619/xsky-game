// Builds the account scripts, and adds them to the exported game page. Run after every Web export.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const pub = new URL('../public/', import.meta.url).pathname;
const o = { bundle: true, minify: true, format: 'iife', target: 'es2020', legalComments: 'none' };
await build({ ...o, entryPoints: ['page.js'], outfile: pub + 'account/account.js' });
await build({ ...o, entryPoints: ['game.js'], outfile: pub + 'account/game.js' });
const page = pub + 'play/index.html';
let html = readFileSync(page, 'utf8')
  .replace('<html lang="en">', '<html lang="ko">').replace('<title>Xsky</title>', '<title>Xsky 플레이</title>')
  .replace(/<meta name="description".*?<meta property="og:image"[^>]*>/, '<meta name="robots" content="noindex, follow">');
if (!html.includes('account/game.js')) {
  html = html.replace('<script src="index.js"></script>', '<script src="../firebase-config.js"></script>\n\t\t<script src="../account/game.js"></script>\n\t\t<script src="index.js"></script>')
    .replace('engine.startGame({', 'Promise.resolve(window.xskyAccountReady).then(() => engine.startGame({')
    .replace(/(setStatusProgress|'onProgress')([\s\S]*?)\n\t\t\}\)\.then\(/, (m) => m.replace(/\}\)\.then\($/, '})).then('));
}
if (!html.includes('})).then(')) throw new Error('could not patch play/index.html');
writeFileSync(page, html);
