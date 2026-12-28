import { ArrowRight, ArrowUpRight, Globe2, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORY_LABELS, HERO_IMAGE_URL } from '../data/catalog';
import type {
  AppView,
  CatalogAsset,
  CurrencyCode,
  InvestmentPosition,
  LedgerTransaction,
  MacroBenchmark,
} from '../types';
import type { PortfolioSummary } from '../utils/investmentMath';
import {
  formatCountdown,
  formatCurrency,
  formatRate,
  getPositionProgress,
} from '../utils/investmentMath';
import { AssetVisual } from './AssetVisual';

interface OverviewViewProps {
  summary: PortfolioSummary;
  featuredAssets: CatalogAsset[];
  totalCatalogCount: number;
  recentTransactions: LedgerTransaction[];
  activePositions: InvestmentPosition[];
  maturedPositions: InvestmentPosition[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  fxSource: 'live' | 'fallback';
  benchmarks: MacroBenchmark[];
  benchmarksSource: 'live' | 'reference';
  nowMs: number;
  onNavigate: (view: AppView) => void;
  onSelectAsset: (asset: CatalogAsset) => void;
  onClaimPosition: (positionId: string) => void;
  onOpenDeposit: () => void;
}

const CHART_COLORS = ['#C2410C', '#18181B', '#71717A', '#EA580C', '#3F3F46'];

export function OverviewView({
  summary,
  featuredAssets,
  totalCatalogCount,
  recentTransactions,
  activePositions,
  maturedPositions,
  currency,
  rates,
  fxSource,
  benchmarks,
  benchmarksSource,
  nowMs,
  onNavigate,
  onSelectAsset,
  onClaimPosition,
  onOpenDeposit,
}: OverviewViewProps) {
  const upcomingMaturities = activePositions
    .map((pos) => ({ pos, progress: getPositionProgress(pos, nowMs) }))
    .filter((item) => !item.progress.isMatured)
    .sort((a, b) => a.pos.maturesAtMs - b.pos.maturesAtMs)
    .slice(0, 4);

  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="flex items-start gap-3 rounded-xl border border-[#F0D9CD] bg-[#FFF7F2] px-4 py-3.5 text-xs leading-relaxed text-[#805E4D]">
        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FCE6D9] font-bold text-[#8F2F12]">i</span>
        <p><strong className="text-[#74250E]">Preview environment.</strong> The sample asset catalogue and return assumptions are illustrative. Only the external FX and macro feeds are API-fetched; no verified assets, investment orders, cash balances or payouts are currently connected.</p>
      </div>
      {/* Live Macro Market & FX Strip */}
      <section
        aria-label="Global market benchmarks"
        className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#F4F4F5] text-[11px] text-[#52525B]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#27272A]">
            <Globe2 className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
            Live FX &amp; Macro Benchmarks
          </span>
          <span className="font-mono">
            {benchmarksSource === 'live' ? 'Live API' : 'Reference'} · FX:{' '}
            {fxSource === 'live' ? 'Live' : 'Fallback'} ({currency})
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-[#F4F4F5]">
          {benchmarks.slice(0, 4).map((item) => {
            const up = item.changePct24h >= 0;
            return (
              <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-[#71717A] truncate">{item.label}</p>
                  <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums">
                    {item.value}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-medium tabular-nums shrink-0 ${
                    up ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                  }`}
                >
                  {up ? (
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                  )}
                  {up ? '+' : ''}
                  {item.changePct24h.toFixed(2)}%
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Split Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center py-1">
          <p className="text-xs font-medium tracking-wide text-[#52525B] mb-3">
            Imvest · tangible asset marketplace preview
          </p>
          <h1 className="font-display text-[clamp(1.95rem,3.6vw,3.1rem)] font-bold tracking-[-0.025em] leading-[1.1] text-[#111317] mb-5">
            Explore real-world asset categories with transparent investment mathematics.
          </h1>
          <p className="text-[15px] text-[#3F3F46] leading-relaxed max-w-xl mb-7">
            Review indicative electronics, industrial equipment, energy and vehicle opportunities. Verified listings, investor contracts, payment collection and settlement are not yet live.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('marketplace')}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer min-h-[44px]"
            >
              Browse Marketplace
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenDeposit}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#111317] bg-white hover:bg-[#F1F4F8] border border-[#D4D4D8] rounded-lg transition-colors cursor-pointer min-h-[44px]"
            >
              Deposit Funds
            </button>
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-[#52525B] hover:text-[#111317] transition-colors cursor-pointer min-h-[44px]"
            >
              Portfolio
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-[#E4E4E7] bg-[#F4F4F5] min-h-[240px] lg:min-h-[340px]">
          <img
            src={HERO_IMAGE_URL}
            alt="Electric fleet SUV and brushed aluminum enterprise compute hardware in a concrete showroom"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* 4-Column Tabular KPI Strip */}
      <section
        aria-label="Portfolio summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b sm:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-2">
            Total Portfolio Value
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums tracking-tight">
            {formatCurrency(summary.totalPortfolioValueCents, true, currency, rates)}
          </p>
          <p className="text-xs text-[#52525B] mt-1.5 tabular-nums">
            +{formatCurrency(summary.accruedProfitCents, true, currency, rates)} accrued yield
          </p>
        </div>

        <div className="p-5 sm:p-6 border-b lg:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-2">
            Available Cash
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums tracking-tight">
            {formatCurrency(summary.availableBalanceCents, true, currency, rates)}
          </p>
          <button
            type="button"
            onClick={onOpenDeposit}
            className="text-xs font-medium text-[#C2410C] hover:text-[#9A3412] mt-1.5 inline-flex items-center gap-1 cursor-pointer"
          >
            Deposit via gateway
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 border-b sm:border-b-0 sm:border-r border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-2">
            Active Principal
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums tracking-tight">
            {formatCurrency(summary.activePrincipalCents, true, currency, rates)}
          </p>
          <p className="text-xs text-[#52525B] mt-1.5 tabular-nums">
            {summary.weightedAvgReturnPct.toFixed(1)}% weighted target return
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#52525B] mb-2">
            Settled Profit
          </p>
          <p className="font-mono text-2xl font-semibold text-[#C2410C] tabular-nums tracking-tight">
            {formatCurrency(summary.settledProfitCents, true, currency, rates)}
          </p>
          <p className="text-xs text-[#52525B] mt-1.5 tabular-nums">
            {summary.settledCount} completed contract{summary.settledCount === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {/* Ready-to-Claim Matured Positions */}
      {maturedPositions.length > 0 && (
        <section className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E4E4E7]">
            <div>
              <h2 className="text-lg font-semibold text-[#111317]">
                Ready for Settlement
              </h2>
              <p className="text-sm text-[#52525B]">
                {maturedPositions.length} position{maturedPositions.length === 1 ? '' : 's'} reached its expected date and awaits server-side contract verification
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="text-sm font-medium text-[#C2410C] hover:text-[#9A3412] cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              Open Portfolio
            </button>
          </div>
          <div className="divide-y divide-[#E4E4E7]">
            {maturedPositions.map((pos) => (
              <div
                key={pos.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#111317] truncate">
                    {pos.assetTitle}
                  </p>
                  <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
                    {CATEGORY_LABELS[pos.category]} · {pos.units} unit
                    {pos.units === 1 ? '' : 's'} · Profit{' '}
                    <span className="text-[#C2410C] font-medium">
                      +{formatCurrency(pos.expectedProfitCents, true, currency, rates)}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="font-mono text-sm font-semibold text-[#111317] tabular-nums">
                    {formatCurrency(pos.expectedPayoutCents, true, currency, rates)}
                  </span>
                  <span className="rounded-lg border border-[#F0D9CD] bg-[#FFF7F2] px-3 py-2 text-[11px] font-semibold text-[#8F2F12]">
                    Awaiting verification
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Portfolio Equity Curve & Upcoming Maturity Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#111317]">
                Portfolio Growth Curve
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Portfolio accounting history only; no forecast or simulated yield is presented as actual performance ({currency})
              </p>
            </div>
            <span className="font-mono text-xs font-medium text-[#C2410C] tabular-nums shrink-0">
              {formatCurrency(summary.totalPortfolioValueCents, false, currency, rates)}
            </span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={summary.equityCurve}
                margin={{ top: 6, right: 8, left: 0, bottom: 2 }}
              >
                <defs>
                  <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C2410C" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#C2410C" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F4F4F5" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    `${currency === 'USD' ? '$' : ''}${Math.round(Number(v) / 1000)}k`
                  }
                />
                <Tooltip
                  formatter={(val, name) => [
                    formatCurrency(Math.round(Number(val ?? 0) * 100), false, currency, rates),
                    name === 'equityDollars' ? 'Portfolio Value' : 'Benchmark',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="equityDollars"
                  stroke="#C2410C"
                  strokeWidth={2}
                  fill="url(#equityFill)"
                />
                <Area
                  type="monotone"
                  dataKey="benchmarkDollars"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111317]">
                Maturity Countdown
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Next active contracts scheduled to settle
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="text-xs font-medium text-[#C2410C] hover:underline cursor-pointer whitespace-nowrap"
            >
              All positions
            </button>
          </div>

          {upcomingMaturities.length === 0 ? (
            <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center text-center text-sm text-[#52525B] gap-2">
              <p>No active maturing contracts.</p>
              <button
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="text-xs font-medium text-[#C2410C] hover:underline cursor-pointer"
              >
                Explore open offerings
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F4F4F5] flex-1">
              {upcomingMaturities.map(({ pos, progress }) => (
                <div key={pos.id} className="py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-[#111317] truncate">
                      {pos.assetTitle}
                    </p>
                    <span className="font-mono text-xs font-medium text-[#B45309] tabular-nums shrink-0">
                      {formatCountdown(progress.remainingMs)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#F4F4F5] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#C2410C]"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#52525B] tabular-nums">
                    <span>{progress.percent}% elapsed</span>
                    <span className="font-mono text-[#111317]">
                      Payout {formatCurrency(pos.expectedPayoutCents, false, currency, rates)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Analytics Row: Allocation & Payout Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col">
          <h2 className="text-base font-semibold text-[#111317] mb-1">
            Active Allocation
          </h2>
          <p className="text-xs text-[#52525B] mb-5">
            Open principal distributed by asset class
          </p>
          {summary.allocation.length === 0 ? (
            <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center text-center">
              <p className="text-sm text-[#52525B] mb-3">No active positions yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="text-sm font-medium text-[#C2410C] hover:text-[#9A3412] cursor-pointer"
              >
                Explore assets
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center gap-6">
              <div className="w-full sm:w-[175px] h-[175px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.allocation}
                      dataKey="valueDollars"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={74}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {summary.allocation.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        formatCurrency(Math.round(Number(val ?? 0) * 100), true, currency, rates)
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 w-full space-y-2.5 text-xs">
                {summary.allocation.map((entry, idx) => {
                  const pct =
                    summary.activePrincipalCents > 0
                      ? Math.round(
                          (entry.principalCents / summary.activePrincipalCents) * 100
                        )
                      : 0;
                  return (
                    <div
                      key={entry.category}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="flex items-center gap-2 text-[#27272A]">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{
                            backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        {entry.label}
                      </span>
                      <span className="font-mono text-[#111317] tabular-nums">
                        {formatCurrency(entry.principalCents, false, currency, rates)} · {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col">
          <h2 className="text-base font-semibold text-[#111317] mb-1">
            Upcoming Maturity Payouts
          </h2>
          <p className="text-xs text-[#52525B] mb-5">
            Principal and projected profit across open positions
          </p>
          {summary.payoutTimeline.length === 0 ? (
            <div className="flex-1 min-h-[200px] flex items-center justify-center text-sm text-[#52525B]">
              Purchase an asset to preview its payout schedule here.
            </div>
          ) : (
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.payoutTimeline}
                  margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F4F4F5" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#52525B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#52525B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      formatCurrency(Math.round(Number(val ?? 0) * 100), true, currency, rates),
                      name === 'principalDollars' ? 'Principal' : 'Projected Profit',
                    ]}
                  />
                  <Bar
                    dataKey="principalDollars"
                    stackId="a"
                    fill="#1E293B"
                    radius={[0, 0, 4, 4]}
                    maxBarSize={48}
                  />
                  <Bar
                    dataKey="profitDollars"
                    stackId="a"
                    fill="#C2410C"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Featured Opportunities */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-[#111317]">
              Featured Marketplace Assets
            </h2>
            <p className="text-sm text-[#52525B] mt-1">
              High-utilization equipment across electronics, drilling machinery, and luxury cars
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('marketplace')}
            className="text-sm font-medium text-[#C2410C] hover:text-[#9A3412] cursor-pointer whitespace-nowrap shrink-0"
          >
            View all {totalCatalogCount} assets
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {featuredAssets.map((asset) => {
            const up = asset.priceChange30dPct >= 0;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => onSelectAsset(asset)}
                className="group text-left bg-white border border-[#E4E4E7] rounded-xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 flex flex-col cursor-pointer"
              >
                <AssetVisual asset={asset} className="w-full aspect-[4/3]" />
                <div className="p-5 flex-1 flex flex-col w-full">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#52525B] mb-1.5">
                    <span className="truncate">
                      {CATEGORY_LABELS[asset.category]}
                    </span>
                    <span
                      className={`font-mono font-medium tabular-nums shrink-0 ${
                        up ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {up ? '+' : ''}
                      {asset.priceChange30dPct.toFixed(1)}% 30d
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#111317] mb-4 leading-snug">
                    {asset.title}
                  </h3>
                  <div className="mt-auto pt-3 border-t border-[#F4F4F5] grid grid-cols-3 gap-2 text-left">
                    <div>
                      <p className="text-[11px] text-[#52525B]">Unit price</p>
                      <p className="font-mono text-sm font-medium text-[#111317] tabular-nums">
                        {formatCurrency(asset.unitPriceCents, false, currency, rates)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#52525B]">Target return</p>
                      <p className="font-mono text-sm font-medium text-[#C2410C] tabular-nums">
                        +{formatRate(asset.returnRateBps)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#52525B]">Cycle</p>
                      <p className="font-mono text-sm font-medium text-[#111317] tabular-nums">
                        {asset.termDays}d
                      </p>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#111317]">
            Recent Ledger Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="text-sm font-medium text-[#C2410C] hover:text-[#9A3412] cursor-pointer whitespace-nowrap"
          >
            Full ledger
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#F4F4F5] text-xs font-medium text-[#52525B]">
                <th className="text-left px-6 py-3">Description</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-left px-4 py-3">Date</th>
                <th className="text-right px-6 py-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {recentTransactions.slice(0, 5).map((tx) => {
                const isCredit = tx.type === 'deposit' || tx.type === 'payout';
                return (
                  <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                    <td className="px-6 py-3.5 text-[#111317] font-medium max-w-[300px] truncate">
                      {tx.referenceTitle}
                    </td>
                    <td className="px-4 py-3.5 text-[#52525B] capitalize">
                      {tx.type}
                    </td>
                    <td className="px-4 py-3.5 text-[#52525B] tabular-nums whitespace-nowrap">
                      {new Date(tx.createdAtMs).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                        isCredit ? 'text-[#C2410C]' : 'text-[#111317]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatCurrency(tx.amountCents, true, currency, rates)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
