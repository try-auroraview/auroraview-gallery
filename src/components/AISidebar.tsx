import { useEffect, useMemo, useState } from 'react';
import {
  AgentAlertBanner,
  AgentBadge,
  AgentButton,
  AgentCollapsibleSection,
  AgentDrawer,
  AgentOptionPicker,
  AgentPresenceStatus,
  AgentPromptSuggestions,
  AgentThread,
  type AgentMessage,
  type AgentOptionItem,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import { useAIAgent } from '../hooks/useAIAgent';

interface AISidebarProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const STARTER_PROMPTS = [
  { id: 'explain', label: 'Explain WebView2 IPC', prompt: 'How does @webview.bind_call work in AuroraView?' },
  { id: 'dcc', label: 'DCC Dock Setup', prompt: 'Show me how to embed an AuroraView panel inside Maya or Blender.' },
  { id: 'ui', label: 'UI Audit Standard', prompt: 'How do I verify mobile & desktop UI consistency with AV-UI-STD?' },
];

export function AISidebar({ open: controlledOpen, onOpenChange }: AISidebarProps) {
  const {
    isOpen: hookOpen,
    isLoading,
    messages,
    currentModel,
    availableModels,
    tools,
    error,
    isStreaming,
    streamingContent,
    isReady,
    toggleSidebar,
    setIsOpen,
    sendMessage,
    changeModel,
    clearSession,
    refreshTools,
  } = useAIAgent();

  const [localPreviewMessages, setLocalPreviewMessages] = useState<AgentMessage[]>([]);

  const isOpen = controlledOpen ?? hookOpen;
  const setOpen = (next: boolean) => {
    setIsOpen(next);
    onOpenChange?.(next);
  };

  // Global shortcut: Ctrl+Shift+A
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'A') {
        e.preventDefault();
        if (onOpenChange) onOpenChange(!isOpen);
        else toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onOpenChange, toggleSidebar]);

  const modelOptions = useMemo<AgentOptionItem[]>(() => {
    if (availableModels.length === 0) {
      return [
        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', group: 'Google', description: 'Preview model' },
        { id: 'claude-sonnet', label: 'Claude Sonnet', group: 'Anthropic', description: 'Preview model' },
      ];
    }
    return availableModels.map((m) => ({
      id: m.id,
      label: m.name,
      group: m.provider.toUpperCase(),
      description: m.description,
      disabled: !m.available,
    }));
  }, [availableModels]);

  const threadMessages = useMemo<AgentMessage[]>(() => {
    if (isReady) {
      return messages.map((m) => ({
        id: m.id,
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content,
      }));
    }
    return localPreviewMessages;
  }, [isReady, messages, localPreviewMessages]);

  const handleSend = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (isReady) {
      await sendMessage(trimmed);
      return;
    }
    const now = Date.now();
    setLocalPreviewMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: 'user', content: trimmed },
      {
        id: `a-${now}`,
        role: 'assistant',
        content: `Preview response for "${trimmed}". Launch Gallery via Python to connect the live AuroraView AI Agent bridge and MCP tools.`,
      },
    ]);
  };

  return (
    <AgentDrawer
      open={isOpen}
      onClose={() => setOpen(false)}
      side="right"
      width="27rem"
      title="AuroraView AI Assistant"
      description="Powered by @auroraview/agent-ui AgentThread · Shortcut Ctrl+Shift+A"
    >
      <div className="av-gallery-ai-body">
        <div className="av-gallery-inline-row" style={{ justifyContent: 'space-between' }}>
          <AgentPresenceStatus
            phase={isStreaming || isLoading ? 'thinking' : isReady ? 'idle' : 'idle'}
            detail={isReady ? 'Bridge Connected' : 'Standalone Preview'}
          />
          <div className="av-gallery-toolbar-row">
            <AgentOptionPicker
              items={modelOptions}
              selectedId={currentModel || modelOptions[0]?.id || 'gemini-2.5-pro'}
              onSelect={(item) => void changeModel(item.id)}
              searchPlaceholder="Filter models..."
            />
            <AgentButton
              variant="ghost"
              size="sm"
              leftIcon={<Icons.Trash2 size={14} />}
              onClick={() => {
                clearSession();
                setLocalPreviewMessages([]);
              }}
            >
              Clear
            </AgentButton>
          </div>
        </div>

        <AgentCollapsibleSection
          title="Discovered Tools"
          icon={<Icons.Wrench size={14} />}
          count={tools.length}
          defaultOpen={false}
          actions={
            <AgentButton variant="ghost" size="xs" onClick={refreshTools}>
              Refresh
            </AgentButton>
          }
        >
          {tools.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--av-agent-muted, #b0b0b8)' }}>
              No live host tools discovered yet.
            </p>
          ) : (
            <div className="av-gallery-tags-row">
              {tools.map((tool) => (
                <AgentBadge key={tool.name} tone="info" variant="outline">
                  {tool.name}
                </AgentBadge>
              ))}
            </div>
          )}
        </AgentCollapsibleSection>

        {error && (
          <AgentAlertBanner tone="danger" title="Agent Error" description={error} />
        )}

        {threadMessages.length === 0 && !isStreaming && (
          <AgentPromptSuggestions
            suggestions={STARTER_PROMPTS}
            onSelect={(item) => void handleSend(item.prompt)}
          />
        )}

        <div className="av-gallery-ai-thread">
          <AgentThread
            messages={threadMessages}
            enabled
            pending={
              isStreaming || isLoading
                ? {
                    key: 'streaming-turn',
                    input: '',
                    text: streamingContent || 'Thinking...',
                  }
                : undefined
            }
            onSend={handleSend}
            labels={{
              placeholder: isReady
                ? 'Ask about AuroraView samples or APIs...'
                : 'Try a preview prompt...',
            }}
          />
        </div>
      </div>
    </AgentDrawer>
  );
}

export default AISidebar;
