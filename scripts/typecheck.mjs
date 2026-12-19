// Runs `tsc --noEmit -p <package>` for every package that has a tsconfig.json.
// Packages without a tsconfig (yet) are skipped, so this keeps working as
// the client and server packages gain theirs.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
const packagesDir = join(root, 'packages');

const packages = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .filter((name) => existsSync(join(packagesDir, name, 'tsconfig.json')))
  .sort();

if (packages.length === 0) {
  console.log('typecheck: no packages with a tsconfig.json');
  process.exit(0);
}

let failed = false;
for (const name of packages) {
  const project = join('packages', name);
  console.log(`typecheck: tsc --noEmit -p ${project}`);
  const result = spawnSync(process.execPath, [tsc, '--noEmit', '-p', project], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
