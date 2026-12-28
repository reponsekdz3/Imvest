import { Briefcase, LayoutGrid, SlidersHorizontal, Store, Wallet } from 'lucide-react';
import type { AppView } from '../types';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  maturedCount: number;
}

export function MobileBottomNav({
  activeView,
  onNavigate,
  maturedCount,
}: MobileBottomNavProps) {
  const items: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutGrid;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'marketplace', label: 'Market', icon: Store },
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'manage', label: 'Manage', icon: SlidersHorizontal },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E4E4E7] px-1.5 h-16 pb-[env(safe-area-inset-bottom)] flex items-center justify-around"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative flex-1 h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer min-w-[44px] ${
              isActive
                ? 'text-[#C2410C]'
                : 'text-[#71717A] hover:text-[#111317]'
            }`}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute top-0 inset-x-3 h-[2px] bg-[#C2410C] rounded-b"
              />
            )}
            <span className="relative">
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.8} />
              {item.id === 'portfolio' && maturedCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#C2410C] text-white text-[10px] font-mono font-semibold flex items-center justify-center leading-none">
                  {maturedCount}
                </span>
              )}
            </span>
            <span className="text-[11px] font-medium leading-none whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
