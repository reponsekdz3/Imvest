export type AssetCategory = 'electronics' | 'drilling' | 'vehicles' | 'energy' | 'industrial';

export type CycleMode = 'standard';

export type PositionStatus = 'active' | 'settled';

export type TransactionType = 'deposit' | 'withdrawal' | 'investment' | 'payout';

export type AppView = 'overview' | 'marketplace' | 'portfolio' | 'manage' | 'wallet';

export type AssetPublicationStatus = 'draft' | 'published' | 'archived';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CHF' | 'CAD' | 'JPY' | 'AUD';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const MAX_DISPLAY_NAME = 80;
export const MAX_ASSET_TITLE = 100;
export const MAX_REFERENCE_TITLE = 120;
export const MAX_METHOD_LEN = 64;
export const MAX_UNITS_PER_ORDER = 1000;
export const MAX_SINGLE_DEPOSIT_CENTS = 100_000_000; // $1,000,000 USD

export interface AssetSpecItem {
  label: string;
  value: string;
}

export interface PriceHistoryPoint {
  label: string;
  priceDollars: number;
  yieldPct: number;
}

export interface CatalogAsset {
  id: string;
  title: string;
  code: string;
  category: AssetCategory;
  unitPriceCents: number;
  priceChange30dPct: number;
  minReturnBps: number;
  returnRateBps: number; // projected target bps (e.g. 1450 = 14.50%)
  termDays: number;
  expressSeconds: number;
  offeringWindowHours: number; // countdown window remaining before settlement batch closes
  availableUnits: number;
  totalUnits: number;
  operatorRegion: string;
  utilizationPct: number;
  riskTier: 'Conservative' | 'Balanced' | 'Growth';
  payoutSchedule: string;
  imageUrl?: string;
  blueprintVariant?:
    | 'drill-head'
    | 'fleet-van'
    | 'cnc-cell'
    | 'laser-cutter'
    | 'excavator'
    | 'gt-car'
    | 'robot-arm';
  summary: string;
  highlights: string[];
  specs: AssetSpecItem[];
  priceHistory: PriceHistoryPoint[];
  featured?: boolean;
}

export interface ManagedAsset extends CatalogAsset {
  status: AssetPublicationStatus;
  createdAtMs: number;
  updatedAtMs: number;
  createdBy: string;
  imageStoragePath: string;
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  accountType: 'checking' | 'savings';
  last4: string;
  isDefault: boolean;
  addedAtMs: number;
}

export interface PayoutTransfer {
  id: string;
  amountCents: number;
  destinationLabel: string;
  estimatedArrival: string;
  status: 'processing' | 'settled';
  mode: 'live' | 'live_pending_connect' | 'sandbox' | 'disabled';
  createdAtMs: number;
}

export interface FxRatesResponse {
  base: 'USD';
  rates: Record<CurrencyCode, number>;
  source: 'live' | 'fallback';
  fetchedAtMs: number;
  provider: string;
}

export interface MacroBenchmark {
  id: string;
  label: string;
  value: string;
  changePct24h: number;
  category: string;
}

export interface MacroBenchmarksResponse {
  source: 'live' | 'reference';
  fetchedAtMs: number;
  latencyMs?: number;
  indices: MacroBenchmark[];
}

export interface CategoryMomentumItem {
  category: AssetCategory;
  demandIndex: number;
  trendPct: number;
  avgUtilizationPct: number;
}

export interface MarketPulseResponse {
  fetchedAtMs: number;
  fxSource: 'live' | 'fallback';
  macroSource: 'live' | 'reference';
  latencyMs: number;
  fxProvider: string;
  macroProvider: string;
  categoryMomentum: CategoryMomentumItem[];
}

export interface SystemHealthResponse {
  ok: boolean;
  timestampMs: number;
  uptimeSec: number;
  services: {
    fxFeed: string;
    macroFeed: string;
    paymentGateway: string;
  };
}

export interface PriceAlert {
  id: string;
  assetId: string;
  assetTitle: string;
  condition: 'return_above' | 'price_below';
  thresholdValue: number; // % for return_above, USD dollars for price_below
  active: boolean;
  createdAtMs: number;
}

export interface ManagementSettings {
  autoReinvestMatured: boolean;
  autoPayoutToDefaultBank: boolean;
  targetAllocationPct: Record<AssetCategory, number>;
}

export interface PaymentGatewayStatus {
  mode: 'disabled' | 'live' | 'sandbox';
  provider: string;
  supportsHostedCheckout: boolean;
  supportedCurrencies: CurrencyCode[];
  depositMethods: Array<{
    id: string;
    label: string;
    feeBps: number;
    eta: string;
  }>;
  payoutRail: string;
}

export interface UserWallet {
  uid: string;
  displayName: string;
  availableBalanceCents: number;
  totalDepositedCents: number;
  totalWithdrawnCents: number;
  totalProfitSettledCents: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface InvestmentPosition {
  id: string;
  ownerId: string;
  assetId: string;
  assetTitle: string;
  category: AssetCategory;
  units: number;
  unitPriceCents: number;
  principalCents: number;
  returnRateBps: number;
  expectedProfitCents: number;
  expectedPayoutCents: number;
  termDays: number;
  durationMs: number;
  cycleMode: CycleMode;
  startedAtMs: number;
  maturesAtMs: number;
  status: PositionStatus;
  settledAtMs: number;
}

export interface LedgerTransaction {
  id: string;
  ownerId: string;
  type: TransactionType;
  amountCents: number;
  balanceAfterCents: number;
  referenceTitle: string;
  investmentId: string;
  method: string;
  createdAtMs: number;
}

export interface PortfolioState {
  wallet: UserWallet;
  investments: InvestmentPosition[];
  transactions: LedgerTransaction[];
  watchlist: string[];
  bankAccounts?: BankAccount[];
  payoutTransfers?: PayoutTransfer[];
  priceAlerts?: PriceAlert[];
  managementSettings?: ManagementSettings;
}
