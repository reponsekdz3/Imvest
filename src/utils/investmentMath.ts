import type {
  AssetCategory,
  BankAccount,
  CatalogAsset,
  CurrencyCode,
  InvestmentPosition,
  LedgerTransaction,
  PortfolioState,
  UserWallet,
} from '../types';
import {
  MAX_SINGLE_DEPOSIT_CENTS,
  MAX_UNITS_PER_ORDER,
} from '../types';

export const DEFAULT_FX_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.924,
  GBP: 0.789,
  CHF: 0.882,
  CAD: 1.385,
  JPY: 152.4,
  AUD: 1.531,
};

export function formatCurrency(
  usdCents: number,
  showDecimals = true,
  currency: CurrencyCode = 'USD',
  rates: Record<CurrencyCode, number> = DEFAULT_FX_RATES
): string {
  const rate = rates[currency] ?? 1;
  const converted = (usdCents / 100) * rate;
  const isZeroDecimal = currency === 'JPY';
  const decimals = isZeroDecimal ? 0 : showDecimals ? 2 : 0;

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(converted);
}

export function formatRate(returnRateBps: number): string {
  return `${(returnRateBps / 100).toFixed(1)}%`;
}

export function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return 'Matured';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
  }
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}

export function getOfferingRemainingMs(
  asset: CatalogAsset,
  mountEpochMs: number,
  nowMs: number
): number {
  const cycleMs = Math.max(1, asset.offeringWindowHours) * 3600 * 1000;
  const elapsed = Math.max(0, nowMs - mountEpochMs);
  return Math.max(0, cycleMs - (elapsed % cycleMs));
}

export interface ProjectedReturn {
  principalCents: number;
  expectedProfitCents: number;
  expectedPayoutCents: number;
  annualizedAprPct: number;
  dailyYieldCents: number;
}

export function calculateProjectedReturn(
  unitPriceCents: number,
  units: number,
  returnRateBps: number,
  termDays: number
): ProjectedReturn {
  const safeUnits = Math.max(0, Math.floor(units));
  const principalCents = Math.max(0, Math.round(unitPriceCents * safeUnits));
  const expectedProfitCents = Math.round((principalCents * returnRateBps) / 10_000);
  const expectedPayoutCents = principalCents + expectedProfitCents;
  const safeTermDays = Math.max(1, termDays);
  const annualizedAprPct = ((returnRateBps / 100) * 365) / safeTermDays;
  const dailyYieldCents = Math.round(expectedProfitCents / safeTermDays);

  return {
    principalCents,
    expectedProfitCents,
    expectedPayoutCents,
    annualizedAprPct,
    dailyYieldCents,
  };
}

export interface PositionProgress {
  progressRatio: number;
  percent: number;
  remainingMs: number;
  accruedProfitCents: number;
  isMatured: boolean;
}

export function getPositionProgress(
  position: InvestmentPosition,
  nowMs: number
): PositionProgress {
  if (position.status === 'settled') {
    return {
      progressRatio: 1,
      percent: 100,
      remainingMs: 0,
      accruedProfitCents: position.expectedProfitCents,
      isMatured: true,
    };
  }

  const totalMs = Math.max(1, position.maturesAtMs - position.startedAtMs);
  const elapsedMs = Math.max(0, nowMs - position.startedAtMs);
  const ratio = Math.min(1, elapsedMs / totalMs);
  const remainingMs = Math.max(0, position.maturesAtMs - nowMs);
  const accruedProfitCents = Math.round(position.expectedProfitCents * ratio);

  return {
    progressRatio: ratio,
    percent: Math.round(ratio * 100),
    remainingMs,
    accruedProfitCents,
    isMatured: remainingMs <= 0,
  };
}

export interface ValidationResult {
  valid: boolean;
  amountCents?: number;
  error?: string;
}

export function parseDollarInputToCents(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, '');
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value * 100);
}

export function validateDepositInput(raw: string): ValidationResult {
  const cents = parseDollarInputToCents(raw);
  if (cents === null) {
    return { valid: false, error: 'Enter a valid USD amount greater than $0.00.' };
  }
  if (cents < 10_000) {
    return { valid: false, error: 'Minimum deposit is $100.00.' };
  }
  if (cents > MAX_SINGLE_DEPOSIT_CENTS) {
    return {
      valid: false,
      error: `Maximum single deposit is ${formatCurrency(MAX_SINGLE_DEPOSIT_CENTS, false)}.`,
    };
  }
  return { valid: true, amountCents: cents };
}

