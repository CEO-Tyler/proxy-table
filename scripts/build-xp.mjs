// Writes release/xp.html: the XP testing screen as one file that opens by double click.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
// So a deck list can be read on the page: every card's name, colours and types, taken from this
// computer's Cockatrice database. No art or rules text. Without one, the page says so.
import { cardTable } from './card-data.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const client = path.join(root, 'packages', 'client');

const result = await build({
  configFile: false,
  root: client,
  logLevel: 'warn',
  build: { write: false, target: 'es2022', modulePreload: false, rollupOptions: { input: path.join(client, 'xp.html') } },
});
const output = (Array.isArray(result) ? result[0] : result).output;
const js = output.filter((f) => f.type === 'chunk').map((f) => f.code).join('\n');
const css = output.filter((f) => f.fileName.endsWith('.css')).map((f) => String(f.source)).join('\n');

const target = path.join(root, 'release', 'xp.html');
mkdirSync(path.dirname(target), { recursive: true });
writeFileSync(
  target,
  `<!doctype html>\n<html lang="en">\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>XP testing · Proxy Table</title>\n<style>${css}</style>\n<div id="app"></div>\n<script type="text/plain" id="card-table">${await cardTable()}</script>\n<script type="module">${js.replaceAll('</script', '<\\/script')}</script>\n</html>\n`,
);
console.log(`xp: ${target}`);
