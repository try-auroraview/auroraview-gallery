import {
  AgentBadge,
  AgentBreadcrumbs,
  AgentButton,
  AgentCard,
  AgentKeyValueList,
  AgentSwitch,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';
import type { InstalledExtension } from './ExtensionPanel';

interface ExtensionDetailProps {
  extension: InstalledExtension;
  onBack: () => void;
  onToggle?: (extension: InstalledExtension, enabled: boolean) => Promise<void>;
  onRemove?: (id: string) => Promise<void>;
  onOpenSidePanel?: (extension: InstalledExtension) => void;
  onOpenOptions?: (extension: InstalledExtension) => void;
  onViewPermissions?: (extension: InstalledExtension) => void;
}

export function ExtensionDetail({
  extension,
  onBack,
  onToggle,
  onRemove,
  onOpenSidePanel,
  onOpenOptions,
  onViewPermissions,
}: ExtensionDetailProps) {
  const isEnabled = extension.enabled !== false;

  return (
    <div className="av-gallery-section-stack">
      <AgentBreadcrumbs
        items={[
          { id: 'extensions', label: 'Extensions', onClick: onBack },
          { id: extension.id, label: extension.name },
        ]}
      />

      <AgentCard
        icon={<Icons.Puzzle size={20} />}
        iconTone={isEnabled ? 'accent' : 'neutral'}
        title={extension.name}
        subtitle={extension.description || 'No description provided'}
        badge={
          <AgentBadge tone={isEnabled ? 'success' : 'neutral'} dot>
            {isEnabled ? 'Enabled' : 'Disabled'} · v{extension.version}
          </AgentBadge>
        }
        actions={
          <div className="av-gallery-toolbar-row">
            {onToggle && (
              <AgentSwitch
                checked={isEnabled}
                label="Enabled"
                onChange={(next) => {
                  void onToggle(extension, next);
                }}
              />
            )}
            <AgentButton
              variant="outline"
              size="sm"
              leftIcon={<Icons.ArrowLeft size={14} />}
              onClick={onBack}
            >
              Back
            </AgentButton>
          </div>
        }
        footer={
          <div className="av-gallery-toolbar-row">
            {extension.hasSidePanel && onOpenSidePanel && (
              <AgentButton
                variant="primary"
                size="sm"
                leftIcon={<Icons.PanelRight size={14} />}
                onClick={() => onOpenSidePanel(extension)}
              >
                Open Side Panel
              </AgentButton>
            )}
            {extension.optionsUrl && onOpenOptions && (
              <AgentButton
                variant="secondary"
                size="sm"
                leftIcon={<Icons.Settings size={14} />}
                onClick={() => onOpenOptions(extension)}
              >
                Options
              </AgentButton>
            )}
            {onViewPermissions && (
              <AgentButton
                variant="outline"
                size="sm"
                leftIcon={<Icons.ShieldCheck size={14} />}
                onClick={() => onViewPermissions(extension)}
              >
                Audit Permissions
              </AgentButton>
            )}
            {onRemove && (
              <AgentButton
                variant="danger"
                size="sm"
                leftIcon={<Icons.Trash2 size={14} />}
                onClick={() => {
                  void onRemove(extension.id);
                }}
              >
                Remove
              </AgentButton>
            )}
          </div>
        }
      />

      <AgentKeyValueList
        items={[
          { label: 'Extension ID', value: extension.id, mono: true },
          { label: 'Version', value: extension.version, mono: true },
          { label: 'Install Source', value: extension.installType ?? 'normal' },
          { label: 'Install Path', value: extension.path || 'Managed WebView2 profile', mono: true },
          {
            label: 'Permissions',
            value:
              extension.permissions && extension.permissions.length > 0
                ? extension.permissions.join(', ')
                : 'None declared',
          },
        ]}
      />
    </div>
  );
}
