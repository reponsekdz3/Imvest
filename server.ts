import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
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

function getStripeKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || key.length < 16 || key.includes('MY_STRIPE')) return null;
  return key;
}

function safeOrigin(req: express.Request): string {
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
  return `${proto}://${host}`;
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
        paymentGateway: getStripeKey() ? 'live' : 'sandbox',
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
    const stripeKey = getStripeKey();
    res.json({
      mode: stripeKey ? 'live' : 'sandbox',
      provider: stripeKey ? 'Stripe Checkout' : 'Meridian Sandbox Gateway',
      supportsHostedCheckout: true,
      supportedCurrencies: SUPPORTED_CURRENCIES,
      depositMethods: [
        { id: 'card_hosted', label: 'Card via Hosted Checkout', feeBps: 0, eta: 'Instant' },
        { id: 'ach_bank', label: 'ACH Bank Transfer', feeBps: 0, eta: '1–2 business days (instant in sandbox)' },
        { id: 'wire_desk', label: 'Treasury Wire Transfer', feeBps: 0, eta: 'Same day (instant in sandbox)' },
      ],
      payoutRail: 'ACH / SEPA Connected Bank Account',
    });
  });

  app.post('/api/payments/checkout', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const amountCents = Number(body?.amountCents);
    const currencyRaw = String(body?.currency || 'USD').toUpperCase();
    const methodRaw = String(body?.method || 'card_hosted');

    if (!Number.isInteger(amountCents) || amountCents < 10_000 || amountCents > 100_000_000) {
      res.status(400).json({
        error: 'Deposit amount must be between $100.00 and $1,000,000.00 (USD equivalent).',
      });
      return;
    }

    const currency = SUPPORTED_CURRENCIES.includes(currencyRaw as CurrencyCode)
      ? (currencyRaw as CurrencyCode)
      : 'USD';

    const allowedMethods: Record<string, string> = {
      card_hosted: 'Hosted Card Checkout',
      ach_bank: 'ACH Bank Transfer',
      wire_desk: 'Treasury Wire Transfer',
    };
    const methodLabel = allowedMethods[methodRaw];
    if (!methodLabel) {
      res.status(400).json({ error: 'Invalid deposit payment method selected.' });
      return;
    }

    // Fail closed: this app currently has no authenticated payment intent,
    // durable pending-deposit record, or verified Stripe webhook ledger.
    // A checkout redirect or browser return URL must never credit an investor wallet.
    res.status(503).json({
      error: 'Deposits are temporarily disabled while secure account binding and webhook settlement are being completed. No money has been taken.',
      code: 'PAYMENTS_NOT_READY',
    });
    return;

    const fx = await fetchLiveFxRates();
    const convertedDisplayAmount = Number(((amountCents / 100) * fx.rates[currency]).toFixed(2));
    const sessionId = `chk_${crypto.randomBytes(6).toString('hex')}`;
    const stripeKey = getStripeKey();

    if (stripeKey && methodRaw === 'card_hosted') {
      try {
        const origin = safeOrigin(req);
        const params = new URLSearchParams({
          mode: 'payment',
          success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?checkout=cancelled`,
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': 'usd',
          'line_items[0][price_data][unit_amount]': String(amountCents),
          'line_items[0][price_data][product_data][name]': 'Meridian Assets Account Deposit',
        });

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        if (!stripeRes.ok) {
          res.status(502).json({ error: 'Payment gateway declined session creation.' });
          return;
        }

        const session = (await stripeRes.json()) as { id?: string; url?: string };
        if (session.url && session.id) {
          res.json({
            mode: 'live',
            sessionId: session.id,
            checkoutUrl: session.url,
            status: 'requires_redirect',
            amountCents,
            currency,
            convertedDisplayAmount,
            fxRate: fx.rates[currency],
            feeCents: 0,
            methodLabel,
            createdAtMs: Date.now(),
          });
          return;
        }
      } catch {
        res.status(502).json({ error: 'Unable to reach Stripe Checkout gateway.' });
        return;
      }
    }

    res.json({
      mode: 'sandbox',
      sessionId,
      status: 'confirmed',
      amountCents,
      currency,
      convertedDisplayAmount,
      fxRate: fx.rates[currency],
      feeCents: 0,
      methodLabel,
      createdAtMs: Date.now(),
    });
  });

  app.post('/api/payments/payout', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const amountCents = Number(body?.amountCents);
    const bankName = String(body?.bankName || '').trim().slice(0, 64);
    const accountHolder = String(body?.accountHolder || '').trim().slice(0, 80);
    const last4 = String(body?.last4 || '').replace(/\D/g, '');
    const accountType = body?.accountType === 'savings' ? 'savings' : 'checking';

    if (!Number.isInteger(amountCents) || amountCents < 5_000 || amountCents > 100_000_000) {
      res.status(400).json({
        error: 'Payout amount must be between $50.00 and $1,000,000.00.',
      });
      return;
    }

    if (!bankName || !accountHolder || last4.length !== 4) {
      res.status(400).json({
        error: 'Select a valid connected bank account (masked last 4 digits only).',
      });
      return;
    }

    // Fail closed: a masked bank label is not a verified payout destination.
    // Do not debit a wallet or display a successful transfer without provider
    // onboarding, beneficiary verification, idempotency, and webhook reconciliation.
    res.status(503).json({
      error: 'Withdrawals are temporarily disabled until verified payout-provider onboarding and ledger reconciliation are available.',
      code: 'PAYOUTS_NOT_READY',
    });
    return;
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
    console.log(`Meridian Assets server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
