# Release

## Versions

[Semantic Versioning](https://semver.org). Before 1.0, a new minor version may break something, and the changelog says so. Public is what [reference](reference.md) lists.

- The peer range of `bucketweave` is `^0.1.0`, which means 0.1.x. A new minor version of the library needs a new minor version of this package.
- Dropping a major version of NestJS or Node.js is a breaking change.

## What it runs on

| | Supported | Run on 2026-12-29, on Linux x64 | In CI |
|---|---|---|---|
| Node.js | 22.13 or newer | 22.13.0, 24.22.3, 26.15.1 | 22.13, 24, 26 |
| NestJS | 11, 12 | 11.2, 12.7, 12.8 | 11, 12 |
| Systems | Linux, macOS, Windows | Linux | Linux; macOS and Windows without the tests that need services |

The workflow has not run yet. Every version of Node.js in the table was run with NestJS 11 and 12. An application with NestJS 12 can be ESM or CommonJS; both were tried. NestJS 12.0.0 itself cannot be installed with npm, because its `@nestjs/core` asks for `@nestjs/common` 11; later versions can.

| Peer dependency | For |
|---|---|
| `bucketweave` | All of the storage, SQL and signing |
| `@nestjs/common`, `@nestjs/core`, `reflect-metadata`, `rxjs` | Nest |

What the library needs for each feature, such as `pg` for Postgres, is in its [README](https://github.com/ghalmasshandityaaa/bucketweave-node#install).

## Install today

Neither package is on npm. Build both from a clone:

```sh
git clone https://github.com/ghalmasshandityaaa/bucketweave-node
git clone https://github.com/ghalmasshandityaaa/bucketweave-nestjs
cd bucketweave-node && pnpm install && pnpm pack && cd ..
cd bucketweave-nestjs && pnpm install && pnpm link:node && pnpm pack && cd ..
```

Then in your application:

```sh
npm install ../bucketweave-node/bucketweave-0.1.0.tgz ../bucketweave-nestjs/bucketweave-nestjs-0.1.0.tgz
```

`scripts/consumer.mjs` does this in an empty application outside of the repository, and uses it from TypeScript, ESM and CommonJS. `scripts/verify.mjs` does everything in a fresh copy, with NestJS 12 and 11.

**Later**, not yet possible: `npm install bucketweave bucketweave-nestjs`.

## Development without `bucketweave` on npm

`bucketweave` is a peer dependency that npm does not have, so the lockfile leaves it out and `pnpm install` warns about it. `scripts/link-node.mjs` packs a checkout, installs the package with its dependencies into `.scratch`, checks its version against the peer range, links it into `node_modules`, and prints the commit. `package.json` and the lockfile stay as they are.

CI does the same with the `main` branch of `bucketweave-node`. A change there can therefore break CI here, and the log says which commit it was.

## What CI makes

The job `package` packs the module, tries `npm publish --dry-run`, and keeps three files as an artifact:

- the package,
- `sbom.cdx.json`, the packages of the lockfile in CycloneDX. Most of them are for development; the package itself has no dependencies. `bucketweave` is not in it, because the lockfile leaves it out,
- `SHA256SUMS`.

Other jobs look for secrets, known vulnerabilities and licences that are not on the list of `scripts/licenses.mjs`. On 2026-12-29, `pnpm audit` and `npm audit` knew of no vulnerability, and all licences were MIT, ISC, 0BSD, BSD or Apache-2.0.

## Before the first release

1. Publish `bucketweave`.
2. Add it to the development dependencies, and remove `scripts/link-node.mjs`, `autoInstallPeers: false` and the checkout in CI.
3. Set the date in the changelog.
4. Publish from a workflow with npm's trusted publishing, so that the package has a provenance statement: `npm publish --provenance`. No such workflow exists yet, on purpose.
