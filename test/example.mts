import type { TestContext } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { sessionToken as sign } from '../example/session.js';
import { env, newDatabase } from './support.mjs';

const SECRET = 'not a secret';
export const sessionToken = (user: string) => sign(user, SECRET);

/** The example, with a database of its own. It reads its variables once, so a test file can start it only once. */
export async function startExample(t: TestContext, bucket: string): Promise<{ app: INestApplication; url: string }> {
  const { url } = await newDatabase(t);
  Object.assign(process.env, {
    DOCS_STORE: 'rustfs',
    DOCS_STORE_URL: env('BW_S3_B_ENDPOINT'),
    DOCS_STORE_REGION: env('BW_S3_B_REGION'),
    DOCS_STORE_USER: env('BW_S3_B_ACCESS_KEY'),
    DOCS_STORE_PASSWORD: env('BW_S3_B_SECRET_KEY'),
    DOCS_STORE_LOCAL: 'yes',
    DOCS_BUCKET: bucket,
    DOCS_DATABASE: url,
    SESSION_SECRET: SECRET,
  });
  // Read when the module is loaded.
  const { AppModule } = await import('../example/app.module.js');
  const app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
  await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  return { app, url };
}
