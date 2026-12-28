import { useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  ChevronDown,
  Download,
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORY_LABELS } from '../data/catalog';
import { AssetAdminPanel } from './AssetAdminPanel';
import type {
  AssetCategory,
  CatalogAsset,
  CurrencyCode,
  InvestmentPosition,
  LedgerTransaction,
  ManagedAsset,
  ManagementSettings,
  MarketPulseResponse,
  PaymentGatewayStatus,
  PriceAlert,
  SystemHealthResponse,
} from '../types';
import {
  buildPositionsCsv,
  buildTransactionsCsv,
  computeAllocationDrift,
  formatCurrency,
  formatRate,
  simulateCompoundingCurve,
} from '../utils/investmentMath';

interface ManagementViewProps {
  assets: CatalogAsset[];
  positions: InvestmentPosition[];
  transactions: LedgerTransaction[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  fxSource: 'live' | 'fallback';
  benchmarksSource: 'live' | 'reference';
  pulse: MarketPulseResponse;
  health: SystemHealthResponse;
  paymentStatus: PaymentGatewayStatus;
  refreshingFeeds: boolean;
  priceAlerts: PriceAlert[];
  settings: ManagementSettings;
  onRefreshFeeds: () => void;
  onAddAlert: (alert: Omit<PriceAlert, 'id' | 'active' | 'createdAtMs'>) => void;
  onToggleAlert: (id: string) => void;
  onRemoveAlert: (id: string) => void;
  onUpdateSettings: (next: ManagementSettings) => void;
  onSelectAsset: (asset: CatalogAsset) => void;
  isAdmin: boolean;
  adminAssets: ManagedAsset[];
  adminAssetsLoading: boolean;
  onRefreshAdminAssets: () => Promise<void>;
}

const CATEGORIES: AssetCategory[] = ['electronics', 'drilling', 'vehicles', 'energy', 'industrial'];
const HORIZONS = [3, 6, 12, 24] as const;

export function ManagementView({
  assets,
  positions,
  transactions,
  currency,
  rates,
  fxSource,
  benchmarksSource,
  pulse,
  health,
  paymentStatus,
  refreshingFeeds,
  priceAlerts,
  settings,
  onRefreshFeeds,
  onAddAlert,
  onToggleAlert,
  onRemoveAlert,
  onUpdateSettings,
  onSelectAsset,
  isAdmin,
  adminAssets,
  adminAssetsLoading,
  onRefreshAdminAssets,
}: ManagementViewProps) {
  // Simulator state
  const [simAssetId, setSimAssetId] = useState(assets[0]?.id ?? 'vanguard-hydraulic-rig');
  const [simUnits, setSimUnits] = useState(2);
  const [simMonths, setSimMonths] = useState<number>(12);

  // Alert creation state
  const [alertAssetId, setAlertAssetId] = useState(assets[0]?.id ?? 'vanguard-hydraulic-rig');
  const [alertCondition, setAlertCondition] = useState<'return_above' | 'price_below'>('return_above');
  const [alertThreshold, setAlertThreshold] = useState('15.0');

  const simAsset = useMemo(
    () => assets.find((a) => a.id === simAssetId) ?? assets[0],
    [assets, simAssetId]
  );

  const simCurve = useMemo(() => {
    if (!simAsset) return [];
    return simulateCompoundingCurve(
      simAsset.unitPriceCents,
      simUnits,
      simAsset.returnRateBps,
      simAsset.termDays,
      simMonths
    );
  }, [simAsset, simUnits, simMonths]);

  const simFinal = simCurve[simCurve.length - 1];
  const compoundBonusDollars = simFinal
    ? simFinal.compoundedDollars - simFinal.linearDollars
    : 0;

  const driftRows = useMemo(
    () => computeAllocationDrift(positions, settings.targetAllocationPct),
    [positions, settings.targetAllocationPct]
  );

  const totalTargetPct = useMemo(
    () =>
      CATEGORIES.reduce(
        (sum, cat) => sum + (settings.targetAllocationPct[cat] ?? 0),
        0
      ),
    [settings.targetAllocationPct]
  );

  const momentumData = useMemo(
    () =>
      pulse.categoryMomentum.map((item) => ({
        name: CATEGORY_LABELS[item.category].split(' ')[0],
        demand: item.demandIndex,
        utilization: item.avgUtilizationPct,
        trendPct: item.trendPct,
      })),
    [pulse.categoryMomentum]
  );

  const handleTargetWeightChange = (cat: AssetCategory, val: number) => {
    const safe = Math.max(0, Math.min(100, Math.round(val || 0)));
    onUpdateSettings({
      ...settings,
      targetAllocationPct: {
        ...settings.targetAllocationPct,
        [cat]: safe,
      },
    });
  };

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const asset = assets.find((a) => a.id === alertAssetId);
    const num = Number(alertThreshold);
    if (!asset || !Number.isFinite(num) || num <= 0) return;
    onAddAlert({
      assetId: asset.id,
      assetTitle: asset.title,
      condition: alertCondition,
      thresholdValue: num,
    });
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const dateStamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111317]">
            Management &amp; Intelligence Console
          </h1>
          <p className="text-sm text-[#52525B] mt-1.5">
            External market-feed monitoring, hypothetical return modeling, and local portfolio preferences. Operator performance and automated financial actions are not connected.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshFeeds}
          disabled={refreshingFeeds}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[40px] self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshingFeeds ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {refreshingFeeds ? 'Refreshing Live APIs...' : 'Refresh Live Feeds'}
        </button>
      </div>

      {isAdmin && (
        <AssetAdminPanel
          assets={adminAssets}
          loading={adminAssetsLoading}
          onChanged={onRefreshAdminAssets}
        />
      )}

      {!isAdmin && (
        <section className="flex items-start gap-3 rounded-xl border border-[#E9D1C3] bg-[#FFFAF7] p-4 text-xs leading-relaxed text-[#806A5E]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#8F2F12]" />
          <p><strong className="text-[#6E321A]">Administrator tools are protected.</strong> Asset creation, pricing, publication and image uploads are available only to accounts provisioned with the Firebase admin claim.</p>
        </section>
      )}

      {/* Live API & Service Status Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-5 border-b sm:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1">FX Rates Feed</p>
          <p className="font-mono text-base font-semibold text-[#111317]">
            {fxSource === 'live' ? 'Live Synced' : 'Reference Fallback'}
          </p>
          <p className="text-[11px] font-mono text-[#71717A] mt-1 truncate">
            {pulse.fxProvider}
          </p>
        </div>
        <div className="p-5 border-b lg:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1">Macro &amp; Gold Feed</p>
          <p className="font-mono text-base font-semibold text-[#C2410C]">
            {benchmarksSource === 'live' ? 'Live Synced' : 'Reference Index'}
          </p>
          <p className="text-[11px] font-mono text-[#71717A] mt-1 tabular-nums">
            Latency: {pulse.latencyMs}ms · {pulse.macroProvider}
          </p>
        </div>
        <div className="p-5 border-b sm:border-b-0 sm:border-r border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1">Payment Gateway</p>
          <p className="font-mono text-base font-semibold text-[#111317]">
            {paymentStatus.mode === 'live' ? 'Provider connected' : 'Disabled — onboarding required'}
          </p>
          <p className="text-[11px] text-[#71717A] mt-1">
            {paymentStatus.supportedCurrencies.length} display currencies · payments disabled
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#52525B] mb-1">API Server Health</p>
          <p className="font-mono text-base font-semibold text-[#111317]">
            {health.ok ? 'Operational' : 'Degraded'}
          </p>
          <p className="text-[11px] font-mono text-[#71717A] mt-1 tabular-nums">
            Uptime: {Math.max(1, health.uptimeSec)}s · Last sync {new Date(pulse.fetchedAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </p>
        </div>
      </section>

      {/* Compounding ROI Simulator & Category Momentum */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#111317] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                Compounding Profit Simulator
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Hypothetical scenarios based on the inputs below; not an asset forecast or investor return promise ({currency})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#52525B]">Asset</span>
              <div className="relative">
                <select
                  value={simAssetId}
                  onChange={(e) => setSimAssetId(e.target.value)}
                  className="w-full appearance-none pl-3 pr-8 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs text-[#111317] focus:border-[#C2410C] focus:outline-none min-h-[38px] cursor-pointer"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} (+{formatRate(a.returnRateBps)}/{a.termDays}d)
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="w-3.5 h-3.5 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#52525B]">Units</span>
              <input
                type="number"
                min={1}
                max={50}
                value={simUnits}
                onChange={(e) => setSimUnits(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg font-mono text-xs tabular-nums focus:border-[#C2410C] focus:outline-none min-h-[38px]"
              />
            </label>
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#52525B] block">Horizon</span>
              <div className="grid grid-cols-4 gap-1 bg-[#F4F4F5] p-1 rounded-lg min-h-[38px] items-center">
                {HORIZONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSimMonths(m)}
                    className={`py-1.5 text-[11px] font-mono font-medium rounded-md cursor-pointer transition-colors ${
                      simMonths === m
                        ? 'bg-[#C2410C] text-white'
                        : 'text-[#52525B] hover:text-[#111317]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 bg-[#F6F6F7] border border-[#E4E4E7] rounded-lg p-3.5 text-center sm:text-left">
            <div>
              <p className="text-[11px] text-[#52525B]">Starting Principal</p>
              <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums mt-0.5">
                {formatCurrency((simAsset?.unitPriceCents ?? 0) * simUnits, false, currency, rates)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#52525B]">Hypothetical Value</p>
              <p className="font-mono text-sm font-semibold text-[#C2410C] tabular-nums mt-0.5">
                {formatCurrency((simFinal?.compoundedDollars ?? 0) * 100, false, currency, rates)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#52525B]">Scenario Difference</p>
              <p className="font-mono text-sm font-semibold text-[#111317] tabular-nums mt-0.5">
                +{formatCurrency(compoundBonusDollars * 100, false, currency, rates)}
              </p>
            </div>
          </div>

          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simCurve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="compoundOrange" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C2410C" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#C2410C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECECEE" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: '#52525B' }}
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
                    formatCurrency(Math.round(Number(val ?? 0) * 100), false, currency, rates),
                    name === 'compoundedDollars'
                      ? 'Compounded'
                      : name === 'linearDollars'
                      ? 'Linear Payout'
                      : 'Principal',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="compoundedDollars"
                  stroke="#C2410C"
                  strokeWidth={2.2}
                  fill="url(#compoundOrange)"
                />
                <Area
                  type="monotone"
                  dataKey="linearDollars"
                  stroke="#74250E"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Momentum & Demand Index */}
        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col gap-5">
          <div>
            <h2 className="text-base font-semibold text-[#111317] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
              Sector Demand &amp; Utilization
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Awaiting verified operator integrations and utilization reports
            </p>
          </div>

          {pulse.categoryMomentum.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center rounded-xl border border-dashed border-[#E9D8CE] bg-[#FFFAF7] px-5 text-center text-xs leading-relaxed text-[#806A5E]">
              No verified asset-operator demand or utilization feed is connected. Sector performance is intentionally not estimated from sample catalogue entries.
            </div>
          ) : (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={momentumData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECECEE" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[70, 100]}
                  tick={{ fontSize: 11, fill: '#52525B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip />
                <Bar dataKey="utilization" name="Utilization %" fill="#C2410C" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="demand" name="Demand Index" fill="#74250E" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          )}

          <div className="divide-y divide-[#ECECEE] text-xs mt-auto">
            {pulse.categoryMomentum.map((m) => (
              <div key={m.category} className="py-2 flex items-center justify-between gap-3">
                <span className="font-medium text-[#111317]">
                  {CATEGORY_LABELS[m.category]}
                </span>
                <div className="flex items-center gap-4 font-mono tabular-nums">
                  <span className="text-[#52525B]">{m.avgUtilizationPct}% util</span>
                  <span className="text-[#C2410C] font-semibold">+{m.trendPct.toFixed(1)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Portfolio Rebalancing & Automation Controls */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111317] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
                Target Allocation &amp; Rebalancing
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Adjust target sector weights to calculate exact portfolio drift and rebalance deltas
              </p>
            </div>
            <span
              className={`font-mono text-xs font-semibold tabular-nums ${
                totalTargetPct === 100 ? 'text-[#C2410C]' : 'text-[#B91C1C]'
              }`}
            >
              Total: {totalTargetPct}%
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#ECECEE] text-[#52525B] font-medium">
                  <th className="text-left px-5 py-3">Sector</th>
                  <th className="text-right px-3 py-3">Current</th>
                  <th className="text-right px-3 py-3">Target %</th>
                  <th className="text-right px-3 py-3">Drift</th>
                  <th className="text-right px-5 py-3">Action Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECEE]">
                {driftRows.map((row) => (
                  <tr key={row.category} className="hover:bg-[#FAFAFA]">
                    <td className="px-5 py-3 font-medium text-[#111317] whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#52525B]">
                      {row.currentPct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={row.targetPct}
                        aria-label={`Target percent for ${row.label}`}
                        onChange={(e) =>
                          handleTargetWeightChange(row.category, Number(e.target.value))
                        }
                        className="w-16 px-2 py-1 text-right font-mono border border-[#D4D4D8] rounded bg-white tabular-nums focus:border-[#C2410C] focus:outline-none"
                      />
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-medium tabular-nums ${
                        Math.abs(row.driftPct) <= 3
                          ? 'text-[#52525B]'
                          : row.driftPct > 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#C2410C]'
                      }`}
                    >
                      {row.driftPct > 0 ? '+' : ''}
                      {row.driftPct.toFixed(1)}%
                    </td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {row.deltaCents === 0 ? (
                        <span className="text-[#71717A]">Balanced</span>
                      ) : row.deltaCents > 0 ? (
                        <span className="text-[#C2410C]">
                          Buy {formatCurrency(row.deltaCents, false, currency, rates)}
                        </span>
                      ) : (
                        <span className="text-[#52525B]">
                          Trim {formatCurrency(Math.abs(row.deltaCents), false, currency, rates)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Automation Rules & Exports */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#111317]">
                Automation Rules
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                Local preference controls only — automatic settlement and payout routing are not enabled
              </p>
            </div>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-lg border border-[#E4E4E7] cursor-pointer hover:bg-[#FAFAFA]">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#111317]">
                  Auto-Reinvest Matured Principal
                </p>
                <p className="text-xs text-[#52525B]">
                  Saves a display preference only; no investment will be automatically reinvested
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoReinvestMatured}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    autoReinvestMatured: e.target.checked,
                  })
                }
                className="mt-1 w-4 h-4 accent-[#C2410C] cursor-pointer"
              />
            </label>

            <label className="flex items-start justify-between gap-4 p-3.5 rounded-lg border border-[#E4E4E7] cursor-pointer hover:bg-[#FAFAFA]">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#111317]">
                  Default Bank Payout Routing
                </p>
                <p className="text-xs text-[#52525B]">
                  Saves a preference only; no bank beneficiary is connected or paid automatically
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.autoPayoutToDefaultBank}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    autoPayoutToDefaultBank: e.target.checked,
                  })
                }
                className="mt-1 w-4 h-4 accent-[#C2410C] cursor-pointer"
              />
            </label>
          </div>

          <div className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#111317]">
              Management Reports
            </h2>
            <p className="text-xs text-[#52525B]">
              Download structured snapshots for accounting and audit workflows
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `meridian-positions-${dateStamp}.csv`,
                    buildPositionsCsv(positions),
                    'text/csv;charset=utf-8;'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#111317] border border-[#D4D4D8] hover:bg-[#F4F4F5] rounded-lg cursor-pointer min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5 text-[#C2410C]" />
                Positions CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `meridian-ledger-${dateStamp}.csv`,
                    buildTransactionsCsv(transactions),
                    'text/csv;charset=utf-8;'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium text-[#111317] border border-[#D4D4D8] hover:bg-[#F4F4F5] rounded-lg cursor-pointer min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5 text-[#C2410C]" />
                Full Ledger CSV
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Price & Yield Alerts */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-[#111317] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#C2410C]" aria-hidden="true" />
            Watchlist Price &amp; Yield Alerts
          </h2>
          <p className="text-xs text-[#52525B] mt-0.5">
            Track target entry prices and profit rate thresholds across the 12-asset catalog
          </p>
        </div>

        <form
          onSubmit={handleCreateAlert}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
        >
          <div className="sm:col-span-5">
            <label className="text-[11px] font-medium text-[#52525B] block mb-1">
              Asset
            </label>
            <select
              value={alertAssetId}
              onChange={(e) => setAlertAssetId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px]"
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="text-[11px] font-medium text-[#52525B] block mb-1">
              Condition
            </label>
            <select
              value={alertCondition}
              onChange={(e) => {
                const next = e.target.value as 'return_above' | 'price_below';
                setAlertCondition(next);
                setAlertThreshold(next === 'return_above' ? '15.0' : '5000');
              }}
              className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px]"
            >
              <option value="return_above">Return ≥ %</option>
              <option value="price_below">Unit Price ≤ USD</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] font-medium text-[#52525B] block mb-1">
              Threshold
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg font-mono text-xs tabular-nums focus:border-[#C2410C] focus:outline-none min-h-[38px]"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full py-2 px-3 text-xs font-semibold text-white bg-[#111317] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer min-h-[38px]"
            >
              Add Alert
            </button>
          </div>
        </form>

        <div className="divide-y divide-[#ECECEE]">
          {priceAlerts.length === 0 ? (
            <p className="py-5 text-xs text-[#71717A] text-center">
              No custom alerts configured yet. Add one above to monitor target yields or entry prices.
            </p>
          ) : (
            priceAlerts.map((alert) => {
              const asset = assets.find((a) => a.id === alert.assetId);
              const triggered = asset
                ? alert.condition === 'return_above'
                  ? asset.returnRateBps / 100 >= alert.thresholdValue
                  : asset.unitPriceCents / 100 <= alert.thresholdValue
                : false;

              return (
                <div
                  key={alert.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => asset && onSelectAsset(asset)}
                      className="font-semibold text-[#111317] hover:text-[#C2410C] transition-colors cursor-pointer truncate block"
                    >
                      {alert.assetTitle}
                    </button>
                    <p className="text-[#52525B] font-mono mt-0.5 tabular-nums">
                      {alert.condition === 'return_above'
                        ? `Notify when return ≥ ${alert.thresholdValue.toFixed(1)}%`
                        : `Notify when unit price ≤ $${alert.thresholdValue.toLocaleString()}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-medium ${
                        !alert.active
                          ? 'text-[#71717A]'
                          : triggered
                          ? 'text-[#C2410C]'
                          : 'text-[#52525B]'
                      }`}
                    >
                      {!alert.active ? 'Paused' : triggered ? 'Triggered' : 'Watching'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleAlert(alert.id)}
                      className="px-2.5 py-1 border border-[#D4D4D8] rounded hover:bg-[#F4F4F5] text-[#111317] cursor-pointer"
                    >
                      {alert.active ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveAlert(alert.id)}
                      aria-label={`Remove alert for ${alert.assetTitle}`}
                      className="p-1 text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
