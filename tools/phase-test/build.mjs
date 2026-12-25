// node tools/phase-test/build.mjs  ->  tools/phase-test/phase-test.html, one file to send around.
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const out = await build({
  entryPoints: [new URL('./main.ts', import.meta.url).pathname.replace(/^\/(\w:)/, '$1').replace(/%20/g, ' ')],
  bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, charset: 'utf8',
});
const script = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = `
body{margin:0;background:#11131a;color:#e8e8f0;font:14px system-ui,sans-serif}
.setup{max-width:640px;margin:40px auto;display:flex;flex-direction:column;gap:12px;padding:0 16px}
.game{display:grid;grid-template-columns:1fr 340px;gap:12px;padding:12px}
h1,h2,h3{margin:6px 0}h2{font-size:13px;color:#aab}
header{display:flex;gap:12px;align-items:center;font-size:16px}.held{color:#ffd36b}
button{background:#262a38;color:inherit;border:1px solid #444a60;border-radius:6px;padding:6px 10px;cursor:pointer;margin:2px}
button:disabled{opacity:.4}button.primary{background:#8b7bf0;color:#111;font-weight:700;font-size:16px}
button.current{border-color:#5ad;background:#1d4a5c}button.small{font-size:11px;padding:2px 6px}
.row{display:flex;flex-wrap:wrap;gap:6px;min-height:48px}
.card{display:flex;flex-direction:column;gap:2px;width:120px;padding:6px;background:#1b1f2b;border:1px solid #3a4056;border-radius:6px}
.card.tapped{opacity:.6;border-style:dashed}
.prompt{border:2px solid #8b7bf0;border-radius:8px;padding:8px;margin:8px 0}.prompt label,.list label{display:block}
.stops{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}.stops span{width:70px;color:#aab}
.log{max-height:60vh;overflow:auto;line-height:1.5;border-left:2px solid #333;padding-left:8px}
.note{color:#ffb36b}`;
const target = new URL('./phase-test.html', import.meta.url);
writeFileSync(target, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phase test</title><style>${css}</style></head><body><div id="app"></div><script>${script}</script></body></html>\n`);
console.log('wrote', target.pathname);
