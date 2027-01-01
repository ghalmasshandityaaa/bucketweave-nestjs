# bucketweave-nestjs

[Website](https://ghalmasshandityaaa.github.io/bucketweave/) · [NestJS guide](https://ghalmasshandityaaa.github.io/bucketweave/docs/languages/nestjs/) · [API reference](https://ghalmasshandityaaa.github.io/bucketweave/docs/reference/nestjs/)

[bucketweave](https://github.com/ghalmasshandityaaa/bucketweave-node) for NestJS: store files in several S3-compatible buckets under names of your own. The library picks a bucket that has room, remembers in SQL where each file lies, and goes on with the next bucket when one is full or fails.

This package only connects the library to Nest: it opens the client when the application starts, injects it, and closes it at the end. It adds no routes, no timers and no tables.

> Tested against local stores, not yet against the live services. [What is tested](docs/evidence.md)

## Install

Needs Node.js 22.13 or newer and NestJS 11 or 12. Neither package is on npm yet: build both from a [clone](docs/release.md#install-today) and install the `.tgz` files.

```sh
npm install ./bucketweave-0.1.0.tgz ./bucketweave-nestjs-0.1.0.tgz
```

For Postgres or MySQL, also install `pg` or `mysql2`. Everything of `bucketweave` can be imported from `bucketweave-nestjs` too.

## Configure

The library reads no environment variables. Pass your own names into its fields:

```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BucketWeaveModule } from 'bucketweave-nestjs';

@Module({
  imports: [
    BucketWeaveModule.forRootAsync({
      isGlobal: true,
      imports: [ConfigModule.forRoot()],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        namespace: 'my-app',
        providers: [
          {
            id: 'r2',
            preset: 'r2-standard',
            accountId: config.getOrThrow<string>('CLOUDFLARE_ACCOUNT'),
            bucket: config.getOrThrow<string>('UPLOADS_BUCKET'),
            credentials: {
              accessKeyId: config.getOrThrow<string>('UPLOADS_KEY'),
              secretAccessKey: config.getOrThrow<string>('UPLOADS_SECRET'),
            },
          },
        ],
        database: { url: config.getOrThrow<string>('DATABASE_URL') },
      }),
    }),
  ],
})
export class AppModule {}
```

- `BucketWeaveModule.forRoot(options)` takes the options directly. They are those of the [library](https://github.com/ghalmasshandityaaa/bucketweave-node#readme).
- `forRootAsync` also takes `useClass` or `useExisting` with a class that implements `BucketWeaveOptionsFactory`, which has one method, `createBucketWeaveOptions()`.
- Only modules that import the module can inject the client, unless `isGlobal` is `true`.
- A wrong configuration, or a database that does not answer, stops the start with a `BucketWeaveError`. The providers are not contacted.

## Use

```ts
import { Injectable } from '@nestjs/common';
import { BucketWeaveService } from 'bucketweave-nestjs';

@Injectable()
export class InvoicesService {
  constructor(private readonly files: BucketWeaveService) {}

  async save(id: string, pdf: Uint8Array) {
    await this.files.put(`invoices/${id}.pdf`, pdf, { contentType: 'application/pdf' });
  }

  async link(id: string) {
    return (await this.files.presignGet(`invoices/${id}.pdf`, { expiresIn: 600 })).url;
  }
}
```

`BucketWeaveService` is the client itself, with all its calls except `close`.

### Several clients

Give them names. A client with a name is injected with `@InjectBucketWeave(name)`:

```ts
import { Injectable, Module } from '@nestjs/common';
import { type BucketWeave, type BucketWeaveConfig, BucketWeaveModule, InjectBucketWeave } from 'bucketweave-nestjs';

declare const uploads: BucketWeaveConfig, reports: BucketWeaveConfig;

@Injectable()
export class ArchiveService {
  constructor(
    @InjectBucketWeave('uploads') private readonly uploads: BucketWeave,
    @InjectBucketWeave('reports') private readonly reports: BucketWeave,
  ) {}
}

@Module({
  imports: [
    BucketWeaveModule.forRoot({ name: 'uploads', ...uploads }),
    BucketWeaveModule.forRoot({ name: 'reports', ...reports }),
  ],
  providers: [ArchiveService],
})
export class ArchiveModule {}
```

They may share a database if each has its own `namespace`.

## Start and stop

The client is open before any `onModuleInit` runs. It is closed in `onApplicationShutdown`, after the HTTP server has finished its requests. Call `app.enableShutdownHooks()`, or a signal ends the process without closing anything.

When another module fails, Nest does not always let modules clean up:

| What failed | |
|---|---|
| `onModuleInit` or `onApplicationBootstrap`, Nest 12 | `app.close()` closes the client |
| The same, Nest 11 | `app.close()` rejects with the same error and calls no hook. Close it with `app.get(getBucketWeaveToken()).close()` |
| A provider that cannot be created | There is no application to close. By default Nest ends the process |

If your process goes on after such a failure, open the client yourself and pass it in. The module never closes a client that it has not opened:

```ts
import { NestFactory } from '@nestjs/core';
import { BucketWeave, type BucketWeaveConfig, BucketWeaveModule } from 'bucketweave-nestjs';

export async function run(config: BucketWeaveConfig) {
  const client = await BucketWeave.open(config);
  try {
    const module = BucketWeaveModule.forRoot({ client });
    const app = await NestFactory.createApplicationContext(module, { abortOnError: false });
    await app.close();
  } finally {
    await client.close();
  }
}
```

## Errors over HTTP

`BucketWeaveExceptionFilter` answers with a status and the code of the error, for example `{"statusCode":404,"error":"NOT_FOUND"}`. The message, which can name your providers, goes to Nest's log for a status of 500 and above, and nowhere else.

```ts
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { BucketWeaveExceptionFilter } from 'bucketweave-nestjs';

@Module({ providers: [{ provide: APP_FILTER, useClass: BucketWeaveExceptionFilter }] })
export class ErrorsModule {}
```

| Status | `code` |
|---|---|
| 304 | `NOT_MODIFIED` |
| 400 | `INVALID_ARGUMENT`, `INVALID_CURSOR` |
| 403, 404 | `ACCESS_DENIED`, `NOT_FOUND` |
| 409 | `CONFLICT`, `IDEMPOTENCY_MISMATCH`, `IN_PROGRESS`, `NOT_UPLOADED`, `RETENTION` |
| 410, 411, 416 | `EXPIRED`, `LENGTH_REQUIRED`, `INVALID_RANGE` |
| 422 | `CONTENT_REJECTED`, `INTEGRITY` |
| 503 | Every other error that is `retryable` |
| 500 | The rest, also `UNCERTAIN`: the write may have happened |

When a provider says how long to wait, the answer has a `Retry-After` header.

The filter is for HTTP. As a global filter it also gets the errors of microservice handlers, and answers those as Nest does by default, with `Internal server error`. Everywhere else, as in GraphQL, it throws the error again. Do not put it on a WebSocket gateway; Nest does not use global filters there.

## Maintenance

The library needs a call every few minutes to finish or clean up what a crash has left. Neither package has a timer, so call it from your scheduler:

```ts
import { Injectable } from '@nestjs/common';
import { BucketWeaveService } from 'bucketweave-nestjs';

@Injectable()
export class MaintenanceTask {
  constructor(private readonly files: BucketWeaveService) {}

  // With @nestjs/schedule: @Cron('*/5 * * * *')
  async run() {
    await this.files.runMaintenance({ maxMs: 10_000 });
  }
}
```

Several instances of the application may run it at the same time.

## Test your application

Replace the client, and none is opened:

```ts
import { Test } from '@nestjs/testing';
import { getBucketWeaveToken } from 'bucketweave-nestjs';
import { AppModule } from './app.module.js';

export const createTestingApp = () =>
  Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getBucketWeaveToken())
    .useValue({ put: async () => {} })
    .compile();
```

`BucketWeaveService` is then the replacement too. The `useFactory` still runs, so the values that it reads with `getOrThrow` have to be set in tests as well.

## Example

[example](example) is a small application with a private download, a direct upload that is bound to the user of the session, giving an upload up, and deletion. Its variables have names of its own:

```sh
export DOCS_STORE=rustfs DOCS_STORE_URL=http://127.0.0.1:19000 DOCS_STORE_LOCAL=yes DOCS_STORE_REGION=us-east-1
export DOCS_STORE_USER=... DOCS_STORE_PASSWORD=... DOCS_BUCKET=... DOCS_DATABASE=postgres://... SESSION_SECRET=...
pnpm example

token=$(node -p "require('./.scratch/example/session.js').sessionToken('ann', process.env.SESSION_SECRET)")
curl http://127.0.0.1:3000/documents -H "Authorization: Bearer $token" --json '{"size": 4, "contentType": "application/pdf"}'
```

## Documents

| | |
|---|---|
| [Reference](docs/reference.md) | Everything that is exported |
| [Security](docs/security.md) | Threats, CORS, CSRF, uploads of strangers |
| [Other languages](docs/portability.md) | The same calls in Rust, Go and Python |
| [Release](docs/release.md), [benchmarks](docs/benchmarks.md), [evidence](docs/evidence.md) | Versions and platforms, what the module costs, what is tested |
| In the Node repository | [Providers](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/providers.md), [catalog](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/schema.md), [recovery](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/recovery.md), [decisions](https://github.com/ghalmasshandityaaa/bucketweave-node/tree/main/docs/adr) |

## Development

```sh
pnpm install
pnpm link:node   # packs ../bucketweave-node and installs it; also takes another checkout or a .tgz file
pnpm check       # build, format, lint, types, documents
pnpm bench       # what the module costs
pnpm test        # needs the BW_* variables of .github/workflows/ci.yml for the tests with real services
pnpm verify      # all of it in a fresh copy, with Nest 12 and 11, and an application that installs both packages
```

`bucketweave` is not on npm yet. `pnpm install` therefore reports it as a missing peer, and `pnpm link:node` brings it in without changing `package.json` or the lockfile. Run it again after every `pnpm install`.

MIT
