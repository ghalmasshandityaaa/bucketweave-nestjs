import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { TestContext } from 'node:test';
import type { BucketWeaveConfig, BucketWeaveError, ErrorCode, ProviderConfig } from 'bucketweave-nestjs';
import pg from 'pg';

const NEEDED = [
  'BW_PG_URL',
  ...['ENDPOINT', 'REGION', 'ACCESS_KEY', 'SECRET_KEY', 'BUCKET'].map((name) => `BW_S3_B_${name}`),
];
const missing = NEEDED.filter((name) => !process.env[name]);
if (missing.length && process.env.BW_REQUIRE_INTEGRATION === '1') throw new Error(`missing ${missing.join(', ')}`);
/** The reason to skip a test that needs the services. CI sets `BW_REQUIRE_INTEGRATION`, so that nothing is skipped there. */
export const skip = missing.length > 0 && `needs ${missing.join(', ')}`;

export const env = (name: string) => process.env[name] as string;
export const unique = () => randomBytes(6).toString('hex');

export const code = (expected: ErrorCode) => (error: unknown) => {
  assert.equal((error as BucketWeaveError).code, expected, String((error as Error).stack));
  return true;
};

/** An empty Postgres database, dropped after the test. */
export async function newDatabase(t: TestContext): Promise<{ url: string; connections(): Promise<number> }> {
  const admin = new pg.Client({ connectionString: env('BW_PG_URL') });
  await admin.connect();
  const name = `bw_nest_${unique()}`;
  await admin.query(`CREATE DATABASE ${name}`);
  t.after(async () => {
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.end();
  });
  const url = new URL(env('BW_PG_URL'));
  url.pathname = `/${name}`;
  return {
    url: url.href,
    async connections() {
      const { rows } = await admin.query('SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1', [name]);
      return rows[0].n;
    },
  };
}

/** The real store, below a prefix of its own. */
export const store = (): ProviderConfig => ({
  id: 'main',
  preset: 'rustfs',
  endpoint: env('BW_S3_B_ENDPOINT'),
  region: env('BW_S3_B_REGION'),
  bucket: env('BW_S3_B_BUCKET'),
  credentials: { accessKeyId: env('BW_S3_B_ACCESS_KEY'), secretAccessKey: env('BW_S3_B_SECRET_KEY') },
  managedPrefix: `nest/${unique()}`,
  allowInsecure: true,
});

/** A client that needs no service: a catalog in memory, and a store that is never called. */
export const offline = (overrides: Partial<BucketWeaveConfig> = {}): BucketWeaveConfig => ({
  namespace: 'app',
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
  ...overrides,
});
