import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module.js';

async function main() {
  const app = await NestFactory.create(AppModule);
  // Without this, SIGTERM ends the process before the client is closed.
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
