// Stages the downloadable Android build inside `dist/` so `firebase deploy
// --only hosting` publishes the web app and the APK side by side on the same
// free Firebase Hosting URL (no extra service needed).
//
//   node scripts/stage-apk.mjs   → dist/awaaz-khaata-apk.zip
//
// Firebase Hosting's free (Spark) plan refuses to serve executable files, and
// it classifies a raw `.apk` as executable. A zip archive is allowed, so the
// APK is shipped zipped: download → unzip → tap the .apk to install.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'apk', 'awaaz-khaata-debug.apk');
const distDir = join(root, 'dist');
const target = join(distDir, 'awaaz-khaata-apk.zip');

if (!existsSync(source)) {
  console.error('✗ apk/awaaz-khaata-debug.apk missing — run `npm run apk` first.');
  process.exit(1);
}
if (!existsSync(distDir)) {
  console.error('✗ dist/ missing — run `npm run build` first.');
  process.exit(1);
}

// A raw .apk in dist/ makes the whole hosting deploy fail on the free plan.
for (const file of readdirSync(distDir)) {
  if (file.endsWith('.apk')) rmSync(join(distDir, file));
}

const staged = join(distDir, 'awaaz-khaata.apk');
copyFileSync(source, staged);

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Compress-Archive -Path '${staged}' -DestinationPath '${target}' -Force`,
    ],
    { stdio: 'inherit' },
  );
  rmSync(staged);
} else {
  execFileSync('zip', ['-j', '-q', target, staged], { stdio: 'inherit' });
  rmSync(staged);
}

const mb = (statSync(target).size / (1024 * 1024)).toFixed(2);
console.log(`✓ dist/awaaz-khaata-apk.zip (${mb} MB)`);
