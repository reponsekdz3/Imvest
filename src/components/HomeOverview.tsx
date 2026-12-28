import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BarChart3, Building2, CheckCircle2, Clock3,
  Globe2, Layers3, ShieldCheck, Sparkles, TrendingUp, Wallet,
} from 'lucide-react';
import { CATEGORY_LABELS, HERO_IMAGE_URL } from '../data/catalog';
import type { AppView, CatalogAsset, CurrencyCode, MacroBenchmark } from '../types';
import type { PortfolioSummary } from '../utils/investmentMath';
import { formatCurrency, formatRate } from '../utils/investmentMath';
import { loadPublicMarketInsights, type PublicMarketInsights } from '../services/marketInsightsService';
import { AssetVisual } from './AssetVisual';
import { BlockchainIntegrityPanel } from './BlockchainIntegrityPanel';
import { AssetDueDiligenceAI } from './AssetDueDiligenceAI';

interface Props {
  summary: PortfolioSummary;
  assets: CatalogAsset[];
  featuredAssets: CatalogAsset[];
  totalCatalogCount: number;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  fxSource: 'live' | 'fallback';
  benchmarks: MacroBenchmark[];
  benchmarksSource: 'live' | 'reference';
  nowMs: number;
  isAdmin: boolean;
  onNavigate: (view: AppView) => void;
  onSelectAsset: (asset: CatalogAsset) => void;
  onOpenDeposit: () => void;
}
const initialInsights: PublicMarketInsights = {
  status: 'unavailable', metrics: [], activity: [], fetchedAtMs: 0,
};
const money = (value: number, currency: CurrencyCode, rates: Record<CurrencyCode, number>) =>
  formatCurrency(value, true, currency, rates);
const ago = (ms: number, now: number) => {
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  return s < 60 ? 'Just now' : s < 3600 ? Math.floor(s / 60) + 'm ago' :
    s < 86400 ? Math.floor(s / 3600) + 'h ago' : Math.floor(s / 86400) + 'd ago';
};

function Stat({ label, value, note, icon: Icon }: {
  label: string; value: string; note: string; icon: typeof Wallet;
}) {
  return <div className="group rounded-2xl border border-[#E9E1DC] bg-white p-4 shadow-[0_8px_24px_rgba(57,30,18,.035)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_34px_rgba(57,30,18,.07)] sm:p-5">
    <div className="flex items-center justify-between gap-3"><p className="text-[11px] font-semibold text-[#77665B]">{label}</p><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><Icon className="h-4 w-4" /></span></div>
    <p className="mt-3 truncate font-mono text-[clamp(1.35rem,3vw,1.8rem)] font-bold tracking-tight text-[#241810] tabular-nums">{value}</p>
    <p className="mt-1 text-[10px] leading-relaxed text-[#948176]">{note}</p>
  </div>;
}

