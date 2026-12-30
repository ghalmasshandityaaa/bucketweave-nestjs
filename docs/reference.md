# Reference

`bucketweave-nestjs` exports everything of [`bucketweave`](https://github.com/ghalmasshandityaaa/bucketweave-node), and the names of the first section. What a call does, its options, results and errors are described once, in the [reference of the library](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/reference.md). Below is a list of all calls, so that you know what there is.

A script compares this page with the real exports. It runs in CI.

## The module

### `BucketWeaveModule`

| Call | |
|---|---|
| `BucketWeaveModule.forRoot(options)` | `options`: the `BucketWeaveConfig` of the library, or `{ client }`, and the two extras below |
| `BucketWeaveModule.forRootAsync(options)` | One of `useFactory` with `inject`, `useClass` or `useExisting`; `imports`; and the two extras below. The factory returns what `forRoot` takes, or a promise of it |

| Extra | Default | |
|---|---|---|
| `name` | none | Names the client. It is then injected with `@InjectBucketWeave(name)`, and there is no `BucketWeaveService` for it |
| `isGlobal` | `false` | Every module can inject the client without importing this one |

In `forRootAsync`, the extras stand next to `useFactory` and not in what it returns.

With `{ client }` the module injects a client that you have opened. It never closes that one.

The client is opened while Nest creates the providers, so it works in every `onModuleInit`. It is closed once, in `onApplicationShutdown`.

Errors at the start: the `BucketWeaveError` of `BucketWeave.open`, such as `INVALID_CONFIG`, `CONFIG_CONFLICT`, `SCHEMA` or `CATALOG_UNAVAILABLE`. With `abortOnError: false`, `NestFactory.create` rejects with it. Otherwise Nest logs it and ends the process.

### `BucketWeaveService`

The token of the client without a name, and the type of its calls. The injected object is the client itself, without a layer in between. `close` is left out of the type, because the module closes it.

### `InjectBucketWeave(name?)` and `getBucketWeaveToken(name?)`

A decorator for constructor parameters and properties, and the token that it uses. You need the token for `inject` in a factory, for `app.get`, and for `overrideProvider` in tests. Without a name both mean the same client as `BucketWeaveService`. To replace that client in a test, override the token: `BucketWeaveService` follows it.

```ts
import type { Provider } from '@nestjs/common';
import { type BucketWeave, getBucketWeaveToken } from 'bucketweave-nestjs';

export const invoiceCount: Provider = {
  provide: 'INVOICE_COUNT',
  inject: [getBucketWeaveToken('reports')],
  useFactory: async (files: BucketWeave) => (await files.list({ prefix: 'invoices/' })).objects.length,
};
```

### `BucketWeaveExceptionFilter`

For `@UseFilters`, or as `APP_FILTER`. It catches `BucketWeaveError` and nothing else.

| Where | |
|---|---|
| HTTP | Status and `{ statusCode, error }`, where `error` is the code. The [README](../README.md#errors-over-http) has the table. `Retry-After` in whole seconds when the error has `retryAfterMs`. From 500 on, the message goes to Nest's log |
| Microservice messages | Logs the message, and answers as Nest does by default: `{ status: 'error', message: 'Internal server error' }` |
| Elsewhere | Throws the error again |

### Types

| | |
|---|---|
| `BucketWeaveModuleOptions` | `BucketWeaveConfig`, or `{ client: BucketWeave }` |
| `BucketWeaveOptionsFactory` | For `useClass` and `useExisting`: one method, `createBucketWeaveOptions()` |

## The client

| Call | Result |
|---|---|
| `put(key, body, options?)` | `Receipt` |
| `get(key, options?)` | `GetResult`, with a `body` stream |
| `head(key, options?)` | `HeadResult` |
| `exists(key, options?)` | `boolean` |
| `list(options?)` | `ListPage` |
| `locate(key, options?)` | `Location` |
| `delete(key, options?)` | `DeleteReceipt` |
| `copy(from, to, options?)` | `Receipt` |
| `move(from, to, options?)` | `MoveReceipt` |
| `movePrefix(from, to, options?)` | `MovePrefixReport` |
| `presignGet(key, options?)` | `Link` |
| `presignPut(key, options)` | `UploadTicket` |
| `completeUpload(uploadId, options?)` | `Receipt` |
| `abortUpload(uploadId, options?)` | nothing |
| `transferStatus(operationId, options?)` | `TransferStatus` |
| `usage(options?)` | `UsageReport` |
| `health(options?)` | `ProviderHealth[]` |
| `inspect(options?)` | `Inspection` |
| `explainWrite(key, options)` | `Decision` |
| `explainRead(key, options?)` | `ReadDecision` |
| `runMaintenance(options?)`, `cleanup(options?)` | `MaintenanceReport` |
| `migrate(options?)` | The ids of the migrations that were applied |
| `reload(config, options?)` | `ConfigChange[]` |
| `namespace` | A property |
| `close()` | Not in `BucketWeaveService`. For a client that you have opened yourself |

All of them return promises, except `namespace`. They fail with a `BucketWeaveError`, or with the reason of the `signal` when you cancel them.

## Extensions

Each is off until you use it.

| For | Calls |
|---|---|
| Old contents of a key | `versions.enable`, `versions.suspend`, `versions.list`, `versions.get`, `versions.restore`, `versions.delete`, `versions.purge` |
| Retention and legal hold | `retention.set`, `retention.setLegalHold` |
| Copies at several providers | `replicas.list`, `replicas.replicate`, `replicas.repair`, `replicas.backfill`, `replicas.trim` |
| Checking stored bytes | `scrub.verify`, `scrub.sample`, `scrub.scrub` |
| Upload in parts | `multipart.begin`, `multipart.uploadPart`, `multipart.signPart`, `multipart.copyPart`, `multipart.listParts`, `multipart.resume`, `multipart.complete`, `multipart.abort` |
| Long work | `jobs.list`, `jobs.get`, `jobs.run`, `jobs.pause`, `jobs.resume`, `jobs.retry`, `jobs.cancel` |
| Changing the encryption key | `transforms.rewrap` |
| Events | `outbox.enable`, `outbox.claim`, `outbox.ack`, `outbox.reschedule`, `outbox.deadLetters`, `outbox.replay` |
| Audit | `audit.enable`, `audit.list`, `audit.verifyChain` |
| Settings of a bucket | `admin.inspectBucket`, `admin.createBucket`, `admin.deleteEmptyBucket`, `admin.setCors`, `admin.setVersioning`, `admin.expireStaging` |
| Backup of the catalog | `catalog.backup`, `catalog.restore`, `catalog.verifyRestore` |
| Deleting by age, size and tags | `lifecycle.plan`, `lifecycle.apply` |
| Emptying a provider | `drain.plan`, `drain.step`, `drain.pause`, `drain.resume`, `drain.verify`, `drain.detach` |
| Objects that were there before | `imports.scan`, `imports.adopt`, `imports.importCopy`, `imports.importPrefix` |
| Export and synchronisation | `portability.exportObjects`, `portability.importObjects`, `portability.syncOneWay` |
| Request counts and durations | `metrics.start`, `metrics.stop`, `metrics.snapshot` |

## Functions of the library

| | |
|---|---|
| `BucketWeave` | The class of the client, with `BucketWeave.open(config)` |
| `validateConfig(config)`, `effectiveConfig(config)`, `diffConfig(before, after)` | Work without a client and without a database |
| `localKeys(options)` | Encryption keys from your configuration |
| `openRecovery(config, snapshot, options)` | Reads objects by a snapshot while the database is lost |
| `transferDatabase(from, to, options)`, `rollbackTransfer(from, to, options)` | Move the catalog to another database, and back |
| `signWebhook`, `verifyWebhook`, `WEBHOOK_HEADER` | For events that you send on over HTTP |
| `BucketWeaveError` | Every failure: `code`, `retryable`, `uncertain` and more |
| `ProviderError` | For a storage driver of your own |

They need no module. Import them from `bucketweave-nestjs` or from `bucketweave`; it is the same class either way, so `instanceof` works.
