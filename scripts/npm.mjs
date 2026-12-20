import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';

// Use the npm bundled with the selected Node runtime.
const nodeDir = dirname(process.execPath);
const npm = resolve(
  nodeDir,
  process.platform === 'win32' ? 'node_modules/npm/bin/npm-cli.js' : '../lib/node_modules/npm/bin/npm-cli.js',
);
const result = spawnSync(process.execPath, [npm, ...process.argv.slice(2)], {
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
