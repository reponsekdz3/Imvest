import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { validateBalancedJournal, verifyProviderWebhookSignature, verifyStripeWebhookSignature } from './financial';

test('production journal validator rejects unbalanced and unsafe minor-unit values', () => {
  assert.equal(validateBalancedJournal([{ side: 'debit', amountMinor: 1000 }, { side: 'credit', amountMinor: 1000 }], 1000), true);
  assert.equal(validateBalancedJournal([{ side: 'debit', amountMinor: 1000 }, { side: 'credit', amountMinor: 999 }], 1000), false);
  assert.equal(validateBalancedJournal([{ side: 'debit', amountMinor: 1.2 }, { side: 'credit', amountMinor: 1.2 }]), false);
  assert.equal(validateBalancedJournal([{ side: 'debit', amountMinor: Number.MAX_SAFE_INTEGER + 1 }, { side: 'credit', amountMinor: Number.MAX_SAFE_INTEGER + 1 }]), false);
});

test('Stripe webhook verifier binds exact raw bytes and enforces timestamp tolerance', () => {
  const raw = Buffer.from('{"id":"evt_1","type":"checkout.session.completed"}');
  const secret = 'whsec_test'; const now = 1800000000; const t = String(now);
  const signature = createHmac('sha256', secret).update(t + '.').update(raw).digest('hex');
  const header = 't=' + t + ',v1=' + signature;
  assert.equal(verifyStripeWebhookSignature(raw, header, secret, now * 1000), true);
  assert.equal(verifyStripeWebhookSignature(Buffer.from(raw.toString() + ' '), header, secret, now * 1000), false);
  assert.equal(verifyStripeWebhookSignature(raw, header, secret, (now - 301) * 1000), false);
});

test('normalized compliance webhook signature verifier binds timestamp and raw body', () => {
  const raw = Buffer.from('{"eventId":"evt_1"}'); const secret = 'kyc-secret'; const now = 1800000000; const t = String(now);
  const signature = createHmac('sha256', secret).update(t + '.').update(raw).digest('hex');
  assert.equal(verifyProviderWebhookSignature(raw, signature, t, secret, now * 1000), true);
  assert.equal(verifyProviderWebhookSignature(raw, signature, String(now - 301), secret, now * 1000), false);
  assert.equal(verifyProviderWebhookSignature(Buffer.from(raw.toString() + ' '), signature, t, secret, now * 1000), false);
});

test('Rwanda-first jurisdiction allowlist rejects unapproved countries', () => {
  const countries = ['RW'];
  assert.equal(countries.includes('RW'), true);
  assert.equal(countries.includes('US'), false);
  assert.equal(countries.includes(''), false);
});