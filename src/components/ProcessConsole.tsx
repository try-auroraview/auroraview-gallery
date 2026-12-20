import { useState, useCallback, useRef } from 'react';
import {
  AgentDrawer,
  AgentProcessConsole,
  useAgentToast,
  type AgentConsoleEntry,
  type AgentConsoleProcess,
} from '@auroraview/agent-ui';
import { useProcessEvents, type ProcessOutput, type ProcessExit } from '../hooks/useAuroraView';

interface ProcessConsoleProps {
  isOpen: boolean;
  onClose: () => void;
  onKillProcess?: (pid: number) => void;
}

const INITIAL_PREVIEW_LOGS: AgentConsoleEntry[] = [
  {
    id: 'boot-1',
    timestamp: Date.now() - 4500,
    stream: 'info',
    source: 'gallery',
    message: 'Process Console ready — standardized on @auroraview/agent-ui.',
  },
];

export function ProcessConsole({ isOpen, onClose, onKillProcess }: ProcessConsoleProps) {
  const { toast } = useAgentToast();
  const [logs, setLogs] = useState<AgentConsoleEntry[]>(INITIAL_PREVIEW_LOGS);
  const [processes, setProcesses] = useState<Map<number, AgentConsoleProcess>>(new Map());
  const idCounter = useRef(1);

  const addLog = useCallback(
    (pid: number, stream: AgentConsoleEntry['stream'], message: string) => {
      setLogs((prev) => {
        const entry: AgentConsoleEntry = {
          id: idCounter.current++,
          timestamp: Date.now(),
          stream,
          source: String(pid),
          message,
        };
        const updated = [...prev, entry];
        return updated.length > 1000 ? updated.slice(-1000) : updated;
      });
    },
    [],
  );

  useProcessEvents({
    onStdout: (data: ProcessOutput) => {
      addLog(data.pid, 'stdout', data.data);
      setProcesses((prev) => {
        if (prev.has(data.pid)) return prev;
        const next = new Map(prev);
        next.set(data.pid, { pid: data.pid, label: `PID ${data.pid}`, running: true });
        return next;
      });
    },
    onStderr: (data: ProcessOutput) => {
      addLog(data.pid, 'stderr', data.data);
      setProcesses((prev) => {
        if (prev.has(data.pid)) return prev;
        const next = new Map(prev);
        next.set(data.pid, { pid: data.pid, label: `PID ${data.pid}`, running: true });
        return next;
      });
    },
    onExit: (data: ProcessExit) => {
      const exitMsg = data.code !== null ? `exited with code ${data.code}` : 'terminated';
      addLog(data.pid, 'exit', exitMsg);
      setProcesses((prev) => {
        const proc = prev.get(data.pid);
        if (!proc) return prev;
        const next = new Map(prev);
        next.set(data.pid, { ...proc, running: false });
        return next;
      });
    },
  });

  const handleCopyLogs = async () => {
    const text = logs.map((l) => `[${l.source ?? 'sys'}] ${l.stream.toUpperCase()} ${l.message}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: 'Console logs copied', tone: 'success' });
    } catch {
      toast({ title: 'Clipboard copy failed', tone: 'danger' });
    }
  };

  return (
    <AgentDrawer
      open={isOpen}
      onClose={onClose}
      side="bottom"
      height="22rem"
      title="Process Output Console"
      description="Live stdout, stderr, and lifecycle events from launched AuroraView samples."
    >
      <AgentProcessConsole
        entries={logs}
        processes={Array.from(processes.values())}
        onClear={() => setLogs([])}
        onCopyLogs={handleCopyLogs}
        onKillProcess={onKillProcess}
        emptyMessage="No output yet. Run a demo sample to stream stdout and stderr here."
        maxHeight="14rem"
      />
    </AgentDrawer>
  );
}
