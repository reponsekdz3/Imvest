import test from 'node:test';
import assert from 'node:assert/strict';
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

test('calculateProjectedReturn computes exact principal, profit, payout, and APR', () => {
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

test('getPositionProgress clamps between 0% and 100% and marks matured correctly', () => {
  const seed = createSeedState();
  const maturedPos = seed.investments.find((i) => i.id === 'inv-seed-cinema-01')!;
  const prog = getPositionProgress(maturedPos, Date.now());
  assert.equal(prog.isMatured, true);
  assert.equal(prog.percent, 100);
  assert.equal(prog.accruedProfitCents, maturedPos.expectedProfitCents);
  assert.equal(formatCountdown(0), 'Matured');
});

test('summarizePortfolio and summarizeMarketplace aggregate accurately', () => {
  const seed = createSeedState();
  const summary = summarizePortfolio(seed.wallet, seed.investments, Date.now());
  assert.equal(summary.maturedCount, 1);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.settledCount, 1);
  assert.equal(summary.equityCurve.length, 6);
  assert.ok(summary.weightedAvgReturnPct > 15);

  const mkt = summarizeMarketplace(CATALOG_ASSETS);
  assert.equal(CATALOG_ASSETS.length, 12);
  assert.ok(mkt.totalVolumeCents > 0);
  assert.equal(mkt.highestReturnBps, 1820);
});

test('buildTransactionsCsv escapes commas and quotes properly', () => {
  const csv = buildTransactionsCsv([
    {
      id: 'tx-1',
      ownerId: 'u1',
      type: 'deposit',
      amountCents: 100_000,
      balanceAfterCents: 100_000,
      referenceTitle: 'Wire, "Series A"',
      investmentId: '',
      method: 'Bank',
      createdAtMs: Date.UTC(2026, 0, 1),
    },
  ]);
  assert.match(csv, /"Wire, ""Series A"""/);
  assert.match(csv, /1000\.00/);
});

test('simulateCompoundingCurve outperforms linear payout over multi-cycle horizons', () => {
  const curve = simulateCompoundingCurve(500_000, 2, 1500, 90, 12);
  assert.ok(curve.length >= 4);
  const last = curve[curve.length - 1];
  assert.ok(last.compoundedDollars > last.linearDollars);
  assert.ok(last.linearDollars > last.principalDollars);
});

test('computeAllocationDrift calculates exact deltas and buildPositionsCsv includes headers', () => {
  const seed = createSeedState();
  const settings = createDefaultManagementSettings();
  const rows = computeAllocationDrift(seed.investments, settings.targetAllocationPct);
  assert.equal(rows.length, 5);
  const sumPct = rows.reduce((s, r) => s + r.currentPct, 0);
  assert.ok(sumPct > 99 && sumPct < 101);
  const posCsv = buildPositionsCsv(seed.investments);
  assert.match(posCsv, /Position ID,Asset,Category/);
  assert.match(posCsv, /Vanguard Hydraulic Core Rig/);
});
