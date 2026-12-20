import { useState } from 'react';
import {
  AgentAdaptiveSheet,
  AgentBadge,
  AgentButton,
} from '@auroraview/agent-ui';
import { AgentMarkdown } from '@auroraview/agent-ui/markdown';
import * as Icons from 'lucide-react';

interface SourceModalProps {
  isOpen: boolean;
  title: string;
  source: string;
  language?: string;
  onClose: () => void;
  onCopy: () => void;
  onRun: () => void;
}

export function SourceModal({
  isOpen,
  title,
  source,
  language = 'python',
  onClose,
  onCopy,
  onRun,
}: SourceModalProps) {
  const [copied, setCopied] = useState(false);

  const lineCount = source ? source.split('\n').length : 0;
  const fencedMarkdown = `\`\`\`${language}\n${source}\n\`\`\``;

  const handleCopy = () => {
    onCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <AgentAdaptiveSheet
      open={isOpen}
      onClose={onClose}
      size="xl"
      title={title || 'Source Code'}
      description={`${lineCount} lines · ${language.toUpperCase()} · Verified AuroraView example`}
      footer={
        <>
          <AgentBadge tone="neutral" variant="outline">
            {lineCount} lines · {language}
          </AgentBadge>
          <AgentButton
            variant="secondary"
            size="sm"
            leftIcon={copied ? <Icons.Check size={14} /> : <Icons.Copy size={14} />}
            onClick={handleCopy}
          >
            {copied ? 'Copied' : 'Copy Source'}
          </AgentButton>
          <AgentButton
            variant="primary"
            size="sm"
            leftIcon={<Icons.Play size={14} />}
            onClick={onRun}
          >
            Run Demo
          </AgentButton>
        </>
      }
    >
      <AgentMarkdown content={fencedMarkdown} />
    </AgentAdaptiveSheet>
  );
}
