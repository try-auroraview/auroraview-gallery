// Drive the built client through the published event bridge. Only the native peer is simulated.
import { readFileSync } from 'node:fs';
import { Window } from 'happy-dom';

export const samples = [
  { id: 'alpha', title: 'Glass Studio', source_file: 'glass.py', description: 'Dock a panel', icon: 'monitor', category: 'getting_started' },
  { id: 'beta', title: 'Scene Reader', source_file: 'scene.py', description: 'Read a scene', icon: 'box', category: 'getting_started' },
];

const catalog = { getting_started: { title: 'Getting Started', description: 'Sample tools', icon: 'monitor' } };

export async function boot({ fault, record, fail }) {
  const win = new Window({
    url: 'https://gallery.test/',
    settings: { disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true },
  });
  for (const key of ['document', 'location', 'navigator', 'localStorage', 'sessionStorage', 'history',
    'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'MutationObserver', 'ResizeObserver',
    'IntersectionObserver', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'Event', 'DOMException',
    'SVGElement', 'DocumentFragment', 'Document', 'CSS', 'getComputedStyle', 'requestAnimationFrame',
    'cancelAnimationFrame', 'window', 'self']) {
    const value = win[key];
    const bind = ['requestAnimationFrame', 'cancelAnimationFrame', 'getComputedStyle'].includes(key);
    Object.defineProperty(globalThis, key, { configurable: true, value: bind ? value.bind(win) : value });
  }
  globalThis.fetch = win.fetch = () => {
    fail('unexpected-network');
    return Promise.reject(new Error('No network in a Gallery scenario'));
  };
  const calls = [];
  const pending = [];
  const result = (request, value, error) => {
    const event = request.type === 'invoke' ? '__invoke_result__' : '__auroraview_call_result';
    win.auroraview.trigger(event, { id: request.id, ok: !error, result: value, error });
  };
  const answers = {
    'api.get_categories': catalog,
    'api.list_webview_extensions': { ok: true, extensions: [] },
    'api.get_extension_status': { enabled: false, connectedClients: 0, isRunning: false },
    'plugin:extensions|list_extensions': [],
    'features.get_bookmarks': { ok: true, bookmarks: [] },
    'features.get_history': { ok: true, entries: [] },
    'features.get_downloads': { ok: true, downloads: [] },
    'features.get_settings': { ok: true, settings: {} },
    'features.get_notifications': { ok: true, notifications: [] },
  };
  win.ipc = {
    postMessage(raw) {
      const request = JSON.parse(raw);
      if (request.type === 'event') return;
      const name = request.method || request.cmd;
      calls.push(name);
      if (name === 'api.get_source') {
        const id = request.params.sample_id;
        if (!samples.some(item => item.id === id)) fail('unknown-sample');
        pending.push({
          id, resolve: () => result(request, 'print("' + id + '")'),
          reject: () => result(request, null, { name: 'SourceError', message: 'source unavailable' }),
        });
        return;
      }
      if (name === 'api.get_samples') {
        const initial = calls.filter(item => item === name).length === 1;
        return queueMicrotask(() => {
          if (initial && fault === 'reject') {
            record('sample-load-rejected');
            result(request, null, { name: 'Unavailable', code: 'UNAVAILABLE', message: 'sample catalog unavailable' });
          } else if (initial && fault === 'malformed') {
            record('sample-load-malformed');
            result(request, { samples });
          } else result(request, samples);
        });
      }
      if (!Object.hasOwn(answers, name)) {
        fail(name === 'api.run_sample' ? 'preview-launched-sample' : 'unexpected-command');
        return queueMicrotask(() => result(request, null, { name: 'Unexpected', message: 'Unexpected call' }));
      }
      queueMicrotask(() => result(request, answers[name]));
    },
  };
  const index = new URL('../../dist/index.html', import.meta.url);
  const html = readFileSync(index, 'utf8');
  const entry = html.match(/<script[^>]+src="(\.\/assets\/[^"/]+\.js)"/)?.[1];
  if (!entry) throw new Error('Missing packaged entry. Run vx just build.');
  win.document.documentElement.lang = 'en';
  win.document.body.innerHTML = '<div id="root"></div>';
  win.addEventListener('error', () => fail('window-error'));
  win.addEventListener('unhandledrejection', () => fail('unhandled-rejection'));
  await import('@auroraview/sdk/inject/event-bridge');
  await import(new URL(entry, index));
  return { win, calls, pending };
}
