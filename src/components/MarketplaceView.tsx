import { useMemo, useState } from 'react';
import { Bookmark, ChevronDown, Clock, GitCompare, LayoutGrid, List, Search } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, YAxis } from 'recharts';
import { CATEGORY_LABELS } from '../data/catalog';
import type { AssetCategory, CatalogAsset, CurrencyCode } from '../types';
import {
  formatCurrency,
  formatRate,
  summarizeMarketplace,
} from '../utils/investmentMath';
import { AssetVisual } from './AssetVisual';

interface MarketplaceViewProps {
  assets: CatalogAsset[];
  watchlist: string[];
  compareIds: string[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  fxSource: 'live' | 'fallback';
  nowMs: number;
  mountEpochMs: number;
  onChangeCurrency: (code: CurrencyCode) => void;
  onToggleWatchlist: (assetId: string) => void;
  onToggleCompare: (assetId: string) => void;
  onOpenCompare: () => void;
  onSelectAsset: (asset: CatalogAsset) => void;
}

type FilterOption = 'all' | AssetCategory | 'saved';
type RiskFilter = 'all' | 'Conservative' | 'Balanced' | 'Growth';
type TermFilter = 'all' | 'short' | 'medium' | 'long';
type SortOption = 'featured' | 'return_desc' | 'term_asc' | 'price_asc' | 'delta_desc';

const FILTER_TABS: Array<{ id: FilterOption; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'drilling', label: 'Machinery & Drilling' },
  { id: 'vehicles', label: 'Luxury & Cars' },
  { id: 'energy', label: 'Energy' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'saved', label: 'Saved' },
];

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY', 'AUD'];

