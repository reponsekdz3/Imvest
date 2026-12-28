import { useState } from 'react';
import { BrainCircuit, LoaderCircle, ShieldAlert, Sparkles } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { CatalogAsset } from '../types';

interface ReviewResult {
  summary: string;
  riskFlags: string[];
  evidenceGaps: string[];
  operatorQuestions: string[];
  disclaimer: string;
}
export function AssetDueDiligenceAI({ assets }: { assets: CatalogAsset[] }) {
  const [assetId, setAssetId] = useState(assets[0]?.id ?? '');
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selected = assets.find((asset) => asset.id === assetId);

  const runReview = async () => {
    if (!selected) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in with an administrator account to use AI review.');
      const response = await fetch('/api/admin/ai/asset-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          asset: {
            id: selected.id, title: selected.title, code: selected.code, category: selected.category,
            unitPriceCents: selected.unitPriceCents, targetRateBps: selected.returnRateBps,
            termDays: selected.termDays, region: selected.operatorRegion, riskTier: selected.riskTier,
            summary: selected.summary, highlights: selected.highlights, specs: selected.specs,
          },
        }),
      });
      const data = await response.json() as ReviewResult & { error?: string };
      if (!response.ok) throw new Error(data.error || 'AI review could not be completed.');
      setResult(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'AI review failed.');
    } finally { setBusy(false); }
  };

  return <section className="rounded-[22px] border border-[#E8DED7] bg-white p-5 shadow-[0_10px_30px_rgba(57,30,18,.04)] sm:p-6">
    <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><BrainCircuit className="h-5 w-5" /></span><div><p className="text-[10px] font-extrabold uppercase tracking-[.16em] text-[#A35A3C]">AI due-diligence assistant</p><h2 className="mt-1 text-lg font-extrabold text-[#241810]">Find missing evidence before publication</h2><p className="mt-1 text-xs leading-relaxed text-[#806A5E]">AI reviews only the listing fields supplied. It does not verify title, operator claims, market prices, cashflows or investment suitability.</p></div></div>
    <div className="mt-4 flex flex-col gap-2 sm:flex-row"><select aria-label="Asset for AI review" value={assetId} onChange={(event) => setAssetId(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-[#E8DCD4] bg-[#FFFCFA] px-3 text-xs font-semibold text-[#4A3328]">{assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.title}</option>)}</select><button type="button" onClick={() => void runReview()} disabled={busy || !selected} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#8F2F12] px-4 text-xs font-extrabold text-white disabled:opacity-50">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? 'Reviewing…' : 'Run secure AI review'}</button></div>
    {error && <p role="alert" className="mt-3 rounded-xl border border-[#F0C9C4] bg-[#FFF5F4] p-3 text-xs text-[#A12D24]">{error}</p>}
    {result && <div className="mt-4 space-y-3 border-t border-[#F0E8E3] pt-4"><p className="text-xs leading-relaxed text-[#433126]">{result.summary}</p>{[[ 'Risk flags', result.riskFlags ], ['Evidence still required', result.evidenceGaps], ['Questions for the operator', result.operatorQuestions]].map(([title, items]) => <div key={title as string} className="rounded-xl border border-[#EFE6E0] bg-[#FFFCFA] p-3"><h3 className="text-[11px] font-extrabold text-[#5D3B29]">{title as string}</h3><ul className="mt-2 space-y-1.5">{(items as string[]).map((item, index) => <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-[#7E695D]"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#A35A3C]" />{item}</li>)}</ul></div>)}<p className="text-[9px] leading-relaxed text-[#9A897D]">{result.disclaimer}</p></div>}
  </section>;
}
