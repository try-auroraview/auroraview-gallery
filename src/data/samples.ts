// Sample definitions for the AuroraView Gallery
// In native AuroraView host mode, samples & categories are loaded dynamically
// from Python via api.get_samples() and api.get_categories().
// Standalone/web mode uses this curated fallback catalog so Gallery remains
// fully interactive and testable across Desktop, Mobile, Tablet, and CI.

export interface Sample {
  id: string;
  title: string;
  category: string;
  description: string;
  icon: string;
  source_file: string;
  tags?: string[];
}

export interface Category {
  title: string;
  icon: string;
  description: string;
}

export const TAGS = [
  'beginner',
  'advanced',
  'window',
  'events',
  'qt',
  'standalone',
  'ui',
  'api',
  'effects',
  'browser',
  'ai',
] as const;

export type Tag = (typeof TAGS)[number];

export const CATEGORIES: Record<string, Category> = {
  getting_started: {
    title: 'Getting Started',
    icon: 'rocket',
    description: 'Quick start examples and basic usage patterns',
  },
  api_patterns: {
    title: 'API Patterns',
    icon: 'code',
    description: 'Different ways to use the AuroraView IPC and event API',
  },
  browser_features: {
    title: 'Browser & Tabs',
    icon: 'globe',
    description: 'Multi-tab browser, bookmarks, history, and navigation',
  },
  window_features: {
    title: 'Window Features',
    icon: 'layout',
    description: 'Window styles, acrylic/mica effects, and floating panels',
  },
  desktop_features: {
    title: 'Desktop Features',
    icon: 'monitor',
    description: 'File dialogs, shell commands, and native OS integration',
  },
  dcc_integration: {
    title: 'DCC Integration',
    icon: 'box',
    description: 'Maya, Houdini, Blender, 3ds Max, and Unreal Engine panels',
  },
  ai_agent: {
    title: 'AI Agent',
    icon: 'brain',
    description: 'AI-powered assistant panels, streaming chat, and MCP tools',
  },
};

export const SAMPLES: Sample[] = [
  {
    id: 'simple_decorator',
    title: 'Simple Decorator API',
    category: 'getting_started',
    description: 'Expose Python functions to JavaScript with @webview.bind_call in 15 lines of code.',
    icon: 'wand-2',
    source_file: 'examples/simple_decorator.py',
    tags: ['beginner', 'api', 'standalone'],
  },
  {
    id: 'dynamic_binding',
    title: 'Bidirectional Event Bridge',
    category: 'api_patterns',
    description: 'Push real-time Python telemetry events into React with typed @auroraview/sdk hooks.',
    icon: 'link',
    source_file: 'examples/dynamic_binding.py',
    tags: ['api', 'events', 'ui'],
  },
  {
    id: 'floating_panel',
    title: 'Floating Translucent Tool Panel',
    category: 'window_features',
    description: 'Frameless always-on-top panel with native drag region and Acrylic/Mica blur.',
    icon: 'layers',
    source_file: 'examples/floating_panel.py',
    tags: ['window', 'effects', 'ui'],
  },
  {
    id: 'multi_tab_browser',
    title: 'Embedded Multi-Tab Browser',
    category: 'browser_features',
    description: 'Full browser shell with tab bar, address bar, bookmarks, history, and WebView2 zoom.',
    icon: 'globe',
    source_file: 'examples/multi_tab_browser.py',
    tags: ['browser', 'ui', 'advanced'],
  },
  {
    id: 'desktop_file_picker',
    title: 'Native File Dialog & Drag-Drop',
    category: 'desktop_features',
    description: 'Open OS file/folder pickers and receive full native paths from WebView2 drops.',
    icon: 'folder',
    source_file: 'examples/desktop_file_picker.py',
    tags: ['standalone', 'events', 'beginner'],
  },
  {
    id: 'maya_qt_dock',
    title: 'Maya / Houdini Qt Dockable Panel',
    category: 'dcc_integration',
    description: 'Embed a live React + @auroraview/agent-ui dock panel inside Maya, Houdini, or Nuke.',
    icon: 'box',
    source_file: 'examples/maya_qt_dock.py',
    tags: ['qt', 'advanced', 'ui'],
  },
  {
    id: 'blender_agent_copilot',
    title: 'Blender AI Agent Copilot',
    category: 'ai_agent',
    description: 'Stream LLM responses, tool approvals, and viewport comparisons with @auroraview/agent-ui.',
    icon: 'zap',
    source_file: 'examples/blender_agent_copilot.py',
    tags: ['ai', 'advanced', 'ui'],
  },
  {
    id: 'system_tray_notifications',
    title: 'System Tray & Live Notifications',
    category: 'desktop_features',
    description: 'Minimize to OS tray with contextual menus and non-intrusive toast notifications.',
    icon: 'bell',
    source_file: 'examples/system_tray_notifications.py',
    tags: ['window', 'standalone', 'events'],
  },
];

export const FALLBACK_SOURCES: Record<string, string> = {
  simple_decorator: `from auroraview import WebView

webview = WebView(title="AuroraView Quickstart", width=960, height=640)

@webview.bind_call("api.greet")
def greet(name: str = "Artist") -> dict:
    return {"ok": True, "message": f"Hello {name} from Python!"}

if __name__ == "__main__":
    webview.load_html("<h1>AuroraView Ready</h1>")
    webview.show()
`,
  floating_panel: `from auroraview import WebView

panel = WebView(
    title="Floating Tool Panel",
    width=420,
    height=680,
    frame=False,
    transparent=True,
    always_on_top=True,
)

@panel.bind_call("api.set_opacity")
def set_opacity(value: float) -> dict:
    return {"ok": True, "opacity": max(0.2, min(1.0, value))}

panel.show()
`,
  blender_agent_copilot: `from auroraview import WebView

copilot = WebView(
    title="DCC Agent Copilot",
    width=440,
    height=820,
)

@copilot.bind_call("api.list_scene_objects")
def list_scene_objects() -> list[dict]:
    return [
        {"name": "Hero_Character_Mesh", "type": "MESH", "verts": 18420},
        {"name": "Studio_Key_Light", "type": "LIGHT", "energy": 650},
    ]

copilot.show()
`,
};

export function getFallbackSource(sample: Sample): string {
  return (
    FALLBACK_SOURCES[sample.id] ??
    `# ${sample.title} (${sample.source_file})\nfrom auroraview import WebView\n\nwebview = WebView(title=${JSON.stringify(sample.title)})\nwebview.show()\n`
  );
}

export function getSamplesByCategory(samples: Sample[] = SAMPLES): Record<string, Sample[]> {
  const result: Record<string, Sample[]> = {};
  for (const sample of samples) {
    if (!result[sample.category]) {
      result[sample.category] = [];
    }
    result[sample.category].push(sample);
  }
  return result;
}

export function getSampleById(id: string, samples: Sample[] = SAMPLES): Sample | undefined {
  return samples.find((s) => s.id === id);
}
