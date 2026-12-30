// What the module costs on top of the plain client: node bench/overhead.mjs (or pnpm bench). Prints JSON.
// Needs `pnpm link:node` and `pnpm build`, and no service: the catalog is in memory and no provider is called.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROUNDS = 15;
const self = fileURLToPath(import.meta.url);
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const round = (value) => Math.round(value * 1000) / 1000;

/** One after the other in a fresh process: what each adds to those before it. */
async function timeImports() {
  await import('reflect-metadata');
  const times = {};
  for (const [name, ...packages] of [
    ['nest', '@nestjs/common', '@nestjs/core'],
    ['client', 'bucketweave'],
    ['module', 'bucketweave-nestjs'],
  ]) {
    const start = performance.now();
    for (const one of packages) await import(one);
    times[name] = performance.now() - start;
  }
  console.log(JSON.stringify(times));
}

async function timeStart() {
  await import('reflect-metadata');
  const { Module } = await import('@nestjs/common');
  const { NestFactory } = await import('@nestjs/core');
  const { BucketWeave, BucketWeaveModule, BucketWeaveService } = await import('bucketweave-nestjs');
  const config = {
    namespace: 'bench',
    providers: [
      {
        id: 'main',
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
  };
  class Empty {}
  Module({})(Empty);
  class WithClient {}
  Module({ imports: [BucketWeaveModule.forRoot(config)] })(WithClient);
  const application = async (module) => {
    const app = await NestFactory.createApplicationContext(module, { logger: false });
    await app.close();
  };
  const work = {
    client: async () => (await BucketWeave.open(config)).close(),
    emptyApplication: () => application(Empty),
    applicationWithModule: () => application(WithClient),
  };
  const times = { client: [], emptyApplication: [], applicationWithModule: [] };
  for (let i = 0; i < 120; i++)
    for (const [name, run] of Object.entries(work)) {
      const start = performance.now();
      await run();
      // The first rounds are for the compiler.
      if (i >= 20) times[name].push(performance.now() - start);
    }

  const client = await BucketWeave.open(config);
  const app = await NestFactory.createApplicationContext(BucketWeaveModule.forRoot({ client }), { logger: false });
  const sameObject = app.get(BucketWeaveService) === client;
  await app.close();
  await client.close();
  console.log(
    JSON.stringify({ ...Object.fromEntries(Object.entries(times).map(([k, v]) => [k, median(v)])), sameObject }),
  );
}

const [mode] = process.argv.slice(2);
if (mode === 'import') await timeImports();
else if (mode === 'start') await timeStart();
else {
  const child = (mode) => JSON.parse(execFileSync(process.execPath, [self, mode]).toString());
  const imports = Array.from({ length: ROUNDS }, () => child('import'));
  const importMs = (key) => round(median(imports.map((run) => run[key])));
  const runs = Array.from({ length: 5 }, () => child('start'));
  const start = (key) => round(median(runs.map((run) => run[key])));
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const files = readdirSync(dist);
  const result = {
    node: process.version,
    cpu: cpus()[0]?.model,
    importMs: { nest: importMs('nest'), client: importMs('client'), addedByModule: importMs('module') },
    openAndCloseMs: {
      client: start('client'),
      emptyApplication: start('emptyApplication'),
      applicationWithModule: start('applicationWithModule'),
      addedByModule: round(start('applicationWithModule') - start('client') - start('emptyApplication')),
    },
    injectedServiceIsTheClient: runs.every((run) => run.sameObject),
    dist: { files: files.length, bytes: files.reduce((sum, file) => sum + statSync(join(dist, file)).size, 0) },
  };
  console.log(JSON.stringify(result, null, 2));
  // The budget of docs/benchmarks.md.
  if (!result.injectedServiceIsTheClient) throw new Error('the injected service is not the client itself');
  if (result.importMs.addedByModule > 25) throw new Error('the import became slower');
  if (result.openAndCloseMs.addedByModule > 10) throw new Error('the start became slower');
  if (result.dist.bytes > 20_000) throw new Error('the package became larger');
}
