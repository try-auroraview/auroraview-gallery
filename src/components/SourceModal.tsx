import { useEffect, useRef, useState } from 'react';
import { AgentDialog } from '@auroraview/agent-ui/overlays';
import { AgentIconButton, AgentStatusDot } from '@auroraview/agent-ui/collapsible';
import { Check, Copy, Play, RotateCw } from 'lucide-react';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import type { Sample } from '../hooks/useAuroraView';
import { sourceLabels } from '../lib/sourceLabels';

hljs.registerLanguage('python', python);

interface SourceModalProps {
  sample: Pick<Sample, 'id' | 'title' | 'source_file'>;
  getSource?: (sampleId: string) => Promise<string>;
  onClose: () => void;
  onRun: (sampleId: string) => void;
}

type SourceState =
  | { kind: 'loading' | 'failed' | 'empty' }
  | { kind: 'ready'; source: string; lines: number };

function PythonSource({ source, lines }: { source: string; lines: number }) {
  const code = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = code.current;
    if (!element) return;
    // Highlight a disposable text node. Clipboard data always comes from the original string.
    element.textContent = source;
    element.removeAttribute('data-highlighted');
    try {
      hljs.highlightElement(element);
    } catch {
      element.textContent = source;
    }
  }, [source]);

  return (
    <div className="gallery-source-code" tabIndex={0} role="region" aria-label="Python">
      <pre aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
      <pre><code ref={code} className="language-python" /></pre>
    </div>
  );
}

function SourceActions({ source, lines, onRun }: { source: string; lines: number; onRun: () => void }) {
  const labels = sourceLabels();
  const [copy, setCopy] = useState<'copy' | 'copying' | 'copied' | 'copyError'>('copy');
  useEffect(() => {
    if (copy !== 'copied') return;
    const timer = window.setTimeout(() => setCopy('copy'), 2000);
    return () => window.clearTimeout(timer);
  }, [copy]);

  async function copySource() {
    if (copy === 'copying') return;
    setCopy('copying');
    try {
      await navigator.clipboard.writeText(source);
      setCopy('copied');
    } catch {
      setCopy('copyError');
    }
  }

  return (
    <>
      <span className="gallery-source-info" role="status">
        <AgentStatusDot tone={copy === 'copyError' ? 'danger' : copy === 'copied' ? 'success' : 'info'} />
        {copy === 'copy' ? `Python · ${labels.lines(lines)}` : labels[copy]}
      </span>
      <AgentIconButton
        label={labels.copy}
        title={copy === 'copied' ? labels.copied : labels.copy}
        icon={copy === 'copied' ? <Check size={16} /> : <Copy size={16} />}
        aria-disabled={copy === 'copying'}
        onClick={copySource}
        size="md"
        variant="subtle"
      />
      <AgentIconButton label={labels.run} icon={<Play size={15} />} onClick={onRun}
        showLabel size="md" variant="solid" />
    </>
  );
}

export function SourceModal({ sample, getSource, onClose, onRun }: SourceModalProps) {
  const labels = sourceLabels();
  const [state, setState] = useState<SourceState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const { id, title, source_file: file } = sample;

  useEffect(() => {
    if (!getSource) return;
    let current = true;
    const load = async () => {
      // Strict Mode may dispose this effect before the host request starts.
      await Promise.resolve();
      if (!current) return;
      try {
        const source = await getSource(id);
        if (!current) return;
        // api.get_source also reports missing samples/files as exact single-line comments.
        if (typeof source !== 'string' || source === `# Sample not found: ${id}`
          || source === `# Source file not found: ${file}`) {
          setState({ kind: 'failed' });
        } else if (!source.trim()) {
          setState({ kind: 'empty' });
        } else {
          setState({ kind: 'ready', source, lines: source.split(/\r\n?|\n/).length });
        }
      } catch {
        if (current) setState({ kind: 'failed' });
      }
    };
    void load();
    return () => { current = false; };
  }, [id, file, getSource, attempt]);

  const preview = getSource ? state : { kind: 'unavailable' as const };
  function retry() {
    setState({ kind: 'loading' });
    setAttempt(value => value + 1);
  }

  return (
    <AgentDialog open size="lg" title={title} description={file}
      closeLabel={labels.close} onClose={onClose} className="gallery-source"
      footer={preview.kind === 'ready' && (
        <SourceActions source={preview.source} lines={preview.lines} onRun={() => {
          // Release the focus trap before Gallery opens its dependency dialog or console.
          onClose();
          onRun(id);
        }} />
      )}>
      {preview.kind === 'ready' ? (
        <PythonSource source={preview.source} lines={preview.lines} />
      ) : (
        <div className="gallery-source-state">
          <p role={preview.kind === 'failed' ? 'alert' : 'status'}>
            <AgentStatusDot tone={preview.kind === 'failed' ? 'danger' : 'info'} />
            {labels[preview.kind]}
          </p>
          {(preview.kind === 'failed' || preview.kind === 'empty') && (
            <AgentIconButton icon={<RotateCw size={15} />} label={labels.retry} showLabel
              onClick={retry} variant="subtle" size="md" />
          )}
        </div>
      )}
    </AgentDialog>
  );
}