export function MarketplaceView({
  assets,
  watchlist,
  compareIds,
  currency,
  rates,
  fxSource,
  nowMs,
  mountEpochMs,
  onChangeCurrency,
  onToggleWatchlist,
  onToggleCompare,
  onOpenCompare,
  onSelectAsset,
}: MarketplaceViewProps) {
  void mountEpochMs;
  void nowMs;
  const [filter, setFilter] = useState<FilterOption>('all');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [termFilter, setTermFilter] = useState<TermFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  const stats = useMemo(() => summarizeMarketplace(assets), [assets]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assets.filter((asset) => {
      if (filter === 'saved' && !watchlist.includes(asset.id)) return false;
      if (filter !== 'all' && filter !== 'saved' && asset.category !== filter) {
        return false;
      }
      if (riskFilter !== 'all' && asset.riskTier !== riskFilter) return false;
      if (termFilter === 'short' && asset.termDays > 45) return false;
      if (termFilter === 'medium' && (asset.termDays <= 45 || asset.termDays > 90)) return false;
      if (termFilter === 'long' && asset.termDays <= 90) return false;
      if (!q) return true;
      return (
        asset.title.toLowerCase().includes(q) ||
        asset.code.toLowerCase().includes(q) ||
        asset.operatorRegion.toLowerCase().includes(q) ||
        CATEGORY_LABELS[asset.category].toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'return_desc') return b.returnRateBps - a.returnRateBps;
      if (sortBy === 'term_asc') return a.termDays - b.termDays;
      if (sortBy === 'price_asc') return a.unitPriceCents - b.unitPriceCents;
      if (sortBy === 'delta_desc') return b.priceChange30dPct - a.priceChange30dPct;
      return Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    });
  }, [assets, filter, riskFilter, termFilter, searchQuery, sortBy, watchlist]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111317]">
            Asset Marketplace
          </h1>
          <p className="text-sm text-[#52525B] mt-1.5">
            Explore an illustrative catalogue of electronics, industrial machinery, energy equipment and premium vehicles. Search, compare and model indicative terms before verified offerings launch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <GitCompare className="w-3.5 h-3.5" />
              Compare ({compareIds.length})
            </button>
          )}
          <div
            role="group"
            aria-label="Marketplace view mode"
            className="inline-flex items-center bg-[#F4F4F5] p-0.5 rounded-lg border border-[#E4E4E7]"
          >
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white text-[#C2410C] shadow-xs'
                  : 'text-[#52525B] hover:text-[#111317]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Terminal table view"
              aria-pressed={viewMode === 'table'}
              className={`w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white text-[#C2410C] shadow-xs'
                  : 'text-[#52525B] hover:text-[#111317]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <select
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              aria-label="Display currency"
              className="appearance-none pl-3 pr-8 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs font-mono font-semibold text-[#111317] focus:border-[#C2410C] focus:outline-none min-h-[38px] cursor-pointer"
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-[#F0D9CD] bg-[#FFF7F2] px-4 py-3.5 text-xs leading-relaxed text-[#805E4D]">
        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FCE6D9] font-bold text-[#8F2F12]">i</span>
        <p><strong className="text-[#74250E]">Illustrative catalogue — not live investment offers.</strong> Prices, 30-day changes, availability, utilization, valuation paths and target rates are example data. They are not sourced from verified operators and must not be treated as current market quotes or promised yields. Investment orders are disabled.</p>
      </div>

      {/* Marketplace Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-[11px] font-medium text-[#52525B] mb-1">
            Illustrative Catalogue Value
          </p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#111317] tabular-nums">
            {formatCurrency(stats.totalVolumeCents, false, currency, rates)}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-b lg:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-[11px] font-medium text-[#52525B] mb-1">
            Weighted Target Rate
          </p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#C2410C] tabular-nums">
            +{formatRate(stats.avgReturnBps)}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-r border-[#E4E4E7]">
          <p className="text-[11px] font-medium text-[#52525B] mb-1">
            Sample Units
          </p>
          <p className="font-mono text-lg sm:text-xl font-semibold text-[#111317] tabular-nums">
            {stats.openUnits} units
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-[11px] font-medium text-[#52525B] mb-1">
            FX Pricing Feed
          </p>
          <p className="font-mono text-sm sm:text-base font-medium text-[#111317] tabular-nums">
            1 USD = {rates[currency].toFixed(currency === 'JPY' ? 2 : 4)} {currency}
          </p>
          <p className="text-[11px] text-[#52525B] mt-0.5">
            {fxSource === 'live' ? 'Live FX API synced' : 'Reference FX rates'}
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-6">
            <Search
              className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search electronics, excavators, luxury cars, region..."
              aria-label="Search marketplace assets"
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#D4D4D8] rounded-lg text-sm text-[#111317] placeholder:text-[#7B8794] focus:border-[#C2410C] focus:outline-none min-h-[42px]"
            />
          </div>

          <div className="md:col-span-2 relative">
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value as RiskFilter)}
              aria-label="Filter by risk tier"
              className="w-full appearance-none pl-3 pr-8 py-2.5 bg-white border border-[#D4D4D8] rounded-lg text-xs sm:text-sm text-[#111317] focus:border-[#C2410C] focus:outline-none min-h-[42px] cursor-pointer"
            >
              <option value="all">All Risk</option>
              <option value="Conservative">Conservative</option>
              <option value="Balanced">Balanced</option>
              <option value="Growth">Growth</option>
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="md:col-span-2 relative">
            <select
              value={termFilter}
              onChange={(e) => setTermFilter(e.target.value as TermFilter)}
              aria-label="Filter by term duration"
              className="w-full appearance-none pl-3 pr-8 py-2.5 bg-white border border-[#D4D4D8] rounded-lg text-xs sm:text-sm text-[#111317] focus:border-[#C2410C] focus:outline-none min-h-[42px] cursor-pointer"
            >
              <option value="all">All Terms</option>
              <option value="short">≤ 45 days</option>
              <option value="medium">46–90 days</option>
              <option value="long">&gt; 90 days</option>
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="md:col-span-2 relative">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort assets"
              className="w-full appearance-none pl-3 pr-8 py-2.5 bg-white border border-[#D4D4D8] rounded-lg text-xs sm:text-sm text-[#111317] focus:border-[#C2410C] focus:outline-none min-h-[42px] cursor-pointer"
            >
              <option value="featured">Featured</option>
              <option value="return_desc">Highest Return</option>
              <option value="delta_desc">Top 30d Trend</option>
              <option value="term_asc">Shortest Term</option>
              <option value="price_asc">Lowest Entry</option>
            </select>
            <ChevronDown
              className="w-4 h-4 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            const countLabel = tab.id === 'saved' ? ` (${watchlist.length})` : '';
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
                {tab.label}
                {countLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Grid */}
      {filteredAssets.length === 0 ? (
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-12 text-center">
          <h2 className="text-base font-semibold text-[#111317] mb-1">
            No matching assets found
          </h2>
          <p className="text-sm text-[#52525B] mb-5">
            Adjust your filters or search query to inspect all available equipment offerings.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setRiskFilter('all');
              setTermFilter('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11px] font-semibold uppercase tracking-wide text-[#52525B]">
                  <th className="text-left px-5 py-3">Asset</th>
                  <th className="text-left px-3 py-3">Sector</th>
                  <th className="text-right px-3 py-3">Unit Price</th>
                  <th className="text-right px-3 py-3">30d Trend</th>
                  <th className="text-right px-3 py-3">Projected</th>
                  <th className="text-right px-3 py-3">Term</th>
                  <th className="text-right px-3 py-3">Util</th>
                  <th className="text-right px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEE]">
                {filteredAssets.map((asset) => {
                  const isPositive = asset.priceChange30dPct >= 0;
                  return (
                    <tr key={asset.id} className="hover:bg-[#FFF7ED]/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => onSelectAsset(asset)}
                          className="text-left cursor-pointer group"
                        >
                          <p className="font-semibold text-[#111317] group-hover:text-[#C2410C] transition-colors whitespace-nowrap">
                            {asset.title}
                          </p>
                          <p className="font-mono text-[11px] text-[#71717A]">
                            {asset.code} · {asset.termDays}d term · {asset.availableUnits} open
                          </p>
                        </button>
                      </td>
                      <td className="px-3 py-3.5 text-xs text-[#52525B] whitespace-nowrap">
                        {CATEGORY_LABELS[asset.category]}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-[#111317] tabular-nums whitespace-nowrap">
                        {formatCurrency(asset.unitPriceCents, false, currency, rates)}
                      </td>
                      <td
                        className={`px-3 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          isPositive ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {asset.priceChange30dPct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-[#C2410C] tabular-nums whitespace-nowrap">
                        +{formatRate(asset.returnRateBps)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs text-[#B45309] tabular-nums whitespace-nowrap">
                        {asset.termDays} days
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs text-[#52525B] tabular-nums whitespace-nowrap">
                        {asset.utilizationPct}%
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectAsset(asset)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#111317] hover:bg-[#C2410C] rounded-md transition-colors cursor-pointer"
                        >
                          View details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAssets.map((asset) => {
            const isSaved = watchlist.includes(asset.id);
            const isCompared = compareIds.includes(asset.id);
            const soldPct = Math.round(
              ((asset.totalUnits - asset.availableUnits) / asset.totalUnits) * 100
            );
            const isPositiveDelta = asset.priceChange30dPct >= 0;

            return (
              <article
                key={asset.id}
                className="group bg-white border border-[#E4E4E7] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset)}
                    aria-label={`Inspect ${asset.title}`}
                    className="block w-full cursor-pointer"
                  >
                    <AssetVisual asset={asset} className="w-full aspect-[4/3]" />
                  </button>
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleCompare(asset.id)}
                      aria-label={
                        isCompared
                          ? `Remove ${asset.title} from comparison`
                          : `Compare ${asset.title}`
                      }
                      aria-pressed={isCompared}
                      className={`w-9 h-9 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer ${
                        isCompared
                          ? 'bg-[#C2410C] border-[#C2410C] text-white'
                          : 'bg-white/90 hover:bg-white border-[#E4E4E7] text-[#27272A]'
                      }`}
                    >
                      <GitCompare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(asset.id)}
                      aria-label={
                        isSaved
                          ? `Remove ${asset.title} from saved`
                          : `Save ${asset.title}`
                      }
                      aria-pressed={isSaved}
                      className="w-9 h-9 rounded-lg bg-white/90 hover:bg-white border border-[#E4E4E7] inline-flex items-center justify-center text-[#27272A] transition-colors cursor-pointer"
                    >
                      <Bookmark
                        className={`w-4 h-4 ${
                          isSaved ? 'fill-[#C2410C] text-[#C2410C]' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#52525B] mb-1.5">
                    <span className="truncate">
                      {CATEGORY_LABELS[asset.category]} · {asset.code}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#B45309] tabular-nums shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {formatCountdown(offeringRemaining)}
                    </span>
                  </div>

                  <h2 className="text-base font-semibold text-[#111317] leading-snug mb-2">
                    {asset.title}
                  </h2>

                  {/* Price Trend Sparkline + 30d Delta */}
                  <div className="flex items-center gap-3 mb-4 py-2 px-3 bg-[#F6F6F7] rounded-lg border border-[#F4F4F5]">
                    <div className="h-9 flex-1 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={asset.priceHistory} margin={{ top: 3, right: 2, left: 2, bottom: 3 }}>
                          <YAxis hide domain={['dataMin', 'dataMax']} />
                          <Area
                            type="monotone"
                            dataKey="priceDollars"
                            stroke={isPositiveDelta ? '#C2410C' : '#B91C1C'}
                            strokeWidth={1.75}
                            fill={isPositiveDelta ? '#C2410C' : '#B91C1C'}
                            fillOpacity={0.12}
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          isPositiveDelta ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {isPositiveDelta ? '+' : ''}
                        {asset.priceChange30dPct.toFixed(1)}%
                      </p>
                      <p className="text-[10px] text-[#52525B]">30d price</p>
                    </div>
                  </div>

                  <div className="mt-auto space-y-3.5">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <p className="text-[11px] text-[#52525B]">Unit price</p>
                        <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums">
                          {formatCurrency(asset.unitPriceCents, false, currency, rates)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#52525B]">Projected</p>
                        <p className="font-mono text-sm font-semibold text-[#C2410C] tabular-nums">
                          +{formatRate(asset.returnRateBps)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#52525B]">Maturity</p>
                        <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums">
                          {asset.termDays}d
                        </p>
                      </div>
                    </div>

                    {/* Batch Funding Progress */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#52525B] tabular-nums">
                        <span>{soldPct}% allocated</span>
                        <span>{asset.availableUnits} units open</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#F4F4F5] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#C2410C]"
                          style={{ width: `${soldPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[11px] text-[#52525B] truncate">
                        Indicative · {asset.riskTier} example
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectAsset(asset)}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#111317] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
                      >
                        View details
                      </button>
                    </div>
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
