import { AgentBadge, AgentIconButton } from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import type { InstalledExtension } from './ExtensionPanel';

interface ExtensionToolbarProps {
  extensions: InstalledExtension[];
  activeExtensionId: string | null;
  onExtensionClick: (id: string) => void;
  onManageExtensions: () => void;
  onOpenStore: () => void;
}

export function ExtensionToolbar({
  extensions,
  activeExtensionId,
  onExtensionClick,
  onManageExtensions,
  onOpenStore,
}: ExtensionToolbarProps) {
  const activeExtensions = extensions.filter((e) => e.enabled && e.hasSidePanel);

  return (
    <div className="av-gallery-toolbar-row" role="toolbar" aria-label="Extensions toolbar">
      {activeExtensions.map((ext) => (
        <AgentIconButton
          key={ext.id}
          icon={<Icons.Puzzle size={15} />}
          label={ext.name}
          active={activeExtensionId === ext.id}
          variant="subtle"
          size="sm"
          onClick={() => onExtensionClick(ext.id)}
        />
      ))}
      {activeExtensions.length > 0 && (
        <AgentBadge tone="neutral" variant="outline" size="sm">
          {activeExtensions.length}
        </AgentBadge>
      )}
      <AgentIconButton
        icon={<Icons.Store size={15} />}
        label="Chrome Web Store"
        variant="ghost"
        size="sm"
        onClick={onOpenStore}
      />
      <AgentIconButton
        icon={<Icons.Puzzle size={15} />}
        label="Manage Extensions"
        variant="ghost"
        size="sm"
        onClick={onManageExtensions}
      />
    </div>
  );
}
