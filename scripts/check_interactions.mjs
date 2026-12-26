// A fresh JS process and storage profile for each scenario. Preserve only named
// steps, fixture IDs and outcome codes. A crash or missing result fails the job.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  seed: { type: 'string', default: '271828' },
  rounds: { type: 'string', default: '12' },
} });
function integer(text, max) {
  if (!/^[1-9][0-9]*$/.test(text) || Number(text) > max) throw new Error('Invalid scenario limit');
  return Number(text);
}

const seed = integer(values.seed, 0xffffffff);
const rounds = integer(values.rounds, 100);
const out = new URL('../test-results/interaction/', import.meta.url);
const scenario = fileURLToPath(new URL('../tests/interaction/scenario.mjs', import.meta.url));
mkdirSync(out, { recursive: true });
const replay = 'vx just test-interactions ' + seed + ' ' + rounds;
const results = [];
for (const fault of ['normal', 'reject', 'malformed']) {
  const target = fileURLToPath(new URL(fault + '.json', out));
  rmSync(target, { force: true });
  const child = spawnSync(process.execPath, [scenario, fault, String(seed), target, String(rounds)], {
    encoding: 'utf8', timeout: 90_000, windowsHide: true,
  });
  let result;
  try {
    result = JSON.parse(readFileSync(target, 'utf8'));
  } catch {
    result = { fault, seed, passed: false, reason: child.error?.code ?? 'missing-report' };
  }
  if (child.status !== 0 || result.fault !== fault || result.seed !== seed ||
      result.faults?.length !== 0 || !result.steps?.includes('source-recovered') ||
      (fault !== 'normal' && !result.steps?.includes('recovery-offered'))) result.passed = false;
  console.log(fault, result.passed ? 'passed' : 'failed', result.steps?.length ?? 0,
    result.reason ?? '', result.location ?? '', result.faults ?? []);
  results.push(result);
}
const passed = results.every(result => result.passed === true);
writeFileSync(new URL('report.json', out), JSON.stringify({ passed, seed, rounds, replay, results }, null, 2) + '\n');
if (!passed) {
  console.error('Replay with ' + replay);
  process.exitCode = 1;
}
