// Starts Vitest from the folder's real path.
//
// On Windows a terminal can be opened in "d:\project" (lower-case drive letter), while Vite and
// Vitest call the same folder "D:\project". Vitest then loads two copies of itself and every test
// fails with "Cannot read properties of undefined (reading 'config')". The real path
// (realpathSync.native) always has the system's own spelling, so starting from it avoids the problem.
// On macOS and Linux this changes nothing.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
// The real path of the vitest package, so the files it loads have the same spelling too.
const vitestDir = path.dirname(realpathSync.native(require.resolve('vitest/package.json')));
const vitestBin = path.join(vitestDir, 'vitest.mjs');

const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: realpathSync.native(process.cwd()),
  stdio: 'inherit',
});
process.exit(result.status ?? 1);
