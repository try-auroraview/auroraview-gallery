import { useState, useEffect } from 'react';
import {
  AgentAdaptiveSheet,
  AgentAlertBanner,
  AgentBadge,
  AgentButton,
  AgentProcessConsole,
  AgentProgressBar,
  type AgentConsoleEntry,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import type {
  DependencyProgress,
  DependencyComplete,
  DependencyError,
} from '../hooks/useAuroraView';
import type { EventHandler } from '@auroraview/sdk';

interface DependencyModalProps {
  isOpen: boolean;
  sampleId: string;
  sampleTitle: string;
  missing: string[];
  onInstall: (sampleId: string) => Promise<void>;
  onCancel: () => void;
  onCancelInstall?: () => Promise<unknown>;
  onComplete: () => void;
}

type Phase = 'pending' | 'installing' | 'complete' | 'error' | 'cancelled';

export function DependencyModal({
  isOpen,
  sampleId,
  sampleTitle,
  missing,
  onInstall,
  onCancel,
  onCancelInstall,
  onComplete,
}: DependencyModalProps) {
  const [phase, setPhase] = useState<Phase>('pending');
  const [currentPackage, setCurrentPackage] = useState('');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<AgentConsoleEntry[]>([]);

  useEffect(() => {
    if (isOpen) {
      setPhase('pending');
      setCurrentPackage('');
      setProgress(0);
      setLogs([]);
    }
  }, [isOpen, sampleId]);

  useEffect(() => {
    if (!isOpen || !window.auroraview?.on) return;

    const pushLog = (stream: AgentConsoleEntry['stream'], message: string) => {
      setLogs((prev) => [
        ...prev.slice(-120),
        { id: `${Date.now()}-${prev.length}`, timestamp: Date.now(), stream, source: 'pip', message },
      ]);
    };

    const handleStart: EventHandler<unknown> = (data) => {
      const payload = data as { sample_id: string; total: number };
      if (payload.sample_id !== sampleId) return;
      setPhase('installing');
      setProgress(0);
      pushLog('info', `Starting installation of ${payload.total} package(s)...`);
    };

    const handleProgress: EventHandler<unknown> = (data) => {
      const payload = data as DependencyProgress;
      if (payload.sample_id !== sampleId) return;
      setPhase((prev) => (prev === 'cancelled' ? prev : 'installing'));
      if (payload.package) setCurrentPackage(payload.package);
      if (payload.index !== undefined && payload.total) {
        setProgress(((payload.index + 1) / payload.total) * 100);
      }
      if (payload.line) pushLog('stdout', payload.line);
      if (payload.message) pushLog('info', payload.message);
    };

    const handleComplete: EventHandler<unknown> = (data) => {
      const payload = data as DependencyComplete;
      if (payload.sample_id !== sampleId) return;
      setPhase('complete');
      setProgress(100);
      pushLog('info', payload.message || 'Dependencies installed successfully.');
      setTimeout(() => onComplete(), 1200);
    };

    const handleError: EventHandler<unknown> = (data) => {
      const payload = data as DependencyError & { cancelled?: boolean };
      if (payload.sample_id !== sampleId) return;
      if (payload.cancelled) {
        setPhase('cancelled');
        pushLog('warn', 'Installation cancelled.');
      } else {
        setPhase('error');
        pushLog('stderr', payload.error || 'Installation failed.');
      }
    };

    window.auroraview.on('dep:start', handleStart);
    window.auroraview.on('dep:progress', handleProgress);
    window.auroraview.on('dep:complete', handleComplete);
    window.auroraview.on('dep:error', handleError);

    return () => {
      window.auroraview?.off?.('dep:start', handleStart);
      window.auroraview?.off?.('dep:progress', handleProgress);
      window.auroraview?.off?.('dep:complete', handleComplete);
      window.auroraview?.off?.('dep:error', handleError);
    };
  }, [isOpen, sampleId, onComplete]);

  const handleInstall = async () => {
    setPhase('installing');
    setLogs([
      { id: 'init', timestamp: Date.now(), stream: 'info', source: 'pip', message: `Installing missing packages for ${sampleTitle}...` },
    ]);
    try {
      await onInstall(sampleId);
    } catch (error) {
      setPhase('error');
      setLogs((prev) => [
        ...prev,
        { id: `err-${prev.length}`, timestamp: Date.now(), stream: 'stderr', source: 'pip', message: String(error) },
      ]);
    }
  };

  return (
    <AgentAdaptiveSheet
      open={isOpen}
      onClose={onCancel}
      size="md"
      title={`Install Dependencies — ${sampleTitle}`}
      description="This sample requires Python packages not currently installed in the active environment."
      footer={
        phase === 'installing' ? (
          <AgentButton
            variant="danger"
            size="sm"
            leftIcon={<Icons.Square size={14} />}
            onClick={() => onCancelInstall?.()}
          >
            Cancel Install
          </AgentButton>
        ) : phase === 'complete' ? (
          <AgentButton variant="primary" size="sm" onClick={onComplete}>
            Launch Demo
          </AgentButton>
        ) : (
          <>
            <AgentButton variant="ghost" size="sm" onClick={onCancel}>
              Close
            </AgentButton>
            <AgentButton
              variant="primary"
              size="sm"
              leftIcon={<Icons.Download size={14} />}
              onClick={handleInstall}
            >
              {phase === 'error' ? 'Retry Install' : `Install (${missing.length})`}
            </AgentButton>
          </>
        )
      }
    >
      <div className="av-gallery-form-stack">
        {phase === 'error' && (
          <AgentAlertBanner
            tone="danger"
            title="Package installation failed"
            description="Inspect pip output below and retry or install manually."
          />
        )}
        {phase === 'complete' && (
          <AgentAlertBanner
            tone="success"
            title="Dependencies ready"
            description="Launching demo automatically..."
          />
        )}

        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.45rem' }}>
            Missing Packages ({missing.length})
          </div>
          <div className="av-gallery-tags-row">
            {missing.map((pkg) => (
              <AgentBadge
                key={pkg}
                tone={pkg === currentPackage ? 'info' : 'neutral'}
                variant="outline"
                size="md"
              >
                {pkg}
              </AgentBadge>
            ))}
          </div>
        </div>

        {(phase === 'installing' || phase === 'complete') && (
          <AgentProgressBar
            value={progress}
            indeterminate={phase === 'installing' && progress === 0}
            label={currentPackage ? `Installing ${currentPackage}` : 'Preparing environment'}
            showValue
            tone={phase === 'complete' ? 'success' : 'info'}
          />
        )}

        {logs.length > 0 && (
          <AgentProcessConsole
            title="Installation Log"
            entries={logs}
            maxHeight="12rem"
          />
        )}
      </div>
    </AgentAdaptiveSheet>
  );
}
