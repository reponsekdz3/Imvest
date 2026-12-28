import type { AppView } from '../types';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onOpenAccount: () => void;
  isSignedIn: boolean;
  userLabel: string;
}

export function Footer({
  onNavigate,
  onOpenAccount,
  isSignedIn,
  userLabel,
}: FooterProps) {
  return (
    <footer className="border-t border-[#E4E4E7] bg-white mt-12">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-24 md:pb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#52525B]">
        <div className="space-y-1">
          <p className="font-medium text-[#111317]">
            Meridian Assets · Simulated Portfolio Workspace
          </p>
          <p className="leading-relaxed">
            All balances, asset prices, deposits, and maturity payouts use paper funds for demonstration and financial modeling only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('marketplace')}
            className="hover:text-[#111317] transition-colors cursor-pointer whitespace-nowrap"
          >
            Marketplace
          </button>
          <button
            type="button"
            onClick={() => onNavigate('portfolio')}
            className="hover:text-[#111317] transition-colors cursor-pointer whitespace-nowrap"
          >
            Portfolio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="hover:text-[#111317] transition-colors cursor-pointer whitespace-nowrap"
          >
            Wallet
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            className="font-medium text-[#C2410C] hover:text-[#9A3412] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isSignedIn ? `Account: ${userLabel}` : 'Sign in to sync'}
          </button>
        </div>
      </div>
    </footer>
  );
}
