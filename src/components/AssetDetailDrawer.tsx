import { useEffect, useState } from 'react';
import { Bookmark, Clock, Minus, Plus, X } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORY_LABELS } from '../data/catalog';
import type { CatalogAsset, CurrencyCode, CycleMode } from '../types';
import {
  calculateProjectedReturn,
  formatCountdown,
  formatCurrency,
  formatRate,
  getOfferingRemainingMs,
  validatePurchaseInput,
} from '../utils/investmentMath';
import { AssetVisual } from './AssetVisual';

interface AssetDetailDrawerProps {
  asset: CatalogAsset | null;
  availableBalanceCents: number;
  isSaved: boolean;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  nowMs: number;
  mountEpochMs: number;
  onClose: () => void;
  onToggleWatchlist: (assetId: string) => void;
  onConfirmPurchase: (asset: CatalogAsset, units: number, cycleMode: CycleMode) => void;
  onOpenDeposit: () => void;
}

export function AssetDetailDrawer({
  asset,
  availableBalanceCents,
  isSaved,
  currency,
  rates,
  nowMs,
  mountEpochMs,
  onClose,
  onToggleWatchlist,
  onConfirmPurchase,
  onOpenDeposit,
}: AssetDetailDrawerProps) {
  const [units, setUnits] = useState(1);
  const [cycleMode, setCycleMode] = useState<CycleMode>('express_demo');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUnits(1);
    setCycleMode('express_demo');
    setError(null);
  }, [asset?.id]);

  if (!asset) return null;

  const projection = calculateProjectedReturn(
    asset.unitPriceCents,
    units,
    asset.returnRateBps,
    asset.termDays
  );

  const validation = validatePurchaseInput(units, asset, availableBalanceCents);
  const offeringRemaining = getOfferingRemainingMs(asset, mountEpochMs, nowMs);
  const isPositiveDelta = asset.priceChange30dPct >= 0;
  const isShortBalance =
    Number.isInteger(units) &&
    units >= 1 &&
    units <= asset.availableUnits &&
    projection.principalCents > availableBalanceCents;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid) {
      setError(validation.error ?? 'Unable to complete purchase.');
      return;
    }
    setError(null);
    onConfirmPurchase(asset, units, cycleMode);
  };

  const chartData = asset.priceHistory.map((pt) => ({
    label: pt.label,
    price: Number((pt.priceDollars * (rates[currency] ?? 1)).toFixed(currency === 'JPY' ? 0 : 2)),
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="asset-drawer-title"
    >
      <div
        className="flex-1 hidden sm:block"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="w-full max-w-[520px] bg-white h-full overflow-y-auto border-l border-[#E4E4E7] flex flex-col shadow-2xl">
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm border-b border-[#E4E4E7] px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs text-[#52525B] truncate">
              {CATEGORY_LABELS[asset.category]} · {asset.code} · {asset.operatorRegion}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onToggleWatchlist(asset.id)}
              aria-label={isSaved ? 'Remove from saved' : 'Save asset'}
              aria-pressed={isSaved}
              className="w-9 h-9 rounded-lg border border-[#E4E4E7] inline-flex items-center justify-center text-[#27272A] hover:bg-[#F6F6F7] cursor-pointer"
            >
              <Bookmark
                className={`w-4 h-4 ${
                  isSaved ? 'fill-[#C2410C] text-[#C2410C]' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close asset detail drawer"
              className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#52525B] hover:bg-[#F1F4F8] hover:text-[#111317] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
          <AssetVisual asset={asset} className="w-full aspect-[16/10] shrink-0" />

          <div className="p-5 sm:p-6 space-y-6 flex-1">
            <div>
              <div className="flex items-center justify-between gap-3 mb-2">
                <span className="text-xs font-medium text-[#C2410C]">
                  Projected {formatRate(asset.minReturnBps)} – {formatRate(asset.returnRateBps)}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#B45309] tabular-nums">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Closes in {formatCountdown(offeringRemaining)}
                </span>
              </div>
              <h2
                id="asset-drawer-title"
                className="font-display text-2xl font-bold text-[#111317] mb-2"
              >
                {asset.title}
              </h2>
              <p className="text-sm text-[#3F3F46] leading-relaxed">
                {asset.summary}
              </p>
            </div>

            {/* Interactive 8-Week Price History Chart */}
            <div className="bg-[#F6F6F7] border border-[#E4E4E7] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#111317]">
                  Valuation Trend ({currency})
                </p>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    isPositiveDelta ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                  }`}
                >
                  {isPositiveDelta ? '+' : ''}
                  {asset.priceChange30dPct.toFixed(1)}% (30d)
                </span>
              </div>
              <div className="h-[130px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E4E4E7" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#71717A' }} axisLine={false} tickLine={false} />
                    <YAxis
                      domain={['dataMin - 100', 'dataMax + 100']}
                      tick={{ fontSize: 10, fill: '#71717A' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        currency === 'JPY'
                          ? `${Math.round(Number(v) / 1000)}k`
                          : `${Number(v).toLocaleString()}`
                      }
                    />
                    <Tooltip
                      formatter={(val) => [
                        `${Number(val ?? 0).toLocaleString()} ${currency}`,
                        'Unit Valuation',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="price"
                      stroke={isPositiveDelta ? '#C2410C' : '#B91C1C'}
                      strokeWidth={2}
                      fill={isPositiveDelta ? '#C2410C' : '#B91C1C'}
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Key Specs */}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 py-4 border-y border-[#E4E4E7] text-sm">
              {asset.specs.map((spec) => (
                <div key={spec.label}>
                  <dt className="text-xs text-[#52525B]">{spec.label}</dt>
                  <dd className="font-medium text-[#111317] mt-0.5 tabular-nums">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>

            {/* Unit Stepper */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="unit-quantity-input"
                  className="text-sm font-medium text-[#111317]"
                >
                  Number of units
                </label>
                <span className="text-xs text-[#52525B] tabular-nums">
                  {asset.availableUnits} open ·{' '}
                  {formatCurrency(asset.unitPriceCents, false, currency, rates)} each
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setUnits((u) => Math.max(0, u - 1));
                  }}
                  aria-label="Decrease units"
                  className="w-11 h-11 rounded-lg border border-[#D4D4D8] inline-flex items-center justify-center hover:bg-[#F6F6F7] cursor-pointer shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  id="unit-quantity-input"
                  type="number"
                  min={0}
                  max={asset.availableUnits}
                  value={units}
                  onChange={(e) => {
                    setError(null);
                    setUnits(Number(e.target.value));
                  }}
                  className="flex-1 h-11 text-center font-mono text-base font-semibold border border-[#D4D4D8] rounded-lg tabular-nums focus:border-[#C2410C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setUnits((u) => Math.min(asset.availableUnits, u + 1));
                  }}
                  aria-label="Increase units"
                  className="w-11 h-11 rounded-lg border border-[#D4D4D8] inline-flex items-center justify-center hover:bg-[#F6F6F7] cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Settlement Cycle Mode */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#111317]">
                Settlement cycle mode
              </p>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F4F5] rounded-lg">
                <button
                  type="button"
                  onClick={() => setCycleMode('express_demo')}
                  className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    cycleMode === 'express_demo'
                      ? 'bg-white text-[#111317] shadow-sm'
                      : 'text-[#52525B] hover:text-[#111317]'
                  }`}
                >
                  Express ({asset.expressSeconds}s demo)
                </button>
                <button
                  type="button"
                  onClick={() => setCycleMode('standard')}
                  className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    cycleMode === 'standard'
                      ? 'bg-white text-[#111317] shadow-sm'
                      : 'text-[#52525B] hover:text-[#111317]'
                  }`}
                >
                  Standard ({asset.termDays} days)
                </button>
              </div>
            </div>

            {/* Return Calculator Breakdown */}
            <div className="bg-[#F6F6F7] border border-[#E4E4E7] rounded-xl p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#52525B]">Principal investment</span>
                <span className="font-mono font-medium text-[#111317] tabular-nums">
                  {formatCurrency(projection.principalCents, true, currency, rates)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#52525B]">
                  Target profit ({formatRate(asset.returnRateBps)})
                </span>
                <span className="font-mono font-medium text-[#C2410C] tabular-nums">
                  +{formatCurrency(projection.expectedProfitCents, true, currency, rates)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#52525B]">
                <span>Daily accrual · Annualized APR</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(projection.dailyYieldCents, true, currency, rates)}/d ·{' '}
                  {projection.annualizedAprPct.toFixed(1)}%
                </span>
              </div>
              <div className="pt-2.5 border-t border-[#D4D4D8] flex items-center justify-between">
                <span className="font-semibold text-[#111317]">
                  Projected payout at maturity
                </span>
                <span className="font-mono text-base font-bold text-[#111317] tabular-nums">
                  {formatCurrency(projection.expectedPayoutCents, true, currency, rates)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-[#52525B]">Available wallet balance</span>
              <span className="font-mono font-medium text-[#111317] tabular-nums">
                {formatCurrency(availableBalanceCents, true, currency, rates)}
              </span>
            </div>

            {(error || (isShortBalance && validation.error)) && (
              <div
                role="alert"
                className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5 space-y-2"
              >
                <p>{error ?? validation.error}</p>
                {isShortBalance && (
                  <button
                    type="button"
                    onClick={onOpenDeposit}
                    className="text-xs font-semibold text-[#B91C1C] underline cursor-pointer"
                  >
                    Deposit funds via secure checkout
                  </button>
                )}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-[#111317]">
                Asset underwriting highlights
              </p>
              <ul className="space-y-1.5 text-xs text-[#3F3F46]">
                {asset.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="text-[#C2410C] mt-0.5" aria-hidden="true">
                      •
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="sticky bottom-0 bg-white border-t border-[#E4E4E7] p-4 sm:p-5">
            <button
              type="submit"
              className="w-full py-3 px-5 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer min-h-[46px]"
            >
              Confirm Investment ·{' '}
              {formatCurrency(projection.principalCents, true, currency, rates)}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
