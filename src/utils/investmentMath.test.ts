import test from 'node:test';
import assert from 'node:assert/strict';
import type { InvestmentPosition } from '../types';
import {
  buildPositionsCsv,
  buildTransactionsCsv,
  calculateProjectedReturn,
  computeAllocationDrift,
  createDefaultManagementSettings,
  createSeedState,
  formatCountdown,
  formatCurrency,
  getPositionProgress,
  simulateCompoundingCurve,
  summarizeMarketplace,
  summarizePortfolio,
  validateBankAccountInput,
  validateDepositInput,
  validatePurchaseInput,
  validateWithdrawalInput,
} from './investmentMath';
import { CATALOG_ASSETS } from '../data/catalog';

function position(overrides: Partial<InvestmentPosition> = {}): InvestmentPosition {
  const startedAtMs = Date.UTC(2026, 0, 1);
  const principalCents = 100_000;
  const expectedProfitCents = 15_000;
  return {
    id: 'position-1',
    ownerId: 'user-1',
    assetId: 'asset-1',
    assetTitle: 'Verified equipment listing',
    category: 'electronics',
    units: 1,
    unitPriceCents: principalCents,
    principalCents,
    returnRateBps: 1500,
    expectedProfitCents,
    expectedPayoutCents: principalCents + expectedProfitCents,
    termDays: 90,
    durationMs: 90 * 24 * 60 * 60 * 1000,
    cycleMode: 'standard',
    startedAtMs,
    maturesAtMs: startedAtMs + 90 * 24 * 60 * 60 * 1000,
    status: 'active',
    settledAtMs: 0,
    ...overrides,
  };
}

test('calculateProjectedReturn computes principal, indicative profit, payout, and APR', () => {
  const result = calculateProjectedReturn(420_000, 2, 1450, 90);
  assert.equal(result.principalCents, 840_000);
  assert.equal(result.expectedProfitCents, 121_800);
  assert.equal(result.expectedPayoutCents, 961_800);
  assert.equal(Math.round(result.annualizedAprPct * 10) / 10, 58.8);
  assert.equal(result.dailyYieldCents, 1353);
});

test('formatCurrency applies FX conversion and zero-decimal formatting for JPY', () => {
  const rates = { USD: 1, EUR: 0.9, GBP: 0.8, CHF: 0.88, CAD: 1.4, JPY: 150, AUD: 1.5 };
  assert.equal(formatCurrency(100_000, true, 'USD', rates), '$1,000.00');
  assert.equal(formatCurrency(100_000, true, 'EUR', rates), '€900.00');
  assert.equal(formatCurrency(100_000, true, 'JPY', rates), '¥150,000');
});

test('validateDepositInput enforces minimum, maximum, and numeric sanity', () => {
  assert.equal(validateDepositInput('').valid, false);
  assert.equal(validateDepositInput('-500').valid, false);
  assert.equal(validateDepositInput('50').valid, false);
  assert.equal(validateDepositInput('2500000').valid, false);
  const ok = validateDepositInput('2,500.50');
  assert.equal(ok.valid, true);
  assert.equal(ok.amountCents, 250_050);
});

test('validateWithdrawalInput blocks overdrafts and below-minimum amounts', () => {
  assert.equal(validateWithdrawalInput('20', 500_000).valid, false);
  assert.equal(validateWithdrawalInput('6000', 500_000).valid, false);
  const ok = validateWithdrawalInput('1250', 500_000);
  assert.equal(ok.valid, true);
  assert.equal(ok.amountCents, 125_000);
});

test('validateBankAccountInput requires bank name, holder, and exactly 4 masked digits', () => {
  assert.equal(validateBankAccountInput('', 'Alex', '1234').valid, false);
  assert.equal(validateBankAccountInput('Chase', 'Alex', '123456789').valid, false);
  assert.equal(validateBankAccountInput('Chase', 'Alex', '42').valid, false);
  const ok = validateBankAccountInput('Chase', 'Alex Rivera', '4821');
  assert.equal(ok.valid, true);
  assert.equal(ok.last4, '4821');
});

test('validatePurchaseInput checks integer units, stock, and wallet balance', () => {
  const rig = CATALOG_ASSETS.find((a) => a.id === 'vanguard-hydraulic-rig')!;
  assert.equal(validatePurchaseInput(0, rig, 10_000_000).valid, false);
  assert.equal(validatePurchaseInput(1.5, rig, 10_000_000).valid, false);
  assert.equal(validatePurchaseInput(rig.availableUnits + 1, rig, 999_999_999).valid, false);
  assert.equal(validatePurchaseInput(2, rig, 1_500_000).valid, false);
  const ok = validatePurchaseInput(1, rig, 1_500_000);
  assert.equal(ok.valid, true);
  assert.equal(ok.principalCents, 1_250_000);
});

