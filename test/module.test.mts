import 'reflect-metadata';

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import type { AddressInfo, Server } from 'node:net';
import { type TestContext, test } from 'node:test';
import { type ArgumentsHost, Controller, Get, Injectable, Module, type ModuleMetadata, Param } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, NestFactory } from '@nestjs/core';
import { type ClientProxy, ClientProxyFactory, MessagePattern, Transport } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import {
  BucketWeave,
  BucketWeaveError,
  BucketWeaveExceptionFilter,
  BucketWeaveModule,
  type BucketWeaveModuleOptions,
  type BucketWeaveOptionsFactory,
  BucketWeaveService,
  type ErrorCode,
  getBucketWeaveToken,
  InjectBucketWeave,
} from 'bucketweave-nestjs';

import { lastValueFrom } from 'rxjs';

import { code, newDatabase, offline, skip, store } from './support.mjs';

const compile = (...imports: NonNullable<ModuleMetadata['imports']>) => Test.createTestingModule({ imports }).compile();

/** An application that has started and is closed after the test. */
async function start(t: TestContext, ...imports: NonNullable<ModuleMetadata['imports']>) {
  const app = await compile(...imports);
  await app.init();
  t.after(() => app.close());
  return app;
}

/** Counts how often a client is closed, and still closes it. */
const countCloses = (t: TestContext, client: BucketWeave) => t.mock.method(client, 'close').mock;

@Injectable()
class Documents {
  readonly files: BucketWeaveService;
  constructor(files: BucketWeaveService) {
    this.files = files;
  }
}
@Module({ providers: [Documents], exports: [Documents] })
class DocumentsModule {}

test('forRoot: put, link, head and delete with a real store and Postgres', { skip }, async (t) => {
  const { url } = await newDatabase(t);
  const app = await start(
    t,
    BucketWeaveModule.forRoot({ namespace: 'app', providers: [store()], database: { url }, isGlobal: true }),
    DocumentsModule,
  );
  const { files } = app.get(Documents);
  const { revision } = await files.put('invoices/7.txt', Buffer.from('hello'), { contentType: 'text/plain' });
  const link = await files.presignGet('invoices/7.txt', { expiresIn: 60 });
  const response = await fetch(link.url);
  assert.equal(response.headers.get('content-type'), 'text/plain');
  assert.equal(await response.text(), 'hello');
  const { size, contentType } = await files.head('invoices/7.txt', { verify: true });
  assert.deepEqual([size, contentType], [5, 'text/plain']);
  assert.equal((await files.delete('invoices/7.txt', { ifRevision: revision })).physical, 'deleted');
  await assert.rejects(files.head('invoices/7.txt'), code('NOT_FOUND'));
  assert.equal((await fetch(link.url)).status, 404);
});

test('forRootAsync with ConfigService: a direct upload is bound to its caller', { skip }, async (t) => {
  const { url } = await newDatabase(t);
  const app = await start(
    t,
    BucketWeaveModule.forRootAsync({
      imports: [ConfigModule.forRoot({ ignoreEnvFile: true, load: [() => ({ MY_DATABASE: url, MY_STORE: store() })] })],
      inject: [ConfigService],
      useFactory: async (config: ConfigService): Promise<BucketWeaveModuleOptions> => ({
        namespace: 'app',
        providers: [config.getOrThrow('MY_STORE')],
        database: { url: config.getOrThrow<string>('MY_DATABASE') },
      }),
    }),
  );
  const files = app.get(BucketWeaveService);
  const ticket = await files.presignPut('avatars/ann', { size: 5, contentType: 'image/png', callerScope: 'ann' });
  await assert.rejects(files.completeUpload(ticket.uploadId, { callerScope: 'ann' }), code('NOT_UPLOADED'));
  const sent = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: 'image' });
  assert.equal(sent.status, 200);
  await assert.rejects(files.completeUpload(ticket.uploadId, { callerScope: 'bob' }), BucketWeaveError);
  assert.equal(await files.exists('avatars/ann'), false);
  const receipt = await files.completeUpload(ticket.uploadId, { callerScope: 'ann' });
  assert.deepEqual([receipt.key, receipt.size], ['avatars/ann', 5]);
  assert.equal(await (await fetch((await files.presignGet('avatars/ann')).url)).text(), 'image');
  await files.delete('avatars/ann');
});

