import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AssetAdminPanel } from './components/AssetAdminPanel';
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
import { listManagedAssets } from './services/assetManagementService';
import { auth, googleProvider } from './lib/firebase';
import {
  fetchFxRates,
  fetchMacroBenchmarks,
  fetchMarketPulse,
  fetchPaymentStatus,
  fetchSystemHealth,
} from './services/apiService';
import {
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
  ManagedAsset,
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
  categoryMomentum: [],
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
  const [isAdmin, setIsAdmin] = useState(false);
  const [managedAssets, setManagedAssets] = useState<ManagedAsset[]>([]);
  const [adminAssetsLoading, setAdminAssetsLoading] = useState(true);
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
        try {
          const token = await nextUser.getIdTokenResult(true);
          setIsAdmin(token.claims.admin === true);
        } catch {
          setIsAdmin(false);
        }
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
        setIsAdmin(false);
        setState(loadLocalState());
      }
    });
    return unsubscribe;
  }, [showToast]);

  const refreshManagedAssets = useCallback(async () => {
    setAdminAssetsLoading(true);
    try {
      const records = await listManagedAssets(isAdmin);
      setManagedAssets(records);
    } finally {
      setAdminAssetsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    void refreshManagedAssets().catch((error) => {
      console.error('Asset catalogue sync failed:', error);
      showToast('Asset catalogue could not be refreshed from Firebase.', 'error');
    });
  }, [authReady, refreshManagedAssets, showToast]);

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

  const marketAssets = useMemo(() => {
    const byId = new Map(CATALOG_ASSETS.map((asset) => [asset.id, asset]));
    for (const asset of managedAssets) {
      if (asset.status === 'published' || isAdmin) byId.set(asset.id, asset);
    }
    return [...byId.values()];
  }, [managedAssets, isAdmin]);

  const featuredAssets = useMemo(
    () => marketAssets.filter((asset) => asset.featured || managedAssets.some((item) => item.id === asset.id && item.status === 'published')).slice(0, 3),
    [marketAssets, managedAssets]
  );

  const comparedAssets = useMemo(
    () => marketAssets.filter((asset) => compareIds.includes(asset.id)),
    [marketAssets, compareIds]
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

  // No browser-side balance, investment, or settlement mutations are permitted.
  // These operations must move to authenticated server endpoints backed by the ledger.
  const handleDepositCheckout = async (amountCents: number, method: string) => {
    void amountCents;
    void method;
    throw new Error('Deposits are not available. No payment provider or verified webhook settlement is configured.');
  };

  const handleWithdrawPayout = async (amountCents: number, bankAccount: BankAccount) => {
    void amountCents;
    void bankAccount;
    throw new Error('Withdrawals are not available. Provider-side bank verification and transfer reconciliation are not configured.');
  };

  const handleConfirmPurchase = async (asset: CatalogAsset, units: number, cycleMode: CycleMode) => {
    void asset;
    void units;
    void cycleMode;
    showToast('Investment execution is disabled until a verified asset contract and server-side ledger are live.', 'error');
  };

  const handleClaimPosition = async (positionId: string) => {
    void positionId;
    showToast('Settlement can only be processed by the server after contract cashflows are verified.', 'error');
  };

  const handleReinvestPosition = async (positionId: string) => {
    void positionId;
    showToast('Reinvestment is disabled until server-side settlement and ledger services are deployed.', 'error');
  };

  const handleAdvanceSimulation = async () => {
    showToast('Manual maturity simulation is not available in Imvest.', 'error');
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
    showToast('Local workspace reset. Available balance is zero until a verified deposit is settled.');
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
            totalCatalogCount={marketAssets.length}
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
            onOpenDeposit={handleOpenDeposit}
          />
        ) : activeView === 'marketplace' ? (
          <MarketplaceView
            assets={marketAssets}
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
            isAdmin={isAdmin}
            adminAssets={managedAssets}
            adminAssetsLoading={adminAssetsLoading}
            onRefreshAdminAssets={refreshManagedAssets}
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
