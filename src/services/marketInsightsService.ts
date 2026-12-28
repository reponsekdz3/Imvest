import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

export interface PublicAssetMetric {
  assetId: string;
  totalInvestedCents: number;
  investorCount: number;
  allocationCount: number;
  updatedAtMs: number;
}

export interface PublicLedgerActivity {
  id: string;
  assetId: string;
  occurredAtMs: number;
}

export interface PublicMarketInsights {
  status: 'live' | 'empty' | 'unavailable';
  metrics: PublicAssetMetric[];
  activity: PublicLedgerActivity[];
  fetchedAtMs: number;
}

const safeInteger = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const safeId = (value: string) => /^[a-zA-Z0-9_-]{1,128}$/.test(value);

/** Reads only privacy-filtered aggregates published by a trusted server ledger. */
export async function loadPublicMarketInsights(): Promise<PublicMarketInsights> {
  try {
    const [metricsSnapshot, activitySnapshot] = await Promise.all([
      getDocs(query(collection(db, 'marketMetrics'),
        where('visibility', '==', 'public'), where('source', '==', 'ledger'), orderBy('totalInvestedCents', 'desc'), limit(5))),
      getDocs(query(collection(db, 'marketActivity'),
        where('visibility', '==', 'public'), where('source', '==', 'ledger'), orderBy('occurredAtMs', 'desc'), limit(6))),
    ]);

    const metrics = metricsSnapshot.docs.map((entry) => {
      const data = entry.data();
      const assetId = typeof data.assetId === 'string' ? data.assetId : entry.id;
      if (!safeId(assetId)) return null;
      return {
        assetId,
        totalInvestedCents: safeInteger(data.totalInvestedCents),
        investorCount: safeInteger(data.investorCount),
        allocationCount: safeInteger(data.allocationCount),
        updatedAtMs: safeInteger(data.updatedAtMs),
      };
    }).filter((item): item is PublicAssetMetric => item !== null)
      .filter((item) => item.totalInvestedCents > 0)
      .sort((a, b) => b.totalInvestedCents - a.totalInvestedCents);

    const activity = activitySnapshot.docs.map((entry) => {
      const data = entry.data();
      const assetId = typeof data.assetId === 'string' ? data.assetId : '';
      const occurredAtMs = safeInteger(data.occurredAtMs);
      return safeId(assetId) && occurredAtMs > 0
        ? { id: entry.id, assetId, occurredAtMs } : null;
    }).filter((item): item is PublicLedgerActivity => item !== null)
      .sort((a, b) => b.occurredAtMs - a.occurredAtMs);

    return {
      status: metrics.length === 0 && activity.length === 0 ? 'empty' : 'live',
      metrics, activity, fetchedAtMs: Date.now(),
    };
  } catch (error) {
    console.warn('Public investment ledger insights are unavailable:', error);
    return { status: 'unavailable', metrics: [], activity: [], fetchedAtMs: Date.now() };
  }
}
