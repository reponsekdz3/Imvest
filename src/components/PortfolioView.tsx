import { useMemo, useState } from 'react';
import { Clock, RotateCcw } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import type { AppView, CurrencyCode, InvestmentPosition } from '../types';
import {
  formatCountdown,
  formatCurrency,
  formatRate,
  getPositionProgress,
} from '../utils/investmentMath';

interface PortfolioViewProps {
  positions: InvestmentPosition[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  nowMs: number;
  onClaimPosition: (positionId: string) => void;
  onReinvestPosition: (positionId: string) => void;
  onAdvanceSimulation: () => void;
  onNavigate: (view: AppView) => void;
}

type StatusFilter = 'all' | 'active' | 'matured' | 'settled';

export function PortfolioView({
  positions,
  currency,
  rates,
  nowMs,
  onClaimPosition,
  onReinvestPosition,
  onAdvanceSimulation,
  onNavigate,
}: PortfolioViewProps) {
  const [filter, setFilter] = useState<StatusFilter>('all');

  const enriched = useMemo(() => {
    return positions
      .map((pos) => ({
        pos,
        progress: getPositionProgress(pos, nowMs),
      }))
      .sort((a, b) => {
        const rank = (item: typeof a) => {
          if (item.pos.status === 'settled') return 2;
          return item.progress.isMatured ? 0 : 1;
        };
        const r = rank(a) - rank(b);
        if (r !== 0) return r;
        return a.pos.maturesAtMs - b.pos.maturesAtMs;
      });
  }, [positions, nowMs]);

  const metrics = useMemo(() => {
    let active = 0;
    let matured = 0;
    let settled = 0;
    let activePrincipalCents = 0;
    let accruedProfitCents = 0;
    let projectedTotalPayoutCents = 0;
    let weightedNumerator = 0;

    for (const item of enriched) {
      if (item.pos.status === 'settled') {
        settled += 1;
      } else {
        activePrincipalCents += item.pos.principalCents;
        accruedProfitCents += item.progress.accruedProfitCents;
        projectedTotalPayoutCents += item.pos.expectedPayoutCents;
        weightedNumerator += item.pos.principalCents * item.pos.returnRateBps;
        if (item.progress.isMatured) matured += 1;
        else active += 1;
      }
    }

    return {
      all: enriched.length,
      active,
      matured,
      settled,
      activePrincipalCents,
      accruedProfitCents,
      projectedTotalPayoutCents,
      weightedAvgReturnPct:
        activePrincipalCents > 0
          ? weightedNumerator / activePrincipalCents / 100
          : 0,
    };
  }, [enriched]);

  const visible = enriched.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'settled') return item.pos.status === 'settled';
    if (filter === 'matured')
      return item.pos.status === 'active' && item.progress.isMatured;
    return item.pos.status === 'active' && !item.progress.isMatured;
  });

  const tabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: metrics.all },
    { id: 'matured', label: 'Ready to Claim', count: metrics.matured },
    { id: 'active', label: 'Active', count: metrics.active },
    { id: 'settled', label: 'Settled', count: metrics.settled },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111317]">
            Investment Portfolio
          </h1>
          <p className="text-sm text-[#52525B] mt-1.5">
            Track live maturity countdowns, accrued profit, claim payouts, or reinvest matured principal.
          </p>
        </div>

        {metrics.active > 0 && (
          <button
            type="button"
            onClick={onAdvanceSimulation}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-[#111317] bg-white hover:bg-[#F1F4F8] border border-[#D4D4D8] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Clock className="w-4 h-4 text-[#52525B]" aria-hidden="true" />
            Mature Active Positions (Demo)
          </button>
        )}
      </div>

      {/* 4-Column Portfolio KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs text-[#52525B]">Active Principal</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#111317] tabular-nums mt-1">
            {formatCurrency(metrics.activePrincipalCents, true, currency, rates)}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-b lg:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs text-[#52525B]">Accrued Profit</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#C2410C] tabular-nums mt-1">
            +{formatCurrency(metrics.accruedProfitCents, true, currency, rates)}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-r border-[#E4E4E7]">
          <p className="text-xs text-[#52525B]">Projected Payout</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#111317] tabular-nums mt-1">
            {formatCurrency(metrics.projectedTotalPayoutCents, true, currency, rates)}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#52525B]">Weighted Return</p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#C2410C] tabular-nums mt-1">
            {metrics.weightedAvgReturnPct.toFixed(2)}%
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg overflow-x-auto">
        {tabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                active
                  ? 'bg-white text-[#111317] shadow-sm'
                  : 'text-[#52525B] hover:text-[#111317]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          );
        })}
      </div>

      {/* Position List */}
      {visible.length === 0 ? (
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-12 text-center">
          <h2 className="text-base font-semibold text-[#111317] mb-1">
            No positions in this view
          </h2>
          <p className="text-sm text-[#52525B] mb-5">
            Explore the marketplace to purchase your next electronics, drilling, luxury car, or energy unit.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('marketplace')}
            className="px-5 py-2.5 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg cursor-pointer"
          >
            Browse Marketplace
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map(({ pos, progress }) => {
            const isSettled = pos.status === 'settled';
            const isMatured = !isSettled && progress.isMatured;
            const stateLabel = isSettled
              ? 'Settled'
              : isMatured
              ? 'Matured — Ready to Claim'
              : 'Maturing';

            return (
              <article
                key={pos.id}
                className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs text-[#52525B] mb-1">
                      {CATEGORY_LABELS[pos.category]} · {pos.units} unit
                      {pos.units === 1 ? '' : 's'} ·{' '}
                      {pos.cycleMode === 'express_demo'
                        ? 'Express demo cycle'
                        : `${pos.termDays}-day standard cycle`}
                    </p>
                    <h2 className="text-lg font-semibold text-[#111317]">
                      {pos.assetTitle}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`text-xs font-medium mr-1 ${
                        isSettled
                          ? 'text-[#52525B]'
                          : isMatured
                          ? 'text-[#C2410C]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {stateLabel}
                    </span>

                    {isMatured && (
                      <>
                        <button
                          type="button"
                          onClick={() => onReinvestPosition(pos.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111317] bg-white hover:bg-[#F1F4F8] border border-[#D4D4D8] rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Reinvest
                        </button>
                        <button
                          type="button"
                          onClick={() => onClaimPosition(pos.id)}
                          className="px-4 py-2 text-xs font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
                        >
                          Claim · {formatCurrency(pos.expectedPayoutCents, true, currency, rates)}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#52525B] tabular-nums">
                      Cycle progress: {progress.percent}%
                    </span>
                    <span className="font-mono font-medium text-[#111317] tabular-nums">
                      {isSettled
                        ? `Settled ${new Date(pos.settledAtMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                        : formatCountdown(progress.remainingMs)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#F4F4F5] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isSettled
                          ? 'bg-[#71717A]'
                          : isMatured
                          ? 'bg-[#C2410C]'
                          : 'bg-[#B45309]'
                      }`}
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                </div>

                {/* Financial Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-[#F4F4F5]">
                  <div>
                    <p className="text-[11px] text-[#52525B]">Principal</p>
                    <p className="font-mono text-sm font-medium text-[#111317] tabular-nums mt-0.5">
                      {formatCurrency(pos.principalCents, true, currency, rates)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#52525B]">Return rate</p>
                    <p className="font-mono text-sm font-medium text-[#C2410C] tabular-nums mt-0.5">
                      +{formatRate(pos.returnRateBps)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#52525B]">
                      {isSettled ? 'Realized profit' : 'Accrued / target'}
                    </p>
                    <p className="font-mono text-sm font-medium text-[#C2410C] tabular-nums mt-0.5">
                      {isSettled
                        ? `+${formatCurrency(pos.expectedProfitCents, true, currency, rates)}`
                        : `+${formatCurrency(progress.accruedProfitCents, true, currency, rates)} / ${formatCurrency(pos.expectedProfitCents, false, currency, rates)}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-[#52525B]">Total payout</p>
                    <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums mt-0.5">
                      {formatCurrency(pos.expectedPayoutCents, true, currency, rates)}
                    </p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
