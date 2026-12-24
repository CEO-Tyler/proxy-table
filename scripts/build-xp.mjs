// Writes release/xp.html: the XP testing screen as one file that opens by double click.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, runnerImport } from 'vite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const client = path.join(root, 'packages', 'client');

// So a deck list can be read on the page: every card's name, colours and types, taken from this
// computer's Cockatrice database. No art or rules text. Without one, the page says so.
async function cardTable() {
  const folder = process.env.COCKATRICE_DATA ?? path.join(process.env.LOCALAPPDATA ?? '', 'Cockatrice', 'Cockatrice');
  const sets = path.join(folder, 'customsets');
  const files = [path.join(folder, 'cards.xml'), ...(existsSync(sets) ? readdirSync(sets).filter((f) => f.endsWith('.xml')).map((f) => path.join(sets, f)) : [])].filter((f) => existsSync(f));
  const { module: shared } = await runnerImport(path.join(root, 'packages', 'shared', 'src', 'index.ts'), { configFile: false, root });
  const lines = new Map();
  for (const file of files) {
    for (const card of shared.parseCardDatabase(readFileSync(file, 'utf8'))) {
      if (card.isToken) continue;
      const type = card.typeLine.toLowerCase();
      const kinds = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land'].filter((k) => type.includes(k)).map((k) => k[0]);
      lines.set(card.name, `${card.name}\t${shared.colorIdentityOf(card).join('')}\t${kinds.join('')}`);
    }
  }
  console.log(`cards: ${lines.size}`);
  return [...lines.values()].join('\n').replaceAll('<', '');
}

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