test('two named clients in one database do not see each other', { skip }, async (t) => {
  @Injectable()
  class Both {
    readonly uploads: BucketWeave;
    readonly reports: BucketWeave;
    constructor(
      @InjectBucketWeave('uploads') uploads: BucketWeave,
      @InjectBucketWeave('reports') reports: BucketWeave,
    ) {
      this.uploads = uploads;
      this.reports = reports;
    }
  }
  const { url } = await newDatabase(t);
  const client = (name: string) =>
    BucketWeaveModule.forRoot({ name, namespace: name, providers: [store()], database: { url } });
  const module = await Test.createTestingModule({
    imports: [client('uploads'), client('reports')],
    providers: [Both],
  }).compile();
  const app = await module.init();
  const { uploads, reports } = app.get(Both);
  const closes = [countCloses(t, uploads), countCloses(t, reports)];
  await uploads.put('same', Buffer.from('from uploads'));
  await assert.rejects(reports.head('same'), code('NOT_FOUND'));
  await reports.put('same', Buffer.from('from reports'));
  for (const [files, text] of [
    [uploads, 'from uploads'],
    [reports, 'from reports'],
  ] as const) {
    assert.equal(await (await fetch((await files.presignGet('same')).url)).text(), text);
    await files.delete('same');
  }
  assert.throws(() => app.get(BucketWeaveService, { strict: false }), /BucketWeaveService/);
  await app.close();
  assert.deepEqual(
    closes.map((close) => close.callCount()),
    [1, 1],
  );
  await assert.rejects(uploads.head('same'), code('CLOSED'));
  await assert.rejects(reports.head('same'), code('CLOSED'));
});

