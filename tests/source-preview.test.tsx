import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { Window } from 'happy-dom';
import React, { act, useState } from 'react';
import { SourceModal } from '../src/components/SourceModal';
import { SampleCard } from '../src/components/SampleCard';

const win = new Window({ url: 'https://gallery.test/' });
Object.assign(globalThis, {
  document: win.document, window: win, HTMLElement: win.HTMLElement, Node: win.Node, MouseEvent: win.MouseEvent,
  IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
const { createRoot } = await import('react-dom/client');
const sample = {
  id: 'agent_browser', title: 'Agent browser', source_file: 'agent_browser.py',
  icon: 'monitor', category: 'browser', description: 'Example',
};
const file = readFileSync(new URL('../examples/agent_browser.py', import.meta.url), 'utf8');
const text = 'def demo():\r\n    # 中文\r\n    return "<img src=x onerror=alert(1)>"  \r\n';
const roots: ReturnType<typeof createRoot>[] = [];

function mount(getSource?: (id: string) => Promise<string>) {
  const calls: string[] = [];
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  roots.push(root);
  function Gallery() {
    const [open, setOpen] = useState(false);
    const run = (id: string) => { calls.push(id); };
    return <>
      <SampleCard sample={sample} onViewSource={() => setOpen(true)} onRun={run} />
      {open && <SourceModal sample={sample} getSource={getSource} onRun={run} onClose={() => setOpen(false)} />}
    </>;
  }
  act(() => root.render(<React.StrictMode><Gallery /></React.StrictMode>));
  const trigger = host.querySelector<HTMLButtonElement>('button[aria-description]')!;
  assert.ok(trigger.getAttribute('aria-label')?.includes(sample.title));
  assert.match(trigger.getAttribute('aria-description') || '', /dialog|对话框/);
  const open = () => act(async () => { trigger.focus(); trigger.click(); });
  return { host, open, calls, trigger };
}

function click(selector: string) {
  const button = document.querySelector<HTMLButtonElement>(selector);
  assert.ok(button, selector);
  return act(async () => { button.click(); });
}

function press(key: string, shiftKey = false) {
  act(() => { win.document.dispatchEvent(new win.KeyboardEvent('keydown', { key, shiftKey, bubbles: true })); });
}

afterEach(() => {
  act(() => roots.splice(0).forEach(root => root.unmount()));
  document.body.replaceChildren();
  document.documentElement.lang = 'en';
});

test('real Gallery sample uses a shared dialog, syntax highlighting, Tab containment and focus return', async () => {
  const { open, trigger, calls } = mount(async id => {
    assert.equal(id, sample.id);
    return file;
  });
  await open();
  const dialog = document.querySelector('[role=dialog]');
  assert.ok(dialog?.classList.contains('av-agent-dialog'));
  assert.equal(document.activeElement, dialog);
  assert.equal(dialog.querySelector('code')?.textContent?.replaceAll('\r\n', '\n'), file.replaceAll('\r\n', '\n'));
  assert.ok(dialog.querySelector('.hljs-keyword'));
  assert.equal(dialog.querySelector('pre[aria-hidden]')?.textContent?.split('\n').length, file.split('\n').length);
  press('Tab', true);
  assert.equal(document.activeElement?.getAttribute('title'), 'Run Demo');
  press('Tab');
  assert.equal(document.activeElement?.getAttribute('aria-label'), 'Close source preview');
  press('Escape');
  assert.equal(document.querySelector('[role=dialog]'), null);
  assert.equal(document.activeElement, trigger);
  assert.deepEqual(calls, []);
});

test('raw copy is exact and waits for the clipboard. Failure is recoverable and source stays inert', async () => {
  const pending = Promise.withResolvers<void>();
  const writes: string[] = [];
  const { open } = mount(async () => text);
  await open();
  assert.equal(document.querySelector('code img'), null);
  assert.match(document.querySelector('code')!.textContent!, /<img/);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: (source: string) => { writes.push(source); return writes.length === 1 ? pending.promise : Promise.resolve(); },
  } });
  await click('[aria-label="Copy source"]');
  const status = document.querySelector('.gallery-source-info')!;
  assert.equal(status.textContent, 'Copying…');
  await act(async () => { pending.reject(new Error('denied')); });
  assert.match(status.textContent!, /Copy failed/);
  await click('[aria-label="Copy source"]');
  assert.equal(status.textContent, 'Copied');
  assert.deepEqual(writes, [text, text]);
});

test('offline, missing, empty and rejected sources never become code or copyable errors', async () => {
  const offline = mount();
  await offline.open();
  assert.match(offline.host.textContent!, /Connect to the AuroraView host/);
  assert.equal(offline.host.querySelector('code'), null);
  await click('[aria-label="Close source preview"]');
  for (const result of ['# Sample not found: agent_browser', '# Source file not found: agent_browser.py', '', null]) {
    let reads = 0;
    const { open, host } = mount(async () => {
      if (reads++) return '# Sample not found: agent_browser\nprint(1)';
      if (result === null) throw new Error('transport');
      return result;
    });
    await open();
    assert.equal(host.querySelector('code, [aria-label="Copy source"]'), null);
    assert.ok(host.querySelector(result === '' ? '[role=status]' : '[role=alert]'));
    await click('[title="Retry"]');
    assert.match(host.querySelector('code')!.textContent!, /print\(1\)/);
    press('Escape');
  }
});

