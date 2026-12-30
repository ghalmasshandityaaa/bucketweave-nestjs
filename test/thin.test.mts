import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const text = (path: string) => readFileSync(new URL(path, root), 'utf8');

test('this package holds no storage, SQL or migration code', () => {
  const files = readdirSync(new URL('src/', root));
  assert.ok(files.length > 0);
  for (const file of files) {
    const source = text(`src/${file}`);
    const imports = [...source.matchAll(/(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g)].map(([, name]) => name);
    assert.ok(imports.length > 0, file);
    for (const name of imports)
      assert.match(
        String(name),
        /^(\.\/(?:index|bucketweave[\w.-]*)\.js|bucketweave|rxjs|@nestjs\/(common|core))$/,
        `${file}: ${name}`,
      );
    assert.doesNotMatch(source, /\b(SELECT|INSERT INTO|UPDATE \w+ SET|DELETE FROM|CREATE TABLE|ALTER TABLE)\b/, file);
  }
});

test('package.json asks for nothing else, and for nothing on this machine', () => {
  const manifest = JSON.parse(text('package.json'));
  assert.equal(manifest.dependencies, undefined);
  assert.equal(manifest.optionalDependencies, undefined);
  const peers = ['@nestjs/common', '@nestjs/core', 'bucketweave', 'reflect-metadata', 'rxjs'];
  assert.deepEqual(Object.keys(manifest.peerDependencies), peers);
  for (const file of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
    assert.doesNotMatch(text(file), /\b(file|link|workspace|portal):[./~*^]/, file);
});
