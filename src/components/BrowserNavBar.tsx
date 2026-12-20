import { useState, useCallback, type KeyboardEvent } from 'react';
import { AgentIconButton, AgentInput } from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

interface BrowserNavBarProps {
  url: string;
  title?: string;
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  isSecure?: boolean;
  onBack: () => void;
  onForward: () => void;
  onRefresh: () => void;
  onStop: () => void;
  onHome: () => void;
  onUrlSubmit: (url: string) => void;
  onBookmark?: () => void;
  onHistory?: () => void;
  onDownloads?: () => void;
  onSettings?: () => void;
  isBookmarked?: boolean;
  className?: string;
}

export function BrowserNavBar({
  url,
  canGoBack,
  canGoForward,
  isLoading,
  isSecure,
  onBack,
  onForward,
  onRefresh,
  onStop,
  onHome,
  onUrlSubmit,
  onBookmark,
  onHistory,
  onDownloads,
  onSettings,
  isBookmarked = false,
  className,
}: BrowserNavBarProps) {
  const [inputValue, setInputValue] = useState(url);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Enter') return;
      const value = inputValue.trim();
      if (!value) return;
      const finalUrl =
        value.startsWith('http://') || value.startsWith('https://') || value.startsWith('file://')
          ? value
          : value.includes('.') && !value.includes(' ')
            ? `https://${value}`
            : `https://www.google.com/search?q=${encodeURIComponent(value)}`;
      onUrlSubmit(finalUrl);
    },
    [inputValue, onUrlSubmit],
  );

  return (
    <div className={`av-gallery-inline-row ${className ?? ''}`} role="toolbar" aria-label="Browser navigation">
      <AgentIconButton icon={<Icons.ArrowLeft size={15} />} label="Back" disabled={!canGoBack} onClick={onBack} />
      <AgentIconButton icon={<Icons.ArrowRight size={15} />} label="Forward" disabled={!canGoForward} onClick={onForward} />
      <AgentIconButton
        icon={isLoading ? <Icons.X size={15} /> : <Icons.RotateCw size={15} />}
        label={isLoading ? 'Stop loading' : 'Reload'}
        onClick={isLoading ? onStop : onRefresh}
      />
      <AgentIconButton icon={<Icons.Home size={15} />} label="Home" onClick={onHome} />
      <AgentInput
        aria-label="Address bar"
        value={inputValue}
        leading={isSecure ? <Icons.Lock size={14} /> : <Icons.Globe size={14} />}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      {onBookmark && (
        <AgentIconButton
          icon={<Icons.Star size={15} />}
          label={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
          active={isBookmarked}
          onClick={onBookmark}
        />
      )}
      {onHistory && <AgentIconButton icon={<Icons.History size={15} />} label="History" onClick={onHistory} />}
      {onDownloads && <AgentIconButton icon={<Icons.Download size={15} />} label="Downloads" onClick={onDownloads} />}
      {onSettings && <AgentIconButton icon={<Icons.Settings size={15} />} label="Settings" onClick={onSettings} />}
    </div>
  );
}
