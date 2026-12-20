import { AgentButton } from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
}

interface BookmarksBarProps {
  bookmarks: BookmarkItem[];
  onBookmarkClick: (bookmark: BookmarkItem) => void;
  onAddBookmark?: () => void;
  className?: string;
}

export function BookmarksBar({
  bookmarks,
  onBookmarkClick,
  onAddBookmark,
  className,
}: BookmarksBarProps) {
  return (
    <nav aria-label="Bookmarks" className={`av-gallery-toolbar-row ${className ?? ''}`}>
      {bookmarks.map((bm) => (
        <AgentButton
          key={bm.id}
          variant="ghost"
          size="xs"
          leftIcon={<Icons.Bookmark size={12} />}
          onClick={() => onBookmarkClick(bm)}
        >
          {bm.title}
        </AgentButton>
      ))}
      {onAddBookmark && (
        <AgentButton
          variant="subtle"
          size="xs"
          leftIcon={<Icons.Plus size={12} />}
          onClick={onAddBookmark}
        >
          Add
        </AgentButton>
      )}
    </nav>
  );
}
