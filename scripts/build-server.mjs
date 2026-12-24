// Writes release/ProxyTable.exe: the game server as one Windows program, with the built web client
// inside it, so the file can be copied anywhere and run without Node installed.
//
// Run it with `npm run package`, which builds the client first. The server is bundled into one
// CommonJS file with esbuild, then Node's single executable builder (`node --build-sea`) puts that
// file and the client's files (as assets named web/...) into a copy of this node.exe. Nothing is
// downloaded. The playing guide is copied next to it, since the program tells the host to read it.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const clientDist = path.join(root, 'packages', 'client', 'dist');
const release = path.join(root, 'release');
const work = path.join(release, 'build');
const exe = path.join(release, 'ProxyTable.exe');

function fail(message) {
  console.error(`package: ${message}`);
  process.exit(1);
}

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 25 || (major === 25 && minor < 5)) fail(`Node 25.5 or newer is needed for --build-sea (this is ${process.versions.node}).`);
if (process.platform !== 'win32') fail('ProxyTable.exe can only be built on Windows: it is made from the node.exe that runs this.');
if (!existsSync(path.join(clientDist, 'index.html'))) fail('the web client is not built; run `npm run build -w @proxytable/client` first.');

try {
  rmSync(exe, { force: true });
} catch {
  fail(`cannot replace ${exe}. Is ProxyTable.exe still running? Close it and try again.`);
}
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

const bundle = path.join(work, 'server.cjs');
await build({
  absWorkingDir: root,
  entryPoints: ['packages/server/src/seaMain.ts'],
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: `node${major}`,
  logLevel: 'warning',
});

// Every file of the built client, keyed web/<path below dist>; staticFiles.ts reads this prefix.
const assets = {};
for (const entry of readdirSync(clientDist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = path.join(entry.parentPath, entry.name);
  assets[`web/${path.relative(clientDist, file).split(path.sep).join('/')}`] = file;
}

const config = path.join(work, 'sea-config.json');
writeFileSync(config, JSON.stringify({ main: bundle, output: exe, disableExperimentalSEAWarning: true, assets }, null, 2));

const result = spawnSync(process.execPath, ['--build-sea', config], { cwd: root, stdio: 'inherit' });
if (result.status !== 0 || !existsSync(exe)) fail('node --build-sea failed (see above).');

copyFileSync(path.join(root, 'docs', 'PLAYING.md'), path.join(release, 'PLAYING.md'));

// --sidecar: also put it where the desktop app takes the server it ships with ("Host a game"),
// under the name Tauri expects for a 64-bit Windows program.
if (process.argv.includes('--sidecar')) {
  const binaries = path.join(root, 'packages', 'desktop', 'src-tauri', 'binaries');
  mkdirSync(binaries, { recursive: true });
  copyFileSync(exe, path.join(binaries, 'proxy-table-server-x86_64-pc-windows-msvc.exe'));
  console.log('package: copied for the desktop app (packages/desktop/src-tauri/binaries).');
}
console.log(`package: ${path.relative(root, exe)} is ready (${(statSync(exe).size / 1024 / 1024).toFixed(1)} MB, ${Object.keys(assets).length} web files inside), with PLAYING.md next to it.`);