export function HomeOverview(props: Props) {
  const {
    summary, assets, featuredAssets, totalCatalogCount, currency, rates, fxSource,
    benchmarks, benchmarksSource, nowMs, isAdmin, onNavigate, onSelectAsset, onOpenDeposit,
  } = props;
  const [insights, setInsights] = useState<PublicMarketInsights>(initialInsights);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { setInsights(await loadPublicMarketInsights()); }
    finally { setRefreshing(false); }
  };
  useEffect(() => {
    let active = true;
    void loadPublicMarketInsights().then((result) => { if (active) setInsights(result); });
    return () => { active = false; };
  }, []);

  const assetById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset])), [assets]);
  const topInvested = insights.metrics.filter((metric) => assetById.has(metric.assetId)).slice(0, 5);
  const recentActivity = insights.activity.filter((item) => assetById.has(item.assetId)).slice(0, 6);
  const totalTrackedCents = topInvested.reduce((sum, item) => sum + item.totalInvestedCents, 0);

  return <div className="space-y-7 sm:space-y-9">
    <section className="relative isolate overflow-hidden rounded-[28px] border border-[#E6DAD2] bg-[#24170F] shadow-[0_24px_70px_rgba(57,30,18,.13)]">
      <img src={HERO_IMAGE_URL} alt="" aria-hidden="true" className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(105deg,rgba(28,17,11,.97)_0%,rgba(44,25,16,.86)_50%,rgba(70,34,18,.26)_100%)]" />
      <div className="grid min-h-[390px] items-center gap-8 p-6 sm:p-9 lg:grid-cols-[1.2fr_.8fr] lg:p-12">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.17em] text-[#F5D2BE] backdrop-blur"><Sparkles className="h-3.5 w-3.5" /> Imvest · asset intelligence</div>
          <h1 className="mt-5 font-display text-[clamp(2.1rem,5vw,4.15rem)] font-extrabold leading-[1.02] tracking-[-.055em] text-white">Welcome to a smarter way to explore real-world assets.</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-white/75 sm:text-base">Discover asset opportunities, compare transparent terms, inspect due-diligence evidence and follow investment activity published by Imvest’s trusted ledger. Important statuses are labelled clearly, so you can distinguish verified records from illustrative catalogue information.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button type="button" onClick={() => onNavigate('marketplace')} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#C65B2D] px-5 text-sm font-extrabold text-white shadow-[0_8px_22px_rgba(198,91,45,.3)] transition hover:bg-[#A84622]">Explore marketplace <ArrowRight className="h-4 w-4" /></button>
            <button type="button" onClick={() => onNavigate('portfolio')} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 text-sm font-bold text-white backdrop-blur transition hover:bg-white/15">View portfolio <ArrowUpRight className="h-4 w-4" /></button>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] font-semibold text-white/70">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#F2B38E]" /> Ledger-backed public metrics</span>
            <span className="inline-flex items-center gap-1.5"><Layers3 className="h-3.5 w-3.5 text-[#F2B38E]" /> Tangible asset catalogue</span>
            <span className="inline-flex items-center gap-1.5"><Globe2 className="h-3.5 w-3.5 text-[#F2B38E]" /> Market context</span>
          </div>
        </div>
        <div className="flex lg:justify-end">
          <div className="w-full max-w-[340px] rounded-[24px] border border-white/20 bg-white/10 p-5 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between text-white/70"><span className="text-[10px] font-bold uppercase tracking-[.15em]">Your investor workspace</span><span className="h-2 w-2 rounded-full bg-[#E9A477]" /></div>
            <p className="mt-5 text-xs font-semibold text-white/65">Portfolio value</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-white tabular-nums">{money(summary.totalPortfolioValueCents, currency, rates)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
              <div><p className="text-[10px] text-white/60">Active positions</p><p className="mt-1 font-mono text-xl font-bold text-white">{summary.activeCount}</p></div>
              <div><p className="text-[10px] text-white/60">Settled positions</p><p className="mt-1 font-mono text-xl font-bold text-white">{summary.settledCount}</p></div>
            </div>
            <button type="button" onClick={onOpenDeposit} className="mt-5 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-xs font-extrabold text-[#77351D] hover:bg-[#FFF1E8]"><Wallet className="h-4 w-4" /> View wallet</button>
            <p className="mt-3 text-[9px] leading-relaxed text-white/55">Deposits, investment execution and payouts remain locked until secure payment and ledger integrations are approved.</p>
          </div>
        </div>
      </div>
    </section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="My portfolio value" value={money(summary.totalPortfolioValueCents, currency, rates)} note="Your private account workspace" icon={Wallet} />
      <Stat label="Active principal" value={money(summary.activePrincipalCents, currency, rates)} note={summary.activeCount + ' active positions in this workspace'} icon={TrendingUp} />
      <Stat label="Marketplace catalogue" value={String(totalCatalogCount)} note="Asset listings currently available to explore" icon={Building2} />
      <Stat label="Ledger-tracked capital" value={insights.status === 'live' ? money(totalTrackedCents, currency, rates) : '—'} note={insights.status === 'live' ? 'Published by verified server ledger' : insights.status === 'empty' ? 'No verified allocations published yet' : 'Public ledger feed unavailable'} icon={BarChart3} />
    </section>

    <section className="grid gap-3 md:grid-cols-3" aria-label="Quick actions">
      <button type="button" onClick={() => onNavigate('marketplace')} className="group flex items-center gap-3 rounded-2xl border border-[#E9E1DC] bg-white p-4 text-left shadow-[0_8px_24px_rgba(57,30,18,.03)] transition hover:-translate-y-0.5 hover:border-[#D8B7A5] hover:shadow-[0_14px_30px_rgba(57,30,18,.06)]"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><Building2 className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-xs font-extrabold text-[#2D1E16]">Explore opportunities</span><span className="mt-1 block text-[10px] leading-relaxed text-[#8C7B70]">Browse the asset catalogue and compare terms.</span></span><ArrowRight className="h-4 w-4 text-[#A35A3C] transition group-hover:translate-x-0.5" /></button>
      <button type="button" onClick={() => onNavigate('manage')} className="group flex items-center gap-3 rounded-2xl border border-[#E9E1DC] bg-white p-4 text-left shadow-[0_8px_24px_rgba(57,30,18,.03)] transition hover:-translate-y-0.5 hover:border-[#D8B7A5] hover:shadow-[0_14px_30px_rgba(57,30,18,.06)]"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><ShieldCheck className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-xs font-extrabold text-[#2D1E16]">Manage watchlist</span><span className="mt-1 block text-[10px] leading-relaxed text-[#8C7B70]">Track assets and configure personal alerts.</span></span><ArrowRight className="h-4 w-4 text-[#A35A3C] transition group-hover:translate-x-0.5" /></button>
      <button type="button" onClick={() => onNavigate('portfolio')} className="group flex items-center gap-3 rounded-2xl border border-[#E9E1DC] bg-white p-4 text-left shadow-[0_8px_24px_rgba(57,30,18,.03)] transition hover:-translate-y-0.5 hover:border-[#D8B7A5] hover:shadow-[0_14px_30px_rgba(57,30,18,.06)]"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><TrendingUp className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-xs font-extrabold text-[#2D1E16]">Review portfolio</span><span className="mt-1 block text-[10px] leading-relaxed text-[#8C7B70]">See positions, activity and maturity timeline.</span></span><ArrowRight className="h-4 w-4 text-[#A35A3C] transition group-hover:translate-x-0.5" /></button>
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
      <div className="overflow-hidden rounded-[24px] border border-[#E9E1DC] bg-white shadow-[0_10px_30px_rgba(57,30,18,.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0E8E3] px-5 py-4 sm:px-6"><div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-[#A35A3C]">Ranked by confirmed ledger allocations</p><h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#241810]">Top invested assets</h2></div><button type="button" onClick={() => void refresh()} disabled={refreshing} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#E9E1DC] px-3 text-[10px] font-bold text-[#72584A] hover:bg-[#FFFAF6] disabled:opacity-50">{refreshing ? 'Refreshing…' : 'Refresh'}</button></div>
        {insights.status === 'unavailable' ? <div className="p-8 text-center"><p className="text-sm font-bold text-[#5C473B]">Investment rankings are unavailable.</p><p className="mt-1 text-xs text-[#978579]">No sample rankings are substituted when the ledger cannot be reached.</p></div> :
          topInvested.length === 0 ? <div className="p-8 text-center"><div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF1E8] text-[#8F2F12]"><BarChart3 className="h-5 w-5" /></div><p className="mt-3 text-sm font-bold text-[#5C473B]">No verified investment totals published yet.</p><p className="mt-1 text-xs text-[#978579]">This list populates only after confirmed investments are reconciled and published by the trusted ledger service.</p></div> :
          <div className="divide-y divide-[#F4ECE6]">{topInvested.map((item, index) => { const asset = assetById.get(item.assetId); if (!asset) return null; const sharePct = totalTrackedCents > 0 ? Math.round((item.totalInvestedCents / totalTrackedCents) * 100) : 0; return <button key={item.assetId} type="button" onClick={() => onSelectAsset(asset)} className="flex w-full items-center gap-3 px-5 py-4 text-left transition hover:bg-[#FFFAF6] sm:px-6"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] font-mono text-xs font-extrabold text-[#8F2F12]">#{index + 1}</span><span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[#F0E8E3] bg-[#F8F2ED]"><AssetVisual asset={asset} className="h-full w-full" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-extrabold text-[#2D1E16]">{asset.title}</p><p className="mt-1 text-[10px] text-[#958277]">{item.investorCount.toLocaleString()} investors · {item.allocationCount.toLocaleString()} completed allocations</p><div className="mt-2 h-1.5 max-w-[220px] overflow-hidden rounded-full bg-[#F1E9E3]"><div className="h-full rounded-full bg-[#B85B35]" style={{ width: sharePct + "%" }} /></div><p className="mt-1 text-[9px] text-[#9A897D]">{sharePct}% of the top-five tracked capital</p></div><div className="shrink-0 text-right"><p className="font-mono text-sm font-extrabold text-[#2A1C15] tabular-nums">{money(item.totalInvestedCents, currency, rates)}</p><p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-[#A35A3C]">Funded capital</p></div></button>; })}</div>}
      </div>
      <div className="overflow-hidden rounded-[24px] border border-[#E9E1DC] bg-white shadow-[0_10px_30px_rgba(57,30,18,.04)]">
        <div className="flex items-center justify-between border-b border-[#F0E8E3] px-5 py-4 sm:px-6"><div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-[#A35A3C]">Privacy-safe public feed</p><h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#241810]">Recent verified activity</h2></div><span className="inline-flex items-center gap-1 rounded-full bg-[#F0FAF4] px-2.5 py-1 text-[9px] font-bold text-[#176B42]"><CheckCircle2 className="h-3 w-3" /> Ledger only</span></div>
        {recentActivity.length === 0 ? <div className="p-8 text-center"><Clock3 className="mx-auto h-6 w-6 text-[#C8B5A8]" /><p className="mt-3 text-sm font-bold text-[#5C473B]">No public ledger activity yet.</p><p className="mt-1 text-xs text-[#978579]">Personal data and unverified activity are never exposed here.</p></div> :
          <div className="divide-y divide-[#F4ECE6]">{recentActivity.map((item) => { const asset = assetById.get(item.assetId); if (!asset) return null; return <div key={item.id} className="flex items-center gap-3 px-5 py-4 sm:px-6"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F8F2ED] text-[#9A4A2B]"><Clock3 className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-[#39291F]">Verified allocation · {asset.title}</p><p className="mt-1 text-[10px] text-[#988579]">Public, privacy-filtered ledger event</p></div><span className="shrink-0 text-[10px] font-semibold text-[#8A766A]">{ago(item.occurredAtMs, nowMs)}</span></div>; })}</div>}
      </div>
    </section>

    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.18em] text-[#A35A3C]">Discover</p><h2 className="mt-1 text-xl font-extrabold tracking-tight text-[#241810]">Featured asset classes</h2><p className="mt-1 text-xs text-[#8C7B70]">Catalogue information and target rates require independent verification.</p></div><button type="button" onClick={() => onNavigate('marketplace')} className="inline-flex min-h-10 items-center gap-2 text-xs font-extrabold text-[#8F2F12]">View marketplace <ArrowRight className="h-4 w-4" /></button></div>
      {featuredAssets.length === 0 ? <div className="rounded-2xl border border-dashed border-[#E6D5CA] bg-white p-8 text-center text-sm text-[#8C7B70]">No published assets are available.</div> :
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{featuredAssets.slice(0, 3).map((asset) => <button key={asset.id} type="button" onClick={() => onSelectAsset(asset)} className="group overflow-hidden rounded-[22px] border border-[#E9E1DC] bg-white text-left shadow-[0_8px_26px_rgba(57,30,18,.035)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(57,30,18,.08)]"><div className="relative h-44 overflow-hidden bg-[#F4EEE9]"><AssetVisual asset={asset} className="h-full w-full" /><span className="absolute left-3 top-3 rounded-full border border-white/70 bg-white/90 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider text-[#77442E]">Catalogue listing</span></div><div className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-extrabold text-[#2B1C14]">{asset.title}</p><p className="mt-1 text-[10px] text-[#998579]">{CATEGORY_LABELS[asset.category]} · {asset.operatorRegion}</p></div><ArrowUpRight className="h-4 w-4 shrink-0 text-[#A35A3C]" /></div><div className="mt-4 flex items-end justify-between gap-2 border-t border-[#F2EAE4] pt-3"><div><p className="text-[9px] font-bold uppercase tracking-wider text-[#958277]">Indicative unit price</p><p className="mt-1 font-mono text-base font-extrabold text-[#291B13]">{formatCurrency(asset.unitPriceCents, false, currency, rates)}</p></div><div className="text-right"><p className="text-[9px] font-bold uppercase tracking-wider text-[#958277]">Target · not guaranteed</p><p className="mt-1 font-mono text-base font-extrabold text-[#8F2F12]">{formatRate(asset.returnRateBps)} p.a.</p></div></div></div></button>)}</div>}
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <div className="rounded-[22px] border border-[#E9E1DC] bg-white p-5 sm:p-6"><div className="flex items-center gap-2"><Globe2 className="h-4 w-4 text-[#8F2F12]" /><h2 className="text-sm font-extrabold text-[#2A1C15]">Global market context</h2><span className="ml-auto text-[9px] font-semibold text-[#9A897D]">{benchmarksSource === 'live' ? 'Live API' : 'Reference'} · FX {fxSource}</span></div><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{benchmarks.slice(0, 6).map((item) => <div key={item.id} className="rounded-xl border border-[#F0E8E3] bg-[#FFFCFA] p-3"><p className="truncate text-[10px] font-semibold text-[#877468]">{item.label}</p><p className="mt-1 font-mono text-sm font-extrabold text-[#2B1D15]">{item.value}</p><p className={'mt-1 font-mono text-[10px] font-bold ' + (item.changePct24h >= 0 ? 'text-[#28734A]' : 'text-[#B54737]')}>{item.changePct24h >= 0 ? '+' : ''}{item.changePct24h.toFixed(2)}%</p></div>)}</div></div>
      <div className="rounded-[22px] border border-[#E9E1DC] bg-[#261810] p-5 text-white shadow-[0_14px_34px_rgba(57,30,18,.08)] sm:p-6"><div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#F2B38E]" /><h2 className="text-sm font-extrabold">Security-first operations</h2></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-[10px] font-bold text-white/65">Identity & permissions</p><p className="mt-1 text-xs font-extrabold">Firebase Auth + rules</p><p className="mt-1 text-[10px] leading-relaxed text-white/55">Sensitive management remains protected by server-issued administrator claims and database rules.</p></div><div className="rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-[10px] font-bold text-white/65">Financial execution</p><p className="mt-1 text-xs font-extrabold">Fail-closed controls</p><p className="mt-1 text-[10px] leading-relaxed text-white/55">Deposits, withdrawals and payouts cannot be activated before verified providers and a reconciled ledger exist.</p></div></div><div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4"><span className="text-[10px] text-white/55">Private keys stay outside the browser application.</span><button type="button" onClick={() => onNavigate('manage')} className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#F2B38E]">Open operations <ArrowRight className="h-3 w-3" /></button></div></div>
    </section>

    <BlockchainIntegrityPanel assets={featuredAssets} isAdmin={isAdmin} />
    {isAdmin && <AssetDueDiligenceAI assets={assets} />}
  </div>;
}
