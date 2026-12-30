// Everything against one build of `bucketweave`, in a fresh copy of this repository, with Nest 12 and 11:
//   node scripts/verify.mjs [../bucketweave-node | file.tgz]
// Needs the BW_* variables of .github/workflows/ci.yml. Nothing is skipped.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = resolve(process.argv[2] ?? join(root, '../bucketweave-node'));
const folder = mkdtempSync(join(tmpdir(), 'bucketweave-nestjs-verify-'));
const env = { ...process.env, BW_REQUIRE_INTEGRATION: '1' };
const run = (command, ...args) => {
  console.log(`\n> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd: folder, env, stdio: 'inherit' });
};
const locked = () => ['package.json', 'pnpm-lock.yaml'].map((name) => readFileSync(join(folder, name), 'utf8')).join();

try {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root }).toString();
  for (const file of files.split('\0'))
    if (file && existsSync(join(root, file))) cpSync(join(root, file), join(folder, file));
  for (const nest of ['12', '11']) {
    if (nest === '12') run('pnpm', 'install', '--frozen-lockfile');
    else
      run(
        'pnpm',
        'add',
        '-D',
        ...['common', 'core', 'microservices', 'platform-express', 'testing'].map((n) => `@nestjs/${n}@^11`),
      );
    const before = locked();
    run('node', 'scripts/link-node.mjs', source);
    run('pnpm', 'check');
    run('pnpm', 'test');
    run('node', 'scripts/consumer.mjs', nest);
    if (locked() !== before) throw new Error('package.json or the lockfile was changed');
  }
  console.log('\nok: Nest 12 and 11');
} finally {
  rmSync(folder, { recursive: true, force: true });
}
