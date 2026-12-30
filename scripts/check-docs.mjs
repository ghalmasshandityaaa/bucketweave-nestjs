// Checks what the documents say: node scripts/check-docs.mjs [../bucketweave-node]
// - links and headings exist
// - docs/evidence.md has every requirement and scenario once, and every path and test that it names exists
// - docs/reference.md names every export of the package and every call of the client
// With a checkout of bucketweave-node, the files that are named there are looked up as well. Needs a build.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const node = process.argv[2] && resolve(process.argv[2]);
const read = (path) => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const problems = [];
const expect = (ok, what) => ok || problems.push(what);

const pages = [
  'README.md',
  'CHANGELOG.md',
  'SECURITY.md',
  ...readdirSync(join(root, 'docs')).map((name) => `docs/${name}`),
];
const prose = (page) => read(page).replace(/^```.*?^```/gms, '');
const anchors = (page) =>
  [...prose(page).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
    title
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .toLowerCase()
      .replace(/[^\w\- ]/g, '')
      .replaceAll(' ', '-'),
  );
const NODE_URL = /^https:\/\/github\.com\/ghalmasshandityaaa\/bucketweave-node\/(?:blob|tree)\/main\/([^#]+)/;
let links = 0;
for (const page of pages)
  for (const [, target] of prose(page).matchAll(/\]\(([^)\s]+)\)/g)) {
    links++;
    const there = NODE_URL.exec(target)?.[1];
    if (there && node) expect(existsSync(join(node, there)), `${page}: ${there} is not in bucketweave-node`);
    if (/^https:/.test(target)) continue;
    const [file, anchor] = target.split('#');
    const path = file ? join(page, '..', file) : page;
    expect(existsSync(join(root, path)), `${page}: ${target} does not exist`);
    if (anchor) expect(anchors(path).includes(anchor), `${page}: ${target} has no such heading`);
  }

const tests = readdirSync(join(root, 'test'))
  .filter((name) => name.endsWith('.test.mts'))
  .flatMap((name) => [...read(`test/${name}`).matchAll(/^test\('((?:[^'\\]|\\.)*)'/gm)].map(([, title]) => title));
const evidence = read('docs/evidence.md');
const STATUS = /^(delegated|verified locally|partly verified)$/;
const rows = [...evidence.matchAll(/^\| (\d\d|S\d+) \|(.*)\|$/gm)].map(([, id, rest]) => [id, rest.split(' | ')]);
const wanted = [
  ...Array.from({ length: 63 }, (_, i) => String(i + 1).padStart(2, '0')),
  ...Array.from({ length: 21 }, (_, i) => `S${i + 1}`),
];
expect(rows.map(([id]) => id).join() === wanted.join(), 'docs/evidence.md: not 01 to 63 and S1 to S21, in order');
let named = 0;
for (const [id, cells] of rows) {
  expect(
    cells.some((cell) => STATUS.test(cell.trim())),
    `evidence ${id}: no status`,
  );
  const text = cells.join(' | ');
  for (const [, path] of text.matchAll(
    /`((?:src|test|example|scripts|bench|docs|\.github)\/[^`]*|[A-Za-z]+\.(?:md|json|yaml))`/g,
  )) {
    named++;
    expect(existsSync(join(root, path)), `evidence ${id}: ${path} does not exist`);
  }
  for (const [, path] of text.matchAll(/`node:([^`]+)`/g)) {
    named++;
    if (node) expect(existsSync(join(node, path)), `evidence ${id}: ${path} is not in bucketweave-node`);
  }
  for (const [, title] of text.matchAll(/"([^"]+)"/g)) {
    named++;
    expect(tests.includes(title), `evidence ${id}: no test "${title}"`);
  }
}

const own = createRequire(import.meta.url)('../dist/index.js');
const client = await own.BucketWeave.open({
  namespace: 'docs',
  providers: [
    {
      id: 'none',
      preset: 'rustfs',
      endpoint: 'http://127.0.0.1:9',
      region: 'us-east-1',
      bucket: 'none',
      credentials: { accessKeyId: 'nobody', secretAccessKey: 'not-a-secret' },
      allowInsecure: true,
    },
  ],
  database: { path: ':memory:' },
  allowEphemeral: true,
});
const methods = (object) =>
  Object.getOwnPropertyNames(Object.getPrototypeOf(object)).filter((n) => n !== 'constructor');
const names = [
  ...Object.keys(own),
  ...methods(client),
  ...Object.keys(client).flatMap((area) => methods(client[area]).map((call) => `${area}.${call}`)),
];
await client.close();
const code = [...read('docs/reference.md').matchAll(/`([^`\n]+)`/g)].map(([, text]) => text);
for (const name of names)
  expect(
    code.some((text) => new RegExp(`(^|[^\\w.])${name.replace('.', '\\.')}\\b`).test(text)),
    `docs/reference.md: ${name} is missing`,
  );

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(
  `ok docs: ${links} links, ${named} paths and tests, ${names.length} names${node ? ', with bucketweave-node' : ''}`,
);
