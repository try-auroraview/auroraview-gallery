import { useState, useMemo } from 'react';
import {
  AgentBadge,
  AgentButton,
  AgentCard,
  AgentDrawer,
  AgentEmptyState,
  AgentProgressBar,
  AgentTabs,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

export type DownloadState = 'pending' | 'downloading' | 'paused' | 'completed' | 'failed' | 'cancelled';

export interface DownloadItem {
  id: string;
  url: string;
  filename: string;
  path?: string;
  size?: number;
  downloadedBytes: number;
  state: DownloadState;
  error?: string;
  startedAt: string;
  completedAt?: string;
  speed?: number;
}

interface DownloadsPanelProps {
  downloads: DownloadItem[];
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onOpenFile: (id: string) => void;
  onOpenFolder: (id: string) => void;
  onClearCompleted: () => void;
  onClose: () => void;
  open?: boolean;
  className?: string;
}

export function DownloadsPanel({
  downloads,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onRemove,
  onOpenFile,
  onOpenFolder,
  onClearCompleted,
  onClose,
  open = true,
  className,
}: DownloadsPanelProps) {
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    if (filter === 'active') return downloads.filter((d) => ['pending', 'downloading', 'paused'].includes(d.state));
    if (filter === 'completed') return downloads.filter((d) => d.state === 'completed');
    return downloads;
  }, [downloads, filter]);

  return (
    <AgentDrawer
      open={open}
      onClose={onClose}
      side="right"
      title="Downloads"
      description={`${downloads.length} transfer item(s)`}
      className={className}
      footer={
        <AgentButton variant="outline" size="sm" onClick={onClearCompleted}>
          Clear Completed
        </AgentButton>
      }
    >
      <div className="av-gallery-section-stack">
        <AgentTabs
          value={filter}
          onChange={setFilter}
          variant="segmented"
          items={[
            { id: 'all', label: 'All', badge: downloads.length },
            { id: 'active', label: 'Active' },
            { id: 'completed', label: 'Done' },
          ]}
        />
        {filtered.length === 0 ? (
          <AgentEmptyState
            icon={<Icons.Download size={20} />}
            title="No downloads"
            description="Downloaded files and assets will appear here."
            compact
          />
        ) : (
          filtered.map((item) => {
            const pct = item.size ? Math.round((item.downloadedBytes / item.size) * 100) : 0;
            return (
              <AgentCard
                key={item.id}
                title={item.filename}
                subtitle={item.error || item.url}
                badge={
                  <AgentBadge
                    tone={
                      item.state === 'completed'
                        ? 'success'
                        : item.state === 'failed'
                          ? 'danger'
                          : 'info'
                    }
                  >
                    {item.state}
                  </AgentBadge>
                }
                footer={
                  <div className="av-gallery-toolbar-row">
                    {item.state === 'downloading' && (
                      <AgentButton variant="outline" size="xs" onClick={() => onPause(item.id)}>
                        Pause
                      </AgentButton>
                    )}
                    {item.state === 'paused' && (
                      <AgentButton variant="primary" size="xs" onClick={() => onResume(item.id)}>
                        Resume
                      </AgentButton>
                    )}
                    {item.state === 'completed' && (
                      <>
                        <AgentButton variant="primary" size="xs" onClick={() => onOpenFile(item.id)}>
                          Open
                        </AgentButton>
                        <AgentButton variant="outline" size="xs" onClick={() => onOpenFolder(item.id)}>
                          Folder
                        </AgentButton>
                      </>
                    )}
                    {item.state === 'failed' && (
                      <AgentButton variant="secondary" size="xs" onClick={() => onRetry(item.id)}>
                        Retry
                      </AgentButton>
                    )}
                    {['pending', 'downloading', 'paused'].includes(item.state) ? (
                      <AgentButton variant="danger" size="xs" onClick={() => onCancel(item.id)}>
                        Cancel
                      </AgentButton>
                    ) : (
                      <AgentButton variant="ghost" size="xs" onClick={() => onRemove(item.id)}>
                        Remove
                      </AgentButton>
                    )}
                  </div>
                }
              >
                {item.state === 'downloading' && (
                  <AgentProgressBar value={pct} showValue tone="info" size="sm" />
                )}
              </AgentCard>
            );
          })
        )}
      </div>
    </AgentDrawer>
  );
}
