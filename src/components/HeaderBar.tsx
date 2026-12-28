import { UserCircle2 } from 'lucide-react';
import type { AppView, CurrencyCode } from '../types';
import { formatCurrency } from '../utils/investmentMath';

interface HeaderBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenDeposit: () => void;
  onOpenAccount: () => void;
  maturedCount: number;
  availableBalanceCents: number;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  onCycleCurrency: () => void;
}

const NAV_ITEMS: Array<{ view: AppView; label: string }> = [
  { view: 'overview', label: 'Overview' },
  { view: 'marketplace', label: 'Marketplace' },
  { view: 'portfolio', label: 'Portfolio' },
  { view: 'manage', label: 'Manage' },
  { view: 'wallet', label: 'Wallet' },
];

export function HeaderBar({
  activeView,
  onNavigate,
  onOpenDeposit,
  onOpenAccount,
  maturedCount,
  availableBalanceCents,
  currency,
  rates,
  onCycleCurrency,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E4E4E7]">
      {/* Desktop 3-zone Top Bar Contract */}
      <div className="hidden md:flex max-w-[1280px] mx-auto px-6 lg:px-8 h-16 items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="font-display text-lg font-bold tracking-tight text-[#111317] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 rounded flex items-center gap-2"
        >
          <span
            aria-hidden="true"
            className="w-2.5 h-2.5 rounded-[2px] bg-[#C2410C] shrink-0"
          />
          Meridian Assets
        </button>

        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 lg:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#111317]'
                    : 'text-[#52525B] hover:text-[#111317]'
                }`}
              >
                {item.label}
                {item.view === 'portfolio' && maturedCount > 0 ? (
                  <>
                    {' '}
                    <span className="font-mono text-xs text-[#C2410C] tabular-nums">
                      ({maturedCount})
                    </span>
                  </>
                ) : null}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#C2410C]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Open account and cloud sync"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F5] hover:text-[#111317] transition-colors cursor-pointer"
          >
            <UserCircle2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            Deposit Funds
          </button>
        </div>
      </div>

      {/* Compact Modern Mobile Header (56px height) */}
      <div className="md:hidden px-4 h-14 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="font-display text-base font-bold tracking-tight text-[#111317] whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
        >
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-[2px] bg-[#C2410C] shrink-0"
          />
          Meridian
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onCycleCurrency}
            aria-label={`Switch display currency (currently ${currency})`}
            className="px-2 py-1.5 text-[11px] font-mono font-semibold text-[#27272A] bg-[#F4F4F5] hover:bg-[#E4E4E7] rounded-md transition-colors whitespace-nowrap cursor-pointer min-h-[34px]"
          >
            {currency}
          </button>
          <button
            type="button"
            onClick={onOpenDeposit}
            aria-label="Open wallet to deposit funds"
            className="px-2.5 py-1.5 text-[11px] font-mono font-semibold text-[#C2410C] bg-[#FFF7ED] border border-[#FED7AA] rounded-md whitespace-nowrap tabular-nums cursor-pointer min-h-[34px]"
          >
            {formatCurrency(availableBalanceCents, false, currency, rates)}
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Open account and cloud sync"
            className="w-9 h-9 inline-flex items-center justify-center text-[#27272A] hover:bg-[#F4F4F5] rounded-lg cursor-pointer"
          >
            <UserCircle2 className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