export function validateWithdrawalInput(
  raw: string,
  availableBalanceCents: number
): ValidationResult {
  const cents = parseDollarInputToCents(raw);
  if (cents === null) {
    return { valid: false, error: 'Enter a valid payout amount greater than $0.00.' };
  }
  if (cents < 5_000) {
    return { valid: false, error: 'Minimum payout withdrawal is $50.00.' };
  }
  if (cents > availableBalanceCents) {
    return {
      valid: false,
      error: `Amount exceeds available balance (${formatCurrency(availableBalanceCents)}).`,
    };
  }
  return { valid: true, amountCents: cents };
}

export interface BankValidationResult {
  valid: boolean;
  last4?: string;
  error?: string;
}

export function validateBankAccountInput(
  bankName: string,
  accountHolder: string,
  last4Raw: string
): BankValidationResult {
  if (bankName.trim().length < 2) {
    return { valid: false, error: 'Enter a bank or institution name.' };
  }
  if (accountHolder.trim().length < 2) {
    return { valid: false, error: 'Enter the account holder name.' };
  }
  const digits = last4Raw.replace(/\D/g, '');
  if (digits.length !== 4) {
    return { valid: false, error: 'Enter exactly the last 4 digits (never full account numbers).' };
  }
  return { valid: true, last4: digits };
}

export interface PurchaseValidationResult {
  valid: boolean;
  principalCents?: number;
  error?: string;
}

export function validatePurchaseInput(
  units: number,
  asset: CatalogAsset,
  availableBalanceCents: number
): PurchaseValidationResult {
  if (!Number.isInteger(units) || units < 1) {
    return { valid: false, error: 'Select at least 1 unit to invest.' };
  }
  if (units > MAX_UNITS_PER_ORDER || units > asset.availableUnits) {
    return {
      valid: false,
      error: `Only ${asset.availableUnits} units are currently available for this asset.`,
    };
  }
  const principalCents = units * asset.unitPriceCents;
  if (principalCents > availableBalanceCents) {
    const shortfall = principalCents - availableBalanceCents;
    return {
      valid: false,
      error: `Insufficient wallet balance. Deposit at least ${formatCurrency(shortfall)} more.`,
    };
  }
  return { valid: true, principalCents };
}

export interface CategoryAllocationPoint {
  category: AssetCategory;
  label: string;
  principalCents: number;
  valueDollars: number;
}

export interface PayoutTimelinePoint {
  label: string;
  principalDollars: number;
  profitDollars: number;
}

export interface EquityCurvePoint {
  month: string;
  equityDollars: number;
  benchmarkDollars: number;
}

export interface PortfolioSummary {
  totalPortfolioValueCents: number;
  availableBalanceCents: number;
  activePrincipalCents: number;
  accruedProfitCents: number;
  expectedOpenProfitCents: number;
  maturedClaimableCents: number;
  settledProfitCents: number;
  weightedAvgReturnPct: number;
  activeCount: number;
  maturedCount: number;
  settledCount: number;
  allocation: CategoryAllocationPoint[];
  payoutTimeline: PayoutTimelinePoint[];
  equityCurve: EquityCurvePoint[];
}

const CATEGORY_DISPLAY: Record<AssetCategory, string> = {
  electronics: 'Electronics',
  drilling: 'Machinery & Drilling',
  vehicles: 'Cars & Fleet',
  energy: 'Energy',
  industrial: 'Industrial',
};

