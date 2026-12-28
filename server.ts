import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY', 'AUD'] as const;
type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

const FALLBACK_FX_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.924,
  GBP: 0.789,
  CHF: 0.882,
  CAD: 1.385,
  JPY: 152.4,
  AUD: 1.531,
};

interface CachedFxPayload {
  base: 'USD';
  rates: Record<CurrencyCode, number>;
  source: 'live' | 'fallback';
  fetchedAtMs: number;
  provider: string;
}

let fxCache: CachedFxPayload | null = null;
const FX_TTL_MS = 30 * 60 * 1000;

async function fetchLiveFxRates(forceRefresh = false): Promise<CachedFxPayload> {
  const now = Date.now();
  if (!forceRefresh && fxCache && now - fxCache.fetchedAtMs < FX_TTL_MS) {
    return fxCache;
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const response = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`FX API returned ${response.status}`);
    }

    const body = (await response.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };

    if (body?.rates && typeof body.rates === 'object') {
      const nextRates: Record<CurrencyCode, number> = { ...FALLBACK_FX_RATES };
      for (const code of SUPPORTED_CURRENCIES) {
        const rate = body.rates[code];
        if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
          nextRates[code] = rate;
        }
      }
      fxCache = {
        base: 'USD',
        rates: nextRates,
        source: 'live',
        fetchedAtMs: now,
        provider: 'open.er-api.com',
      };
      return fxCache;
    }
  } catch {
    // Graceful fallback when outbound internet is unavailable
  }

  fxCache = {
    base: 'USD',
    rates: FALLBACK_FX_RATES,
    source: 'fallback',
    fetchedAtMs: now,
    provider: 'reference-rates',
  };
  return fxCache;
}

interface CryptoSpotEntry {
  usd: number;
  usd_24h_change: number;
}

let macroCache: {
  source: 'live' | 'reference';
  fetchedAtMs: number;
  latencyMs: number;
  indices: Array<{
    id: string;
    label: string;
    value: string;
    changePct24h: number;
    category: string;
  }>;
} | null = null;

