import { AgentCollapsibleSection } from '@auroraview/agent-ui';
import type { Category, Sample } from '../hooks/useAuroraView';
import { SampleCard } from './SampleCard';
import * as Icons from 'lucide-react';

interface CategorySectionProps {
  categoryId: string;
  category: Category;
  samples: Sample[];
  onViewSource: (sampleId: string) => void;
  onRun: (sampleId: string) => void;
}

const categoryIcons: Record<string, React.ComponentType<{ size?: number }>> = {
  getting_started: Icons.Rocket,
  window_features: Icons.Layout,
  ui_patterns: Icons.Palette,
  api_patterns: Icons.Code,
  advanced: Icons.Zap,
  desktop_features: Icons.Monitor,
  dcc_integration: Icons.Box,
  browser_features: Icons.Globe,
  ai_agent: Icons.Brain,
};

export function CategorySection({
  categoryId,
  category,
  samples,
  onViewSource,
  onRun,
}: CategorySectionProps) {
  const Icon = categoryIcons[categoryId] || Icons.Folder;

  return (
    <div id={`category-${categoryId}`}>
      <AgentCollapsibleSection
        title={category.title}
        icon={<Icon size={16} />}
        count={samples.length}
        defaultOpen
      >
        <p
          style={{
            margin: '0 0 0.75rem',
            fontSize: '0.8rem',
            color: 'var(--av-agent-muted, #b0b0b8)',
          }}
        >
          {category.description}
        </p>
        <div className="av-gallery-sample-grid">
          {samples.map((sample) => (
            <SampleCard
              key={sample.id}
              sample={sample}
              onViewSource={onViewSource}
              onRun={onRun}
            />
          ))}
        </div>
      </AgentCollapsibleSection>
    </div>
  );
}