test('two applications start at once on one empty Postgres database, and close their own client', {
  skip,
}, async (t) => {
  const { url, connections } = await newDatabase(t);
  const main = store();
  // One definition for both, as when two processes run the same code.
  const definition = BucketWeaveModule.forRoot({ namespace: 'app', providers: [main], database: { url } });
  const apps = await Promise.all([1, 2].map(async () => (await compile(definition)).init()));
  const [one, two] = apps.map((app) => app.get<BucketWeave>(getBucketWeaveToken())) as [BucketWeave, BucketWeave];
  assert.notEqual(one, two);
  const closes = [countCloses(t, one), countCloses(t, two)];
  await one.put('shared', Buffer.from('text'));
  assert.equal((await two.head('shared')).size, 4);
  await apps[0]?.close();
  assert.deepEqual([closes[0]?.callCount(), closes[1]?.callCount()], [1, 0]);
  await two.delete('shared');
  await apps[1]?.close();
  assert.deepEqual([closes[0]?.callCount(), closes[1]?.callCount()], [1, 1]);
  // The server may notice a moment later that a connection has ended.
  for (let i = 0; i < 50 && (await connections()) > 0; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(await connections(), 0);
});

test('nothing is global unless asked', async (t) => {
  await assert.rejects(compile(BucketWeaveModule.forRoot(offline()), DocumentsModule), /BucketWeaveService/);
  const app = await start(t, BucketWeaveModule.forRoot({ ...offline(), isGlobal: true }), DocumentsModule);
  assert.equal(app.get(Documents).files, app.get(getBucketWeaveToken()));
});

test('useClass and useExisting', async (t) => {
  @Injectable()
  class Options implements BucketWeaveOptionsFactory {
    createBucketWeaveOptions = () => offline();
  }
  @Module({ providers: [Options], exports: [Options] })
  class OptionsModule {}
  for (const options of [{ useClass: Options }, { imports: [OptionsModule], useExisting: Options }]) {
    const app = await start(t, BucketWeaveModule.forRootAsync(options));
    assert.deepEqual((await app.get(BucketWeaveService).list()).objects, []);
  }
});

test('a wrong configuration stops the start with the typed error', async () => {
  const wrong = [
    BucketWeaveModule.forRoot(offline({ namespace: '' })),
    BucketWeaveModule.forRootAsync({ name: 'other', useFactory: () => offline({ namespace: '' }) }),
    BucketWeaveModule.forRootAsync({ useFactory: () => undefined as never }),
  ];
  for (const module of wrong) {
    await assert.rejects(
      compile(module),
      (error) => error instanceof BucketWeaveError && code('INVALID_CONFIG')(error),
    );
    await assert.rejects(
      NestFactory.createApplicationContext(module, { logger: false, abortOnError: false }),
      code('INVALID_CONFIG'),
    );
  }
});

test('a database that does not answer stops the start with the typed error', async () => {
  const module = BucketWeaveModule.forRoot(offline({ database: { url: 'postgres://nobody@127.0.0.1:9/none' } }));
  await assert.rejects(compile(module), code('CATALOG_UNAVAILABLE'));
});

test('a client that is overridden or passed in is not opened, and not closed', async (t) => {
  const refuse = () => assert.fail('the real client was opened');
  const fake = { put: async () => ({ key: 'fake' }), close: t.mock.fn() };
  const app = await Test.createTestingModule({
    imports: [
      BucketWeaveModule.forRoot({ ...offline({ onEvent: refuse, namespace: '' }), isGlobal: true }),
      DocumentsModule,
    ],
  })
    .overrideProvider(getBucketWeaveToken())
    .useValue(fake)
    .compile();
  await app.init();
  assert.deepEqual(await app.get(Documents).files.put('k', Buffer.from('')), { key: 'fake' });
  await app.close();
  assert.equal(fake.close.mock.callCount(), 0);

  const client = await BucketWeave.open(offline());
  const own = await (await compile(BucketWeaveModule.forRoot({ client }))).init();
  assert.equal(own.get(getBucketWeaveToken()), client);
  await own.close();
  assert.deepEqual((await client.list()).objects, []);
  await client.close();
});

test('the client is closed once, and works until the other modules have stopped', async (t) => {
  let last: unknown;
  @Injectable()
  class Worker {
    readonly files: BucketWeaveService;
    constructor(files: BucketWeaveService) {
      this.files = files;
    }
    async beforeApplicationShutdown() {
      last = await this.files.list();
    }
  }
  const module = await Test.createTestingModule({
    imports: [BucketWeaveModule.forRoot(offline())],
    providers: [Worker],
  }).compile();
  await module.init();
  const closes = countCloses(t, module.get(getBucketWeaveToken()));
  await module.close();
  assert.deepEqual(last, { objects: [], prefixes: [] });
  assert.equal(closes.callCount(), 1);
});

test('the client is closed when another module fails to initialize', async (t) => {
  @Module({})
  class Broken {
    onModuleInit() {
      throw new Error('the other module');
    }
  }
  const app = await compile(BucketWeaveModule.forRoot(offline()), Broken);
  const client = app.get<BucketWeave>(getBucketWeaveToken());
  const closes = countCloses(t, client);
  await assert.rejects(app.init(), /the other module/);
  // Nest 11 repeats the error here and calls no hook of any module, so there the application closes the client itself.
  const nest12 = await app.close().then(
    () => true,
    () => false,
  );
  if (!nest12) await client.close();
  assert.equal(closes.callCount(), 1);
  await assert.rejects(client.list(), code('CLOSED'));
  const { version } = await import('@nestjs/core/package.json', { with: { type: 'json' } }).then((m) => m.default);
  assert.equal(nest12, !version.startsWith('11.'));
});

test('a client that is passed in can be closed when the provider of another module fails', async (t) => {
  const useFactory = () => {
    throw new Error('the other provider');
  };
  @Module({ providers: [{ provide: 'broken', useFactory }] })
  class Broken {}
  const client = await BucketWeave.open(offline());
  const closes = countCloses(t, client);
  @Module({ imports: [BucketWeaveModule.forRoot({ client }), Broken] })
  class App {}
  const run = async () => {
    try {
      await NestFactory.createApplicationContext(App, { logger: false, abortOnError: false });
    } finally {
      assert.equal(closes.callCount(), 0);
      assert.deepEqual((await client.list()).objects, []);
      await client.close();
    }
  };
  await assert.rejects(run(), /the other provider/);
  assert.equal(closes.callCount(), 1);
  await assert.rejects(client.list(), code('CLOSED'));
});

test('the filter answers with status and code, and keeps the details', async (t) => {
  @Controller()
  class Failing {
    @Get(':code')
    fail(@Param('code') name: ErrorCode) {
      throw new BucketWeaveError(name, { context: 'secret detail', providerId: 'secret-provider' });
    }
  }
  const module = await Test.createTestingModule({
    controllers: [Failing],
    providers: [{ provide: APP_FILTER, useClass: BucketWeaveExceptionFilter }],
  }).compile();
  const logged: unknown[] = [];
  const app = module.createNestApplication();
  const log = (...line: unknown[]) => void logged.push(line[0]);
  app.useLogger({ log() {}, warn: log, error: log });
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  for (const [name, status] of [
    ['NOT_FOUND', 404],
    ['CONFLICT', 409],
    ['ACCESS_DENIED', 403],
    ['TIMEOUT', 503],
    ['UNCERTAIN', 500],
  ] as const) {
    const response = await fetch(`${await app.getUrl()}/${name}`);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { statusCode: status, error: name });
  }
  assert.equal((await fetch(`${await app.getUrl()}/NOT_MODIFIED`)).status, 304);
  // What the caller cannot do anything about is in the log.
  assert.equal(logged.length, 2);
});

