// Installs `bucketweave` from a checkout or a packed .tgz file, for as long as it is not on npm:
//   node scripts/link-node.mjs [../bucketweave-node | file.tgz]
// It lies in .scratch/bucketweave with its own dependencies, and node_modules/bucketweave points to it. package.json and
// the lockfile stay as they are. Run it again after `pnpm install`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '../bucketweave-node');
const folder = join(root, '.scratch/bucketweave');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// On Windows, pnpm and npm are scripts that only a shell can start.
const shell = process.platform === 'win32';
const run = (command, args, cwd) =>
  execFileSync(command, shell ? args.map((arg) => `"${arg}"`) : args, {
    cwd,
    shell,
    stdio: ['ignore', 'ignore', 'inherit'],
  });

/** The commit of a checkout. */
function commitOf(checkout) {
  if (!existsSync(join(checkout, '.git'))) return 'none, not a git checkout';
  const git = (...args) => execFileSync('git', args, { cwd: checkout, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  try {
    return git('rev-parse', 'HEAD').trim() + (git('status', '--porcelain') ? ' with local changes' : '');
  } catch {
    return 'none, no commit yet';
  }
}

rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
let commit = 'none, a packed file';
if (statSync(source).isDirectory()) {
  commit = commitOf(source);
  if (!existsSync(join(source, 'node_modules'))) run('pnpm', ['install', '--frozen-lockfile'], source);
  run('pnpm', ['pack', '--pack-destination', folder], source);
} else cpSync(source, join(folder, 'bucketweave.tgz'));

const [tarball] = readdirSync(folder);
writeFileSync(join(folder, 'package.json'), '{ "private": true }');
run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', `./${tarball}`], folder);

const installed = join(folder, 'node_modules/bucketweave');
const { version } = readJson(join(installed, 'package.json'));
// The peer range is a caret range below 1.0: the same minor version, and at least this patch.
const wanted = readJson(join(root, 'package.json')).peerDependencies.bucketweave;
const [, minor, patch] = /^\^(0\.\d+)\.(\d+)$/.exec(wanted);
const [, foundMinor, foundPatch] = /^(\d+\.\d+)\.(\d+)$/.exec(version) ?? [];
if (foundMinor !== minor || Number(foundPatch) < Number(patch))
  throw new Error(`bucketweave ${version} from ${source} does not fit ${wanted}`);

const link = join(root, 'node_modules/bucketweave');
rmSync(link, { recursive: true, force: true });
symlinkSync(installed, link, 'junction');
const sha256 = createHash('sha256')
  .update(readFileSync(join(folder, tarball)))
  .digest('hex');
console.log(`bucketweave ${version} from ${source}\ncommit: ${commit}\nsha256 of the package: ${sha256}`);
