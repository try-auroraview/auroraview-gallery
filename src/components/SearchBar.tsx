import { AgentSearchInput } from '@auroraview/agent-ui';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  shortcutHint?: string;
}

export function SearchBar({ value, onChange, shortcutHint = '⌘K' }: SearchBarProps) {
  return (
    <AgentSearchInput
      value={value}
      onChange={onChange}
      placeholder="Search AuroraView samples, APIs, or files..."
      shortcutHint={shortcutHint}
      aria-label="Search samples"
    />
  );
}