test('the filter says when to try again, in whole seconds', async (t) => {
  @Controller()
  class Busy {
    @Get(':ms')
    fail(@Param('ms') ms: string) {
      throw new BucketWeaveError('THROTTLED', ms === 'none' ? {} : { retryAfterMs: Number(ms) });
    }
  }
  const module = await Test.createTestingModule({
    controllers: [Busy],
    providers: [{ provide: APP_FILTER, useClass: BucketWeaveExceptionFilter }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  for (const [ms, seconds] of [
    ['1200', '2'],
    ['3000', '3'],
    ['none', null],
  ] as const) {
    const response = await fetch(`${await app.getUrl()}/${ms}`);
    assert.deepEqual([response.status, response.headers.get('retry-after')], [503, seconds]);
  }
});

test('as a global filter it answers messages as Nest does, and throws the error again elsewhere', async (t) => {
  @Controller()
  class Hybrid {
    @Get()
    @MessagePattern('fail')
    fail() {
      throw new BucketWeaveError('NOT_FOUND', { context: 'secret detail' });
    }
  }
  const module = await Test.createTestingModule({
    controllers: [Hybrid],
    providers: [{ provide: APP_FILTER, useClass: BucketWeaveExceptionFilter }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  const service = app.connectMicroservice(
    { transport: Transport.TCP, options: { host: '127.0.0.1', port: 0 } },
    { inheritAppConfig: true },
  );
  await app.startAllMicroservices();
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const { port } = service.unwrap<Server>().address() as AddressInfo;
  const client: ClientProxy = ClientProxyFactory.create({
    transport: Transport.TCP,
    options: { host: '127.0.0.1', port },
  });
  t.after(() => client.close());
  // Twice: the first error must end neither the process nor the connection.
  for (let i = 0; i < 2; i++)
    await assert.rejects(lastValueFrom(client.send('fail', {})), (answer) => {
      assert.deepEqual(answer, { status: 'error', message: 'Internal server error' });
      return true;
    });
  assert.equal((await fetch(await app.getUrl())).status, 404);

  const error = new BucketWeaveError('NOT_FOUND');
  const host = { getType: () => 'graphql' } as unknown as ArgumentsHost;
  assert.throws(
    () => new BucketWeaveExceptionFilter().catch(error, host),
    (thrown) => thrown === error,
  );
});

test('the package can be the first import of an ESM program, and is the same for CommonJS', () => {
  const program = `
    import { BucketWeaveModule } from 'bucketweave-nestjs';
    import { Module } from '@nestjs/common';
    import { createRequire } from 'node:module';
    const required = createRequire(process.cwd() + '/program.js')('bucketweave-nestjs');
    console.log(typeof Module, required.BucketWeaveModule === BucketWeaveModule);`;
  const { stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', program], { encoding: 'utf8' });
  assert.equal(stdout, 'function true\n', stderr);
});
