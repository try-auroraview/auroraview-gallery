import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import {
  AgentBadge,
  AgentButton,
  AgentChartCard,
  AgentDrawer,
  AgentKeyValueList,
  AgentMetricGrid,
  AgentProcessConsole,
  AgentTabs,
  type AgentConsoleEntry,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

interface TelemetryCounters {
  emit_count: number;
  eval_js_count: number;
  navigation_count: number;
  ipc_call_count: number;
  error_count: number;
}

interface TelemetryHistograms {
  load_time_avg_ms: number | null;
  load_time_p95_ms: number | null;
  eval_js_avg_ms: number | null;
  eval_js_p95_ms: number | null;
  ipc_latency_avg_ms: number | null;
  ipc_latency_p95_ms: number | null;
}

interface LogEntry {
  seq: number;
  ts: number;
  level: string;
  logger: string;
  msg: string;
}

interface TelemetrySnapshot {
  webview_id: string;
  uptime_s: number;
  counters: TelemetryCounters;
  histograms: TelemetryHistograms;
  last_url: string | null;
  last_error: string | null;
  otel_available: boolean;
  log_seq: number;
  logs?: LogEntry[];
}

interface TelemetryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  pollIntervalMs?: number;
  getTelemetry: (opts?: { include_logs?: boolean; log_since?: number }) => Promise<{
    ok: boolean;
    instances?: TelemetrySnapshot[];
    count?: number;
  }>;
}

