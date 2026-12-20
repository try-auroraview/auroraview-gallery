import { AgentNavRail, type AgentNavItem } from '@auroraview/agent-ui';
import { CATEGORIES, getSamplesByCategory } from '../data/samples';
import * as Icons from 'lucide-react';

interface AnimatedSidebarProps {
  activeCategory: string | null;
  onCategoryClick: (categoryId: string) => void;
  onSettingsClick: () => void;
  onOpenLink: (url: string, title?: string) => void;
  onConsoleClick?: () => void;
  onExtensionsClick?: () => void;
  onTelemetryClick?: () => void;
  consoleOpen?: boolean;
  telemetryOpen?: boolean;
}

const iconMap: Record<string, React.ComponentType<{ size?: number }>> = {
  rocket: Icons.Rocket,
  code: Icons.Code,
  layout: Icons.Layout,
  monitor: Icons.Monitor,
  box: Icons.Box,
  globe: Icons.Globe,
  brain: Icons.Brain,
};

export function AnimatedSidebar({
  activeCategory,
  onCategoryClick,
  onSettingsClick,
  onOpenLink,
  onConsoleClick,
  onExtensionsClick,
  onTelemetryClick,
  consoleOpen,
  telemetryOpen,
}: AnimatedSidebarProps) {
  const byCategory = getSamplesByCategory();

  const items: AgentNavItem[] = [
    ...Object.entries(CATEGORIES).map(([id, cat]) => {
      const Icon = iconMap[cat.icon] || Icons.Folder;
      return {
        id,
        label: cat.title,
        icon: <Icon size={17} />,
        badge: byCategory[id]?.length,
        active: activeCategory === id,
        onClick: () => onCategoryClick(id),
      };
    }),
    ...(onExtensionsClick
      ? [{ id: 'ext', label: 'Extensions', icon: <Icons.Puzzle size={17} />, section: 'utility' as const, onClick: onExtensionsClick }]
      : []),
    ...(onConsoleClick
      ? [{ id: 'console', label: 'Console', icon: <Icons.Terminal size={17} />, active: consoleOpen, section: 'utility' as const, onClick: onConsoleClick }]
      : []),
    ...(onTelemetryClick
      ? [{ id: 'telemetry', label: 'Telemetry', icon: <Icons.Activity size={17} />, active: telemetryOpen, section: 'utility' as const, onClick: onTelemetryClick }]
      : []),
    {
      id: 'github',
      label: 'GitHub',
      icon: <Icons.Github size={17} />,
      section: 'utility',
      onClick: () => onOpenLink('https://github.com/try-auroraview/auroraview', 'GitHub'),
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Icons.Settings size={17} />,
      section: 'utility',
      onClick: onSettingsClick,
    },
  ];

  return (
    <AgentNavRail
      brand={<img src="./auroraview-logo.png" alt="AuroraView" style={{ width: 28, height: 28 }} />}
      items={items}
    />
  );
}
