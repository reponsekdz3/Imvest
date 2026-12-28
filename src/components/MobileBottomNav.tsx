import {
  Activity,
  BriefcaseBusiness,
  LayoutDashboard,
  Store,
  Wallet,
} from 'lucide-react';
import type { AppView } from '../types';

interface MobileBottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  maturedCount: number;
}

const ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'marketplace', label: 'Explore', icon: Store },
  { id: 'portfolio', label: 'Portfolio', icon: BriefcaseBusiness },
  { id: 'manage', label: 'Insights', icon: Activity },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
];

export function MobileBottomNav({
  activeView,
  onNavigate,
  maturedCount,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pb-[max(.55rem,env(safe-area-inset-bottom))] pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto flex h-[66px] max-w-[520px] items-center justify-around rounded-[20px] border border-[#E9E1DC] bg-white/95 px-1 shadow-[0_12px_34px_rgba(57,30,18,.13)] backdrop-blur-xl">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[15px] px-1 transition-all duration-200 ${active ? 'text-[#8F2F12]' : 'text-[#8B817B] hover:text-[#4A3328]'}`}
            >
              <span className={`relative flex h-8 w-10 items-center justify-center rounded-xl transition-all ${active ? 'bg-[#FFF1E8] shadow-[inset_0_0_0_1px_rgba(143,47,18,.08)]' : ''}`}>
                <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.35 : 1.8} />
                {item.id === 'portfolio' && maturedCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white bg-[#8F2F12] px-1 font-mono text-[9px] font-bold leading-none text-white">
                    {maturedCount}
                  </span>
                )}
              </span>
              <span className={`max-w-full truncate text-[10px] leading-none ${active ? 'font-extrabold' : 'font-semibold'}`}>
                {item.label}
              </span>
              {active && <span className="absolute bottom-1 h-[3px] w-4 rounded-full bg-[#8F2F12]" />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
