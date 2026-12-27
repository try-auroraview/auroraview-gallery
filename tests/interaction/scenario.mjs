/** Exercise one production build in a fresh process. No renderer, DCC or provider is required. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { boot, samples } from './host.mjs';

const [fault, rawSeed, reportFile, rounds] = process.argv.slice(2);
const seed = Number(rawSeed);
const steps = [];
const faults = [];
const record = name => steps.push(name);
const fail = kind => faults.push(kind);
const outcome = { fault, seed, steps, faults, passed: false };
const output = console.log;
console.log = () => {};
console.error = () => fail('console-error');
process.on('unhandledRejection', () => fail('unhandled-rejection'));
process.on('uncaughtException', () => fail('uncaught-exception'));

function choices(value) {
  let state = value >>> 0;
  return limit => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * limit);
  };
}

async function until(name, check) {
  const limit = Date.now() + 6000;
  do {
    const result = check();
    if (result) {
      record(name);
      return result;
    }
    await delay(15);
  } while (Date.now() < limit);
  throw new Error('timeout-' + name);
}

const dialog = () => document.querySelector('[role="dialog"]');
const control = label => Array.from(document.querySelectorAll('button')).find(
  button => !button.disabled && (button.getAttribute('aria-label') || button.textContent.trim()) === label,
);
const source = sample => control('View Source · ' + sample.title);
const close = () => control('Close source preview');

function search(win, query) {
  const input = document.querySelector('input[placeholder="Search samples..."]');
  assert.ok(input);
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'value').set.call(input, query);
  input.dispatchEvent(new win.Event('input', { bubbles: true }));
}

async function inspect(sample, pending) {
  const opener = source(sample);
  assert.ok(opener);
  opener.focus();
  opener.click();
  await until('open-' + sample.id, () => dialog() && close() && pending.length);
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
  assert.equal(pending.length, 1);
  const request = pending.shift();
  assert.equal(request.id, sample.id);
  return request;
}

async function dismiss(win, sample) {
  win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await until('dismiss-' + sample.id, () => !dialog() && source(sample) === document.activeElement);
}

async function verifyOpen(sample) {
  await until('visible-' + sample.id, () =>
    dialog()?.querySelector('code')?.textContent === 'print("' + sample.id + '")');
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
}

async function explore(win, pending) {
  const choose = choices(seed);
  for (let index = 0; index < Number(rounds); index++) {
    const sample = samples[choose(samples.length)];
    const request = await inspect(sample, pending);
    const behavior = choose(3);
    if (behavior === 0) {
      request.resolve();
      await verifyOpen(sample);
    } else if (behavior === 1) {
      request.reject();
      await until('error-visible', () => dialog()?.querySelector('[role="alert"]'));
      assert.equal(dialog().querySelector('code'), null);
    } else {
      await dismiss(win, sample);
      request.resolve();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(dialog(), null);
      record('ignored-stale-' + sample.id);
      continue;
    }
    await dismiss(win, sample);
  }
}

async function run() {
  const { win, calls, pending } = await boot({ fault, record, fail });
  if (fault !== 'normal') {
    const retry = await until('recovery-offered', () => document.querySelector('[role="alert"]') && control('Retry'));
    assert.equal(calls.filter(name => name === 'api.get_samples').length, 1);
    retry.click();
  }
  await until('catalog-visible', () => samples.every(source));
  assert.equal(calls.filter(name => name === 'api.get_samples').length, fault === 'normal' ? 1 : 2);
  assert.equal(calls.filter(name => name === 'api.get_categories').length, fault === 'normal' ? 1 : 2);
  assert.equal(document.querySelector('[role="alert"]'), null);

  const [first, second] = samples;
  search(win, 'DOCK');
  await until('filter', () => source(first) && !source(second));
  search(win, 'never-matches');
  await until('empty-result', () => !samples.some(source) && document.body.textContent.includes('No samples'));
  search(win, '');
  await until('filter-cleared', () => samples.every(source));

  const earlier = await inspect(first, pending);
  await dismiss(win, first);
  const later = await inspect(second, pending);
  later.resolve();
  await verifyOpen(second);
  earlier.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(dialog().querySelector('code').textContent, 'print("beta")');
  await dismiss(win, second);
  const failed = await inspect(first, pending);
  failed.reject();
  const retry = await until('source-retry', () => dialog()?.querySelector('[role="alert"]') && control('Retry'));
  retry.click();
  await until('retry-dispatched', () => pending.length);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, first.id);
  pending.shift().resolve();
  await until('source-recovered', () => dialog()?.querySelector('code')?.textContent === 'print("alpha")');
  close().click();
  await until('closed', () => !dialog() && source(first) === document.activeElement);
  await explore(win, pending);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, 0);
  assert.equal(calls.filter(name => name === 'api.get_source').length, 4 + Number(rounds));
  assert.deepEqual(faults, []);
  assert.ok(!calls.some(name => name === 'api.run_sample' || name.startsWith('ai.')));
  outcome.passed = true;
}

try {
  await run();
} catch (error) {
  outcome.reason = error.message?.startsWith('timeout-') ? error.message : error.name;
  outcome.location = error.stack?.match(/scenario\.mjs:\d+:\d+/)?.[0];
  output('Failed at', steps.at(-1), outcome.reason, faults);
} finally {
  writeFileSync(reportFile, JSON.stringify(outcome, null, 2) + '\n');
  output(fault, seed, steps.length, outcome.passed ? 'passed' : 'failed');
  process.exit(outcome.passed ? 0 : 1);
}
