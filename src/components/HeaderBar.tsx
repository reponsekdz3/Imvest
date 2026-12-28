import { ArrowDownToLine, Bell, UserCircle2 } from 'lucide-react';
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
  { view: 'manage', label: 'Management' },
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
    <header className="sticky top-0 z-30 border-b border-[#E9E1DC] bg-white/95 backdrop-blur-xl supports-[backdrop-filter]:bg-white/88">
      <div className="hidden lg:flex h-[76px] max-w-[1440px] mx-auto px-6 xl:px-10 items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          aria-label="Imvest home"
          className="group flex items-center gap-3 min-w-[190px] text-left"
        >
          <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[#8F2F12] text-white shadow-[0_7px_18px_rgba(143,47,18,.22)]">
            <span className="font-display text-xl font-extrabold tracking-tighter">i</span>
            <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-[#E8A06F]" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="font-display text-[19px] font-extrabold tracking-[-.04em] text-[#211812]">imvest</span>
            <span className="mt-1 text-[9px] font-bold uppercase tracking-[.19em] text-[#9A6A56]">Tangible assets</span>
          </span>
        </button>

        <nav aria-label="Primary navigation" className="flex h-full items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-full px-4 text-[13px] font-semibold transition-colors ${active ? 'text-[#8F2F12]' : 'text-[#6E625B] hover:text-[#231A15]'}`}
              >
                {item.label}
                {item.view === 'portfolio' && maturedCount > 0 && (
                  <span className="ml-1.5 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-[#FFF1E8] px-1 text-[10px] font-bold text-[#8F2F12]">
                    {maturedCount}
                  </span>
                )}
                {active && <span className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full bg-[#8F2F12]" />}
              </button>
            );
          })}
        </nav>

        <div className="flex min-w-[245px] items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCycleCurrency}
            aria-label={`Change display currency, currently ${currency}`}
            className="h-10 rounded-xl border border-[#E9E1DC] bg-[#FCFAF8] px-3 font-mono text-[11px] font-bold text-[#6C5144] hover:border-[#D7B6A5] hover:text-[#8F2F12]"
          >
            {currency}
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Open account"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#6E625B] hover:bg-[#FFF1E8] hover:text-[#8F2F12]"
          >
            <UserCircle2 className="h-[19px] w-[19px]" />
          </button>
          <button
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#8F2F12] px-4 text-[13px] font-bold text-white shadow-[0_5px_14px_rgba(143,47,18,.16)] transition hover:bg-[#74250E] focus-visible:outline-offset-4"
          >
            <ArrowDownToLine className="h-4 w-4" />
            Add funds
          </button>
        </div>
      </div>

      <div className="lg:hidden mx-auto flex h-[66px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          aria-label="Imvest home"
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#8F2F12] font-display text-lg font-extrabold text-white shadow-[0_5px_12px_rgba(143,47,18,.2)]">i</span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="font-display text-[18px] font-extrabold tracking-[-.04em] text-[#211812]">imvest</span>
            <span className="text-[9px] font-bold uppercase tracking-[.16em] text-[#9A6A56]">Asset marketplace</span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onCycleCurrency}
            aria-label={`Change currency from ${currency}`}
            className="h-9 rounded-lg border border-[#E9E1DC] bg-[#FCFAF8] px-2.5 font-mono text-[10px] font-bold text-[#6C5144]"
          >
            {currency}
          </button>
          <button
            type="button"
            onClick={onOpenDeposit}
            aria-label="Open wallet"
            className="max-w-[118px] truncate rounded-lg bg-[#FFF1E8] px-2.5 py-2 font-mono text-[10px] font-bold text-[#8F2F12] ring-1 ring-inset ring-[#F3D6C7]"
          >
            {formatCurrency(availableBalanceCents, false, currency, rates)}
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label="Open account"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#6E625B] hover:bg-[#FFF1E8] hover:text-[#8F2F12]"
          >
            <UserCircle2 className="h-[19px] w-[19px]" />
          </button>
        </div>
      </div>
      <div className="imvest-accent-line h-[2px] opacity-60" />
    </header>
  );
}