test('dismissing a pending read cannot reopen the dialog or overwrite the next source', async () => {
  const pending = Promise.withResolvers<string>();
  let first = true;
  const { open, host } = mount(async () => {
    if (first) { first = false; return pending.promise; }
    return 'print(2)';
  });
  await open();
  assert.match(host.textContent!, /Loading source/);
  await click('[data-overlay-backdrop]');
  assert.equal(host.querySelector('[role=dialog]'), null);
  await open();
  await act(async () => pending.resolve('print(1)'));
  assert.equal(host.querySelector('code')?.textContent, 'print(2)');
});

test('a drag that starts in the source and ends on the backdrop does not dismiss the dialog', async () => {
  const { open, host } = mount(async () => text);
  await open();
  const code = host.querySelector('code')!;
  act(() => { code.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
  await click('[data-overlay-backdrop]');
  assert.ok(host.querySelector('[role=dialog]'));
  press('Escape');
});

test('both run entry points dispatch exactly once and release modal focus for dependency checks', async () => {
  document.documentElement.lang = 'zh-CN';
  const { open, host, calls, trigger } = mount(async () => text);
  assert.equal(trigger.title, '查看源码');
  await click('.gallery-run-sample');
  assert.equal(host.querySelector('[role=dialog]'), null);
  await open();
  assert.ok(host.querySelector('[aria-label="复制源码"]'));
  await click('[role=dialog] [title="运行示例"]');
  assert.equal(host.querySelector('[role=dialog]'), null);
  assert.deepEqual(calls, [sample.id, sample.id]);
});

test('card content opens one preview and a click on the nested play icon only runs', async () => {
  const reads: string[] = [];
  const { host, calls, trigger } = mount(async id => {
    reads.push(id);
    return 'print(42)';
  });
  const card = host.querySelector<HTMLElement>('.gallery-sample')!;
  const title = Array.from(card.querySelectorAll('div')).find(el => el.textContent === sample.title)!;
  for (const target of [card, title, trigger]) {
    await act(async () => { target.click(); });
    assert.equal(host.querySelectorAll('[role=dialog]').length, 1);
    assert.equal(host.querySelector('code')?.textContent, 'print(42)');
    press('Escape');
    assert.equal(document.activeElement, trigger);
  }
  assert.deepEqual(calls, []);
  const play = card.querySelector('.gallery-run-sample svg')!;
  await act(async () => { play.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  assert.deepEqual(calls, [sample.id]);
  assert.equal(host.querySelector('[role=dialog]'), null);
  assert.deepEqual(reads, [sample.id, sample.id, sample.id]);
});

test('loading, invalid host results and a successful retry expose distinct actions', async () => {
  const pending = Promise.withResolvers<string>();
  let reads = 0;
  const { host, open, calls } = mount(async () => {
    if (++reads === 1) return pending.promise;
    if (reads === 2) return '  \r\n\t';
    return '# Sample not found: different-id\nprint("loaded")';
  });
  await open();
  assert.match(host.querySelector('[role=status]')!.textContent!, /Loading source/);
  assert.equal(host.querySelector('[role=alert], [title="Retry"], code, .av-agent-overlay-footer'), null);
  await act(async () => { pending.resolve(null as unknown as string); });
  assert.match(host.querySelector('[role=alert]')!.textContent!, /Could not read/);
  await click('[title="Retry"]');
  assert.match(host.querySelector('[role=status]')!.textContent!, /empty/);
  assert.equal(host.querySelector('code, .av-agent-overlay-footer'), null);
  await click('[title="Retry"]');
  assert.match(host.querySelector('code')!.textContent!, /print\("loaded"\)/);
  assert.deepEqual(calls, []);
});

test('Gallery consumes only released scoped styles and keeps motion preferences', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const css = read('../src/index.css');
  assert.doesNotMatch(css, /@auroraview\/agent-ui\/styles\.css/);
  for (const entry of ['collapsible.css', 'composer-overlays.css']) {
    const name = '@auroraview/agent-ui/' + entry;
    assert.ok(css.includes(name));
    assert.match(readFileSync(new URL(import.meta.resolve(name)), 'utf8'), /prefers-reduced-motion: reduce/);
  }
  const styles = read('../src/components/source-preview.css');
  assert.match(styles, /@container gallery-source/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  const lock = JSON.parse(read('../package-lock.json')).packages['node_modules/@auroraview/agent-ui'];
  assert.match(lock.resolved, /^https:\/\/github\.com\/try-auroraview\/auroraview-agent-ui\/releases\/download\//);
  assert.match(lock.integrity, /^sha512-/);
});
