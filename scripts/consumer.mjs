// Installs the packed module and the packed `bucketweave` of scripts/link-node.mjs into an empty Nest application outside
// the repository, and uses them from TypeScript, ESM and CommonJS:
//   node scripts/consumer.mjs [12 | 11]
// Needs the BW_* variables of a local store and Postgres, as the tests do.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const nest = process.argv[2] ?? '12';
const root = fileURLToPath(new URL('..', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'bucketweave-nestjs-consumer-'));
const run = (command, args, cwd = folder, env = process.env) =>
  execFileSync(command, args, { cwd, env, stdio: ['ignore', 'inherit', 'inherit'] });

const admin = new pg.Client({ connectionString: process.env.BW_PG_URL });
const database = new URL(process.env.BW_PG_URL);
database.pathname = `/bw_nest_consumer_${process.pid}`;
const sql = (command) => admin.query(`${command} ${database.pathname.slice(1)}`);

const flow = `
async function main() {
  const { AppModule } = await import('./example/app.module.js');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'], abortOnError: false });
  const files = app.get(BucketWeaveService);
  const same = (a, b) => { if (a !== b) throw new Error(a + ' is not ' + b); };
  await files.put('consumer/a.txt', Buffer.from('hello'), { contentType: 'text/plain' });
  same(await (await fetch((await files.presignGet('consumer/a.txt')).url)).text(), 'hello');
  same((await files.head('consumer/a.txt')).size, 5);
  same((await files.delete('consumer/a.txt')).physical, 'deleted');
  await files.head('consumer/a.txt').then(() => same(1, 2), (error) => same(error instanceof BucketWeaveError && error.code, 'NOT_FOUND'));
  await app.close();
  await files.list().then(() => same(1, 2), (error) => same(error.code, 'CLOSED'));
  console.log('ok', process.version, typeof require === 'undefined' ? 'ESM' : 'CommonJS');
}
main().catch((error) => { console.error(error); process.exit(1); });
`;

await admin.connect();
try {
  await sql('CREATE DATABASE');
  run('pnpm', ['pack', '--pack-destination', folder], root);
  const packed = join(root, '.scratch/bucketweave');
  const node = readdirSync(packed).find((name) => name.endsWith('.tgz'));
  cpSync(join(packed, node), join(folder, 'node.tgz'));
  const [own] = readdirSync(folder).filter((name) => name.startsWith('bucketweave-nestjs-'));
  writeFileSync(join(folder, 'package.json'), '{ "private": true }');
  const packages = ['common', 'core', 'platform-express', 'testing'].map((name) => `@nestjs/${name}@${nest}`);
  const others = ['@nestjs/config@12', 'reflect-metadata@0.2', 'rxjs@7', 'pg@8', '@types/node@22'];
  run('npm', ['install', '--no-audit', '--no-fund', './node.tgz', `./${own}`, ...packages, ...others]);

  cpSync(join(root, 'example'), join(folder, 'example'), { recursive: true });
  const examples = [...readFileSync(join(root, 'README.md'), 'utf8').matchAll(/^```ts\n(.*?)^```/gms)];
  examples.forEach(([, code], index) => {
    writeFileSync(join(folder, `readme-${index}.ts`), code);
  });
  // The one that an example of the README imports.
  writeFileSync(join(folder, 'app.module.ts'), "export { AppModule } from './example/app.module.js';\n");
  const { compilerOptions } = JSON.parse(readFileSync(join(root, 'tsconfig.json'), 'utf8'));
  // An unused name is no mistake in an example.
  delete compilerOptions.outDir;
  Object.assign(compilerOptions, { rootDir: '.', declaration: false, noUnusedLocals: false });
  writeFileSync(join(folder, 'tsconfig.json'), JSON.stringify({ compilerOptions, include: ['*.ts', 'example'] }));
  run(join(root, 'node_modules/.bin/tsc'), []);
  console.log(`ok types, with ${examples.length} examples of the README`);

  const names = '{ BucketWeaveError, BucketWeaveService }';
  const esm = `import 'reflect-metadata';\nimport { NestFactory } from '@nestjs/core';\nimport ${names} from 'bucketweave-nestjs';\n`;
  const cjs = `require('reflect-metadata');\nconst { NestFactory } = require('@nestjs/core');\nconst ${names} = require('bucketweave-nestjs');\n`;
  writeFileSync(join(folder, 'use.mjs'), esm + flow);
  writeFileSync(join(folder, 'use.cjs'), cjs + flow);
  const variable = (name) => process.env[`BW_S3_B_${name}`];
  const env = {
    ...process.env,
    DOCS_STORE: 'rustfs',
    DOCS_STORE_URL: variable('ENDPOINT'),
    DOCS_STORE_REGION: variable('REGION'),
    DOCS_STORE_USER: variable('ACCESS_KEY'),
    DOCS_STORE_PASSWORD: variable('SECRET_KEY'),
    DOCS_STORE_LOCAL: 'yes',
    DOCS_BUCKET: variable('BUCKET'),
    DOCS_DATABASE: database.href,
    SESSION_SECRET: 'not a secret',
  };
  for (const program of ['use.mjs', 'use.cjs']) run(process.execPath, [program], folder, env);
  const { version } = JSON.parse(readFileSync(join(folder, 'node_modules/@nestjs/core/package.json'), 'utf8'));
  console.log(`ok consumer with Nest ${version}`);
} finally {
  await sql('DROP DATABASE IF EXISTS');
  await admin.end();
  rmSync(folder, { recursive: true, force: true });
}
