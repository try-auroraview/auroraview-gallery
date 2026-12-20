import {
  AgentBadge,
  AgentButton,
  AgentCard,
  type AgentBadgeTone,
} from '@auroraview/agent-ui';
import type { Sample } from '../hooks/useAuroraView';
import * as Icons from 'lucide-react';

interface SampleCardProps {
  sample: Sample;
  onViewSource: (sampleId: string) => void;
  onRun: (sampleId: string) => void;
}

const iconMap: Record<string, React.ComponentType<{ size?: number }>> = {
  'wand-2': Icons.Wand2,
  link: Icons.Link,
  bell: Icons.Bell,
  monitor: Icons.Monitor,
  layers: Icons.Layers,
  circle: Icons.Circle,
  inbox: Icons.Inbox,
  menu: Icons.Menu,
  folder: Icons.Folder,
  image: Icons.Image,
  box: Icons.Box,
  palette: Icons.Palette,
  list: Icons.List,
  code: Icons.Code,
  terminal: Icons.Terminal,
  settings: Icons.Settings,
  zap: Icons.Zap,
  globe: Icons.Globe,
};

const iconToneMap: Record<string, AgentBadgeTone> = {
  'wand-2': 'accent',
  link: 'info',
  bell: 'warn',
  monitor: 'info',
  layers: 'accent',
  folder: 'warn',
  box: 'success',
  zap: 'accent',
  globe: 'info',
};

const tagToneMap: Record<string, AgentBadgeTone> = {
  beginner: 'success',
  advanced: 'warn',
  window: 'info',
  events: 'accent',
  qt: 'info',
  standalone: 'neutral',
  ui: 'accent',
  api: 'info',
  effects: 'accent',
  browser: 'info',
  ai: 'accent',
};

export function SampleCard({ sample, onViewSource, onRun }: SampleCardProps) {
  const Icon = iconMap[sample.icon] || Icons.Code2;
  const iconTone = iconToneMap[sample.icon] ?? 'info';

  return (
    <AgentCard
      interactive
      icon={<Icon size={18} />}
      iconTone={iconTone}
      title={sample.title}
      subtitle={sample.description}
      footer={
        <>
          <div className="av-gallery-tags-row">
            {(sample.tags ?? []).slice(0, 3).map((tag) => (
              <AgentBadge
                key={tag}
                tone={tagToneMap[tag] ?? 'neutral'}
                variant="subtle"
                size="sm"
              >
                {tag}
              </AgentBadge>
            ))}
          </div>
          <div className="av-gallery-toolbar-row">
            <AgentButton
              variant="outline"
              size="sm"
              leftIcon={<Icons.Code2 size={14} />}
              data-testid="sample-view-source"
              onClick={() => onViewSource(sample.id)}
            >
              Source
            </AgentButton>
            <AgentButton
              variant="primary"
              size="sm"
              leftIcon={<Icons.Play size={14} />}
              data-testid="sample-run-demo"
              onClick={() => onRun(sample.id)}
            >
              Run
            </AgentButton>
          </div>
        </>
      }
    />
  );
}
