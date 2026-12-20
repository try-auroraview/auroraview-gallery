import { useMemo } from 'react';
import { AgentTagFilterBar, type AgentTagFilterOption } from '@auroraview/agent-ui';
import { TAGS, type Tag } from '../data/samples';

interface TagFilterProps {
  selectedTags: Set<Tag>;
  onTagToggle: (tag: Tag) => void;
  onClear: () => void;
  counts?: Partial<Record<Tag, number>>;
}

export function TagFilter({ selectedTags, onTagToggle, onClear, counts }: TagFilterProps) {
  const options = useMemo<AgentTagFilterOption[]>(
    () =>
      TAGS.map((tag) => ({
        id: tag,
        label: tag,
        count: counts?.[tag],
      })),
    [counts],
  );

  return (
    <AgentTagFilterBar
      label="Filter"
      options={options}
      selected={selectedTags}
      onToggle={(id) => onTagToggle(id as Tag)}
      onClear={onClear}
      clearLabel="Clear filters"
    />
  );
}
