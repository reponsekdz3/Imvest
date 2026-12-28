import type {
  CurrencyCode,
  FxRatesResponse,
  MacroBenchmarksResponse,
  MarketPulseResponse,
  PaymentGatewayStatus,
  SystemHealthResponse,
} from '../types';
import { DEFAULT_FX_RATES } from '../utils/investmentMath';

export async function fetchFxRates(refresh = false): Promise<FxRatesResponse> {
  try {
    const res = await fetch(`/api/market/rates${refresh ? '?refresh=1' : ''}`);
    if (!res.ok) throw new Error('FX request failed');
    return (await res.json()) as FxRatesResponse;
  } catch {
    return {
      base: 'USD',
      rates: DEFAULT_FX_RATES,
      source: 'fallback',
      fetchedAtMs: Date.now(),
      provider: 'reference-rates',
    };
  }
}

export async function fetchMacroBenchmarks(refresh = false): Promise<MacroBenchmarksResponse> {
  try {
    const res = await fetch(`/api/market/benchmarks${refresh ? '?refresh=1' : ''}`);
    if (!res.ok) throw new Error('Benchmarks request failed');
    return (await res.json()) as MacroBenchmarksResponse;
  } catch {
    return {
      source: 'reference',
      fetchedAtMs: Date.now(),
      latencyMs: 0,
      indices: [
        { id: 'eur-usd', label: 'EUR / USD', value: '1.0823', changePct24h: 0.14, category: 'FX Spot' },
        { id: 'gbp-usd', label: 'GBP / USD', value: '1.2674', changePct24h: -0.09, category: 'FX Spot' },
        { id: 'usd-jpy', label: 'USD / JPY', value: '152.40', changePct24h: 0.28, category: 'FX Spot' },
        { id: 'gold-spot', label: 'Gold Spot / oz', value: '$2,642', changePct24h: 0.34, category: 'Commodities' },
        { id: 'btc-macro', label: 'BTC Risk Proxy', value: '$94,250', changePct24h: 1.42, category: 'Liquidity' },
      ],
    };
  }
}

export async function fetchMarketPulse(refresh = false): Promise<MarketPulseResponse> {
  try {
    const res = await fetch(`/api/market/pulse${refresh ? '?refresh=1' : ''}`);
    if (!res.ok) throw new Error('Pulse request failed');
    return (await res.json()) as MarketPulseResponse;
  } catch {
    return {
      fetchedAtMs: Date.now(),
      fxSource: 'fallback',
      macroSource: 'reference',
      latencyMs: 0,
      fxProvider: 'reference-rates',
      macroProvider: 'reference-indices',
      categoryMomentum: [
        { category: 'electronics', demandIndex: 94.2, trendPct: 6.1, avgUtilizationPct: 95 },
        { category: 'drilling', demandIndex: 91.8, trendPct: 4.4, avgUtilizationPct: 94 },
        { category: 'vehicles', demandIndex: 88.5, trendPct: 3.1, avgUtilizationPct: 90 },
        { category: 'energy', demandIndex: 92.6, trendPct: 3.8, avgUtilizationPct: 96 },
        { category: 'industrial', demandIndex: 89.4, trendPct: 2.9, avgUtilizationPct: 92 },
      ],
    };
  }
}

export async function fetchSystemHealth(): Promise<SystemHealthResponse> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    return (await res.json()) as SystemHealthResponse;
  } catch {
    return {
      ok: false,
      timestampMs: Date.now(),
      uptimeSec: 0,
      services: {
        fxFeed: 'unavailable',
        macroFeed: 'unavailable',
        paymentGateway: 'sandbox',
      },
    };
  }
}

export async function fetchPaymentStatus(): Promise<PaymentGatewayStatus> {
  try {
    const res = await fetch('/api/payments/status');
    if (!res.ok) throw new Error('Payment status failed');
    return (await res.json()) as PaymentGatewayStatus;
  } catch {
    return {
      mode: 'sandbox',
      provider: 'Meridian Sandbox Gateway',
      supportsHostedCheckout: true,
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY', 'AUD'],
      depositMethods: [
        { id: 'card_hosted', label: 'Card via Hosted Checkout', feeBps: 0, eta: 'Instant' },
        { id: 'ach_bank', label: 'ACH Bank Transfer', feeBps: 0, eta: '1–2 business days (instant in sandbox)' },
        { id: 'wire_desk', label: 'Treasury Wire Transfer', feeBps: 0, eta: 'Same day (instant in sandbox)' },
      ],
      payoutRail: 'ACH / SEPA Connected Bank Account',
    };
  }
}

export interface CheckoutSessionResult {
  mode: 'live' | 'sandbox';
  sessionId: string;
  checkoutUrl?: string;
  status: 'requires_redirect' | 'confirmed';
  amountCents: number;
  currency: CurrencyCode;
  convertedDisplayAmount: number;
  fxRate: number;
  feeCents: number;
  methodLabel: string;
  createdAtMs: number;
}

export async function createDepositCheckout(params: {
  amountCents: number;
  currency: CurrencyCode;
  method: string;
}): Promise<CheckoutSessionResult> {
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as CheckoutSessionResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not initialize deposit checkout.');
  }
  return data;
}

export interface PayoutApiResult {
  mode: 'live_pending_connect' | 'sandbox';
  transferId: string;
  status: 'processing';
  amountCents: number;
  feeCents: number;
  destinationLabel: string;
  estimatedArrival: string;
  createdAtMs: number;
}

export async function createBankPayoutRequest(params: {
  amountCents: number;
  bankName: string;
  accountHolder: string;
  accountType: 'checking' | 'savings';
  last4: string;
}): Promise<PayoutApiResult> {
  const res = await fetch('/api/payments/payout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as PayoutApiResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not initiate bank payout.');
  }
  return data;
}
