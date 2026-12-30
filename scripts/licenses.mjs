// Fails when a package that is installed here, or that comes with `bucketweave`, has a licence that is not on the list.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALLOWED = new Set(['MIT', 'ISC', '0BSD', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'MIT OR Apache-2.0']);
const root = fileURLToPath(new URL('..', import.meta.url));
const found = [];
const own = JSON.parse(execFileSync('pnpm', ['licenses', 'list', '--json'], { cwd: root }).toString());
for (const packages of Object.values(own)) for (const { name, license } of packages) found.push([name, license]);
const lock = JSON.parse(readFileSync(`${root}/.scratch/bucketweave/node_modules/.package-lock.json`, 'utf8'));
for (const [path, { license = 'unknown' }] of Object.entries(lock.packages))
  found.push([path.replace(/^.*node_modules\//, ''), license]);

const counts = {};
for (const [, license] of found) counts[license] = (counts[license] ?? 0) + 1;
console.log(counts);
const wrong = found.filter(([, license]) => !ALLOWED.has(license));
if (wrong.length) throw new Error(`not on the list: ${wrong.map((one) => one.join(' ')).join(', ')}`);
