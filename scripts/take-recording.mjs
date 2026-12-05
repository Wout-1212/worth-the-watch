// Move page recordings from the browser's download folder into the fixture
// folders and clean them:
//
//   pnpm fixture:take                 (downloads folder: ~/Downloads)
//   pnpm fixture:take "D:/some/folder"
//
// Recordings are made in a dev build with Alt+Shift+S (src/content/dev-record.ts)
// and named wtw-<service>-<page>.html. Each is moved to
// tests/fixtures/<service>/raw/<page>.html (git-ignored: it holds your profile
// name and viewing data), then scripts/clean-fixture.mjs writes the cleaned
// copy next to it. If the cleaner refuses (personal data left), the raw file
// stays in raw/ and the command says so.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, renameSync, copyFileSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const dir = process.argv[2] ?? join(homedir(), 'Downloads');
if (!existsSync(dir)) {
  console.error(`Folder not found: ${dir}`);
  process.exit(1);
}

const files = readdirSync(dir).filter((f) => /^wtw-(netflix|prime|disney)-.+\.html$/.test(f));
if (!files.length) {
  console.log(
    `No wtw-<service>-<page>.html recordings in ${dir}. Press Alt+Shift+S on a site first.`,
  );
  process.exit(0);
}

let failed = 0;
for (const file of files) {
  // A browser names repeats "name (1).html": the page name is what matters.
  const [, service, page] = /^wtw-(netflix|prime|disney)-(.+?)(?: \(\d+\))?\.html$/.exec(file);
  const rawDir = join('tests', 'fixtures', service, 'raw');
  mkdirSync(rawDir, { recursive: true });
  // Two recordings of the same kind of page (two genres) must not overwrite each other.
  let raw = join(rawDir, `${page}.html`);
  for (let n = 2; existsSync(raw); n++) raw = join(rawDir, `${page}-${n}.html`);
  try {
    renameSync(join(dir, file), raw);
  } catch {
    copyFileSync(join(dir, file), raw); // another drive: copy, then remove
    unlinkSync(join(dir, file));
  }
  const result = spawnSync(process.execPath, ['scripts/clean-fixture.mjs', raw], {
    stdio: 'inherit',
  });
  if (result.status !== 0) {
    failed++;
    console.error(`  ${raw} was kept; fix the cleaner or run it with --explain.`);
  }
}
if (failed) process.exit(2);