const FALLBACK_SNAPSHOT: TelemetrySnapshot = {
  webview_id: 'gallery-preview-01',
  uptime_s: 142,
  counters: {
    emit_count: 28,
    eval_js_count: 19,
    navigation_count: 4,
    ipc_call_count: 47,
    error_count: 0,
  },
  histograms: {
    load_time_avg_ms: 14.2,
    load_time_p95_ms: 24.8,
    eval_js_avg_ms: 1.8,
    eval_js_p95_ms: 4.1,
    ipc_latency_avg_ms: 0.9,
    ipc_latency_p95_ms: 2.3,
  },
  last_url: 'https://auroraview.local/gallery',
  last_error: null,
  otel_available: false,
  log_seq: 2,
};

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function TelemetryPanel({
  isOpen,
  onClose,
  pollIntervalMs = 2000,
  getTelemetry,
}: TelemetryPanelProps) {
  const [snapshots, setSnapshots] = useState<TelemetrySnapshot[]>([]);
  const [polling, setPolling] = useState(true);
  const [activeTab, setActiveTab] = useState('metrics');
  const [logs, setLogs] = useState<LogEntry[]>(() => [
    {
      seq: 1,
      ts: Date.now() / 1000 - 5,
      level: 'INFO',
      logger: 'auroraview.telemetry',
      msg: 'Telemetry inspector connected.',
    },
  ]);
  const [logCursor, setLogCursor] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const includeLogs = activeTab === 'logs';
      const result = await getTelemetry({
        include_logs: includeLogs,
        log_since: includeLogs ? logCursor : 0,
      });
      if (result.ok && result.instances && result.instances.length > 0) {
        setSnapshots(result.instances);
        const inst = result.instances[0];
        if (includeLogs && inst.logs && inst.logs.length > 0) {
          setLogs((prev) => [...prev, ...inst.logs!].slice(-1000));
          setLogCursor(inst.logs[inst.logs.length - 1].seq);
        }
      }
    } catch {
      // Fallback snapshot remains visible when outside native host
    }
  }, [getTelemetry, activeTab, logCursor]);

  useEffect(() => {
    if (!isOpen || !polling) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }
    const immediateId = setTimeout(() => {
      void fetchData();
    }, 0);
    intervalRef.current = setInterval(() => {
      void fetchData();
    }, pollIntervalMs);
    return () => {
      clearTimeout(immediateId);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isOpen, polling, pollIntervalMs, fetchData]);

  const instance = snapshots[0] ?? FALLBACK_SNAPSHOT;
  const isLive = snapshots.length > 0;

  const consoleEntries = useMemo<AgentConsoleEntry[]>(
    () =>
      logs.map((entry) => ({
        id: entry.seq,
        timestamp: entry.ts,
        source: entry.logger,
        stream:
          entry.level === 'ERROR' || entry.level === 'CRITICAL'
            ? 'error'
            : entry.level === 'WARNING'
              ? 'warn'
              : 'info',
        message: entry.msg,
      })),
    [logs],
  );

  return (
    <AgentDrawer
      open={isOpen}
      onClose={onClose}
      side="bottom"
      height="25rem"
      title="AuroraView Telemetry & Diagnostics"
      description={
        isLive
          ? `Live WebView instance ${instance.webview_id} · Uptime ${formatUptime(instance.uptime_s)}`
          : 'Preview telemetry snapshot (connect to Python host for live IPC counters)'
      }
      footer={
        <>
          <AgentBadge tone={isLive ? 'success' : 'info'} dot>
            {isLive ? 'Live Host' : 'Preview Mode'}
          </AgentBadge>
          <AgentButton
            variant="secondary"
            size="sm"
            leftIcon={polling ? <Icons.Pause size={14} /> : <Icons.Play size={14} />}
            onClick={() => setPolling((v) => !v)}
          >
            {polling ? 'Pause Polling' : 'Resume Polling'}
          </AgentButton>
          <AgentButton
            variant="outline"
            size="sm"
            leftIcon={<Icons.RefreshCw size={14} />}
            onClick={fetchData}
          >
            Refresh
          </AgentButton>
        </>
      }
    >
      <AgentTabs
        value={activeTab}
        onChange={setActiveTab}
        variant="segmented"
        ariaLabel="Telemetry tabs"
        items={[
          {
            id: 'metrics',
            label: 'Metrics',
            icon: <Icons.Activity size={14} />,
            content: (
              <div className="av-gallery-form-stack" style={{ paddingTop: '0.5rem' }}>
                <AgentMetricGrid
                  items={[
                    { id: 'ipc', label: 'IPC Calls', value: instance.counters.ipc_call_count, delta: 'RPC', deltaTone: 'neutral' },
                    { id: 'emit', label: 'Events Emitted', value: instance.counters.emit_count, delta: 'pub/sub', deltaTone: 'positive' },
                    { id: 'eval', label: 'JS Evals', value: instance.counters.eval_js_count, delta: 'bridge', deltaTone: 'neutral' },
                    {
                      id: 'err',
                      label: 'Errors',
                      value: instance.counters.error_count,
                      delta: instance.counters.error_count === 0 ? 'clean' : 'check logs',
                      deltaTone: instance.counters.error_count === 0 ? 'positive' : 'negative',
                    },
                  ]}
                />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: '0.85rem' }}>
                  <AgentChartCard
                    title="Bridge Latency (ms)"
                    subtitle="Average vs P95 across load, JS eval, and IPC"
                    kind="bar"
                    unit="ms"
                    data={[
                      { id: 'load-avg', label: 'Load avg', value: instance.histograms.load_time_avg_ms ?? 0 },
                      { id: 'load-p95', label: 'Load p95', value: instance.histograms.load_time_p95_ms ?? 0 },
                      { id: 'eval-p95', label: 'Eval p95', value: instance.histograms.eval_js_p95_ms ?? 0 },
                      { id: 'ipc-p95', label: 'IPC p95', value: instance.histograms.ipc_latency_p95_ms ?? 0 },
                    ]}
                  />
                  <AgentKeyValueList
                    items={[
                      { label: 'WebView ID', value: instance.webview_id, mono: true },
                      { label: 'Uptime', value: formatUptime(instance.uptime_s), mono: true },
                      { label: 'OpenTelemetry', value: instance.otel_available ? 'Enabled' : 'Standby' },
                      { label: 'Last URL', value: instance.last_url ?? '—', mono: true },
                      { label: 'Last Error', value: instance.last_error ?? 'None' },
                    ]}
                  />
                </div>
              </div>
            ),
          },
          {
            id: 'logs',
            label: 'Logs',
            icon: <Icons.ScrollText size={14} />,
            badge: logs.length,
            content: (
              <div style={{ paddingTop: '0.5rem' }}>
                <AgentProcessConsole
                  title="AuroraView Runtime Logs"
                  entries={consoleEntries}
                  onClear={() => setLogs([])}
                  maxHeight="14rem"
                />
              </div>
            ),
          },
        ]}
      />
    </AgentDrawer>
  );
}
