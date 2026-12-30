# Evidence

What this package does for each requirement of the family, and where it is tested. Tested means on a local machine against local stores: nothing was tested against a live provider.

This package only connects [`bucketweave`](https://github.com/ghalmasshandityaaa/bucketweave-node) to Nest. Most requirements are met by the library, and its [evidence](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/evidence.md) has a row with the same number.

| Status | |
|---|---|
| delegated | Delegated to `bucketweave` (Node). Nothing is added here. Whether it is verified, and what is missing, says the row there |
| verified locally | What this package adds is tested. The part of the library is in the row there |
| partly verified | The limits say what is not |

Names in quotes are tests. Paths with `node:` are files of the Node repository. `scripts/check-docs.mjs` checks in CI that all of them exist.

## Requirements

| | Requirement | Kind | Status | Here | In the library | Limits |
|---|---|---|---|---|---|---|
| 01 | Architecture | Core | verified locally | `src/bucketweave.module.ts`; `test/module.test.mts`: "two named clients in one database do not see each other", "the client is closed once, and works until the other modules have stopped", "the client is closed when another module fails to initialize" | `node:test/domain.test.mts`, `node:test/engine.test.mts` | On Nest 11 the application closes the client itself when another module fails to initialize |
| 02 | Performance | Core | delegated | – | `node:test/adapters.test.mts`, `node:test/stores.test.mts` | The injected object is the client itself, so nothing is added to a call |
| 03 | Developer experience | Host | verified locally | `README.md`, `docs/reference.md`, `scripts/consumer.mjs` compiles every example of the README; `test/module.test.mts`: "a wrong configuration stops the start with the typed error" | `node:test/engine.test.mts` | – |
| 04 | First use | Core | delegated | `test/module.test.mts`: "forRoot: put, link, head and delete with a real store and Postgres" | `node:test/engine.test.mts` | – |
| 05 | Configuration | Core | verified locally | `src/bucketweave.module.ts`; `test/module.test.mts`: "forRootAsync with ConfigService: a direct upload is bound to its caller", "a wrong configuration stops the start with the typed error" | `node:test/domain.test.mts`, `node:test/engine.test.mts` | The module does not reload by itself. Call `reload` of the client |
| 06 | Storage overview | Core | delegated | – | `node:test/engine.test.mts`, `node:test/vectors.test.mts` | – |
| 07 | Object exploration | Core | delegated | – | `node:test/engine.test.mts`, `node:test/data.test.mts` | – |
| 08 | Native protocol boundary | Core | delegated | `test/thin.test.mts`: "this package holds no storage, SQL or migration code" | `node:test/adapters.test.mts`, `node:test/stores.test.mts` | – |
| 09 | Signing | Core | delegated | `test/module.test.mts`: "forRoot: put, link, head and delete with a real store and Postgres" | `node:test/adapters.test.mts`, `node:test/stores.test.mts` | – |
| 10 | Compatibility | Extension | delegated | – | `node:test/adapters.test.mts`, `node:test/stores.test.mts` | No live provider was tested |
| 11 | Consistency | Core | delegated | – | `node:test/engine.test.mts`, `node:test/databases.test.mts` | – |
| 12 | Presigning contract | Core | verified locally | `example/documents.controller.ts`; `test/example.test.mts`: "the example: upload, download and delete, each only for its user"; `test/browser.test.mts`: "the example from a browser: a ticket is good for its own file, and for nothing else" | `node:test/engine.test.mts`, `node:test/example-http-upload.test.mts` | POST policies are not supported: the library has no call for them |
| 13 | Direct transfer | Core | verified locally | `example/documents.controller.ts`; `test/module.test.mts`: "forRootAsync with ConfigService: a direct upload is bound to its caller"; `test/browser.test.mts`: "the example from a browser: a ticket is good for its own file, and for nothing else" | `node:test/engine.test.mts`, `node:test/stores.test.mts` | Tested here with RustFS only |
| 14 | Sharing | Host | partly verified | `example/documents.controller.ts`; `test/example.test.mts`: "the example: upload, download and delete, each only for its user" | `node:test/example-share-link.test.mts` | The example has private links for the owner. Tokens, revocation and trusted streams are an example of the library |
| 15 | Multipart | Extension | delegated | – | `node:test/data.test.mts`, `node:test/stores.test.mts` | – |
| 16 | Copy and metadata | Extension | delegated | – | `node:test/data.test.mts` | – |
| 17 | Version history | Extension | delegated | – | `node:test/data.test.mts` | – |
| 18 | Retention | Extension | delegated | – | `node:test/data.test.mts`, `node:test/hardening.test.mts` | – |
| 19 | Lifecycle | Extension | delegated | – | `node:test/operations.test.mts` | The library has no rules by last access, no archive tiers and no retrieval from an archive |
| 20 | Adapters | Core | delegated | – | `node:test/adapters.test.mts`, `node:test/domain.test.mts` | – |
| 21 | Accounts and topology | Core | delegated | – | `node:test/domain.test.mts`, `node:test/engine.test.mts` | – |
| 22 | Selection | Core | delegated | – | `node:test/domain.test.mts`, `node:test/vectors.test.mts` | – |
| 23 | Policy simulation | Core | delegated | – | `node:test/vectors.test.mts`, `node:test/engine.test.mts` | – |
| 24 | Billing | Core | delegated | – | `node:test/domain.test.mts`, `node:test/vectors.test.mts` | The library has no metric for retrieval fees |
| 25 | Atomic admission | Core | delegated | – | `node:test/databases.test.mts`, `node:test/engine.test.mts` | – |
| 26 | Capacity | Core | delegated | – | `node:test/vectors.test.mts` | – |
| 27 | Safe publication | Core | delegated | – | `node:test/engine.test.mts`, `node:test/databases.test.mts` | – |
| 28 | Durability | Extension | delegated | – | `node:test/data.test.mts` | – |
| 29 | Repair | Extension | delegated | – | `node:test/data.test.mts` | This package starts no jobs. The scheduler of the application calls `runMaintenance` |
| 30 | Read failover | Core | delegated | – | `node:test/engine.test.mts`, `node:test/data.test.mts`, `node:test/faults.test.mts` | – |
| 31 | Degraded mode | Core | delegated | – | `node:test/engine.test.mts`, `node:test/catalog.test.mts` | – |
| 32 | Failure isolation | Core | delegated | – | `node:test/engine.test.mts`, `node:test/faults.test.mts` | – |
| 33 | Scrubbing | Extension | delegated | – | `node:test/data.test.mts` | – |
| 34 | Transforms | Extension | delegated | – | `node:test/data.test.mts`, `node:test/vectors.test.mts` | – |
| 35 | Cache | Extension | delegated | – | `node:test/data.test.mts` | – |
| 36 | Content policy | Host | delegated | – | `node:test/example-content-scan.test.mts`, `node:test/engine.test.mts` | `contentPolicy` is passed on with the options; no test here uses one |
| 37 | Drain and rebalance | Extension | delegated | – | `node:test/operations.test.mts` | – |
| 38 | Import | Extension | delegated | – | `node:test/operations.test.mts` | – |
| 39 | Portability | Extension | delegated | – | `node:test/operations.test.mts` | The one-way synchronisation does not carry deletions over |
| 40 | Durable maintenance | Core | delegated | `README.md` shows the call from a scheduler; `test/browser.test.mts`: "the example from a browser: a ticket is good for its own file, and for nothing else" | `node:test/engine.test.mts`, `node:test/data.test.mts` | No timer, by design. The recipe with @nestjs/schedule is compiled, not run on a schedule |
| 41 | Deletion | Core | delegated | `test/module.test.mts`: "forRoot: put, link, head and delete with a real store and Postgres"; `test/example.test.mts`: "the example: upload, download and delete, each only for its user" | `node:test/engine.test.mts` | – |
| 42 | Ingress | Host | delegated | – | `node:test/example-ingress.test.mts`, `node:test/example-ingress-brokers.test.mts` | No example for Nest microservices |
| 43 | Delivery semantics | Host | delegated | – | `node:test/example-ingress.test.mts` | – |
| 44 | Events | Extension | delegated | – | `node:test/outbox-audit.test.mts` | – |
| 45 | Scoped authorization | Host | partly verified | `example/session.ts`; `test/example.test.mts`: "the example: upload, download and delete, each only for its user" | `node:test/example-authorization.test.mts`, `node:test/engine.test.mts` | The example separates users by a key prefix and `callerScope`. Roles and an `authorizer` are an example of the library |
| 46 | Identity lifecycle | Host | partly verified | `example/session.ts`; `test/example.test.mts`: "the example: upload, download and delete, each only for its user" | `node:test/example-authorization.test.mts` | The signed token of the example only stands for a login. It never expires, and there is no recipe for OIDC or a second factor here |
| 47 | Secrets | Core | delegated | `docs/security.md`; `test/module.test.mts`: "forRootAsync with ConfigService: a direct upload is bound to its caller" | `node:test/engine.test.mts`, `node:test/adapters.test.mts` | JavaScript cannot erase strings from memory |
| 48 | Threat model | Core | verified locally | `docs/security.md`, `SECURITY.md`; `test/module.test.mts`: "the filter answers with status and code, and keeps the details"; `test/example.test.mts`: "the example: upload, download and delete, each only for its user" | `node:test/hardening.test.mts`, `node:test/domain.test.mts` | – |
| 49 | Structured logging | Core | partly verified | `src/bucketweave-exception.filter.ts`; `test/module.test.mts`: "the filter answers with status and code, and keeps the details" | `node:test/engine.test.mts` | Only errors that the filter answers with 500 or more go to Nest's log. For events pass your own `onEvent` |
| 50 | Privacy and audit | Host | delegated | `test/module.test.mts`: "the filter answers with status and code, and keeps the details" | `node:test/outbox-audit.test.mts`, `node:test/engine.test.mts` | – |
| 51 | Metrics | Extension | delegated | – | `node:test/outbox-audit.test.mts` | The library has no forecast. Percentiles are the upper ends of fixed buckets |
| 52 | Diagnostics | Host | delegated | – | `node:test/engine.test.mts` | No health indicator for @nestjs/terminus. Call `health` of the client |
| 53 | Notifications | Host | delegated | – | `node:test/example-notifications.test.mts` | The library's example has no escalation |
| 54 | Durable storage | Core | delegated | `test/module.test.mts`: "forRoot: put, link, head and delete with a real store and Postgres" | `node:test/catalog.test.mts`, `node:test/databases.test.mts` | – |
| 55 | Database portability | Extension | delegated | – | `node:test/catalog.test.mts`, `node:test/databases.test.mts` | – |
| 56 | Multi-instance | Core | verified locally | `test/module.test.mts`: "two applications start at once on one empty Postgres database, and close their own client", "two named clients in one database do not see each other" | `node:test/databases.test.mts` | Two applications in one process, on Postgres |
| 57 | Restore | Extension | delegated | – | `node:test/catalog.test.mts`, `node:test/hardening.test.mts` | – |
| 58 | Developer tooling | Host | delegated | `docs/reference.md` | `node:test/example-infrastructure.test.mts` | No OpenAPI document of the example here. The library has one for its own |
| 59 | Installation | Core | verified locally | `scripts/consumer.mjs`, `scripts/verify.mjs`, `scripts/link-node.mjs`; `test/thin.test.mts`: "package.json asks for nothing else, and for nothing on this machine" | `node:scripts/consumer.mjs` | Not on npm yet |
| 60 | Distribution | Core | partly verified | `docs/release.md`, `.github/workflows/ci.yml` | – | The workflow has not run yet, so macOS and Windows are untested. Nothing is published or signed |
| 61 | Failure testing | Core | verified locally | `test/module.test.mts`: "a database that does not answer stops the start with the typed error", "the client is closed when another module fails to initialize", "a client that is passed in can be closed when the provider of another module fails", "a client that is overridden or passed in is not opened, and not closed"; `test/browser.test.mts`: "the example from a browser: a ticket is good for its own file, and for nothing else" | `node:test/faults.test.mts`, `node:test/hardening.test.mts`, `node:test/vectors.test.mts` | What can fail in storage and SQL is tested in the library |
| 62 | Performance gates | Core | verified locally | `docs/benchmarks.md`, `bench/overhead.mjs` | `node:test/stores.test.mts` | Only what the module adds. The client is measured in the library |
| 63 | Evidence and handoff | Core | verified locally | `docs/evidence.md`, `scripts/check-docs.mjs`, `example/app.module.ts`, `CHANGELOG.md` | – | Schemas, recovery, providers and decisions are documented in the library |

## Scenarios

| | Scenario | Status | Here | In the library | Limits |
|---|---|---|---|---|---|
| S1 | First real consumer | partly verified | `scripts/consumer.mjs` installs both packages outside the tree, with Postgres | `node:scripts/consumer.mjs` | SQLite as a file is tested by the library. Here SQLite is only used in memory |
| S2 | Placement | delegated | – | `node:test/vectors.test.mts` | – |
| S3 | Fault taxonomy | delegated | `test/module.test.mts`: "a database that does not answer stops the start with the typed error" | `node:test/faults.test.mts` | – |
| S4 | Permissions | partly verified | `test/example.test.mts`: "the example: upload, download and delete, each only for its user"; `test/module.test.mts`: "the filter answers with status and code, and keeps the details", "as a global filter it answers messages as Nest does, and throws the error again elsewhere" | `node:test/engine.test.mts`, `node:test/example-authorization.test.mts` | Here: other users, forged tokens and error answers |
| S5 | Race for one slot | delegated | – | `node:test/databases.test.mts`, `node:test/engine.test.mts` | The race between languages is not part of this repository |
| S6 | Real browser | verified locally | `test/browser.test.mts`: "the example from a browser: a ticket is good for its own file, and for nothing else" | `node:test/example-http-upload.test.mts` | Chromium with RustFS. The calls are made by a script in a page of the example's origin; the example has no page of its own |
| S7 | Multipart and copy | delegated | – | `node:test/data.test.mts`, `node:test/stores.test.mts` | – |
| S8 | Durability | delegated | – | `node:test/data.test.mts` | – |
| S9 | Read integrity | delegated | – | `node:test/engine.test.mts`, `node:test/data.test.mts`, `node:test/faults.test.mts` | – |
| S10 | Version and retention | delegated | – | `node:test/data.test.mts`, `node:test/operations.test.mts` | – |
| S11 | Transforms | delegated | – | `node:test/data.test.mts`, `node:test/vectors.test.mts` | – |
| S12 | Content controls | delegated | – | `node:test/engine.test.mts`, `node:test/example-content-scan.test.mts` | – |
| S13 | Migration | delegated | – | `node:test/operations.test.mts` | – |
| S14 | Metrics and audit | delegated | `test/module.test.mts`: "the filter answers with status and code, and keeps the details" | `node:test/engine.test.mts`, `node:test/outbox-audit.test.mts` | – |
| S15 | Worker and event replay | delegated | – | `node:test/outbox-audit.test.mts` | – |
| S16 | Restore | delegated | – | `node:test/catalog.test.mts`, `node:test/hardening.test.mts` | – |
| S17 | Footprint | partly verified | `docs/benchmarks.md`, `bench/overhead.mjs` | `node:test/stores.test.mts` | Only the module: import, start, size |
| S18 | Portability | partly verified | `test/module.test.mts`: "two applications start at once on one empty Postgres database, and close their own client" | `node:test/vectors.test.mts` | A Nest application deletes what another client of the same database has written. Both are Node; the chain through all languages is not part of this repository |
| S19 | Round robin | delegated | – | `node:test/engine.test.mts` | – |
| S20 | Recovery | delegated | – | `node:test/engine.test.mts`, `node:test/databases.test.mts` | – |
| S21 | SQL | partly verified | `test/module.test.mts`: "two applications start at once on one empty Postgres database, and close their own client", "a client that is overridden or passed in is not opened, and not closed" | `node:test/databases.test.mts` | Here: two migrations at once on Postgres, and a client of the caller that stays open |