test('getPositionProgress clamps elapsed progress and marks matured positions correctly', () => {
  const now = Date.UTC(2026, 5, 1);
  const matured = position({ startedAtMs: now - 2000, maturesAtMs: now - 1000 });
  const progress = getPositionProgress(matured, now);
  assert.equal(progress.isMatured, true);
  assert.equal(progress.percent, 100);
  assert.equal(progress.accruedProfitCents, matured.expectedProfitCents);
  assert.equal(formatCountdown(progress.remainingMs), 'Matured');

  const future = position({ startedAtMs: now + 1000, maturesAtMs: now + 10_000 });
  assert.equal(getPositionProgress(future, now).percent, 0);
});

test('new accounts start with no fabricated wallet funds, positions, or transactions', () => {
  const seed = createSeedState();
  assert.equal(seed.wallet.availableBalanceCents, 0);
  assert.equal(seed.wallet.totalDepositedCents, 0);
  assert.equal(seed.investments.length, 0);
  assert.equal(seed.transactions.length, 0);
  assert.equal(seed.bankAccounts?.length, 0);
});

test('portfolio summary separates active, matured-unsettled, and settled positions', () => {
  const seed = createSeedState();
  const now = Date.UTC(2026, 5, 1);
  const positions = [
    position({ id: 'active', startedAtMs: now - 1000, maturesAtMs: now + 100_000 }),
    position({ id: 'matured', startedAtMs: now - 200_000, maturesAtMs: now - 1000, category: 'drilling' }),
    position({ id: 'settled', status: 'settled', settledAtMs: now - 5000 }),
  ];
  const summary = summarizePortfolio(seed.wallet, positions, now);
  assert.equal(summary.maturedCount, 1);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.settledCount, 1);
  assert.equal(summary.maturedClaimableCents, 115_000);
  assert.equal(summary.activePrincipalCents, 200_000);
  assert.equal(summary.equityCurve.length, 6);
});

test('summarizeMarketplace aggregates catalogue volume and indicative target rates', () => {
  const summary = summarizeMarketplace(CATALOG_ASSETS);
  assert.equal(CATALOG_ASSETS.length, 12);
  assert.ok(summary.totalVolumeCents > 0);
  assert.equal(summary.highestReturnBps, 1820);
  assert.ok(summary.openUnits > 0);
});

test('buildTransactionsCsv escapes commas and quotes properly', () => {
  const csv = buildTransactionsCsv([{
    id: 'tx-1',
    ownerId: 'u1',
    type: 'deposit',
    amountCents: 100_000,
    balanceAfterCents: 100_000,
    referenceTitle: 'Wire, "Series A"',
    investmentId: '',
    method: 'Bank',
    createdAtMs: Date.UTC(2026, 0, 1),
  }]);
  assert.match(csv, /"Wire, ""Series A"""/);
  assert.match(csv, /1000\.00/);
});

test('simulateCompoundingCurve produces a scenario curve above principal', () => {
  const curve = simulateCompoundingCurve(500_000, 2, 1500, 90, 12);
  assert.ok(curve.length >= 4);
  const last = curve[curve.length - 1];
  assert.ok(last.compoundedDollars > last.linearDollars);
  assert.ok(last.linearDollars > last.principalDollars);
});

test('allocation drift ignores settled positions and sums active allocation to 100%', () => {
  const positions = [
    position({ id: 'electronics', principalCents: 100_000, category: 'electronics' }),
    position({ id: 'drilling', principalCents: 300_000, category: 'drilling' }),
    position({ id: 'settled', principalCents: 900_000, category: 'vehicles', status: 'settled' }),
  ];
  const settings = createDefaultManagementSettings();
  const rows = computeAllocationDrift(positions, settings.targetAllocationPct);
  assert.equal(rows.length, 5);
  const sumPct = rows.reduce((sum, row) => sum + row.currentPct, 0);
  assert.equal(sumPct, 100);
  assert.equal(rows.find((row) => row.category === 'vehicles')?.currentCents, 0);
  const csv = buildPositionsCsv(positions);
  assert.match(csv, /Position ID,Asset,Category/);
  assert.match(csv, /Verified equipment listing/);
});
