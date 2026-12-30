import 'reflect-metadata';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BucketWeave, BucketWeaveService, type UploadTicket } from 'bucketweave-nestjs';
import { chromium } from 'playwright-core';

import { sessionToken, startExample } from './example.mjs';
import { offline, skip, store, unique } from './support.mjs';

/** What a page gets for a request: the status, or the name of the error when the browser itself refuses. */
type Answer = { status: number; text: string } | { refused: string };

test('the example from a browser: a ticket is good for its own file, and for nothing else', { skip }, async (t) => {
  const browser = await chromium.launch().catch((error: Error) => {
    const reason = `no browser: ${error.message.split('\n')[0]}`;
    if (process.env.BW_REQUIRE_INTEGRATION === '1') throw new Error(reason);
    t.skip(reason);
    return undefined;
  });
  if (!browser) return;
  t.after(() => browser.close());

  // A bucket of its own, because the CORS rule belongs to the bucket.
  const bucket = `bw-nest-${unique()}`;
  const main = { ...store(), bucket, managedPrefix: 'bw1' };
  const admin = await BucketWeave.open(offline({ providers: [main] }));
  t.after(() => admin.close());
  await admin.admin.createBucket('main');

  const { app, url } = await startExample(t, bucket);
  const files = app.get(BucketWeaveService);
  const origin = await app.getUrl();
  const headers = ['content-type', 'x-amz-copy-source-if-match'];
  await admin.admin.setCors('main', [{ origins: [origin], methods: ['PUT'], headers, maxAgeSeconds: 60 }]);

  const page = await browser.newPage();
  await page.goto(`${origin}/documents/none`);
  const send = (url: string, method: string, sent: Record<string, string>, body?: string): Promise<Answer> =>
    page.evaluate(
      ([url, method, headers, body]) =>
        fetch(url, { method, headers, ...(body === undefined ? {} : { body }) }).then(
          async (answer) => ({ status: answer.status, text: await answer.text() }),
          (error) => ({ refused: error.name }),
        ),
      [url, method, sent, body] as const,
    );
  const statusOf = async (answer: Promise<Answer>) => {
    const got = await answer;
    return 'status' in got ? got.status : got.refused;
  };
  const authorization = `Bearer ${sessionToken('ann')}`;
  const api = (method: string, path = '', body?: object) =>
    send(
      `${origin}/documents${path}`,
      method,
      { authorization, 'content-type': 'application/json' },
      body && JSON.stringify(body),
    );
  const ask = async (): Promise<{ id: string; ticket: UploadTicket }> => {
    const made = await api('POST', '', { size: 4, contentType: 'application/pdf' });
    assert.ok('status' in made && made.status === 201, JSON.stringify(made));
    return JSON.parse(made.text);
  };
  const put = ({ url, method, headers }: UploadTicket, body = '%PDF', more = {}) =>
    statusOf(send(url, method, { ...headers, ...more }, body));
  const complete = ({ uploadId }: UploadTicket) => api('POST', `/uploads/${uploadId}/complete`);
  const keyOf = (id: string) => `users/ann/${id}`;
  const contentOf = async (id: string) => (await fetch((await files.presignGet(keyOf(id))).url)).text();

  const { id, ticket } = await ask();
  const preflights: string[] = [];
  const network = await page.context().newCDPSession(page);
  await network.send('Network.enable');
  network.on('Network.requestWillBeSent', ({ request }) => {
    if (request.method === 'OPTIONS') preflights.push(new URL(request.url).origin);
  });

  // The preflight refuses a header that the rule does not name; the store refuses what the signature does not cover.
  assert.equal(await put(ticket, '%PDF', { 'x-amz-meta-owner': 'bob' }), 'TypeError');
  assert.equal(await put(ticket, '%PDF', { 'content-type': 'text/html' }), 403);
  assert.equal(await put(ticket, '%PDF and more'), 403);
  const other = await ask();
  const swapped = new URL(ticket.url);
  swapped.pathname = new URL(other.ticket.url).pathname;
  assert.equal(await put({ ...ticket, url: swapped.href }), 403);

  // What is uploaded is not visible before it is completed.
  assert.equal(await put(ticket), 200);
  assert.ok(preflights.includes(new URL(ticket.url).origin));
  assert.equal(await statusOf(api('GET', `/${id}`)), 404);
  assert.deepEqual((await files.list()).objects, []);

  // Completing it twice gives the same answer and one document.
  const stored = await complete(ticket);
  assert.deepEqual(stored, { status: 200, text: '{"size":4,"contentType":"application/pdf"}' });
  assert.deepEqual(await complete(ticket), stored);
  assert.deepEqual(
    (await files.list()).objects.map(({ key }) => key),
    [keyOf(id)],
  );

  // The ticket still works at the store, and changes nothing that was published.
  assert.equal(await put(ticket, 'evil'), 200);
  assert.deepEqual(await complete(ticket), stored);
  assert.equal(await contentOf(id), '%PDF');

  // After an abort nothing can be published.
  assert.equal(await put(other.ticket), 200);
  assert.equal(await statusOf(api('DELETE', `/uploads/${other.ticket.uploadId}`)), 204);
  assert.notEqual(await statusOf(complete(other.ticket)), 200);
  assert.equal(await statusOf(api('GET', `/${other.id}`)), 404);

  // An expired ticket is refused.
  const short = await files.presignPut(keyOf('late'), { size: 4, contentType: 'application/pdf', expiresIn: 1 });
  await new Promise((resolve) => setTimeout(resolve, 2_100));
  assert.equal(await put(short), 403);

  await files.delete(keyOf(id));

  // Two days later, maintenance has deleted what the tickets have sent too late: the bucket is empty.
  const clock = () => Date.now() + 2 * 86_400_000;
  const later = await BucketWeave.open({ namespace: 'documents', providers: [main], database: { url }, clock });
  t.after(() => later.close());
  await later.runMaintenance();
  await admin.admin.deleteEmptyBucket('main');
});
