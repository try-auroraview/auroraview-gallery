import {
  AgentBadge,
  AgentButton,
  AgentCard,
  AgentSwitch,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import type { InstalledExtension } from './ExtensionPanel';

interface ExtensionCardProps {
  extension: InstalledExtension;
  onDetails: () => void;
  onToggle?: (extension: InstalledExtension, enabled: boolean) => Promise<void>;
  onRemove?: (id: string) => Promise<void>;
  onOpenSidePanel?: (extension: InstalledExtension) => void;
  onOpenPopup?: (extension: InstalledExtension) => void;
  onOpenOptions?: (extension: InstalledExtension) => void;
}

export function ExtensionCard({
  extension,
  onDetails,
  onToggle,
  onRemove,
  onOpenSidePanel,
}: ExtensionCardProps) {
  const isEnabled = extension.enabled !== false;
  const permCount = (extension.permissions?.length ?? 0) + (extension.hostPermissions?.length ?? 0);

  return (
    <AgentCard
      icon={<Icons.Puzzle size={18} />}
      iconTone={isEnabled ? 'accent' : 'neutral'}
      title={extension.name}
      subtitle={extension.description || 'No description provided'}
      badge={
        <AgentBadge tone={isEnabled ? 'success' : 'neutral'} dot>
          v{extension.version}
        </AgentBadge>
      }
      actions={
        onToggle ? (
          <AgentSwitch
            checked={isEnabled}
            size="sm"
            ariaLabel={`Toggle ${extension.name}`}
            onChange={(next) => {
              void onToggle(extension, next);
            }}
          />
        ) : undefined
      }
      footer={
        <>
          <div className="av-gallery-tags-row">
            <AgentBadge tone="neutral" variant="outline">
              {permCount} permission{permCount === 1 ? '' : 's'}
            </AgentBadge>
            {extension.installType === 'development' && (
              <AgentBadge tone="warn" variant="subtle">
                Dev
              </AgentBadge>
            )}
          </div>
          <div className="av-gallery-toolbar-row">
            {extension.hasSidePanel && onOpenSidePanel && (
              <AgentButton
                variant="subtle"
                size="xs"
                leftIcon={<Icons.PanelRight size={13} />}
                onClick={() => onOpenSidePanel(extension)}
              >
                Open
              </AgentButton>
            )}
            <AgentButton variant="outline" size="xs" onClick={onDetails}>
              Details
            </AgentButton>
            {onRemove && (
              <AgentButton
                variant="danger"
                size="xs"
                onClick={() => {
                  void onRemove(extension.id);
                }}
              >
                Remove
              </AgentButton>
            )}
          </div>
        </>
      }
    >
      <div
        style={{
          fontSize: '0.72rem',
          fontFamily: 'var(--av-agent-font-mono, monospace)',
          color: 'var(--av-agent-muted, #b0b0b8)',
          overflowWrap: 'anywhere',
        }}
      >
        ID: {extension.id}
      </div>
    </AgentCard>
  );
}
