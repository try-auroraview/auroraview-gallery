import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  AGENT_DEFAULT_UI_CONFIG,
  AgentAlertBanner,
  AgentAppShell,
  AgentBadge,
  AgentBreadcrumbs,
  AgentButton,
  AgentCommandPalette,
  AgentEmptyState,
  AgentMetricGrid,
  AgentOverlayProvider,
  AgentThemeProvider,
  AgentToastProvider,
  useAgentToast,
  type AgentCommandItem,
  type AgentNavItem,
  type AgentUiConfig,
} from '@auroraview/agent-ui';
import { CategorySection } from './components/CategorySection';
import { QuickLinks } from './components/QuickLinks';
import { SourceModal } from './components/SourceModal';
import {
  SettingsModal,
  type Settings,
  type BrowserExtensionStatus,
} from './components/SettingsModal';
import { SearchBar } from './components/SearchBar';
import { Footer } from './components/Footer';
import { SampleCard } from './components/SampleCard';
import { TagFilter } from './components/TagFilter';
import { ProcessConsole } from './components/ProcessConsole';
import { TelemetryPanel } from './components/TelemetryPanel';
import { ExtensionPanel, type InstalledExtension } from './components/ExtensionPanel';
import { ExtensionToolbar } from './components/ExtensionToolbar';
import { ExtensionContent } from './components/ExtensionContent';
import { DependencyModal } from './components/DependencyModal';
import { AISidebar } from './components/AISidebar';
import {
  CATEGORIES as FALLBACK_CATEGORIES,
  SAMPLES as FALLBACK_SAMPLES,
  getFallbackSource,
  type Tag,
} from './data/samples';
import { useAuroraView, type Sample, type Category } from './hooks/useAuroraView';
import * as Icons from 'lucide-react';

const SETTINGS_KEY = 'auroraview-gallery-settings';
const UI_CONFIG_KEY = 'auroraview-gallery-ui-config';

function loadSettings(): Settings {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    // Ignore parse errors
  }
  return {
    runMode: 'external',
    linkMode: 'browser',
    telemetryPollMs: 2000,
    browserExtension: {
      enabled: false,
      wsPort: 49152,
      httpPort: 49153,
    },
  };
}

