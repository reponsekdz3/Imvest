import { X } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import type { CatalogAsset, CurrencyCode } from '../types';
import {
  calculateProjectedReturn,
  formatCurrency,
  formatRate,
} from '../utils/investmentMath';
import { AssetVisual } from './AssetVisual';

interface AssetCompareModalProps {
  assets: CatalogAsset[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  onClose: () => void;
  onRemove: (assetId: string) => void;
  onSelectAsset: (asset: CatalogAsset) => void;
}

export function AssetCompareModal({
  assets,
  currency,
  rates,
  onClose,
  onRemove,
  onSelectAsset,
}: AssetCompareModalProps) {
  if (assets.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
    >
      <div className="bg-white border border-[#E4E4E7] rounded-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 bg-white border-b border-[#E4E4E7] px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2
              id="compare-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-[#111317]"
            >
              Compare Assets ({assets.length})
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Side-by-side price statistics, projected yields, and maturity payout terms ({currency})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison modal"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F1F4F8] hover:text-[#111317] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-x-auto p-5 sm:p-6">
          <table className="w-full text-sm border-collapse min-w-[600px]">
            <thead>
              <tr>
                <th className="w-40 text-left align-bottom pb-4 text-xs font-medium text-[#52525B]">
                  Metric
                </th>
                {assets.map((asset) => (
                  <th key={asset.id} className="text-left align-top pb-4 px-3">
                    <div className="space-y-2.5">
                      <AssetVisual
                        asset={asset}
                        className="w-full aspect-[4/3] rounded-lg border border-[#E4E4E7]"
                      />
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-normal text-[#52525B]">
                            {CATEGORY_LABELS[asset.category]}
                          </p>
                          <p className="font-semibold text-[#111317] text-sm leading-snug">
                            {asset.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(asset.id)}
                          aria-label={`Remove ${asset.title} from comparison`}
                          className="text-xs text-[#71717A] hover:text-[#B91C1C] cursor-pointer shrink-0"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5] text-xs sm:text-sm">
              <tr>
                <td className="py-3 text-[#52525B]">Unit price</td>
                {assets.map((a) => (
                  <td key={a.id} className="py-3 px-3 font-mono font-semibold text-[#111317] tabular-nums">
                    {formatCurrency(a.unitPriceCents, false, currency, rates)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">30d price delta</td>
                {assets.map((a) => (
                  <td
                    key={a.id}
                    className={`py-3 px-3 font-mono font-medium tabular-nums ${
                      a.priceChange30dPct >= 0 ? 'text-[#C2410C]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {a.priceChange30dPct >= 0 ? '+' : ''}
                    {a.priceChange30dPct.toFixed(1)}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">Projected profit rate</td>
                {assets.map((a) => (
                  <td key={a.id} className="py-3 px-3 font-mono font-semibold text-[#C2410C] tabular-nums">
                    {formatRate(a.minReturnBps)} – {formatRate(a.returnRateBps)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">Annualized APR (est.)</td>
                {assets.map((a) => {
                  const proj = calculateProjectedReturn(
                    a.unitPriceCents,
                    1,
                    a.returnRateBps,
                    a.termDays
                  );
                  return (
                    <td key={a.id} className="py-3 px-3 font-mono text-[#111317] tabular-nums">
                      {proj.annualizedAprPct.toFixed(1)}% APR
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">Settlement cycle</td>
                {assets.map((a) => (
                  <td key={a.id} className="py-3 px-3 font-mono text-[#111317] tabular-nums">
                    {a.termDays} days ({a.expressSeconds}s demo)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">1-unit net payout</td>
                {assets.map((a) => {
                  const proj = calculateProjectedReturn(
                    a.unitPriceCents,
                    1,
                    a.returnRateBps,
                    a.termDays
                  );
                  return (
                    <td key={a.id} className="py-3 px-3 font-mono font-semibold text-[#111317] tabular-nums">
                      {formatCurrency(proj.expectedPayoutCents, true, currency, rates)}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-3 text-[#52525B]">Utilization / Risk</td>
                {assets.map((a) => (
                  <td key={a.id} className="py-3 px-3 text-[#27272A] tabular-nums">
                    {a.utilizationPct}% · {a.riskTier}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-4 text-[#52525B]">Action</td>
                {assets.map((a) => (
                  <td key={a.id} className="py-4 px-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectAsset(a);
                      }}
                      className="w-full py-2 px-3 text-xs font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Invest / Calculate
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
