import { AgentBadge, AgentCard } from '@auroraview/agent-ui';
import * as Icons from 'lucide-react';

interface QuickLinksProps {
  onCategoryClick: (categoryId: string) => void;
  onOpenLink: (url: string, title?: string) => void;
}

export function QuickLinks({ onCategoryClick, onOpenLink }: QuickLinksProps) {
  return (
    <section aria-label="Quick links" className="av-gallery-quick-grid">
      <AgentCard
        interactive
        icon={<Icons.Sparkles size={18} />}
        iconTone="accent"
        title="Getting Started"
        subtitle="Quickstart templates, decorators, and standalone WebView demos."
        badge={<AgentBadge tone="info" size="sm">Start</AgentBadge>}
        onClick={() => onCategoryClick('getting_started')}
      />
      <AgentCard
        interactive
        icon={<Icons.Braces size={18} />}
        iconTone="info"
        title="API & Event Patterns"
        subtitle="Typed bidirectional RPC hooks and native host event streams."
        onClick={() => onCategoryClick('api_patterns')}
      />
      <AgentCard
        interactive
        icon={<Icons.Box size={18} />}
        iconTone="success"
        title="DCC Integration"
        subtitle="Maya, Blender, Houdini, and Nuke docked panel blueprints."
        onClick={() => onCategoryClick('dcc_integration')}
      />
      <AgentCard
        interactive
        icon={<Icons.Github size={18} />}
        iconTone="neutral"
        title="GitHub Repository"
        subtitle="Explore source, releases, and report feedback to try-auroraview."
        badge={<Icons.ExternalLink size={12} />}
        onClick={() =>
          onOpenLink('https://github.com/try-auroraview/auroraview', 'GitHub - AuroraView')
        }
      />
    </section>
  );
}