function loadInitialUiConfig(): Partial<AgentUiConfig> {
  const urlTheme =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('theme')
      : null;

  let stored: Partial<AgentUiConfig> = {};
  try {
    const raw = localStorage.getItem(UI_CONFIG_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    // Ignore
  }

  return {
    ...AGENT_DEFAULT_UI_CONFIG,
    palette: 'cool',
    ...stored,
    ...(urlTheme === 'dark' || urlTheme === 'light' ? { theme: urlTheme } : {}),
  };
}

const categoryIconMap: Record<string, React.ComponentType<{ size?: number }>> = {
  rocket: Icons.Rocket,
  code: Icons.Code,
  layout: Icons.Layout,
  monitor: Icons.Monitor,
  box: Icons.Box,
  globe: Icons.Globe,
  brain: Icons.Brain,
};

interface GalleryWorkspaceProps {
  uiConfig: Partial<AgentUiConfig>;
  onUiConfigPatch: (patch: Partial<AgentUiConfig>) => void;
  onUiConfigReset: () => void;
}

function GalleryWorkspace({
  uiConfig,
  onUiConfigPatch,
  onUiConfigReset,
}: GalleryWorkspaceProps) {
  const { toast } = useAgentToast();

  const initialCategory = (() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.slice(1);
      if (hash.startsWith('category-')) return hash.replace('category-', '');
    }
    return null;
  })();

  const [activeCategory, setActiveCategory] = useState<string | null>(initialCategory);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalSource, setModalSource] = useState('');
  const [currentSampleId, setCurrentSampleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTags, setSelectedTags] = useState<Set<Tag>>(new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'gallery' | 'extensions' | 'extension-content'>('gallery');
  const [backendRetrying, setBackendRetrying] = useState(false);
  const [backendRestarting, setBackendRestarting] = useState(false);

  const [extensionStatus, setExtensionStatus] = useState<BrowserExtensionStatus>({
    enabled: false,
    wsPort: 49152,
    httpPort: 49153,
    connectedClients: 0,
    isRunning: false,
  });

  // Initialize with curated fallback catalog; overridden seamlessly when Python backend is ready
  const [samples, setSamples] = useState<Sample[]>(FALLBACK_SAMPLES);
  const [categories, setCategories] = useState<Record<string, Category>>(FALLBACK_CATEGORIES);
  const [dataLoaded, setDataLoaded] = useState(false);

  const {
    isReady,
    backendError,
    clearBackendError,
    getSource,
    runSample,
    getSamples,
    getCategories,
    openUrl,
    killProcess,
    checkDependencies,
    installDependencies,
    cancelInstallation,
    startExtensionBridge,
    stopExtensionBridge,
    getExtensionStatus,
    installExtension,
    installExtensionFromUrl,
    installToWebView,
    listWebViewExtensions,
    setExtensionEnabled,
    removeWebViewExtension,
    openExtensionsDir,
    restartApp,
    openSidePanel,
    closeSidePanel,
    managementSetEnabled,
    managementGetPermissionWarnings,
    getTelemetry,
  } = useAuroraView();

  const [installedExtensions, setInstalledExtensions] = useState<InstalledExtension[]>([]);
  const [extensionPendingRestart, setExtensionPendingRestart] = useState(false);
  const [developerMode, setDeveloperMode] = useState(() => {
    try {
      const saved = localStorage.getItem('auroraview-developer-mode');
      return saved ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });
  const [enabledExtensions, setEnabledExtensions] = useState<Set<string>>(() => new Set());
  const [activeSidePanelExtension, setActiveSidePanelExtension] =
    useState<InstalledExtension | null>(null);

  const [depModalOpen, setDepModalOpen] = useState(false);
  const [depModalSampleId, setDepModalSampleId] = useState('');
  const [depModalSampleTitle, setDepModalSampleTitle] = useState('');
  const [depModalMissing, setDepModalMissing] = useState<string[]>([]);

  // Global Cmd+K / Ctrl+K command palette shortcut
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('auroraview-developer-mode', JSON.stringify(developerMode));
    } catch {
      // Ignore
    }
  }, [developerMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  useEffect(() => {
    const enabled = new Set<string>();
    for (const ext of installedExtensions) {
      if (ext.enabled !== false) enabled.add(ext.id);
    }
    setEnabledExtensions(enabled);
  }, [installedExtensions]);

  const displayExtensions = useMemo<InstalledExtension[]>(
    () =>
      installedExtensions.map((ext) => ({
        ...ext,
        enabled: ext.enabled !== undefined ? ext.enabled : enabledExtensions.has(ext.id),
      })),
    [installedExtensions, enabledExtensions],
  );

  // Load dynamic samples & categories from Python host when available
  useEffect(() => {
    if (isReady && !dataLoaded) {
      Promise.all([getSamples(), getCategories()])
        .then(([samplesData, categoriesData]) => {
          if (samplesData && samplesData.length > 0) setSamples(samplesData);
          if (categoriesData && Object.keys(categoriesData).length > 0) setCategories(categoriesData);
          setDataLoaded(true);
        })
        .catch(() => {
          setDataLoaded(true);
        });
    }
  }, [isReady, dataLoaded, getSamples, getCategories]);

  const refreshExtensions = useCallback(async () => {
    if (!isReady) return;
    try {
      const result = await listWebViewExtensions();
      if (result.ok) {
        setInstalledExtensions(result.extensions);
      }
    } catch {
      // Ignore in standalone preview
    }
  }, [isReady, listWebViewExtensions]);

  useEffect(() => {
    void refreshExtensions();
  }, [refreshExtensions]);

  useEffect(() => {
    if (!isReady) return;
    const fetchStatus = async () => {
      try {
        const status = await getExtensionStatus();
        setExtensionStatus(status);
      } catch {
        // Ignore
      }
    };
    void fetchStatus();
    if (settingsOpen) {
      const interval = setInterval(() => void fetchStatus(), 5000);
      return () => clearInterval(interval);
    }
  }, [isReady, settingsOpen, getExtensionStatus]);

  const samplesByCategory = useMemo(() => {
    const result: Record<string, Sample[]> = {};
    for (const sample of samples) {
      if (!result[sample.category]) result[sample.category] = [];
      result[sample.category].push(sample);
    }
    return result;
  }, [samples]);

  const tagCounts = useMemo(() => {
    const counts: Partial<Record<Tag, number>> = {};
    for (const sample of samples) {
      for (const tag of sample.tags ?? []) {
        const key = tag as Tag;
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [samples]);

  const getSampleById = useCallback(
    (id: string) => samples.find((s) => s.id === id),
    [samples],
  );

  const filteredSamples = useMemo(() => {
    const hasSearch = searchQuery.trim().length > 0;
    const hasTags = selectedTags.size > 0;
    if (!hasSearch && !hasTags) return null;

    const query = searchQuery.toLowerCase();
    return samples.filter((sample) => {
      const matchesSearch =
        !hasSearch ||
        sample.title.toLowerCase().includes(query) ||
        sample.description.toLowerCase().includes(query) ||
        sample.source_file.toLowerCase().includes(query);
      const matchesTags =
        !hasTags ||
        Boolean(sample.tags && Array.from(selectedTags).every((t) => sample.tags?.includes(t)));
      return matchesSearch && matchesTags;
    });
  }, [samples, searchQuery, selectedTags]);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      toast({
        title: message,
        tone: type === 'error' ? 'danger' : type === 'info' ? 'info' : 'success',
      });
    },
    [toast],
  );

  const handleTagToggle = useCallback((tag: Tag) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  }, []);

  const handleCategoryClick = useCallback((categoryId: string) => {
    setViewMode('gallery');
    setActiveCategory(categoryId);
    setTimeout(() => {
      document.getElementById(`category-${categoryId}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  }, []);

  const handleViewSource = useCallback(
    async (sampleId: string) => {
      const sample = getSampleById(sampleId);
      if (!sample) return;
      setCurrentSampleId(sampleId);
      setModalTitle(`${sample.title} — ${sample.source_file}`);
      if (isReady) {
        try {
          const source = await getSource(sampleId);
          setModalSource(source);
        } catch {
          setModalSource(getFallbackSource(sample));
        }
      } else {
        setModalSource(getFallbackSource(sample));
      }
      setModalOpen(true);
    },
    [isReady, getSource, getSampleById],
  );

  const handleRun = useCallback(
    async (sampleId: string) => {
      const sample = getSampleById(sampleId);
      if (!isReady) {
        showToast(`Preview mode: ${sample?.title ?? sampleId} requires Python host`, 'info');
        setConsoleOpen(true);
        return;
      }
      try {
        const depCheck = await checkDependencies(sampleId);
        if (depCheck.ok && depCheck.needs_install && depCheck.missing?.length) {
          setDepModalSampleId(sampleId);
          setDepModalSampleTitle(sample?.title || sampleId);
          setDepModalMissing(depCheck.missing);
          setDepModalOpen(true);
          return;
        }
        const showConsole = settings.runMode === 'console';
        const result = await runSample(sampleId, { showConsole });
        if (result.ok) {
          showToast(`Demo started${showConsole ? ' (with console)' : ''}`);
          if (!showConsole) setConsoleOpen(true);
        } else if (result.error === 'MISSING_DEPENDENCIES') {
          setDepModalSampleId(sampleId);
          setDepModalSampleTitle(sample?.title || sampleId);
          setDepModalMissing(result.missing || []);
          setDepModalOpen(true);
        } else {
          showToast(result.error || 'Failed to run demo', 'error');
        }
      } catch {
        showToast('Failed to run demo', 'error');
      }
    },
    [isReady, checkDependencies, runSample, settings.runMode, getSampleById, showToast],
  );

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(modalSource);
      showToast('Source copied to clipboard');
    } catch {
      showToast('Failed to copy source', 'error');
    }
  }, [modalSource, showToast]);

  const handleOpenLink = useCallback(
    async (url: string, title?: string) => {
      if (settings.linkMode === 'webview') {
        window.open(url, title || 'AuroraView', 'width=1024,height=768,resizable=yes');
        return;
      }
      if (isReady) {
        const result = await openUrl(url);
        if (!result.ok) window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    },
    [settings.linkMode, isReady, openUrl],
  );

  const handleRetryBackend = useCallback(async () => {
    if (backendRetrying) return;
    setBackendRetrying(true);
    clearBackendError();
    try {
      const [s, c] = await Promise.all([getSamples(), getCategories()]);
      if (s.length) setSamples(s);
      if (Object.keys(c).length) setCategories(c);
      showToast('Backend reconnected');
    } catch {
      showToast('Failed to reconnect backend', 'error');
    } finally {
      setBackendRetrying(false);
    }
  }, [backendRetrying, clearBackendError, getSamples, getCategories, showToast]);

  const handleRestartBackend = useCallback(async () => {
    if (backendRestarting) return;
    setBackendRestarting(true);
    try {
      const result = await restartApp();
      if (result?.ok) showToast('Restarting application...');
      else showToast(result?.error || 'Failed to restart', 'error');
    } catch {
      showToast('Failed to restart', 'error');
    } finally {
      setBackendRestarting(false);
    }
  }, [backendRestarting, restartApp, showToast]);

  const handleToggleExtensionBridge = useCallback(
    async (enabled: boolean) => {
      if (!isReady) {
        showToast('Extension bridge toggle requires Python host', 'info');
        return;
      }
      const res = enabled
        ? await startExtensionBridge(
            settings.browserExtension.wsPort,
            settings.browserExtension.httpPort,
          )
        : await stopExtensionBridge();
      if (res.ok) {
        showToast(enabled ? 'Extension bridge started' : 'Extension bridge stopped');
        if (enabled) setExtensionStatus(await getExtensionStatus());
        else setExtensionStatus((prev) => ({ ...prev, isRunning: false, connectedClients: 0 }));
      } else {
        showToast(res.error || 'Bridge operation failed', 'error');
      }
    },
    [isReady, settings.browserExtension, startExtensionBridge, stopExtensionBridge, getExtensionStatus, showToast],
  );

  const handleOpenExtensionStore = useCallback(() => {
    void handleOpenLink(
      'https://chromewebstore.google.com/category/extensions',
      'Chrome Web Store',
    );
  }, [handleOpenLink]);

  const handleExtensionToggle = useCallback(
    async (extension: InstalledExtension, enabled: boolean) => {
      setEnabledExtensions((prev) => {
        const next = new Set(prev);
        if (enabled) next.add(extension.id);
        else next.delete(extension.id);
        return next;
      });
      try {
        const res = await setExtensionEnabled(extension.id, enabled);
        if (res.ok && res.requiresRestart) setExtensionPendingRestart(true);
      } catch {
        // Ignore
      }
      managementSetEnabled(extension.id, enabled).catch(() => {});
    },
    [setExtensionEnabled, managementSetEnabled],
  );

  const navItems = useMemo<AgentNavItem[]>(() => {
    const categoryNav: AgentNavItem[] = Object.entries(categories).map(([catId, catInfo]) => {
      const Icon = categoryIconMap[catInfo.icon] || Icons.Folder;
      return {
        id: `cat-${catId}`,
        label: catInfo.title,
        icon: <Icon size={17} />,
        badge: samplesByCategory[catId]?.length,
        active: viewMode === 'gallery' && activeCategory === catId,
        onClick: () => handleCategoryClick(catId),
      };
    });

    return [
      {
        id: 'home',
        label: 'Gallery',
        icon: <Icons.Home size={17} />,
        active: viewMode === 'gallery' && activeCategory === null,
        mobileTab: true,
        onClick: () => {
          setViewMode('gallery');
          setActiveCategory(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        },
      },
      ...categoryNav,
      {
        id: 'extensions',
        label: 'Extensions',
        icon: <Icons.Puzzle size={17} />,
        badge: displayExtensions.length || undefined,
        active: viewMode === 'extensions' || viewMode === 'extension-content',
        mobileTab: true,
        section: 'utility',
        onClick: () => setViewMode('extensions'),
      },
      {
        id: 'console',
        label: 'Console',
        icon: <Icons.Terminal size={17} />,
        active: consoleOpen,
        mobileTab: true,
        section: 'utility',
        onClick: () => setConsoleOpen((v) => !v),
      },
      {
        id: 'telemetry',
        label: 'Telemetry',
        icon: <Icons.Activity size={17} />,
        active: telemetryOpen,
        section: 'utility',
        onClick: () => setTelemetryOpen((v) => !v),
      },
      {
        id: 'settings',
        label: 'Settings',
        icon: <Icons.Settings size={17} />,
        active: settingsOpen,
        mobileTab: true,
        section: 'utility',
        onClick: () => setSettingsOpen(true),
      },
    ];
  }, [
    categories,
    samplesByCategory,
    viewMode,
    activeCategory,
    displayExtensions.length,
    consoleOpen,
    telemetryOpen,
    settingsOpen,
    handleCategoryClick,
  ]);

  const commandItems = useMemo<AgentCommandItem[]>(() => {
    const sampleCommands: AgentCommandItem[] = samples.map((s) => ({
      id: `sample-${s.id}`,
      label: s.title,
      section: 'Samples',
      detail: s.source_file,
      keywords: s.tags,
      onSelect: () => void handleViewSource(s.id),
    }));

    return [
      {
        id: 'cmd-theme',
        label: `Switch to ${uiConfig.theme === 'light' ? 'Dark' : 'Light'} Theme`,
        section: 'Appearance',
        shortcut: 'T',
        onSelect: () =>
          onUiConfigPatch({ theme: uiConfig.theme === 'light' ? 'dark' : 'light' }),
      },
      {
        id: 'cmd-settings',
        label: 'Open Settings & Appearance',
        section: 'Tools',
        shortcut: '⌘,',
        onSelect: () => setSettingsOpen(true),
      },
      {
        id: 'cmd-console',
        label: 'Toggle Process Console',
        section: 'Tools',
        onSelect: () => setConsoleOpen((v) => !v),
      },
      {
        id: 'cmd-telemetry',
        label: 'Toggle Telemetry Inspector',
        section: 'Tools',
        onSelect: () => setTelemetryOpen((v) => !v),
      },
      {
        id: 'cmd-ai',
        label: 'Toggle AI Assistant Drawer',
        section: 'AI',
        shortcut: '⌃⇧A',
        onSelect: () => setAiOpen((v) => !v),
      },
      ...sampleCommands,
    ];
  }, [samples, uiConfig.theme, onUiConfigPatch, handleViewSource]);

  return (
    <>
      <AgentAppShell
        brand={
          <button
            type="button"
            className="av-gallery-brand"
            aria-label="AuroraView Gallery Home"
            onClick={() => {
              setViewMode('gallery');
              setActiveCategory(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <img src="./auroraview-logo.png" alt="AuroraView" />
          </button>
        }
        title="AuroraView Gallery"
        subtitle="Standardized on @auroraview/agent-ui · Live Demos, Extensions & Telemetry"
        navItems={navItems}
        topBarEnd={
          <>
            <ExtensionToolbar
              extensions={displayExtensions}
              activeExtensionId={
                viewMode === 'extension-content' ? (activeSidePanelExtension?.id ?? null) : null
              }
              onExtensionClick={(id) => {
                const ext = installedExtensions.find((e) => e.id === id);
                if (!ext) return;
                setActiveSidePanelExtension(ext);
                setViewMode('extension-content');
              }}
              onManageExtensions={() => setViewMode('extensions')}
              onOpenStore={handleOpenExtensionStore}
            />
            <AgentButton
              variant="outline"
              size="sm"
              leftIcon={
                uiConfig.theme === 'light' ? <Icons.Moon size={14} /> : <Icons.Sun size={14} />
              }
              data-testid="toggle-theme-btn"
              onClick={() =>
                onUiConfigPatch({ theme: uiConfig.theme === 'light' ? 'dark' : 'light' })
              }
            >
              {uiConfig.theme === 'light' ? 'Dark' : 'Light'}
            </AgentButton>
            <AgentButton
              variant="secondary"
              size="sm"
              leftIcon={<Icons.Settings size={14} />}
              data-testid="open-settings-btn"
              onClick={() => setSettingsOpen(true)}
            >
              Settings
            </AgentButton>
            <AgentButton
              variant="primary"
              size="sm"
              leftIcon={<Icons.Sparkles size={14} />}
              data-testid="toggle-ai-drawer"
              onClick={() => setAiOpen((v) => !v)}
            >
              AI
            </AgentButton>
          </>
        }
        banner={
          backendError ? (
            <AgentAlertBanner
              tone="danger"
              icon={<Icons.AlertTriangle size={16} />}
              title="Backend Connection Error"
              description={backendError}
              onDismiss={clearBackendError}
              actions={
                <>
                  <AgentButton
                    variant="secondary"
                    size="xs"
                    loading={backendRetrying}
                    onClick={() => void handleRetryBackend()}
                  >
                    Retry
                  </AgentButton>
                  <AgentButton
                    variant="danger"
                    size="xs"
                    loading={backendRestarting}
                    onClick={() => void handleRestartBackend()}
                  >
                    Restart
                  </AgentButton>
                </>
              }
            />
          ) : null
        }
      >
        <div className="av-gallery-container">
          <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
            <AgentBreadcrumbs
              items={[
                {
                  id: 'home',
                  label: 'Gallery',
                  onClick: () => {
                    setViewMode('gallery');
                    setActiveCategory(null);
                  },
                },
                ...(viewMode === 'extensions'
                  ? [{ id: 'extensions', label: 'Extensions' }]
                  : viewMode === 'extension-content' && activeSidePanelExtension
                    ? [
                        { id: 'extensions', label: 'Extensions', onClick: () => setViewMode('extensions') },
                        { id: activeSidePanelExtension.id, label: activeSidePanelExtension.name },
                      ]
                    : activeCategory && categories[activeCategory]
                      ? [{ id: activeCategory, label: categories[activeCategory].title }]
                      : [{ id: 'all', label: 'All Samples' }]),
              ]}
            />
            <div className="av-gallery-toolbar-row">
              <AgentBadge tone={isReady ? 'success' : 'info'} dot>
                {isReady ? 'Python Host Live' : 'Standalone Preview'}
              </AgentBadge>
              <AgentButton
                variant="ghost"
                size="xs"
                leftIcon={<Icons.Search size={13} />}
                onClick={() => setPaletteOpen(true)}
              >
                ⌘K Jump
              </AgentButton>
            </div>
          </div>

          {viewMode === 'gallery' && (
            <>
              <AgentMetricGrid
                items={[
                  {
                    id: 'samples',
                    label: 'Interactive Samples',
                    value: samples.length,
                    delta: `${Object.keys(categories).length} categories`,
                    deltaTone: 'neutral',
                  },
                  {
                    id: 'host',
                    label: 'Bridge Status',
                    value: isReady ? 'Connected' : 'Web Preview',
                    delta: settings.runMode,
                    deltaTone: isReady ? 'positive' : 'neutral',
                  },
                  {
                    id: 'ext',
                    label: 'Extensions',
                    value: displayExtensions.length,
                    delta: developerMode ? 'Dev Mode' : 'Standard',
                    deltaTone: 'neutral',
                  },
                ]}
              />

              <QuickLinks onCategoryClick={handleCategoryClick} onOpenLink={handleOpenLink} />

              <div className="av-gallery-filter-stack">
                <SearchBar value={searchQuery} onChange={setSearchQuery} />
                <TagFilter
                  selectedTags={selectedTags}
                  onTagToggle={handleTagToggle}
                  onClear={() => setSelectedTags(new Set())}
                  counts={tagCounts}
                />
              </div>

              {filteredSamples ? (
                <section aria-label="Filtered samples" className="av-gallery-section-stack">
                  <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
                    <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
                      {searchQuery ? 'Search Results' : 'Filtered Results'} ({filteredSamples.length})
                    </h2>
                    <AgentButton
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedTags(new Set());
                      }}
                    >
                      Reset
                    </AgentButton>
                  </div>
                  {filteredSamples.length > 0 ? (
                    <div className="av-gallery-sample-grid">
                      {filteredSamples.map((sample) => (
                        <SampleCard
                          key={sample.id}
                          sample={sample}
                          onViewSource={handleViewSource}
                          onRun={handleRun}
                        />
                      ))}
                    </div>
                  ) : (
                    <AgentEmptyState
                      icon={<Icons.SearchX size={22} />}
                      title="No samples found"
                      description="Try clearing your search query or selecting fewer tags."
                      action={
                        <AgentButton
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedTags(new Set());
                          }}
                        >
                          Clear Search & Filters
                        </AgentButton>
                      }
                    />
                  )}
                </section>
              ) : (
                <div className="av-gallery-section-stack">
                  {Object.entries(categories).map(([catId, catInfo]) => {
                    const catSamples = samplesByCategory[catId];
                    if (!catSamples || catSamples.length === 0) return null;
                    return (
                      <CategorySection
                        key={catId}
                        categoryId={catId}
                        category={catInfo}
                        samples={catSamples}
                        onViewSource={handleViewSource}
                        onRun={handleRun}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}

          {viewMode === 'extensions' && (
            <ExtensionPanel
              extensions={displayExtensions}
              pendingRestart={extensionPendingRestart}
              onInstallExtension={async (path) => {
                if (!isReady) return { ok: false, error: 'Requires Python host' };
                const res = await installToWebView(path);
                if (res.ok && res.requiresRestart) setExtensionPendingRestart(true);
                return res;
              }}
              onInstallFromUrl={async (url) => {
                if (!isReady) return { ok: false, error: 'Requires Python host' };
                const res = await installExtensionFromUrl(url);
                const ok = Boolean(res?.ok || res?.success);
                if (ok && res?.requiresRestart) setExtensionPendingRestart(true);
                return { ok, message: res?.message, error: res?.error, requiresRestart: res?.requiresRestart };
              }}
              onRemoveExtension={async (id) => {
                if (!isReady) return { ok: false, error: 'Requires Python host' };
                const res = await removeWebViewExtension(id);
                if (res.ok) setExtensionPendingRestart(true);
                return res;
              }}
              onOpenExtensionsDir={async () => {
                if (isReady) await openExtensionsDir();
                else showToast('Extensions folder requires native host', 'info');
              }}
              onRestartApp={async () => {
                if (isReady) await restartApp();
                else showToast('Restart requires native host', 'info');
              }}
              onRefresh={refreshExtensions}
              onOpenSidePanel={async (ext) => {
                setActiveSidePanelExtension(ext);
                setViewMode('extension-content');
                if (isReady) await openSidePanel(ext.id).catch(() => {});
              }}
              onOpenPopup={async (ext) => {
                setActiveSidePanelExtension(ext);
                setViewMode('extension-content');
                if (isReady) await openSidePanel(ext.id).catch(() => {});
              }}
              onToggleExtension={handleExtensionToggle}
              onOpenStore={handleOpenExtensionStore}
              onOpenOptions={(ext) => {
                if (ext.optionsUrl) window.open(ext.optionsUrl, `${ext.name} Options`, 'width=800,height=600');
              }}
              onViewPermissions={async (ext) => {
                const warnings = isReady ? await managementGetPermissionWarnings(ext.id) : ext.permissions ?? [];
                showToast(
                  warnings.length > 0
                    ? `${ext.name}: ${warnings.join(', ')}`
                    : `${ext.name} has no special permission warnings.`,
                  'info',
                );
              }}
              developerMode={developerMode}
              onToggleDeveloperMode={setDeveloperMode}
            />
          )}

          {viewMode === 'extension-content' && activeSidePanelExtension && (
            <div className="av-gallery-section-stack">
              <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
                <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                  {activeSidePanelExtension.name}
                </h2>
                <AgentButton
                  variant="outline"
                  size="sm"
                  leftIcon={<Icons.ArrowLeft size={14} />}
                  onClick={async () => {
                    const id = activeSidePanelExtension.id;
                    setViewMode('gallery');
                    setActiveSidePanelExtension(null);
                    if (isReady) await closeSidePanel(id).catch(() => {});
                  }}
                >
                  Back to Gallery
                </AgentButton>
              </div>
              <div className="av-gallery-ext-frame">
                <ExtensionContent
                  extensionId={activeSidePanelExtension.id}
                  extensionName={activeSidePanelExtension.name}
                  extensionPath={activeSidePanelExtension.path}
                  sidePanelPath={
                    activeSidePanelExtension.sidePanelPath ||
                    activeSidePanelExtension.popupPath ||
                    'sidepanel.html'
                  }
                  onOpenInBrowser={handleOpenLink}
                />
              </div>
            </div>
          )}

          <Footer />
        </div>
      </AgentAppShell>

      <SourceModal
        isOpen={modalOpen}
        title={modalTitle}
        source={modalSource}
        onClose={() => setModalOpen(false)}
        onCopy={handleCopy}
        onRun={() => currentSampleId && void handleRun(currentSampleId)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        settings={settings}
        extensionStatus={extensionStatus}
        uiConfig={uiConfig}
        onUiConfigChange={onUiConfigPatch}
        onUiConfigReset={onUiConfigReset}
        onClose={() => setSettingsOpen(false)}
        onSave={setSettings}
        onToggleExtension={handleToggleExtensionBridge}
        onOpenExtensionStore={handleOpenExtensionStore}
        onInstallExtension={async (path, browser) => {
          if (isReady) await installExtension(path, browser);
        }}
        onInstallToWebView={async (path) =>
          isReady ? installToWebView(path) : { ok: false, error: 'Requires Python host' }
        }
        onOpenExtensionsDir={async () => {
          if (isReady) await openExtensionsDir();
        }}
        onRestartApp={async () => {
          if (isReady) await restartApp();
        }}
      />

      <ProcessConsole
        isOpen={consoleOpen}
        onClose={() => setConsoleOpen(false)}
        onKillProcess={async (pid) => {
          if (!isReady) return;
          const res = await killProcess(pid);
          showToast(res.ok ? `Process ${pid} terminated` : res.error || 'Kill failed', res.ok ? 'success' : 'error');
        }}
      />

      <TelemetryPanel
        isOpen={telemetryOpen}
        onClose={() => setTelemetryOpen(false)}
        pollIntervalMs={settings.telemetryPollMs}
        getTelemetry={getTelemetry}
      />

      <DependencyModal
        isOpen={depModalOpen}
        sampleId={depModalSampleId}
        sampleTitle={depModalSampleTitle}
        missing={depModalMissing}
        onInstall={async (id) => {
          if (isReady) await installDependencies(id);
        }}
        onCancel={() => setDepModalOpen(false)}
        onCancelInstall={cancelInstallation}
        onComplete={async () => {
          setDepModalOpen(false);
          if (depModalSampleId) await handleRun(depModalSampleId);
        }}
      />

      <AISidebar open={aiOpen} onOpenChange={setAiOpen} />

      <AgentCommandPalette
        open={paletteOpen}
        items={commandItems}
        placeholder="Jump to sample, tool drawer, or theme..."
        onClose={() => setPaletteOpen(false)}
      />
    </>
  );
}

function App() {
  const [uiConfig, setUiConfig] = useState<Partial<AgentUiConfig>>(loadInitialUiConfig);

  const handlePatch = useCallback((patch: Partial<AgentUiConfig>) => {
    setUiConfig((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(UI_CONFIG_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    const reset = { ...AGENT_DEFAULT_UI_CONFIG, palette: 'cool' as const };
    setUiConfig(reset);
    try {
      localStorage.removeItem(UI_CONFIG_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <AgentOverlayProvider>
      <AgentThemeProvider config={uiConfig}>
        <AgentToastProvider>
          <GalleryWorkspace
            uiConfig={uiConfig}
            onUiConfigPatch={handlePatch}
            onUiConfigReset={handleReset}
          />
        </AgentToastProvider>
      </AgentThemeProvider>
    </AgentOverlayProvider>
  );
}

export default App;
