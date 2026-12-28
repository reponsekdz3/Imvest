import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AccountModal } from './components/AccountModal';
import { AssetCompareModal } from './components/AssetCompareModal';
import { AssetDetailDrawer } from './components/AssetDetailDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { HeaderBar } from './components/HeaderBar';
import { ManagementView } from './components/ManagementView';
import { MarketplaceView } from './components/MarketplaceView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OverviewView } from './components/OverviewView';
import { PortfolioView } from './components/PortfolioView';
import { WalletView } from './components/WalletView';
import { CATALOG_ASSETS } from './data/catalog';
import { auth, googleProvider } from './lib/firebase';
import {
  createBankPayoutRequest,
  createDepositCheckout,
  fetchFxRates,
  fetchMacroBenchmarks,
  fetchMarketPulse,
  fetchPaymentStatus,
  fetchSystemHealth,
} from './services/apiService';
import {
  commitAcceleratePositions,
  commitPurchase,
  commitSettlement,
  commitWalletAndTransaction,
  loadLocalState,
  loadOrCreateCloudState,
  resetLocalState,
  saveLocalState,
  toggleCloudWatchlistItem,
} from './services/storageService';
import type {
  AppView,
  BankAccount,
  CatalogAsset,
  CurrencyCode,
  CycleMode,
  InvestmentPosition,
  LedgerTransaction,
  MacroBenchmark,
  ManagementSettings,
  MarketPulseResponse,
  PaymentGatewayStatus,
  PayoutTransfer,
  PortfolioState,
  PriceAlert,
  SystemHealthResponse,
  UserWallet,
} from './types';
import {
  DEFAULT_FX_RATES,
  calculateProjectedReturn,
  createDefaultBankAccounts,
  createDefaultManagementSettings,
  formatCurrency,
  getPositionProgress,
  makeSafeId,
  summarizePortfolio,
} from './utils/investmentMath';

const CURRENCY_CYCLE: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY', 'AUD'];

const DEFAULT_PAYMENT_STATUS: PaymentGatewayStatus = {
  mode: 'disabled',
  provider: 'Payments not configured',
  supportsHostedCheckout: false,
  supportedCurrencies: CURRENCY_CYCLE,
  depositMethods: [],
  payoutRail: 'Unavailable until approved provider onboarding and verification are complete',
};

const DEFAULT_BENCHMARKS: MacroBenchmark[] = [
  { id: 'eur-usd', label: 'EUR / USD', value: '1.0823', changePct24h: 0.14, category: 'FX Spot' },
  { id: 'gbp-usd', label: 'GBP / USD', value: '1.2674', changePct24h: -0.09, category: 'FX Spot' },
  { id: 'usd-jpy', label: 'USD / JPY', value: '152.40', changePct24h: 0.28, category: 'FX Spot' },
  { id: 'gold-spot', label: 'Gold Spot / oz', value: '$2,642', changePct24h: 0.34, category: 'Commodities' },
  { id: 'btc-macro', label: 'BTC Risk Proxy', value: '$94,250', changePct24h: 1.42, category: 'Liquidity' },
];