async function fetchMacroBenchmarks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && macroCache && now - macroCache.fetchedAtMs < 15 * 60 * 1000) {
    return macroCache;
  }

  const startedAt = Date.now();
  const fx = await fetchLiveFxRates(forceRefresh);
  let btcChange = 1.42;
  let ethChange = 0.85;
  let solChange = 2.15;
  let goldPrice = 2642;
  let goldChange = 0.34;
  let btcPrice = 94250;
  let macroSource: 'live' | 'reference' = fx.source === 'live' ? 'live' : 'reference';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,pax-gold&vs_currencies=usd&include_24hr_change=true',
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    clearTimeout(timeoutId);
    if (resp.ok) {
      const data = (await resp.json()) as {
        bitcoin?: CryptoSpotEntry;
        ethereum?: CryptoSpotEntry;
        solana?: CryptoSpotEntry;
        'pax-gold'?: CryptoSpotEntry;
      };
      if (data.bitcoin?.usd) {
        btcPrice = data.bitcoin.usd;
        btcChange = Number((data.bitcoin.usd_24h_change ?? 0).toFixed(2));
        macroSource = 'live';
      }
      if (data.ethereum?.usd_24h_change !== undefined) {
        ethChange = Number(data.ethereum.usd_24h_change.toFixed(2));
      }
      if (data.solana?.usd_24h_change !== undefined) {
        solChange = Number(data.solana.usd_24h_change.toFixed(2));
      }
      if (data['pax-gold']?.usd) {
        goldPrice = data['pax-gold'].usd;
        goldChange = Number((data['pax-gold'].usd_24h_change ?? 0).toFixed(2));
        macroSource = 'live';
      }
    }
  } catch {
    // Keep reference values when network is unavailable
  }

  macroCache = {
    source: macroSource,
    fetchedAtMs: Date.now(),
    latencyMs: Math.max(12, Date.now() - startedAt),
    indices: [
      {
        id: 'eur-usd',
        label: 'EUR / USD',
        value: (1 / fx.rates.EUR).toFixed(4),
        changePct24h: 0.14,
        category: 'FX Spot',
      },
      {
        id: 'gbp-usd',
        label: 'GBP / USD',
        value: (1 / fx.rates.GBP).toFixed(4),
        changePct24h: -0.09,
        category: 'FX Spot',
      },
      {
        id: 'usd-jpy',
        label: 'USD / JPY',
        value: fx.rates.JPY.toFixed(2),
        changePct24h: 0.28,
        category: 'FX Spot',
      },
      {
        id: 'gold-spot',
        label: 'Gold Spot / oz',
        value: `$${Math.round(goldPrice).toLocaleString('en-US')}`,
        changePct24h: goldChange,
        category: 'Commodities',
      },
      {
        id: 'btc-macro',
        label: 'BTC Risk Proxy',
        value: `$${Math.round(btcPrice).toLocaleString('en-US')}`,
        changePct24h: btcChange,
        category: 'Liquidity',
      },
      {
        id: 'eth-compute',
        label: 'Compute Demand',
        value: `${ethChange >= 0 ? '+' : ''}${ethChange.toFixed(2)}%`,
        changePct24h: ethChange,
        category: 'Electronics',
      },
      {
        id: 'sol-velocity',
        label: 'Network Velocity',
        value: `${solChange >= 0 ? '+' : ''}${solChange.toFixed(2)}%`,
        changePct24h: solChange,
        category: 'Index',
      },
    ],
  };
  return macroCache;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      timestampMs: Date.now(),
      uptimeSec: Math.round(process.uptime()),
      services: {
        fxFeed: fxCache?.source ?? 'pending',
        macroFeed: macroCache?.source ?? 'pending',
        paymentGateway: 'disabled',
      },
    });
  });

  app.get('/api/market/rates', async (req, res) => {
    const refresh = req.query.refresh === '1';
    const payload = await fetchLiveFxRates(refresh);
    res.json(payload);
  });

  app.get('/api/market/benchmarks', async (req, res) => {
    const refresh = req.query.refresh === '1';
    const payload = await fetchMacroBenchmarks(refresh);
    res.json(payload);
  });

  app.get('/api/market/pulse', async (req, res) => {
    const refresh = req.query.refresh === '1';
    const [fx, macro] = await Promise.all([
      fetchLiveFxRates(refresh),
      fetchMacroBenchmarks(refresh),
    ]);

    res.json({
      fetchedAtMs: Date.now(),
      fxSource: fx.source,
      macroSource: macro.source,
      latencyMs: macro.latencyMs,
      fxProvider: fx.provider,
      macroProvider: 'api.coingecko.com',
      categoryMomentum: [
        { category: 'electronics', demandIndex: 94.2, trendPct: 6.1, avgUtilizationPct: 95 },
        { category: 'drilling', demandIndex: 91.8, trendPct: 4.4, avgUtilizationPct: 94 },
        { category: 'vehicles', demandIndex: 88.5, trendPct: 3.1, avgUtilizationPct: 90 },
        { category: 'energy', demandIndex: 92.6, trendPct: 3.8, avgUtilizationPct: 96 },
        { category: 'industrial', demandIndex: 89.4, trendPct: 2.9, avgUtilizationPct: 92 },
      ],
    });
  });

  app.get('/api/payments/status', (_req, res) => {
    res.json({
      mode: 'disabled',
      provider: 'Payments unavailable — verified provider onboarding required',
      supportsHostedCheckout: false,
      supportedCurrencies: SUPPORTED_CURRENCIES,
      depositMethods: [],
      payoutRail: 'Unavailable until provider beneficiary verification and payout reconciliation are enabled',
    });
  });

  app.post('/api/payments/checkout', (_req, res) => {
    // Fail closed. No authenticated financial intent, payment-provider
    // verification webhook, idempotent server ledger, or custody account
    // is configured in this deployment. Browser redirects cannot credit funds.
    res.status(503).json({
      error: 'Deposits are not available yet. No charge was made and no wallet balance was changed.',
      code: 'PAYMENTS_NOT_READY',
    });
  });

  app.post('/api/payments/payout', (_req, res) => {
    // A bank name and masked account digits are not a verified beneficiary.
    // Do not reserve, debit, or report a transfer until the payout provider
    // confirms ownership and transfer completion to the server.
    res.status(503).json({
      error: 'Withdrawals are not available yet. No payout was sent and no wallet balance was changed.',
      code: 'PAYOUTS_NOT_READY',
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Imvest server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