export function summarizePortfolio(
  wallet: UserWallet,
  positions: InvestmentPosition[],
  nowMs: number
): PortfolioSummary {
  let activePrincipalCents = 0;
  let accruedProfitCents = 0;
  let expectedOpenProfitCents = 0;
  let maturedClaimableCents = 0;
  let activeCount = 0;
  let maturedCount = 0;
  let settledCount = 0;
  let weightedRateNumerator = 0;

  const allocMap = new Map<AssetCategory, number>();
  const openPositions: InvestmentPosition[] = [];

  for (const pos of positions) {
    if (pos.status === 'settled') {
      settledCount += 1;
      continue;
    }

    activePrincipalCents += pos.principalCents;
    expectedOpenProfitCents += pos.expectedProfitCents;
    weightedRateNumerator += pos.principalCents * pos.returnRateBps;
    const progress = getPositionProgress(pos, nowMs);
    accruedProfitCents += progress.accruedProfitCents;
    openPositions.push(pos);

    if (progress.isMatured) {
      maturedCount += 1;
      maturedClaimableCents += pos.expectedPayoutCents;
    } else {
      activeCount += 1;
    }

    allocMap.set(pos.category, (allocMap.get(pos.category) ?? 0) + pos.principalCents);
  }

  const weightedAvgReturnPct =
    activePrincipalCents > 0
      ? weightedRateNumerator / activePrincipalCents / 100
      : 0;

  const allocation: CategoryAllocationPoint[] = Array.from(allocMap.entries())
    .map(([category, principalCents]) => ({
      category,
      label: CATEGORY_DISPLAY[category],
      principalCents,
      valueDollars: Math.round(principalCents) / 100,
    }))
    .sort((a, b) => b.principalCents - a.principalCents);

  const payoutTimeline: PayoutTimelinePoint[] = [...openPositions]
    .sort((a, b) => a.maturesAtMs - b.maturesAtMs)
    .slice(0, 6)
    .map((pos) => ({
      label: pos.assetTitle.split(' ').slice(0, 2).join(' '),
      principalDollars: pos.principalCents / 100,
      profitDollars: pos.expectedProfitCents / 100,
    }));

  const totalPortfolioValueCents =
    wallet.availableBalanceCents + activePrincipalCents + accruedProfitCents;

  const currentEquity = totalPortfolioValueCents / 100;
  const baseline = Math.max(10000, wallet.totalDepositedCents / 100 || currentEquity * 0.85);
  const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const curveSteps = [0.0, 0.14, 0.28, 0.49, 0.72, 1.0];
  const equityCurve: EquityCurvePoint[] = months.map((month, idx) => ({
    month,
    equityDollars: Math.round(baseline + (currentEquity - baseline) * curveSteps[idx]),
    benchmarkDollars: Math.round(baseline * (1 + idx * 0.012)),
  }));

  return {
    totalPortfolioValueCents,
    availableBalanceCents: wallet.availableBalanceCents,
    activePrincipalCents,
    accruedProfitCents,
    expectedOpenProfitCents,
    maturedClaimableCents,
    settledProfitCents: wallet.totalProfitSettledCents,
    weightedAvgReturnPct,
    activeCount,
    maturedCount,
    settledCount,
    allocation,
    payoutTimeline,
    equityCurve,
  };
}

