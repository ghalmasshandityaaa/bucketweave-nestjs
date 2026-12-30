# Benchmarks

What the module costs on top of the plain client. The client itself is measured in [bucketweave](https://github.com/ghalmasshandityaaa/bucketweave-node/blob/main/docs/benchmarks.md): SQL statements, throughput, memory and amplification are the same here, because the injected service **is** the client. The script checks that it is the same object.

```sh
pnpm bench
```

## Result

Measured on 2026-12-29 with Node.js 24.22.3, NestJS 12.7.6 and `bucketweave` 0.1.0, on an Intel Core Ultra 5 225H under Linux 6.18 (WSL2). Other programs ran at the same time, with a load of 11 to 14, so take the times as an order of magnitude. Each value is the median of three runs of the script.

| | |
|---|---|
| Importing Nest | 299 ms |
| Importing `bucketweave` after it | 29 ms |
| **Importing `bucketweave-nestjs` after both** | **4.6 ms** |
| Opening and closing the client alone | 1.1 ms |
| Starting and closing an empty Nest application | 0.7 ms |
| Starting and closing an application with the module | 2.2 ms |
| **Added by the module at start and stop** | **0.3 ms** |
| **Added to a call** | **nothing, it is the same object** |
| Compiled files | 10 files, 11.5 kB |
| Package | 9 kB, 26 kB unpacked, no dependencies of its own |

## Method

- **Import:** 15 new processes, each loading Nest, the client and the module one after the other. The median of each step.
- **Start and stop:** 5 new processes with 120 rounds each, the first 20 not counted. One round opens and closes the plain client, an empty application, and an application with the module. What the module adds is the third minus the other two.
- The catalog is a SQLite database in memory and no provider is called. With a file or a server, opening takes longer, with or without the module.

Not measured: request handling of Nest itself.

## Budget

`pnpm bench` fails, also in CI, when one of these is exceeded:

| | Limit | Why |
|---|---|---|
| The injected service is the client | always | A layer in between would cost something in every call |
| Import | 25 ms | Several times what was measured, because machines in CI are slower and shared. A new dependency would go over it |
| Start and stop | 10 ms | The same |
| Compiled files | 20 kB | The package should stay glue. More than that is logic that belongs into the library |
