#!/usr/bin/env node
// Copy geo-kit's built library into a project (D-016): node scripts/vendor.mjs <target-dir>
// For projects that must not load code from a CDN (a Content Security Policy, offline use).
// The target gets the files of dist/ that a browser loads (*.js), a VERSION file and a short
// README. Never edit the copy inside a project: fix geo-kit first, release, then update.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = process.argv.slice(2).find(a => !a.startsWith('--'));
if (!target) {
  console.error('usage: node scripts/vendor.mjs <target-dir>');
  process.exit(1);
}
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const out = resolve(target);

// The target is replaced, so it must be new, empty or an earlier copy.
if (existsSync(out)) {
  const entries = readdirSync(out);
  if (entries.length > 0 && !(entries.includes('VERSION') && entries.includes('index.js'))) {
    console.error(`${out} is not empty and does not look like a geo-kit copy; not touching it.`);
    process.exit(1);
  }
}
const files = readdirSync(join(root, 'dist')).filter(name => name.endsWith('.js')).sort();
if (!files.includes('index.js')) {
  console.error('dist/index.js is missing: run npm run build first.');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const name of files) copyFileSync(join(root, 'dist', name), join(out, name));
writeFileSync(join(out, 'VERSION'), `${version}\n`);
writeFileSync(
  join(out, 'README.md'),
  `# geo-kit ${version}\n\nA copy of https://github.com/BadBagel47/geo-kit at v${version} (the files of dist/ a browser loads).\n` +
    'Do not edit these files: fix geo-kit first and update the copy (see its docs/INTEGRATION.md).\n\n' +
    `Files (list them all for a service worker that works offline):\n\n${files.map(f => `- ${f}`).join('\n')}\n`,
);
console.log(`geo-kit ${version} copied to ${out} (${files.length} files)`);