const DEFAULT_PULSE: MarketPulseResponse = {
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

const DEFAULT_HEALTH: SystemHealthResponse = {
  ok: true,
  timestampMs: Date.now(),
  uptimeSec: 1,
  services: { fxFeed: 'pending', macroFeed: 'pending', paymentGateway: 'disabled' },
};

function AppShell() {
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [selectedAsset, setSelectedAsset] = useState<CatalogAsset | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [rates, setRates] = useState<Record<CurrencyCode, number>>(DEFAULT_FX_RATES);
  const [fxSource, setFxSource] = useState<'live' | 'fallback'>('fallback');
  const [benchmarks, setBenchmarks] = useState<MacroBenchmark[]>(DEFAULT_BENCHMARKS);
  const [benchmarksSource, setBenchmarksSource] = useState<'live' | 'reference'>('reference');
  const [pulse, setPulse] = useState<MarketPulseResponse>(DEFAULT_PULSE);
  const [health, setHealth] = useState<SystemHealthResponse>(DEFAULT_HEALTH);
  const [refreshingFeeds, setRefreshingFeeds] = useState(false);
  const [paymentStatus, setPaymentStatus] =
    useState<PaymentGatewayStatus>(DEFAULT_PAYMENT_STATUS);

  const mountEpochRef = useRef<number>(Date.now());
  const [state, setState] = useState<PortfolioState>(() => loadLocalState());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(
    null
  );

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Real-time local clock tick for live maturity & offering countdowns
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const loadLiveFeeds = useCallback(async (force = false) => {
    if (force) setRefreshingFeeds(true);
    try {
      const [fxRes, benchRes, payRes, pulseRes, healthRes] = await Promise.all([
        fetchFxRates(force),
        fetchMacroBenchmarks(force),
        fetchPaymentStatus(),
        fetchMarketPulse(force),
        fetchSystemHealth(),
      ]);
      setRates(fxRes.rates);
      setFxSource(fxRes.source);
      if (benchRes.indices.length > 0) {
        setBenchmarks(benchRes.indices);
        setBenchmarksSource(benchRes.source);
      }
      setPaymentStatus(payRes);
      setPulse(pulseRes);
      setHealth(healthRes);
      if (force) showToast('Live market APIs refreshed.');
    } finally {
      if (force) setRefreshingFeeds(false);
    }
  }, [showToast]);

  // Fetch live server-side FX rates, macro benchmarks, pulse, health, and payment status
  useEffect(() => {
    void loadLiveFeeds(false);
  }, [loadLiveFeeds]);

  // Handle hosted checkout return notices safely
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutParam = params.get('checkout');
    if (checkoutParam === 'success') {
      showToast('Payment return received. No balance was changed; funds require server-side provider verification.', 'error');
      setActiveView('wallet');
      params.delete('checkout');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    } else if (checkoutParam === 'cancelled') {
      showToast('Checkout was cancelled. No funds were charged.', 'error');
      setActiveView('wallet');
      params.delete('checkout');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [showToast]);

  // Auth listener & Firestore sync
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCloudLoading(true);
        try {
          const cloudState = await loadOrCreateCloudState(
            nextUser.uid,
            nextUser.displayName || 'Portfolio Owner'
          );
          const localFallback = loadLocalState();
          setState({
            ...cloudState,
            bankAccounts:
              cloudState.bankAccounts && cloudState.bankAccounts.length > 0
                ? cloudState.bankAccounts
                : localFallback.bankAccounts ?? createDefaultBankAccounts(),
            payoutTransfers:
              cloudState.payoutTransfers ?? localFallback.payoutTransfers ?? [],
          });
        } catch (err) {
          console.error(err);
          showToast('Cloud sync failed. Showing local workspace.', 'error');
          setState(loadLocalState());
        } finally {
          setCloudLoading(false);
        }
      } else {
        setState(loadLocalState());
      }
    });
    return unsubscribe;
  }, [showToast]);

  // Persist local guest state (and keep masked bank metadata synced locally)
  useEffect(() => {
    if (authReady && !user) {
      saveLocalState(state);
    }
  }, [state, user, authReady]);

  const bankAccounts = useMemo(
    () => state.bankAccounts ?? createDefaultBankAccounts(),
    [state.bankAccounts]
  );
  const payoutTransfers = useMemo(
    () => state.payoutTransfers ?? [],
    [state.payoutTransfers]
  );
  const priceAlerts = useMemo(
    () => state.priceAlerts ?? [],
    [state.priceAlerts]
  );
  const managementSettings = useMemo(
    () => state.managementSettings ?? createDefaultManagementSettings(),
    [state.managementSettings]
  );

  const handleAddAlert = (
    alert: Omit<PriceAlert, 'id' | 'active' | 'createdAtMs'>
  ) => {
    const entry: PriceAlert = {
      ...alert,
      id: makeSafeId('alert'),
      active: true,
      createdAtMs: Date.now(),
    };
    setState((prev) => {
      const next = { ...prev, priceAlerts: [entry, ...(prev.priceAlerts ?? [])] };
      saveLocalState(next);
      return next;
    });
    showToast(`Price alert created for ${alert.assetTitle}.`);
  };

  const handleToggleAlert = (id: string) => {
    setState((prev) => {
      const next = {
        ...prev,
        priceAlerts: (prev.priceAlerts ?? []).map((a) =>
          a.id === id ? { ...a, active: !a.active } : a
        ),
      };
      saveLocalState(next);
      return next;
    });
  };

  const handleRemoveAlert = (id: string) => {
    setState((prev) => {
      const next = {
        ...prev,
        priceAlerts: (prev.priceAlerts ?? []).filter((a) => a.id !== id),
      };
      saveLocalState(next);
      return next;
    });
  };

  const handleUpdateSettings = (nextSettings: ManagementSettings) => {
    setState((prev) => {
      const next = { ...prev, managementSettings: nextSettings };
      saveLocalState(next);
      return next;
    });
  };

  const summary = useMemo(
    () => summarizePortfolio(state.wallet, state.investments, nowMs),
    [state.wallet, state.investments, nowMs]
  );

  const activePositions = useMemo(
    () => state.investments.filter((pos) => pos.status === 'active'),
    [state.investments]
  );

  const maturedPositions = useMemo(
    () =>
      activePositions.filter((pos) => getPositionProgress(pos, nowMs).isMatured),
    [activePositions, nowMs]
  );

  const featuredAssets = useMemo(
    () => CATALOG_ASSETS.filter((a) => a.featured).slice(0, 3),
    []
  );

  const comparedAssets = useMemo(
    () => CATALOG_ASSETS.filter((a) => compareIds.includes(a.id)),
    [compareIds]
  );

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDeposit = () => {
    setSelectedAsset(null);
    setWalletTab('deposit');
    handleNavigate('wallet');
  };

  const handleCycleCurrency = () => {
    setCurrency((prev) => {
      const idx = CURRENCY_CYCLE.indexOf(prev);
      return CURRENCY_CYCLE[(idx + 1) % CURRENCY_CYCLE.length];
    });
  };

  const handleToggleCompare = (assetId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(assetId)) return prev.filter((id) => id !== assetId);
      if (prev.length >= 3) {
        showToast('You can compare up to 3 assets side by side.', 'error');
        return prev;
      }
      return [...prev, assetId];
    });
  };

  const handleAddBankAccount = (
    input: Omit<BankAccount, 'id' | 'isDefault' | 'addedAtMs'>
  ) => {
    const newAccount: BankAccount = {
      ...input,
      id: makeSafeId('bank'),
      isDefault: bankAccounts.length === 0,
      addedAtMs: Date.now(),
    };
    setState((prev) => {
      const next = {
        ...prev,
        bankAccounts: [...(prev.bankAccounts ?? createDefaultBankAccounts()), newAccount],
      };
      saveLocalState(next);
      return next;
    });
    showToast(`Linked ${input.bankName} ending •••• ${input.last4}.`);
  };

  const handleRemoveBankAccount = (id: string) => {
    setState((prev) => {
      const current = prev.bankAccounts ?? createDefaultBankAccounts();
      const filtered = current.filter((b) => b.id !== id);
      if (filtered.length > 0 && !filtered.some((b) => b.isDefault)) {
        filtered[0] = { ...filtered[0], isDefault: true };
      }
      const next = { ...prev, bankAccounts: filtered };
      saveLocalState(next);
      return next;
    });
    showToast('Removed connected bank account.');
  };

  const handleSetDefaultBank = (id: string) => {
    setState((prev) => {
      const current = prev.bankAccounts ?? createDefaultBankAccounts();
      const updated = current.map((b) => ({ ...b, isDefault: b.id === id }));
      const next = { ...prev, bankAccounts: updated };
      saveLocalState(next);
      return next;
    });
    showToast('Updated default payout bank account.');
  };

  const handleDepositCheckout = async (amountCents: number, method: string) => {
    const session = await createDepositCheckout({ amountCents, currency, method });
    if (session.mode !== 'live' || !session.checkoutUrl) {
      throw new Error('Deposits are unavailable until authenticated payment intents and verified provider webhooks are enabled.');
    }
    window.location.assign(session.checkoutUrl);
    return;

    const ts = Date.now();
    const nextBalance = state.wallet.availableBalanceCents + session.amountCents;
    const nextWallet: UserWallet = {
      ...state.wallet,
      availableBalanceCents: nextBalance,
      totalDepositedCents: state.wallet.totalDepositedCents + session.amountCents,
      updatedAtMs: ts,
    };
    const tx: LedgerTransaction = {
      id: makeSafeId('tx-dep'),
      ownerId: nextWallet.uid,
      type: 'deposit',
      amountCents: session.amountCents,
      balanceAfterCents: nextBalance,
      referenceTitle: `Sandbox Deposit · ${session.sessionId.slice(-8).toUpperCase()}`,
      investmentId: '',
      method: session.methodLabel,
      createdAtMs: ts,
    };

    setState((prev) => ({
      ...prev,
      wallet: nextWallet,
      transactions: [tx, ...prev.transactions],
    }));

    if (user) {
      await commitWalletAndTransaction(user.uid, nextWallet, tx);
    }
    showToast(
      `Deposited ${formatCurrency(session.amountCents, true, currency, rates)} via ${session.methodLabel}.`
    );
  };

  const handleWithdrawPayout = async (
    amountCents: number,
    bankAccount: BankAccount
  ) => {
    if (amountCents > state.wallet.availableBalanceCents) {
      throw new Error('Insufficient wallet balance for this payout.');
    }

    const result = await createBankPayoutRequest({
      amountCents,
      bankName: bankAccount.bankName,
      accountHolder: bankAccount.accountHolder,
      accountType: bankAccount.accountType,
      last4: bankAccount.last4,
    });
    if (result.mode !== 'live') {
      throw new Error('Bank payouts are unavailable until provider beneficiary verification and transfer reconciliation are enabled.');
    }

    const ts = Date.now();
    const nextBalance = state.wallet.availableBalanceCents - amountCents;
    const nextWallet: UserWallet = {
      ...state.wallet,
      availableBalanceCents: nextBalance,
      totalWithdrawnCents: state.wallet.totalWithdrawnCents + amountCents,
      updatedAtMs: ts,
    };
    const transfer: PayoutTransfer = {
      id: result.transferId,
      amountCents: result.amountCents,
      destinationLabel: result.destinationLabel,
      estimatedArrival: result.estimatedArrival,
      status: result.status,
      mode: result.mode,
      createdAtMs: ts,
    };
    const tx: LedgerTransaction = {
      id: makeSafeId('tx-wd'),
      ownerId: nextWallet.uid,
      type: 'withdrawal',
      amountCents,
      balanceAfterCents: nextBalance,
      referenceTitle: `Bank Payout — ${result.destinationLabel}`,
      investmentId: '',
      method: 'ACH / SEPA Payout',
      createdAtMs: ts,
    };

    setState((prev) => {
      const next = {
        ...prev,
        wallet: nextWallet,
        transactions: [tx, ...prev.transactions],
        payoutTransfers: [transfer, ...(prev.payoutTransfers ?? [])],
      };
      saveLocalState(next);
      return next;
    });

    if (user) {
      await commitWalletAndTransaction(user.uid, nextWallet, tx);
    }
    showToast(
      `Payout of ${formatCurrency(amountCents, true, currency, rates)} queued to ${result.destinationLabel}.`
    );
  };

  const handleConfirmPurchase = async (
    asset: CatalogAsset,
    units: number,
    cycleMode: CycleMode
  ) => {
    showToast('Investment execution is not enabled: this catalogue is illustrative and no verified asset contracts are connected.', 'error');
    return;
    const projection = calculateProjectedReturn(
      asset.unitPriceCents,
      units,
      asset.returnRateBps,
      asset.termDays
    );
    if (projection.principalCents > state.wallet.availableBalanceCents) {
      showToast('Insufficient wallet balance.', 'error');
      return;
    }

    const ts = Date.now();
    const durationMs =
      cycleMode === 'express_demo'
        ? asset.expressSeconds * 1000
        : asset.termDays * 24 * 3600 * 1000;

    const posId = makeSafeId('inv');
    const pos: InvestmentPosition = {
      id: posId,
      ownerId: state.wallet.uid,
      assetId: asset.id,
      assetTitle: asset.title,
      category: asset.category,
      units,
      unitPriceCents: asset.unitPriceCents,
      principalCents: projection.principalCents,
      returnRateBps: asset.returnRateBps,
      expectedProfitCents: projection.expectedProfitCents,
      expectedPayoutCents: projection.expectedPayoutCents,
      termDays: asset.termDays,
      durationMs,
      cycleMode,
      startedAtMs: ts,
      maturesAtMs: ts + durationMs,
      status: 'active',
      settledAtMs: 0,
    };

    const nextBalance = state.wallet.availableBalanceCents - projection.principalCents;
    const nextWallet: UserWallet = {
      ...state.wallet,
      availableBalanceCents: nextBalance,
      updatedAtMs: ts,
    };
    const tx: LedgerTransaction = {
      id: makeSafeId('tx-inv'),
      ownerId: nextWallet.uid,
      type: 'investment',
      amountCents: projection.principalCents,
      balanceAfterCents: nextBalance,
      referenceTitle: `${asset.title} (${units} unit${units === 1 ? '' : 's'})`,
      investmentId: posId,
      method: 'Wallet Balance',
      createdAtMs: ts,
    };

    setState((prev) => ({
      ...prev,
      wallet: nextWallet,
      investments: [pos, ...prev.investments],
      transactions: [tx, ...prev.transactions],
    }));
    setSelectedAsset(null);
    handleNavigate('portfolio');

    if (user) {
      await commitPurchase(user.uid, nextWallet, pos, tx);
    }
    showToast(
      `Invested ${formatCurrency(projection.principalCents, true, currency, rates)} in ${asset.title}.`
    );
  };

  const handleClaimPosition = async (positionId: string) => {
    showToast('Settlement is not enabled until realized asset cashflows are reconciled by the server.', 'error');
    return;
    const target = state.investments.find((p) => p.id === positionId);
    if (!target || target.status === 'settled') return;
    if (!getPositionProgress(target, Date.now()).isMatured) return;

    const ts = Date.now();
    const nextBalance =
      state.wallet.availableBalanceCents + target.expectedPayoutCents;
    const nextWallet: UserWallet = {
      ...state.wallet,
      availableBalanceCents: nextBalance,
      totalProfitSettledCents:
        state.wallet.totalProfitSettledCents + target.expectedProfitCents,
      updatedAtMs: ts,
    };
    const tx: LedgerTransaction = {
      id: makeSafeId('tx-pay'),
      ownerId: nextWallet.uid,
      type: 'payout',
      amountCents: target.expectedPayoutCents,
      balanceAfterCents: nextBalance,
      referenceTitle: `${target.assetTitle} — Principal + Profit`,
      investmentId: target.id,
      method: 'Maturity Settlement',
      createdAtMs: ts,
    };

    setState((prev) => ({
      ...prev,
      wallet: nextWallet,
      investments: prev.investments.map((p) =>
        p.id === positionId ? { ...p, status: 'settled', settledAtMs: ts } : p
      ),
      transactions: [tx, ...prev.transactions],
    }));

    if (user) {
      await commitSettlement(user.uid, nextWallet, target.id, ts, tx);
    }
    showToast(
      `Settled ${formatCurrency(target.expectedPayoutCents, true, currency, rates)} (including +${formatCurrency(
        target.expectedProfitCents,
        true,
        currency,
        rates
      )} profit).`
    );
  };

  const handleReinvestPosition = async (positionId: string) => {
    showToast('Reinvestment is unavailable until the server-side ledger and verified asset settlement are enabled.', 'error');
    return;
    const target = state.investments.find((p) => p.id === positionId);
    if (!target || target.status === 'settled') return;
    if (!getPositionProgress(target, Date.now()).isMatured) return;

    const catalogMatch = CATALOG_ASSETS.find((a) => a.id === target.assetId);
    const ts = Date.now();

    // Step 1: Settle old position
    const settledBalance =
      state.wallet.availableBalanceCents + target.expectedPayoutCents;
    const settleWallet: UserWallet = {
      ...state.wallet,
      availableBalanceCents: settledBalance,
      totalProfitSettledCents:
        state.wallet.totalProfitSettledCents + target.expectedProfitCents,
      updatedAtMs: ts,
    };
    const payoutTx: LedgerTransaction = {
      id: makeSafeId('tx-pay'),
      ownerId: settleWallet.uid,
      type: 'payout',
      amountCents: target.expectedPayoutCents,
      balanceAfterCents: settledBalance,
      referenceTitle: `${target.assetTitle} — Settled for Reinvestment`,
      investmentId: target.id,
      method: 'Maturity Settlement',
      createdAtMs: ts,
    };

    // Step 2: Open new position with same asset & unit count
    const unitPriceCents = catalogMatch?.unitPriceCents ?? target.unitPriceCents;
    const rateBps = catalogMatch?.returnRateBps ?? target.returnRateBps;
    const termDays = catalogMatch?.termDays ?? target.termDays;
    const expressSeconds = catalogMatch?.expressSeconds ?? 35;
    const projection = calculateProjectedReturn(
      unitPriceCents,
      target.units,
      rateBps,
      termDays
    );
    const durationMs =
      target.cycleMode === 'express_demo'
        ? expressSeconds * 1000
        : termDays * 24 * 3600 * 1000;

    const newPosId = makeSafeId('inv');
    const newPos: InvestmentPosition = {
      id: newPosId,
      ownerId: settleWallet.uid,
      assetId: target.assetId,
      assetTitle: target.assetTitle,
      category: target.category,
      units: target.units,
      unitPriceCents,
      principalCents: projection.principalCents,
      returnRateBps: rateBps,
      expectedProfitCents: projection.expectedProfitCents,
      expectedPayoutCents: projection.expectedPayoutCents,
      termDays,
      durationMs,
      cycleMode: target.cycleMode,
      startedAtMs: ts + 1,
      maturesAtMs: ts + 1 + durationMs,
      status: 'active',
      settledAtMs: 0,
    };

    const finalBalance = settledBalance - projection.principalCents;
    const finalWallet: UserWallet = {
      ...settleWallet,
      availableBalanceCents: finalBalance,
      updatedAtMs: ts + 1,
    };
    const investTx: LedgerTransaction = {
      id: makeSafeId('tx-inv'),
      ownerId: finalWallet.uid,
      type: 'investment',
      amountCents: projection.principalCents,
      balanceAfterCents: finalBalance,
      referenceTitle: `${target.assetTitle} — Reinvested (${target.units} unit${target.units === 1 ? '' : 's'})`,
      investmentId: newPosId,
      method: 'Reinvested Proceeds',
      createdAtMs: ts + 1,
    };

    setState((prev) => ({
      ...prev,
      wallet: finalWallet,
      investments: [
        newPos,
        ...prev.investments.map((p) =>
          p.id === positionId ? { ...p, status: 'settled' as const, settledAtMs: ts } : p
        ),
      ],
      transactions: [investTx, payoutTx, ...prev.transactions],
    }));

    if (user) {
      await commitSettlement(user.uid, settleWallet, target.id, ts, payoutTx);
      await commitPurchase(user.uid, finalWallet, newPos, investTx);
    }
    showToast(
      `Reinvested ${target.assetTitle}. Profit of +${formatCurrency(target.expectedProfitCents, true, currency, rates)} credited to cash.`
    );
  };

  const handleAdvanceSimulation = async () => {
    showToast('Manual maturity acceleration has been removed. Settlement must follow the real contract schedule.', 'error');
    return;
    const ts = Date.now();
    const updates: Array<{ id: string; maturesAtMs: number }> = [];
    const nextInvestments = state.investments.map((pos) => {
      if (pos.status === 'active' && pos.maturesAtMs > ts) {
        const settledTime = Math.max(pos.startedAtMs + 1000, ts - 1000);
        updates.push({ id: pos.id, maturesAtMs: settledTime });
        return { ...pos, maturesAtMs: settledTime };
      }
      return pos;
    });
    if (updates.length === 0) return;

    setState((prev) => ({ ...prev, investments: nextInvestments }));
    setNowMs(ts);
    if (user) {
      await commitAcceleratePositions(user.uid, updates);
    }
    showToast(
      `${updates.length} active position${updates.length === 1 ? '' : 's'} advanced to maturity.`
    );
  };

  const handleToggleWatchlist = async (assetId: string) => {
    const isSaved = state.watchlist.includes(assetId);
    const nextWatchlist = isSaved
      ? state.watchlist.filter((id) => id !== assetId)
      : [...state.watchlist, assetId];
    setState((prev) => ({ ...prev, watchlist: nextWatchlist }));
    if (user) {
      await toggleCloudWatchlistItem(user.uid, assetId, !isSaved);
    }
  };

  const handleSignInGoogle = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAccountOpen(false);
      showToast('Signed in and synced to Cloud Firestore.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setAccountOpen(false);
      showToast('Signed out. Switched back to local browser workspace.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign out failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetLocalDemo = () => {
    const fresh = resetLocalState();
    setState(fresh);
    setAccountOpen(false);
    showToast('Sample portfolio reset to starting balances.');
  };

  return (
    <div className="imvest-shell min-h-screen flex flex-col">
      <HeaderBar
        activeView={activeView}
        onNavigate={handleNavigate}
        onOpenDeposit={handleOpenDeposit}
        onOpenAccount={() => setAccountOpen(true)}
        maturedCount={maturedPositions.length}
        availableBalanceCents={state.wallet.availableBalanceCents}
        currency={currency}
        rates={rates}
        onCycleCurrency={handleCycleCurrency}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-16 md:top-20 right-4 left-4 sm:left-auto sm:right-5 z-40 sm:max-w-sm px-4 py-3 rounded-lg border text-sm font-medium shadow-lg flex items-center justify-between gap-3 ${
            toast.tone === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#4B1B0D] border-[#4B1B0D] text-white'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      <main className="imvest-mobile-content flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-9">
        {cloudLoading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-48 bg-[#E4E4E7] rounded-xl" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="h-28 bg-[#E4E4E7] rounded-xl" />
              <div className="h-28 bg-[#E4E4E7] rounded-xl" />
              <div className="h-28 bg-[#E4E4E7] rounded-xl" />
              <div className="h-28 bg-[#E4E4E7] rounded-xl" />
            </div>
          </div>
        ) : activeView === 'overview' ? (
          <OverviewView
            summary={summary}
            featuredAssets={featuredAssets}
            totalCatalogCount={CATALOG_ASSETS.length}
            recentTransactions={state.transactions}
            activePositions={activePositions}
            maturedPositions={maturedPositions}
            currency={currency}
            rates={rates}
            fxSource={fxSource}
            benchmarks={benchmarks}
            benchmarksSource={benchmarksSource}
            nowMs={nowMs}
            onNavigate={handleNavigate}
            onSelectAsset={setSelectedAsset}
            onClaimPosition={handleClaimPosition}
            onOpenDeposit={handleOpenDeposit}
          />
        ) : activeView === 'marketplace' ? (
          <MarketplaceView
            assets={CATALOG_ASSETS}
            watchlist={state.watchlist}
            compareIds={compareIds}
            currency={currency}
            rates={rates}
            fxSource={fxSource}
            nowMs={nowMs}
            mountEpochMs={mountEpochRef.current}
            onChangeCurrency={setCurrency}
            onToggleWatchlist={handleToggleWatchlist}
            onToggleCompare={handleToggleCompare}
            onOpenCompare={() => setCompareOpen(true)}
            onSelectAsset={setSelectedAsset}
          />
        ) : activeView === 'portfolio' ? (
          <PortfolioView
            positions={state.investments}
            currency={currency}
            rates={rates}
            nowMs={nowMs}
            onClaimPosition={handleClaimPosition}
            onReinvestPosition={handleReinvestPosition}
            onAdvanceSimulation={handleAdvanceSimulation}
            onNavigate={handleNavigate}
          />
        ) : activeView === 'manage' ? (
          <ManagementView
            assets={CATALOG_ASSETS}
            positions={state.investments}
            transactions={state.transactions}
            currency={currency}
            rates={rates}
            fxSource={fxSource}
            benchmarksSource={benchmarksSource}
            pulse={pulse}
            health={health}
            paymentStatus={paymentStatus}
            refreshingFeeds={refreshingFeeds}
            priceAlerts={priceAlerts}
            settings={managementSettings}
            onRefreshFeeds={() => void loadLiveFeeds(true)}
            onAddAlert={handleAddAlert}
            onToggleAlert={handleToggleAlert}
            onRemoveAlert={handleRemoveAlert}
            onUpdateSettings={handleUpdateSettings}
            onSelectAsset={setSelectedAsset}
          />
        ) : (
          <WalletView
            key={walletTab}
            wallet={state.wallet}
            transactions={state.transactions}
            bankAccounts={bankAccounts}
            payoutTransfers={payoutTransfers}
            paymentStatus={paymentStatus}
            currency={currency}
            rates={rates}
            pendingPayoutCents={
              summary.activePrincipalCents + summary.expectedOpenProfitCents
            }
            openCount={summary.activeCount + summary.maturedCount}
            initialTab={walletTab}
            onDepositCheckout={handleDepositCheckout}
            onWithdrawPayout={handleWithdrawPayout}
            onAddBankAccount={handleAddBankAccount}
            onRemoveBankAccount={handleRemoveBankAccount}
            onSetDefaultBank={handleSetDefaultBank}
          />
        )}
      </main>

      <Footer
        onNavigate={handleNavigate}
        onOpenAccount={() => setAccountOpen(true)}
        isSignedIn={Boolean(user)}
        userLabel={user?.displayName || user?.email || state.wallet.displayName}
      />

      <MobileBottomNav
        activeView={activeView}
        onNavigate={handleNavigate}
        maturedCount={maturedPositions.length}
      />

      <AssetDetailDrawer
        asset={selectedAsset}
        availableBalanceCents={state.wallet.availableBalanceCents}
        isSaved={selectedAsset ? state.watchlist.includes(selectedAsset.id) : false}
        currency={currency}
        rates={rates}
        nowMs={nowMs}
        mountEpochMs={mountEpochRef.current}
        onClose={() => setSelectedAsset(null)}
        onToggleWatchlist={handleToggleWatchlist}
        onConfirmPurchase={handleConfirmPurchase}
        onOpenDeposit={handleOpenDeposit}
      />

      {compareOpen && (
        <AssetCompareModal
          assets={comparedAssets}
          currency={currency}
          rates={rates}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => {
            setCompareIds((prev) => {
              const next = prev.filter((item) => item !== id);
              if (next.length === 0) setCompareOpen(false);
              return next;
            });
          }}
          onSelectAsset={(asset) => {
            setCompareOpen(false);
            setSelectedAsset(asset);
          }}
        />
      )}

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        displayName={state.wallet.displayName}
        authBusy={authBusy}
        authError={authError}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onResetLocalDemo={handleResetLocalDemo}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