export function summarizeMarketplace(assets: CatalogAsset[]) {
  let totalVolumeCents = 0;
  let openUnits = 0;
  let weightedRate = 0;
  let highestReturnBps = 0;

  for (const a of assets) {
    const vol = a.unitPriceCents * a.totalUnits;
    totalVolumeCents += vol;
    openUnits += a.availableUnits;
    weightedRate += vol * a.returnRateBps;
    if (a.returnRateBps > highestReturnBps) highestReturnBps = a.returnRateBps;
  }

  return {
    totalVolumeCents,
    openUnits,
    avgReturnBps: totalVolumeCents > 0 ? Math.round(weightedRate / totalVolumeCents) : 0,
    highestReturnBps,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(transactions: LedgerTransaction[]): string {
  const header = ['Transaction ID', 'Date', 'Type', 'Description', 'Method', 'Amount (USD)', 'Balance After (USD)'];
  const rows = transactions.map((tx) => [
    escapeCsvCell(tx.id),
    escapeCsvCell(new Date(tx.createdAtMs).toISOString()),
    escapeCsvCell(tx.type),
    escapeCsvCell(tx.referenceTitle),
    escapeCsvCell(tx.method),
    escapeCsvCell((tx.amountCents / 100).toFixed(2)),
    escapeCsvCell((tx.balanceAfterCents / 100).toFixed(2)),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function createDefaultManagementSettings() {
  return {
    autoReinvestMatured: false,
    autoPayoutToDefaultBank: false,
    targetAllocationPct: {
      electronics: 25,
      drilling: 30,
      vehicles: 20,
      energy: 15,
      industrial: 10,
    } as Record<AssetCategory, number>,
  };
}

export interface CompoundingPoint {
  month: string;
  linearDollars: number;
  compoundedDollars: number;
  principalDollars: number;
}

export function simulateCompoundingCurve(
  unitPriceCents: number,
  units: number,
  returnRateBps: number,
  termDays: number,
  horizonMonths: number
): CompoundingPoint[] {
  const safeUnits = Math.max(1, Math.floor(units));
  const principal = Math.max(100, (unitPriceCents * safeUnits) / 100);
  const safeTermDays = Math.max(7, termDays);
  const cycleRate = Math.max(0, returnRateBps) / 10_000;
  const cyclesPerMonth = 30.4 / safeTermDays;
  const safeHorizon = Math.max(3, Math.min(36, Math.round(horizonMonths)));

  const points: CompoundingPoint[] = [];
  for (let m = 0; m <= safeHorizon; m += Math.max(1, Math.floor(safeHorizon / 8))) {
    const cycles = m * cyclesPerMonth;
    const linearDollars = Math.round(principal * (1 + cycleRate * cycles));
    const compoundedDollars = Math.round(principal * Math.pow(1 + cycleRate, cycles));
    points.push({
      month: m === 0 ? 'Now' : `M${m}`,
      linearDollars,
      compoundedDollars,
      principalDollars: Math.round(principal),
    });
  }
  const lastMonthLabel = `M${safeHorizon}`;
  if (points[points.length - 1]?.month !== lastMonthLabel) {
    const cycles = safeHorizon * cyclesPerMonth;
    points.push({
      month: lastMonthLabel,
      linearDollars: Math.round(principal * (1 + cycleRate * cycles)),
      compoundedDollars: Math.round(principal * Math.pow(1 + cycleRate, cycles)),
      principalDollars: Math.round(principal),
    });
  }
  return points;
}

export interface AllocationDriftRow {
  category: AssetCategory;
  label: string;
  currentCents: number;
  currentPct: number;
  targetPct: number;
  driftPct: number;
  deltaCents: number; // positive = buy more, negative = trim
}

export function computeAllocationDrift(
  positions: InvestmentPosition[],
  targetAllocationPct: Record<AssetCategory, number>
): AllocationDriftRow[] {
  const categories: AssetCategory[] = ['electronics', 'drilling', 'vehicles', 'energy', 'industrial'];
  const totals = new Map<AssetCategory, number>();
  let totalActiveCents = 0;

  for (const pos of positions) {
    if (pos.status === 'settled') continue;
    totals.set(pos.category, (totals.get(pos.category) ?? 0) + pos.principalCents);
    totalActiveCents += pos.principalCents;
  }

  return categories.map((category) => {
    const currentCents = totals.get(category) ?? 0;
    const currentPct = totalActiveCents > 0 ? (currentCents / totalActiveCents) * 100 : 0;
    const targetPct = Math.max(0, Math.min(100, targetAllocationPct[category] ?? 0));
    const targetCents = Math.round((totalActiveCents * targetPct) / 100);
    return {
      category,
      label: CATEGORY_DISPLAY[category],
      currentCents,
      currentPct: Number(currentPct.toFixed(1)),
      targetPct,
      driftPct: Number((currentPct - targetPct).toFixed(1)),
      deltaCents: targetCents - currentCents,
    };
  });
}

export function buildPositionsCsv(positions: InvestmentPosition[]): string {
  const header = [
    'Position ID',
    'Asset',
    'Category',
    'Units',
    'Principal (USD)',
    'Return Rate (%)',
    'Expected Profit (USD)',
    'Total Payout (USD)',
    'Status',
    'Cycle Mode',
  ];
  const rows = positions.map((pos) => [
    escapeCsvCell(pos.id),
    escapeCsvCell(pos.assetTitle),
    escapeCsvCell(CATEGORY_DISPLAY[pos.category]),
    escapeCsvCell(pos.units),
    escapeCsvCell((pos.principalCents / 100).toFixed(2)),
    escapeCsvCell((pos.returnRateBps / 100).toFixed(2)),
    escapeCsvCell((pos.expectedProfitCents / 100).toFixed(2)),
    escapeCsvCell((pos.expectedPayoutCents / 100).toFixed(2)),
    escapeCsvCell(pos.status),
    escapeCsvCell(pos.cycleMode),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function createDefaultBankAccounts(): BankAccount[] {
  return [
    {
      id: 'bank-seed-01',
      bankName: 'First Republic Treasury (Sandbox)',
      accountHolder: 'Portfolio Owner',
      accountType: 'checking',
      last4: '4821',
      isDefault: true,
      addedAtMs: Date.now() - 45 * 24 * 3600 * 1000,
    },
  ];
}

export function createSeedState(uid = 'local-demo-user', displayName = 'Portfolio Owner'): PortfolioState {
  const now = Date.now();
  const oneHour = 3600 * 1000;
  const oneDay = 24 * oneHour;

  const maturedStarted = now - 5 * oneDay;
  const maturedEnd = now - 15 * 60 * 1000;
  const posMatured: InvestmentPosition = {
    id: 'inv-seed-cinema-01',
    ownerId: uid,
    assetId: 'helios-cinema-kit',
    assetTitle: 'Helios 8K Cinema Production Kit',
    category: 'electronics',
    units: 1,
    unitPriceCents: 245_000,
    principalCents: 245_000,
    returnRateBps: 1140,
    expectedProfitCents: 27_930,
    expectedPayoutCents: 272_930,
    termDays: 45,
    durationMs: maturedEnd - maturedStarted,
    cycleMode: 'express_demo',
    startedAtMs: maturedStarted,
    maturesAtMs: maturedEnd,
    status: 'active',
    settledAtMs: 0,
  };

  const rigStarted = now - 74 * oneDay;
  const rigEnd = now + 46 * oneDay;
  const posActiveRig: InvestmentPosition = {
    id: 'inv-seed-rig-02',
    ownerId: uid,
    assetId: 'vanguard-hydraulic-rig',
    assetTitle: 'Vanguard Hydraulic Core Rig',
    category: 'drilling',
    units: 1,
    unitPriceCents: 1_250_000,
    principalCents: 1_250_000,
    returnRateBps: 1820,
    expectedProfitCents: 227_500,
    expectedPayoutCents: 1_477_500,
    termDays: 120,
    durationMs: rigEnd - rigStarted,
    cycleMode: 'standard',
    startedAtMs: rigStarted,
    maturesAtMs: rigEnd,
    status: 'active',
    settledAtMs: 0,
  };

  const settledStarted = now - 82 * oneDay;
  const settledEnd = now - 22 * oneDay;
  const posSettled: InvestmentPosition = {
    id: 'inv-seed-suv-03',
    ownerId: uid,
    assetId: 'solstice-ev-suv',
    assetTitle: 'Solstice AWD Executive SUV',
    category: 'vehicles',
    units: 1,
    unitPriceCents: 680_000,
    principalCents: 680_000,
    returnRateBps: 1280,
    expectedProfitCents: 87_040,
    expectedPayoutCents: 767_040,
    termDays: 60,
    durationMs: settledEnd - settledStarted,
    cycleMode: 'standard',
    startedAtMs: settledStarted,
    maturesAtMs: settledEnd,
    status: 'settled',
    settledAtMs: settledEnd,
  };

  const wallet: UserWallet = {
    uid,
    displayName,
    availableBalanceCents: 1_592_040,
    totalDepositedCents: 3_000_000,
    totalWithdrawnCents: 0,
    totalProfitSettledCents: 87_040,
    createdAtMs: now - 90 * oneDay,
    updatedAtMs: now,
  };

  const transactions: LedgerTransaction[] = [
    {
      id: 'tx-seed-005',
      ownerId: uid,
      type: 'investment',
      amountCents: 245_000,
      balanceAfterCents: 1_592_040,
      referenceTitle: 'Helios 8K Cinema Production Kit (1 unit)',
      investmentId: posMatured.id,
      method: 'Wallet Balance',
      createdAtMs: maturedStarted,
    },
    {
      id: 'tx-seed-004',
      ownerId: uid,
      type: 'payout',
      amountCents: 767_040,
      balanceAfterCents: 1_837_040,
      referenceTitle: 'Solstice AWD Executive SUV — Principal + Profit',
      investmentId: posSettled.id,
      method: 'Maturity Settlement',
      createdAtMs: settledEnd,
    },
    {
      id: 'tx-seed-003',
      ownerId: uid,
      type: 'investment',
      amountCents: 1_250_000,
      balanceAfterCents: 1_070_000,
      referenceTitle: 'Vanguard Hydraulic Core Rig (1 unit)',
      investmentId: posActiveRig.id,
      method: 'Wallet Balance',
      createdAtMs: rigStarted,
    },
    {
      id: 'tx-seed-002',
      ownerId: uid,
      type: 'investment',
      amountCents: 680_000,
      balanceAfterCents: 2_320_000,
      referenceTitle: 'Solstice AWD Executive SUV (1 unit)',
      investmentId: posSettled.id,
      method: 'Wallet Balance',
      createdAtMs: settledStarted,
    },
    {
      id: 'tx-seed-001',
      ownerId: uid,
      type: 'deposit',
      amountCents: 3_000_000,
      balanceAfterCents: 3_000_000,
      referenceTitle: 'Initial Sandbox Capital Deposit',
      investmentId: '',
      method: 'ACH Bank Transfer',
      createdAtMs: now - 90 * oneDay,
    },
  ];

  return {
    wallet,
    investments: [posMatured, posActiveRig, posSettled],
    transactions,
    watchlist: ['atlas-h200-node', 'chronos-v12-tourer', 'nordic-solar-microgrid'],
    bankAccounts: createDefaultBankAccounts(),
    payoutTransfers: [],
  };
}
