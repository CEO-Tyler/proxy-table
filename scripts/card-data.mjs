// What the XP testing screen reads from this computer's Cockatrice folder, which it only ever reads:
// every card's name, colours and types, so a deck list can be read, and (on the dev server) a card's
// picture for the Match MVP.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = () => process.env.COCKATRICE_DATA ?? path.join(process.env.LOCALAPPDATA ?? '', 'Cockatrice', 'Cockatrice');
const shared = async () => (await runnerImport(path.join(root, 'packages', 'shared', 'src', 'index.ts'), { configFile: false, root })).module;

let read;
/** Every card by lower-cased name. A custom card wins a shared name. */
function cards() {
  return (read ??= (async () => {
    const lib = await shared();
    const sets = path.join(folder(), 'customsets');
    const custom = existsSync(sets) ? readdirSync(sets).filter((f) => f.endsWith('.xml')).map((f) => path.join(sets, f)) : [];
    const out = new Map();
    for (const [file, own] of [[path.join(folder(), 'cards.xml'), false], ...custom.map((f) => [f, true])]) {
      if (!existsSync(file)) continue;
      for (const card of lib.parseCardDatabase(readFileSync(file, 'utf8'))) {
        if (!card.isToken) out.set(card.name.toLowerCase(), { card, own });
      }
    }
    return out;
  })());
}

/** One line a card: name, colour letters, type letters. */
export async function cardTable() {
  const lib = await shared();
  const lines = [...(await cards()).values()].map(({ card }) => {
    const type = card.typeLine.toLowerCase();
    const kinds = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land'].filter((k) => type.includes(k)).map((k) => k[0]);
    return `${card.name}\t${lib.colorIdentityOf(card).join('')}\t${kinds.join('')}`;
  });
  console.log(`cards: ${lines.length}`);
  return lines.join('\n').replaceAll('<', '');
}

/** A card's picture: a file in pics\CUSTOM, or for a real card Scryfall's address for it. */
export async function cardPicture(name) {
  const lib = await shared();
  const found = (await cards()).get(name.toLowerCase());
  if (!found) return null;
  const pics = path.join(folder(), 'pics', 'CUSTOM');
  if (existsSync(pics)) {
    const dirs = readdirSync(pics, { withFileTypes: true }).filter((d) => d.isDirectory());
    for (const dir of dirs) {
      for (const candidate of lib.customImageCandidates(found.card.name, dir.name)) {
        const file = path.resolve(pics, candidate);
        if (file.startsWith(path.resolve(pics) + path.sep) && existsSync(file)) return { file };
      }
    }
  }
  const printing = found.card.printings.find((p) => p.set && p.num);
  if (found.own || !printing) return null;
  return { url: `https://api.scryfall.com/cards/${encodeURIComponent(printing.set.toLowerCase())}/${encodeURIComponent(printing.num)}?format=image&version=normal` };
}

/** Gives the dev server's xp.html the card table, and answers /xp-picture?name=... with a picture. */
export function xpTestingData() {
  let table;
  return {
    name: 'xp-testing-data',
    apply: 'serve',
    async transformIndexHtml(html, ctx) {
      if (!ctx.path.endsWith('/xp.html')) return html;
      table ??= cardTable();
      const data = `<script type="text/plain" id="card-table">${await table}</script>`;
      return html.replace('<div id="app"></div>', () => `<div id="app"></div>\n    ${data}`);
    },
    configureServer(server) {
      server.middlewares.use('/xp-picture', (req, res) => {
        void (async () => {
          const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
          const picture = await cardPicture(name);
          if (!picture) {
            res.statusCode = 404;
            return res.end();
          }
          if (picture.url) {
            res.statusCode = 302;
            res.setHeader('Location', picture.url);
            return res.end();
          }
          res.setHeader('Content-Type', picture.file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
          res.end(readFileSync(picture.file));
        })().catch(() => {
          res.statusCode = 500;
          res.end();
        });
      });
    },
  };
}
