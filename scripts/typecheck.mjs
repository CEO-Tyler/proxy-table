// Runs `tsc --noEmit -p <package>` for every package that has a tsconfig.json.
// Packages without a tsconfig (yet) are skipped, so this keeps working as
// the client and server packages gain theirs. A package's tsconfig.test.json,
// when it has one, is checked too (tests that need other types than the app).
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

const projects = packages.flatMap((name) => {
  const tests = join('packages', name, 'tsconfig.test.json');
  return [join('packages', name), ...(existsSync(join(root, tests)) ? [tests] : [])];
});

let failed = false;
for (const project of projects) {
  console.log(`typecheck: tsc --noEmit -p ${project}`);
  const result = spawnSync(process.execPath, [tsc, '--noEmit', '-p', project], {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
