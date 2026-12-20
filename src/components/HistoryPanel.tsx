import { useState, useMemo } from 'react';
import {
  AgentBadge,
  AgentButton,
  AgentCard,
  AgentDrawer,
  AgentEmptyState,
  AgentSearchInput,
} from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  visitCount: number;
  lastVisit: string;
  favicon?: string;
}

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onEntryClick: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
  open?: boolean;
  className?: string;
}

export function HistoryPanel({
  entries,
  onEntryClick,
  onDeleteEntry,
  onClearAll,
  onClose,
  open = true,
  className,
}: HistoryPanelProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) => e.title.toLowerCase().includes(q) || e.url.toLowerCase().includes(q),
    );
  }, [entries, query]);

  return (
    <AgentDrawer
      open={open}
      onClose={onClose}
      side="right"
      title="Browsing History"
      description={`${entries.length} recorded visit(s)`}
      className={className}
      footer={
        <AgentButton variant="danger" size="sm" onClick={onClearAll}>
          Clear History
        </AgentButton>
      }
    >
      <div className="av-gallery-section-stack">
        <AgentSearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search history..."
        />
        {filtered.length === 0 ? (
          <AgentEmptyState
            icon={<Icons.History size={20} />}
            title="No history entries"
            description="Visited pages in embedded browser sessions appear here."
            compact
          />
        ) : (
          filtered.map((entry) => (
            <AgentCard
              key={entry.id}
              interactive
              title={entry.title}
              subtitle={entry.url}
              badge={<AgentBadge tone="neutral">{entry.visitCount}×</AgentBadge>}
              onClick={() => onEntryClick(entry)}
              actions={
                <AgentButton
                  variant="ghost"
                  size="xs"
                  onClick={() => onDeleteEntry(entry.id)}
                >
                  Delete
                </AgentButton>
              }
            />
          ))
        )}
      </div>
    </AgentDrawer>
  );
}
