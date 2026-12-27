import type { Category, Sample } from '../hooks/useAuroraView';
import * as Icons from 'lucide-react';

interface AnimatedSidebarProps {
  categories: Record<string, Category>;
  samplesByCategory: Record<string, Sample[]>;
  onHomeClick: () => void;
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

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  rocket: Icons.Rocket,
  code: Icons.Code,
  layout: Icons.Layout,
  monitor: Icons.Monitor,
  box: Icons.Box,
  globe: Icons.Globe,
  brain: Icons.Brain,
};

interface SidebarButtonProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  isActive?: boolean;
  onClick: () => void;
}

function SidebarButton({ icon: Icon, title, isActive, onClick }: SidebarButtonProps) {
  return (
    <button
      type="button"
      className="av-nav-control"
      title={title}
      aria-label={title}
      aria-current={isActive ? 'page' : undefined}
      onClick={onClick}
    >
      <Icon className="w-5 h-5" />
    </button>
  );
}

export function AnimatedSidebar({
  categories, samplesByCategory, onHomeClick, activeCategory, onCategoryClick, onSettingsClick,
  onOpenLink, onConsoleClick, onExtensionsClick, onTelemetryClick, consoleOpen, telemetryOpen,
}: AnimatedSidebarProps) {
  return (
    <aside className="av-rail">
      <button type="button" className="av-nav-control" aria-label="AuroraView home" onClick={onHomeClick}>
        <img src="./auroraview-logo.png" alt="" width={32} height={32} className="rounded-xl" />
      </button>
      <nav aria-label="Collections" className="flex-1 flex flex-col items-center gap-1">
        <SidebarButton icon={Icons.Home} title="Home" isActive={!activeCategory} onClick={onHomeClick} />
        {Object.entries(categories).map(([id, group]) => {
          const count = samplesByCategory[id]?.length || 0;
          if (!count) return null;
          return (
            <SidebarButton
              key={id}
              icon={iconMap[group.icon] || Icons.Circle}
              title={group.title + ' (' + count + ')'}
              isActive={activeCategory === id}
              onClick={() => onCategoryClick(id)}
            />
          );
        })}
      </nav>
      <div className="av-tools">
        {onConsoleClick && <SidebarButton icon={Icons.Terminal} title="Process Console" isActive={consoleOpen} onClick={onConsoleClick} />}
        {onTelemetryClick && <SidebarButton icon={Icons.Activity} title="Telemetry" isActive={telemetryOpen} onClick={onTelemetryClick} />}
        {onExtensionsClick && <SidebarButton icon={Icons.Puzzle} title="Extensions" onClick={onExtensionsClick} />}
        <SidebarButton icon={Icons.Github} title="GitHub" onClick={() => onOpenLink('https://github.com/try-auroraview/auroraview', 'GitHub - AuroraView')} />
        <SidebarButton icon={Icons.Settings} title="Settings" onClick={onSettingsClick} />
      </div>
    </aside>
  );
}
