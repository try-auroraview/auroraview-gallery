import { TAGS, type Tag } from '../data/samples';
import * as Icons from 'lucide-react';

interface TagFilterProps {
  selectedTags: Set<Tag>;
  onTagToggle: (tag: Tag) => void;
  onClear: () => void;
}

export function TagFilter({ selectedTags, onTagToggle, onClear }: TagFilterProps) {
  return (
    <div className="av-filters" aria-label="Filter examples" role="group">
      <span className="text-xs text-muted-foreground mr-1">Filter:</span>
      {TAGS.map((tag) => (
        <button
          key={tag}
          onClick={() => onTagToggle(tag)}
          aria-pressed={selectedTags.has(tag)}
        >
          {tag}
        </button>
      ))}
      {selectedTags.size > 0 && (
        <button
          onClick={onClear}
          className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
        >
          <Icons.X className="w-3 h-3" />
          Clear
        </button>
      )}
    </div>
  );
}
