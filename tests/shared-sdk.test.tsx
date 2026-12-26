import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';

test('Gallery and AI use the installed client and clean up their own subscriptions', async () => {
  const win = new Window({ url: 'https://gallery.test/' });
  const calls: string[] = [];
  const responses = new Map<string, unknown>([
    ['api.get_samples', [{ id: 'hello' }]],
    ['ai.get_models', []],
    ['ai.get_api_keys', {}],
    ['ai.get_tools', []],
    ['ai.get_config', { model: 'test-model' }],
  ]);
  Object.assign(win, {
    auroraview: {
      _ready: true,
      trigger() {},
      setConfig() {},
      async call(method: string) {
        calls.push(method);
        assert.ok(responses.has(method), method);
        return responses.get(method);
      },
    },
  });
  Object.assign(globalThis, {
    document: win.document, window: win, HTMLElement: win.HTMLElement, Node: win.Node,
    MutationObserver: win.MutationObserver, ResizeObserver: win.ResizeObserver,
    Element: win.Element, getComputedStyle: win.getComputedStyle.bind(win),
    requestAnimationFrame: win.requestAnimationFrame.bind(win),
    cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import('react-dom/client');
  const { createAuroraView, getGlobalEmitter } = await import('@auroraview/sdk');
  const { useAuroraView } = await import('../src/hooks/useAuroraView');
  const { useAIAgent } = await import('../src/hooks/useAIAgent');
  const host = createAuroraView();
  const emitter = getGlobalEmitter();
  const state = React.createRef<{
    gallery: ReturnType<typeof useAuroraView>;
    assistant: ReturnType<typeof useAIAgent>;
  }>();
  function Consumer() {
    const gallery = useAuroraView();
    const assistant = useAIAgent();
    React.useImperativeHandle(state, () => ({ gallery, assistant }), [gallery, assistant]);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  const event = 'agui:text_message_content';
  const received: unknown[] = [];
  const unsubscribe = host.on(event, data => received.push(data));
  try {
    await act(async () => { root.render(<React.StrictMode><Consumer /></React.StrictMode>); });
    const { gallery, assistant } = state.current!;
    assert.ok(gallery.isReady && assistant.isReady);
    assert.deepEqual(await gallery.getSamples(), [{ id: 'hello' }]);
    assert.deepEqual(calls, ['api.get_samples']);
    await act(async () => { assistant.setIsOpen(true); });
    assert.equal(state.current?.assistant.currentModel, 'test-model');
    assert.deepEqual(calls, ['api.get_samples', 'ai.get_models', 'ai.get_api_keys', 'ai.get_tools', 'ai.get_config']);
    assert.equal(emitter.handlerCount(event), 2);
    await act(async () => {
      window.auroraview!.trigger('agui:text_message_start', { message_id: 'one' });
      window.auroraview!.trigger(event, { delta: 'Hello' });
    });
    assert.equal(state.current?.assistant.messages.at(-1)?.content, 'Hello');
    assert.deepEqual(received, [{ delta: 'Hello' }]);
  } finally {
    act(() => root.unmount());
    assert.equal(emitter.handlerCount('backend_error'), 0);
    assert.equal(emitter.handlerCount(event), 1);
    unsubscribe();
    assert.equal(emitter.handlerCount(event), 0);
    await win.happyDOM.close();
  }
});
