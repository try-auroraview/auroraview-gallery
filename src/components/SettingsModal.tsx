import { useState, useCallback, useEffect, type DragEvent } from 'react';
import {
  AgentAdaptiveSheet,
  AgentAlertBanner,
  AgentAppearancePanel,
  AgentBadge,
  AgentButton,
  AgentDropZone,
  AgentInput,
  AgentRadioGroup,
  AgentSlider,
  AgentSwitch,
  AgentTabs,
  type AgentUiConfig,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

export type RunMode = 'external' | 'console';
export type LinkMode = 'browser' | 'webview';

export interface BrowserExtensionStatus {
  enabled: boolean;
  wsPort: number;
  httpPort: number;
  connectedClients: number;
  isRunning: boolean;
}

export interface Settings {
  runMode: RunMode;
  linkMode: LinkMode;
  telemetryPollMs?: number;
  browserExtension: {
    enabled: boolean;
    wsPort: number;
    httpPort: number;
  };
}

interface SettingsModalProps {
  isOpen: boolean;
  settings: Settings;
  extensionStatus?: BrowserExtensionStatus;
  uiConfig: Partial<AgentUiConfig>;
  onUiConfigChange: (patch: Partial<AgentUiConfig>) => void;
  onUiConfigReset?: () => void;
  onClose: () => void;
  onSave: (settings: Settings) => void;
  onToggleExtension?: (enabled: boolean) => Promise<void>;
  onOpenExtensionStore?: () => void;
  onInstallExtension?: (path: string, browser: 'chrome' | 'firefox') => Promise<void>;
  onInstallToWebView?: (
    path: string,
  ) => Promise<{ ok: boolean; message?: string; error?: string; requiresRestart?: boolean }>;
  onOpenExtensionsDir?: () => Promise<void>;
  onRestartApp?: () => Promise<void>;
}

export function SettingsModal({
  isOpen,
  settings,
  extensionStatus,
  uiConfig,
  onUiConfigChange,
  onUiConfigReset,
  onClose,
  onSave,
  onToggleExtension,
  onOpenExtensionStore,
  onInstallExtension,
  onInstallToWebView,
  onOpenExtensionsDir,
  onRestartApp,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState('general');
  const [isTogglingExtension, setIsTogglingExtension] = useState(false);
  const [installStatus, setInstallStatus] = useState<{
    tone: 'success' | 'danger' | 'info';
    message: string;
  } | null>(null);
  const [installTarget, setInstallTarget] = useState<'browser' | 'webview'>('webview');
  const [pendingRestart, setPendingRestart] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);

  // Listen for native WebView2 file drops while Settings is open
  useEffect(() => {
    if (!isOpen) return;
    const handleNativeFileDrop = async (data: { paths?: string[] }) => {
      const path = data.paths?.[0];
      if (!path) return;
      setInstallStatus(null);
      if (installTarget === 'webview' && onInstallToWebView) {
        try {
          const result = await onInstallToWebView(path);
          if (result.ok) {
            setInstallStatus({ tone: 'info', message: result.message || 'Extension installed.' });
            if (result.requiresRestart) setPendingRestart(true);
          } else {
            setInstallStatus({
              tone: 'danger',
              message: result.error || 'Failed to install extension.',
            });
          }
        } catch (error) {
          setInstallStatus({ tone: 'danger', message: `Failed to install: ${error}` });
        }
      } else if (onInstallExtension) {
        const browser = path.toLowerCase().endsWith('.xpi') ? 'firefox' : 'chrome';
        try {
          await onInstallExtension(path, browser);
          setInstallStatus({
            tone: 'success',
            message: `Opening ${browser} extension installer...`,
          });
        } catch (error) {
          setInstallStatus({ tone: 'danger', message: `Failed to install: ${error}` });
        }
      }
    };

    const auroraview = window.auroraview;
    if (auroraview?.on) {
      const unsub = auroraview.on(
        'extension:file_drop',
        handleNativeFileDrop as (data: unknown) => void,
      );
      return () => {
        unsub?.();
      };
    }
  }, [isOpen, installTarget, onInstallExtension, onInstallToWebView]);

  const handleDrop = useCallback(
    async (e: DragEvent<HTMLDivElement>) => {
      const file = Array.from(e.dataTransfer.files).find(
        (f) => f.name.endsWith('.crx') || f.name.endsWith('.xpi'),
      );
      if (!file) {
        setInstallStatus({
          tone: 'danger',
          message: 'Drop a .crx / .xpi package or unpacked extension folder.',
        });
        return;
      }
      const path = (file as File & { path?: string }).path || file.name;
      if (installTarget === 'webview' && onInstallToWebView) {
        const result = await onInstallToWebView(path);
        setInstallStatus({
          tone: result.ok ? 'success' : 'danger',
          message: result.ok
            ? result.message || `Installed ${file.name}`
            : result.error || 'Install failed',
        });
        if (result.requiresRestart) setPendingRestart(true);
      } else if (onInstallExtension) {
        const browser = file.name.endsWith('.xpi') ? 'firefox' : 'chrome';
        await onInstallExtension(path, browser);
        setInstallStatus({ tone: 'success', message: `Queued ${file.name} for ${browser}` });
      }
    },
    [installTarget, onInstallExtension, onInstallToWebView],
  );

  const handleToggleBridge = async (enabled: boolean) => {
    setIsTogglingExtension(true);
    try {
      onSave({
        ...settings,
        browserExtension: { ...settings.browserExtension, enabled },
      });
      await onToggleExtension?.(enabled);
    } finally {
      setIsTogglingExtension(false);
    }
  };

  const pollIntervalSec = Math.round((settings.telemetryPollMs ?? 2000) / 1000);

  return (
    <AgentAdaptiveSheet
      open={isOpen}
      onClose={onClose}
      size="lg"
      title="Gallery Settings"
      description="Configure demo execution, cross-platform appearance, and WebView extension bridge."
      footer={
        <AgentButton variant="primary" size="sm" onClick={onClose}>
          Done
        </AgentButton>
      }
    >
      <AgentTabs
        value={activeTab}
        onChange={setActiveTab}
        variant="segmented"
        ariaLabel="Settings categories"
        items={[
          {
            id: 'general',
            label: 'General',
            icon: <Icons.SlidersHorizontal size={14} />,
            content: (
              <div className="av-gallery-form-stack" style={{ paddingTop: '0.5rem' }}>
                <AgentRadioGroup
                  label="Demo Execution Mode"
                  value={settings.runMode}
                  layout="cards"
                  onChange={(runMode) => onSave({ ...settings, runMode })}
                  options={[
                    {
                      value: 'external',
                      label: 'External Window',
                      badge: 'Recommended',
                      description: 'Launch sample in a standalone window and capture logs in Process Console.',
                    },
                    {
                      value: 'console',
                      label: 'Native Console Window',
                      description: 'Spawn sample with a visible OS terminal attached for debugging.',
                    },
                  ]}
                />

                <AgentRadioGroup
                  label="External Link Behavior"
                  value={settings.linkMode}
                  layout="cards"
                  onChange={(linkMode) => onSave({ ...settings, linkMode })}
                  options={[
                    {
                      value: 'browser',
                      label: 'System Browser',
                      description: 'Open external documentation and GitHub links in your default OS browser.',
                    },
                    {
                      value: 'webview',
                      label: 'Child WebView Window',
                      description: 'Open links in an isolated AuroraView child window.',
                    },
                  ]}
                />

                <AgentSlider
                  label="Telemetry Polling Cadence"
                  min={1}
                  max={10}
                  step={1}
                  unit="s"
                  value={pollIntervalSec}
                  onChange={(sec) => onSave({ ...settings, telemetryPollMs: sec * 1000 })}
                />
              </div>
            ),
          },
          {
            id: 'appearance',
            label: 'Appearance',
            icon: <Icons.Palette size={14} />,
            content: (
              <div style={{ paddingTop: '0.5rem' }}>
                <AgentAppearancePanel
                  value={uiConfig}
                  onChange={onUiConfigChange}
                  onReset={onUiConfigReset}
                  showActivityMode={false}
                  showDecoration={false}
                />
              </div>
            ),
          },
          {
            id: 'extensions',
            label: 'Extensions',
            icon: <Icons.Puzzle size={14} />,
            content: (
              <div className="av-gallery-form-stack" style={{ paddingTop: '0.5rem' }}>
                {pendingRestart && (
                  <AgentAlertBanner
                    tone="warn"
                    title="Restart required to activate extensions"
                    description="WebView2 loads unpacked extensions on startup."
                    actions={
                      onRestartApp ? (
                        <AgentButton
                          variant="primary"
                          size="xs"
                          loading={isRestarting}
                          onClick={async () => {
                            setIsRestarting(true);
                            try {
                              await onRestartApp();
                            } finally {
                              setIsRestarting(false);
                            }
                          }}
                        >
                          Restart App
                        </AgentButton>
                      ) : undefined
                    }
                  />
                )}

                <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
                  <AgentSwitch
                    checked={Boolean(extensionStatus?.isRunning || settings.browserExtension.enabled)}
                    disabled={isTogglingExtension}
                    onChange={handleToggleBridge}
                    label="Browser Extension Bridge"
                    description="Expose local WebSocket & HTTP ports for Chrome/Edge companion extensions."
                  />
                  <AgentBadge
                    tone={extensionStatus?.isRunning ? 'success' : 'neutral'}
                    dot
                  >
                    {extensionStatus?.isRunning
                      ? `${extensionStatus.connectedClients} connected`
                      : 'Stopped'}
                  </AgentBadge>
                </div>

                <div className="av-gallery-inline-row">
                  <AgentInput
                    label="WebSocket Port"
                    type="number"
                    value={String(settings.browserExtension.wsPort)}
                    onChange={(e) => {
                      const wsPort = Number.parseInt(e.target.value, 10) || 49152;
                      onSave({
                        ...settings,
                        browserExtension: { ...settings.browserExtension, wsPort },
                      });
                    }}
                  />
                  <AgentInput
                    label="HTTP Bridge Port"
                    type="number"
                    value={String(settings.browserExtension.httpPort)}
                    onChange={(e) => {
                      const httpPort = Number.parseInt(e.target.value, 10) || 49153;
                      onSave({
                        ...settings,
                        browserExtension: { ...settings.browserExtension, httpPort },
                      });
                    }}
                  />
                </div>

                <AgentRadioGroup
                  label="Drop Install Target"
                  layout="inline"
                  value={installTarget}
                  onChange={setInstallTarget}
                  options={[
                    { value: 'webview', label: 'Embedded WebView2' },
                    { value: 'browser', label: 'External Browser' },
                  ]}
                />

                <AgentDropZone
                  icon={<Icons.UploadCloud size={22} />}
                  title="Drop .crx / .xpi extension or unpacked folder"
                  description="Supports native WebView2 path drops and standard browser drops."
                  accept=".crx,.xpi,.zip"
                  statusTone={installStatus?.tone}
                  statusMessage={installStatus?.message}
                  onDrop={handleDrop}
                  actions={
                    <>
                      {onOpenExtensionStore && (
                        <AgentButton
                          variant="outline"
                          size="sm"
                          leftIcon={<Icons.Store size={14} />}
                          onClick={onOpenExtensionStore}
                        >
                          Web Store
                        </AgentButton>
                      )}
                      {onOpenExtensionsDir && (
                        <AgentButton
                          variant="ghost"
                          size="sm"
                          leftIcon={<Icons.FolderOpen size={14} />}
                          onClick={onOpenExtensionsDir}
                        >
                          Extensions Folder
                        </AgentButton>
                      )}
                    </>
                  }
                />
              </div>
            ),
          },
        ]}
      />
    </AgentAdaptiveSheet>
  );
}
