import { AgentBadge } from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

export function Footer() {
  return (
    <footer className="av-gallery-footer">
      <div className="av-gallery-footer-links">
        <strong style={{ color: 'var(--av-agent-text, #f0f0f2)' }}>AuroraView Gallery</strong>
        <AgentBadge tone="info" variant="subtle" size="sm">
          Powered by @auroraview/agent-ui
        </AgentBadge>
        <a
          href="https://github.com/try-auroraview/auroraview"
          target="_blank"
          rel="noopener noreferrer"
          className="av-gallery-footer-link"
        >
          <Icons.Github size={14} aria-hidden="true" />
          GitHub
        </a>
        <a
          href="https://github.com/try-auroraview/auroraview-gallery/issues"
          target="_blank"
          rel="noopener noreferrer"
          className="av-gallery-footer-link"
        >
          Report Issue
        </a>
      </div>
      <div className="av-gallery-inline-row">
        <Icons.Scale size={14} aria-hidden="true" />
        <span>MIT License</span>
      </div>
    </footer>
  );
}
