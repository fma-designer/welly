// Converte dist-static/index.html num fragmento para publicação como Artifact
// (o host envolve a página no seu próprio <html>/<head>/<body>).
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist-static/index.html', 'utf8');
const pick = (re) => [...html.matchAll(re)].map((m) => m[0]).join('\n');
const title = '<title>Welly</title>';
const meta = '<meta name="theme-color" content="#FFFFFF">';
const styles = pick(/<style[^>]*>[\s\S]*?<\/style>/g);
const scripts = pick(/<script[^>]*>[\s\S]*?<\/script>/g);
const out = [title, meta, styles, '<div id="root"></div>', scripts].join('\n');
writeFileSync('dist-static/welly.html', out);
console.log(`dist-static/welly.html: ${(out.length / 1024).toFixed(0)} KB`);
