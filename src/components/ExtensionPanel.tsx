import { useState, useCallback, useEffect } from 'react';
import {
  AgentAlertBanner,
  AgentButton,
  AgentDropZone,
  AgentEmptyState,
  AgentInput,
  AgentSearchInput,
  AgentShortcutList,
  AgentSwitch,
  AgentTabs,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import { ExtensionCard } from './ExtensionCard';
import { ExtensionDetail } from './ExtensionDetail';

export interface InstalledExtension {
  id: string;
  name: string;
  version: string;
  description: string;
  path: string;
  hasSidePanel?: boolean;
  sidePanelPath?: string;
  hasPopup?: boolean;
  popupPath?: string;
  enabled?: boolean;
  permissions?: string[];
  hostPermissions?: string[];
  installType?: 'admin' | 'development' | 'normal' | 'sideload' | 'other';
  homepageUrl?: string;
  optionsUrl?: string;
  icons?: { size: number; url: string }[];
}

interface ExtensionPanelProps {
  extensions: InstalledExtension[];
  pendingRestart: boolean;
  onInstallExtension: (
    path: string,
  ) => Promise<{ ok: boolean; message?: string; error?: string; requiresRestart?: boolean }>;
  onInstallFromUrl: (
    url: string,
  ) => Promise<{ ok: boolean; message?: string; error?: string; requiresRestart?: boolean }>;
  onRemoveExtension: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenExtensionsDir: () => Promise<void>;
  onRestartApp: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenSidePanel?: (extension: InstalledExtension) => void;
  onOpenPopup?: (extension: InstalledExtension) => void;
  onToggleExtension?: (extension: InstalledExtension, enabled: boolean) => Promise<void>;
  onOpenStore?: () => void;
  onOpenOptions?: (extension: InstalledExtension) => void;
  onViewPermissions?: (extension: InstalledExtension) => void;
  developerMode?: boolean;
  onToggleDeveloperMode?: (enabled: boolean) => void;
}

export function ExtensionPanel({
  extensions,
  pendingRestart,
  onInstallExtension,
  onInstallFromUrl,
  onRemoveExtension,
  onOpenExtensionsDir,
  onRestartApp,
  onRefresh,
  onOpenSidePanel,
  onOpenPopup,
  onToggleExtension,
  onOpenStore,
  onOpenOptions,
  onViewPermissions,
  developerMode = true,
  onToggleDeveloperMode,
}: ExtensionPanelProps) {
  const [activeTab, setActiveTab] = useState('installed');
  const [selectedExtensionId, setSelectedExtensionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [isInstalling, setIsInstalling] = useState(false);
  const [isRestarting, setIsRestarting] = useState(false);
  const [localPendingRestart, setLocalPendingRestart] = useState(pendingRestart);
  const [status, setStatus] = useState<{
    tone: 'success' | 'danger' | 'info';
    message: string;
  } | null>(null);

  useEffect(() => {
    setLocalPendingRestart(pendingRestart);
  }, [pendingRestart]);

  useEffect(() => {
    const handleNativeFileDrop = async (data: unknown) => {
      const payload = data as { paths?: string[] };
      const path = payload.paths?.[0];
      if (!path) return;
      const result = await onInstallExtension(path);
      if (result.ok) {
        setStatus({ tone: 'success', message: result.message || 'Extension installed.' });
        if (result.requiresRestart) setLocalPendingRestart(true);
        await onRefresh();
      } else {
        setStatus({ tone: 'danger', message: result.error || 'Failed to install extension.' });
      }
    };

    window.auroraview?.on?.('file_drop', handleNativeFileDrop);
    return () => {
      window.auroraview?.off?.('file_drop', handleNativeFileDrop);
    };
  }, [onInstallExtension, onRefresh]);

  const handleInstallUrl = useCallback(async () => {
    const url = urlInput.trim();
    if (!url) return;
    setIsInstalling(true);
    setStatus({ tone: 'info', message: 'Downloading extension package...' });
    try {
      const result = await onInstallFromUrl(url);
      if (result.ok) {
        setStatus({ tone: 'success', message: result.message || 'Extension installed.' });
        if (result.requiresRestart) setLocalPendingRestart(true);
        setUrlInput('');
        await onRefresh();
      } else {
        setStatus({ tone: 'danger', message: result.error || 'Install from URL failed.' });
      }
    } finally {
      setIsInstalling(false);
    }
  }, [urlInput, onInstallFromUrl, onRefresh]);

  const handleRemove = useCallback(
    async (id: string) => {
      const result = await onRemoveExtension(id);
      if (result.ok) {
        setStatus({ tone: 'success', message: 'Extension removed. Restart to apply.' });
        setLocalPendingRestart(true);
        setSelectedExtensionId(null);
        await onRefresh();
      } else {
        setStatus({ tone: 'danger', message: result.error || 'Failed to remove extension.' });
      }
    },
    [onRemoveExtension, onRefresh],
  );

  const selectedExtension = selectedExtensionId
    ? extensions.find((e) => e.id === selectedExtensionId)
    : null;

  if (selectedExtension) {
    return (
      <ExtensionDetail
        extension={selectedExtension}
        onBack={() => setSelectedExtensionId(null)}
        onToggle={onToggleExtension}
        onRemove={handleRemove}
        onOpenSidePanel={onOpenSidePanel}
        onOpenOptions={onOpenOptions}
        onViewPermissions={onViewPermissions}
      />
    );
  }

  const filtered = extensions.filter((ext) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      ext.name.toLowerCase().includes(q) ||
      ext.description.toLowerCase().includes(q) ||
      ext.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="av-gallery-section-stack">
      <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
        <div className="av-gallery-toolbar-row">
          <AgentButton
            variant="secondary"
            size="sm"
            leftIcon={<Icons.RefreshCw size={14} />}
            onClick={() => void onRefresh()}
          >
            Refresh
          </AgentButton>
          <AgentButton
            variant="outline"
            size="sm"
            leftIcon={<Icons.FolderOpen size={14} />}
            onClick={() => void onOpenExtensionsDir()}
          >
            Open Folder
          </AgentButton>
          {onOpenStore && (
            <AgentButton
              variant="outline"
              size="sm"
              leftIcon={<Icons.Store size={14} />}
              onClick={onOpenStore}
            >
              Web Store
            </AgentButton>
          )}
        </div>
        {onToggleDeveloperMode && (
          <AgentSwitch
            checked={developerMode}
            onChange={onToggleDeveloperMode}
            label="Developer Mode"
          />
        )}
      </div>

      {localPendingRestart && (
        <AgentAlertBanner
          tone="warn"
          title="Restart required"
          description="Extension changes take effect once the WebView host restarts."
          actions={
            <AgentButton
              variant="primary"
              size="sm"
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
              Restart Now
            </AgentButton>
          }
        />
      )}

      {status && (
        <AgentAlertBanner
          tone={status.tone}
          title={status.message}
          onDismiss={() => setStatus(null)}
        />
      )}

      <AgentTabs
        value={activeTab}
        onChange={setActiveTab}
        variant="segmented"
        ariaLabel="Extension sections"
        items={[
          {
            id: 'installed',
            label: 'Installed Extensions',
            badge: extensions.length,
            content: (
              <div className="av-gallery-section-stack" style={{ paddingTop: '0.6rem' }}>
                <div className="av-gallery-inline-row">
                  <AgentInput
                    label="Install from Chrome / Edge Web Store URL"
                    placeholder="https://chromewebstore.google.com/detail/..."
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                  />
                  <AgentButton
                    variant="primary"
                    size="md"
                    loading={isInstalling}
                    disabled={!urlInput.trim()}
                    onClick={() => void handleInstallUrl()}
                  >
                    Install URL
                  </AgentButton>
                </div>

                {developerMode && (
                  <AgentDropZone
                    icon={<Icons.UploadCloud size={22} />}
                    title="Drop unpacked extension folder or .crx package"
                    description="Native WebView2 file drops install directly into the extensions directory."
                    accept=".crx,.xpi,.zip"
                    onFiles={async (files) => {
                      const first = files[0];
                      if (!first) return;
                      const path = (first as File & { path?: string }).path || first.name;
                      const res = await onInstallExtension(path);
                      setStatus({
                        tone: res.ok ? 'success' : 'danger',
                        message: res.ok
                          ? res.message || `Installed ${first.name}`
                          : res.error || 'Install failed',
                      });
                    }}
                  />
                )}

                <AgentSearchInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search installed extensions..."
                />

                {filtered.length === 0 ? (
                  <AgentEmptyState
                    icon={<Icons.Puzzle size={22} />}
                    title={extensions.length === 0 ? 'No extensions installed' : 'No matching extensions'}
                    description={
                      extensions.length === 0
                        ? 'Install a Chrome/Edge extension from the Web Store URL or drop an unpacked folder above.'
                        : 'Adjust your search query to view installed extensions.'
                    }
                    action={
                      onOpenStore ? (
                        <AgentButton variant="primary" size="sm" onClick={onOpenStore}>
                          Browse Web Store
                        </AgentButton>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="av-gallery-ext-grid">
                    {filtered.map((ext) => (
                      <ExtensionCard
                        key={ext.id}
                        extension={ext}
                        onDetails={() => setSelectedExtensionId(ext.id)}
                        onToggle={onToggleExtension}
                        onRemove={handleRemove}
                        onOpenSidePanel={onOpenSidePanel}
                        onOpenPopup={onOpenPopup}
                        onOpenOptions={onOpenOptions}
                      />
                    ))}
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'shortcuts',
            label: 'Keyboard Shortcuts',
            content: (
              <div style={{ paddingTop: '0.6rem' }}>
                <AgentShortcutList
                  items={[
                    { keys: ['Ctrl', 'K'], description: 'Open Command Palette' },
                    { keys: ['Ctrl', 'Shift', 'A'], description: 'Toggle AI Assistant Drawer' },
                    { keys: ['Esc'], description: 'Dismiss active modal, sheet, or drawer' },
                  ]}
                />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
