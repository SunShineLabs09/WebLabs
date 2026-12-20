// Cross-platform helper: copies every .env.example to .env if the .env does not exist yet.
// Works the same on Windows, macOS and Linux. Never overwrites an existing .env.
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const targets = ['.', 'apps/api', 'apps/storefront', 'apps/admin'];

for (const dir of targets) {
  const example = join(root, dir, '.env.example');
  const target = join(root, dir, '.env');
  if (!existsSync(example)) continue;
  if (existsSync(target)) {
    console.log(`skip    ${join(dir, '.env')} (already exists)`);
    continue;
  }
  copyFileSync(example, target);
  console.log(`created ${join(dir, '.env')}`);
}
