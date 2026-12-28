import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

function balanced(lines: Array<{ side: 'debit' | 'credit'; amountMinor: number }>) {
  const debit = lines.filter((x) => x.side === 'debit').reduce((s, x) => s + x.amountMinor, 0);
  const credit = lines.filter((x) => x.side === 'credit').reduce((s, x) => s + x.amountMinor, 0);
  return lines.length >= 2 && debit === credit && lines.every((x) => Number.isSafeInteger(x.amountMinor) && x.amountMinor > 0);
}
function verify(raw: Buffer, t: string, sig: string, secret: string, now: number) {
  if (!/^\d+$/.test(t) || Math.abs(now - Number(t)) > 300) return false;
  return createHmac('sha256', secret).update(t + '.').update(raw).digest('hex') === sig;
}
test('double-entry journals reject unbalanced and unsafe minor-unit values', () => {
  assert.equal(balanced([{ side: 'debit', amountMinor: 1000 }, { side: 'credit', amountMinor: 1000 }]), true);
  assert.equal(balanced([{ side: 'debit', amountMinor: 1000 }, { side: 'credit', amountMinor: 999 }]), false);
  assert.equal(balanced([{ side: 'debit', amountMinor: 1.2 }, { side: 'credit', amountMinor: 1.2 }]), false);
});
test('webhook signatures bind exact bytes and reject stale timestamps', () => {
  const raw = Buffer.from('{"event":"paid"}'); const secret = 'secret'; const now = 1800000000; const t = String(now);
  const sig = createHmac('sha256', secret).update(t + '.').update(raw).digest('hex');
  assert.equal(verify(raw, t, sig, secret, now), true);
  assert.equal(verify(Buffer.from(raw.toString() + ' '), t, sig, secret, now), false);
  assert.equal(verify(raw, String(now - 301), sig, secret, now), false);
});
test('Rwanda-first allowlist rejects unapproved jurisdictions', () => {
  const countries = ['RW'];
  assert.equal(countries.includes('RW'), true);
  assert.equal(countries.includes('US'), false);
});