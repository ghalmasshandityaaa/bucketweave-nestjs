import 'reflect-metadata';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UploadTicket } from 'bucketweave-nestjs';
import { sessionToken, startExample } from './example.mjs';
import { env, skip } from './support.mjs';

test('the example: upload, download and delete, each only for its user', { skip }, async (t) => {
  const { app } = await startExample(t, env('BW_S3_B_BUCKET'));
  const base = `${await app.getUrl()}/documents`;
  const call = (user: string, method: string, path = '', body?: object) =>
    fetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${sessionToken(user)}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

  assert.equal((await fetch(base, { method: 'POST' })).status, 401);
  const forged = { authorization: `Bearer ann.${sessionToken('bob').slice(4)}` };
  assert.equal((await fetch(base, { method: 'POST', headers: forged })).status, 401);
  assert.equal((await call('ann', 'POST', '', { size: 4, contentType: 'text/html' })).status, 400);
  assert.equal((await call('ann', 'POST', '', { size: 2 ** 40, contentType: 'application/pdf' })).status, 400);
  assert.equal((await call('ann', 'POST')).status, 400);

  const created = await call('ann', 'POST', '', { size: 4, contentType: 'application/pdf' });
  assert.equal(created.status, 201);
  const { id, ticket } = (await created.json()) as { id: string; ticket: UploadTicket };
  const complete = `/uploads/${ticket.uploadId}/complete`;
  assert.equal((await call('ann', 'POST', complete)).status, 409);
  const sent = await fetch(ticket.url, { method: ticket.method, headers: ticket.headers, body: '%PDF' });
  assert.equal(sent.status, 200);
  const stolen = await call('bob', 'POST', complete);
  assert.ok([403, 404].includes(stolen.status), String(stolen.status));
  assert.equal((await call('ann', 'GET', `/${id}`)).status, 404);
  const done = await call('ann', 'POST', complete);
  assert.deepEqual([done.status, await done.json()], [200, { size: 4, contentType: 'application/pdf' }]);

  assert.equal((await call('bob', 'GET', `/${id}`)).status, 404);
  const found = await call('ann', 'GET', `/${id}`);
  assert.deepEqual([found.status, found.headers.get('cache-control')], [302, 'no-store']);
  const file = await fetch(found.headers.get('location') as string);
  assert.deepEqual([await file.text(), file.headers.get('content-disposition')], ['%PDF', 'attachment']);

  // Deletes a key of his own that does not exist, which is no error.
  assert.equal((await call('bob', 'DELETE', `/${id}`)).status, 204);
  assert.equal((await call('ann', 'GET', `/${id}`)).status, 302);
  assert.equal((await call('ann', 'DELETE', `/${id}`)).status, 204);
  assert.equal((await call('ann', 'GET', `/${id}`)).status, 404);
});
