import express, { type Express, type Request, type Response } from 'express';
import { createHash, createHmac, createSign, createVerify, randomUUID, timingSafeEqual } from 'node:crypto';

type Obj = Record<string, unknown>;
type Doc = { data: Obj; updateTime: string };
type Claims = Obj & { sub: string; auth_time: number; admin?: boolean };
const PROJECT = process.env.FIREBASE_PROJECT_ID?.trim() || '';
const DATABASE = process.env.FIREBASE_DATABASE_ID?.trim() || '(default)';
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const clean = (v: unknown, n = 200) => typeof v === 'string' ? v.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n) : '';
const obj = (v: unknown): Obj => v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {};
const hexEqual = (a: string, b: string) => {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  const x = Buffer.from(a, 'hex'); const y = Buffer.from(b, 'hex');
  return x.length === y.length && timingSafeEqual(x, y);
};
function encode(v: unknown): Obj {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('Non-finite Firestore value.');
    return Number.isSafeInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: encodeFields(v as Obj) } };
}
function encodeFields(v: Obj): Obj {
  const out: Obj = {};
  for (const [k, value] of Object.entries(v)) out[k] = encode(value);
  return out;
}
function decode(v: Obj): unknown {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('mapValue' in v) return decodeFields(obj(obj(v.mapValue).fields));
  if ('arrayValue' in v) return ((obj(v.arrayValue).values as Obj[]) || []).map(decode);
  return null;
}
function decodeFields(v: Obj): Obj {
  const out: Obj = {};
  for (const [k, value] of Object.entries(v)) out[k] = decode(obj(value));
  return out;
}

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string; project_id?: string };
class Firestore {
  private account: ServiceAccount | null = null;
  private token: { value: string; expires: number } | null = null;
  configured() { return Boolean(PROJECT && process.env.FIREBASE_SERVICE_ACCOUNT_JSON && DATABASE); }
  private getAccount(): ServiceAccount {
    if (this.account) return this.account;
    let parsed: ServiceAccount;
    try { parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '') as ServiceAccount; }
    catch { throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is invalid.'); }
    if (!parsed.client_email || !parsed.private_key || !parsed.private_key.includes('PRIVATE KEY')) throw new Error('Firebase service account is incomplete.');
    if (parsed.project_id && parsed.project_id !== PROJECT) throw new Error('Firebase service account project mismatch.');
    this.account = parsed;
    return parsed;
  }
  private base() { return 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(PROJECT) + '/databases/' + encodeURIComponent(DATABASE) + '/documents'; }
  private name(c: string, id: string) {
    const segments = c.split('/');
    if (segments.length % 2 !== 1 || segments.some((part) => !/^[a-zA-Z0-9_-]{1,128}$/.test(part))
      || !/^[a-zA-Z0-9_-]{1,160}$/.test(id)) throw new Error('Invalid Firestore path.');
    return 'projects/' + PROJECT + '/databases/' + DATABASE + '/documents/' + c + '/' + id;
  }
  async accessToken() {
    if (this.token && this.token.expires > Date.now() + 60000) return this.token.value;
    const a = this.getAccount(); const now = Math.floor(Date.now() / 1000);
    const h = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const p = Buffer.from(JSON.stringify({
      iss: a.client_email,
      scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.read_only',
      aud: a.token_uri || 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    })).toString('base64url');
    const unsigned = h + '.' + p; const signer = createSign('RSA-SHA256');
    signer.update(unsigned); signer.end();
    const assertion = unsigned + '.' + signer.sign(a.private_key, 'base64url');
    const r = await fetch(a.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('Google service-account authentication failed.');
    const d = await r.json() as { access_token?: string; expires_in?: number };
    if (!d.access_token) throw new Error('Google did not issue an access token.');
    this.token = { value: d.access_token, expires: Date.now() + Number(d.expires_in || 3600) * 1000 };
    return d.access_token;
  }
  async get(c: string, id: string): Promise<Doc | null> {
    const r = await fetch(this.base() + '/' + encodeURIComponent(c) + '/' + encodeURIComponent(id), {
      headers: { Authorization: 'Bearer ' + await this.accessToken() }, cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Firestore read failed (' + r.status + ').');
    const d = await r.json() as Obj;
    return { data: decodeFields(obj(d.fields)), updateTime: String(d.updateTime || '') };
  }
  async storageMetadata(objectPath: string): Promise<Obj | null> {
    const bucket = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    if (!bucket) throw new Error('FIREBASE_STORAGE_BUCKET is not configured.');
    const url = 'https://storage.googleapis.com/storage/v1/b/' + encodeURIComponent(bucket) + '/o/' + encodeURIComponent(objectPath);
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + await this.accessToken() }, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Storage evidence metadata lookup failed.');
    return await r.json() as Obj;
  }
  async storageSha256(objectPath: string): Promise<string> {
    const bucket = process.env.FIREBASE_STORAGE_BUCKET?.trim();
    if (!bucket) throw new Error('FIREBASE_STORAGE_BUCKET is not configured.');
    const url = 'https://storage.googleapis.com/download/storage/v1/b/' + encodeURIComponent(bucket) + '/o/' + encodeURIComponent(objectPath) + '?alt=media';
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + await this.accessToken() }, cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error('Private evidence bytes could not be read for integrity verification.');
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.length <= 0 || bytes.length > 20 * 1024 * 1024) throw new Error('Private evidence exceeds the server verification limit.');
    return createHash('sha256').update(bytes).digest('hex');
  }
  async recent(c: string, max = 100): Promise<Obj[]> {
    const r = await fetch(this.base() + ':runQuery', {
      method: 'POST', headers: { Authorization: 'Bearer ' + await this.accessToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery: { from: [{ collectionId: c }], orderBy: [{ field: { fieldPath: 'createdAtMs' }, direction: 'DESCENDING' }], limit: max } }),
      cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error('Firestore audit query failed.');
    const rows = await r.json() as Obj[];
    return rows.map((row) => obj(row.document)).filter((doc) => Boolean(doc.name))
      .map((doc) => decodeFields(obj(doc.fields)));
  }
  createWrite(c: string, id: string, data: Obj): Obj {
    return { update: { name: this.name(c, id), fields: encodeFields(data) }, currentDocument: { exists: false } };
  }
  updateWrite(c: string, id: string, data: Obj, updateTime: string): Obj {
    return { update: { name: this.name(c, id), fields: encodeFields(data) }, currentDocument: { updateTime } };
  }
  async commit(writes: Obj[]) {
    const r = await fetch(this.base() + ':commit', {
      method: 'POST', headers: { Authorization: 'Bearer ' + await this.accessToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes }), signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error('Atomic Firestore commit failed (' + r.status + '): ' + (await r.text()).slice(0, 300));
  }
  async create(c: string, id: string, data: Obj) { await this.commit([this.createWrite(c, id, data)]); }
  async update(c: string, id: string, data: Obj, updateTime: string) { await this.commit([this.updateWrite(c, id, data, updateTime)]); }
}
const db = new Firestore();
function auditWrite(action: string, actorUid: string, resourceType: string, resourceId: string, metadata: Obj = {}): Obj {
  return db.createWrite('securityAuditEvents', sha(randomUUID()), {
    action, actorUid, resourceType, resourceId, outcome: 'success', metadata, createdAtMs: Date.now(),
  });
}
const ASSET_FINGERPRINT_FIELDS = [
  'id', 'title', 'code', 'category', 'unitPriceCents', 'returnRateBps', 'minReturnBps',
  'termDays', 'availableUnits', 'totalUnits', 'operatorRegion', 'riskTier', 'summary',
  'imageUrl', 'imageStoragePath', 'payoutSchedule', 'highlights', 'specs', 'priceHistory',
];
function assetFingerprint(asset: Obj): string {
  const canonical: Obj = {};
  for (const key of ASSET_FINGERPRINT_FIELDS) canonical[key] = asset[key] ?? null;
  return sha(JSON.stringify(canonical));
}

let certCache: { certs: Record<string, string>; expires: number } | null = null;
async function firebaseCerts() {
  if (certCache && certCache.expires > Date.now()) return certCache.certs;
  const r = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Firebase public certificates unavailable.');
  const certs = await r.json() as Record<string, string>;
  const age = Number((r.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 300);
  certCache = { certs, expires: Date.now() + Math.min(age, 3600) * 1000 };
  return certs;
}
async function verifyToken(token: string): Promise<Claims | null> {
  if (!PROJECT || !token || token.length > 8192) return null;
  const p = token.split('.'); if (p.length !== 3) return null;
  let h: Obj; let c: Obj;
  try { h = JSON.parse(Buffer.from(p[0], 'base64url').toString()) as Obj; c = JSON.parse(Buffer.from(p[1], 'base64url').toString()) as Obj; }
  catch { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (h.alg !== 'RS256' || typeof h.kid !== 'string' || c.aud !== PROJECT
    || c.iss !== 'https://securetoken.google.com/' + PROJECT || typeof c.sub !== 'string'
    || !c.sub || c.sub.length > 128 || c.email_verified !== true
    || typeof c.exp !== 'number' || c.exp <= now || typeof c.iat !== 'number'
    || c.iat > now + 60 || c.iat < now - 3600 || typeof c.auth_time !== 'number'
    || c.auth_time > now + 60 || now - c.auth_time > 43200) return null;
  try {
    const cert = (await firebaseCerts())[h.kid]; if (!cert) return null;
    const v = createVerify('RSA-SHA256'); v.update(p[0] + '.' + p[1]); v.end();
    return v.verify(cert, Buffer.from(p[2], 'base64url')) ? c as Claims : null;
  } catch { return null; }
}
async function auth(req: Request, admin = false) {
  const h = req.header('authorization') || '';
  if (!h.startsWith('Bearer ')) return null;
  const c = await verifyToken(h.slice(7));
  const firebaseClaims = obj(c?.firebase);
  const hasSecondFactor = typeof firebaseClaims.sign_in_second_factor === 'string' && firebaseClaims.sign_in_second_factor.length > 0;
  return c && (!admin || (c.admin === true && hasSecondFactor)) ? c : null;
}
export function verifyProviderWebhookSignature(raw: Buffer, signature: string, timestamp: string, secret: string, nowMs = Date.now()) {
  const t = Number(timestamp);
  if (!Number.isSafeInteger(t) || Math.abs(nowMs / 1000 - t) > 300) return false;
  return hexEqual(signature, createHmac('sha256', secret).update(timestamp + '.').update(raw).digest('hex'));
}
export function verifyStripeWebhookSignature(raw: Buffer, header: string, secret: string, nowMs = Date.now()) {
  const parts = header.split(',').map((x) => x.trim().split('='));
  const t = parts.find((x) => x[0] === 't')?.[1] || '';
  if (!/^\d+$/.test(t) || Math.abs(nowMs / 1000 - Number(t)) > 300) return false;
  const expected = createHmac('sha256', secret).update(t + '.').update(raw).digest();
  return parts.filter((x) => x[0] === 'v1').some((x) => {
    const s = x[1] || ''; if (!/^[a-f0-9]{64}$/i.test(s)) return false;
    const actual = Buffer.from(s, 'hex'); return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
}
export function validateBalancedJournal(lines: Array<{ side: 'debit' | 'credit'; amountMinor: number }>, expectedMinor?: number) {
  if (lines.length < 2 || lines.some((line) => !Number.isSafeInteger(line.amountMinor) || line.amountMinor <= 0)) return false;
  const debitTotal = lines.filter((line) => line.side === 'debit').reduce((sum, line) => sum + line.amountMinor, 0);
  const creditTotal = lines.filter((line) => line.side === 'credit').reduce((sum, line) => sum + line.amountMinor, 0);
  return debitTotal === creditTotal && (expectedMinor === undefined || debitTotal === expectedMinor);
}
const limitMap = new Map<string, { start: number; count: number }>();
function rateAllowed(key: string, max: number) {
  const now = Date.now(); const old = limitMap.get(key);
  if (!old || now - old.start > 60000) { limitMap.set(key, { start: now, count: 1 }); return true; }
  old.count += 1; return old.count <= max;
}
function launchBlockers() {
  const out: string[] = [];
  if (!db.configured()) out.push('Firebase server service-account access is not configured.');
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) out.push('Approved payment merchant credentials and webhook signing secret are missing.');
  if (!process.env.IMVEST_KYC_PROVIDER || !process.env.IMVEST_KYC_WEBHOOK_SECRET) out.push('Contracted KYC/AML provider adapter and webhook secret are missing.');
  if (!process.env.IMVEST_LEGAL_APPROVAL_REFERENCE) out.push('Country-specific legal/regulatory approval evidence is missing.');
  if (!process.env.IMVEST_CUSTODY_APPROVAL_REFERENCE) out.push('Client-funds custody/safeguarding approval evidence is missing.');
  if (!process.env.IMVEST_INDEPENDENT_SECURITY_AUDIT_REFERENCE) out.push('Independent production security audit reference is missing.');
  if (process.env.IMVEST_FINANCIAL_LAUNCH_APPROVED !== 'true') out.push('Financial launch approval switch is disabled.');
  if (!process.env.IMVEST_RECONCILIATION_CONTROL_REFERENCE) out.push('Provider-to-ledger reconciliation control is not recorded.');
  if (!process.env.IMVEST_REFUND_DISPUTE_CONTROL_REFERENCE) out.push('Refund and dispute handling control is not recorded.');
  out.push('Distributed rate limiting is not integrated; the in-process limiter is not sufficient for a multi-instance production deployment.');
  if (process.env.NODE_ENV === 'production' && !process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')) out.push('Production Stripe live-mode credentials are not configured.');
  out.push('Payout execution is not implemented; deposits remain locked to prevent stranded investor funds.');
  out.push('Investment allocation and settlement are not implemented; wallet funding cannot be treated as an investable balance.');
  out.push('Refund, dispute and chargeback reversal posting is not implemented.');
  if (process.env.IMVEST_ENABLE_REAL_DEPOSITS !== 'true') out.push('Real deposits are disabled by the operator.');
  return out;
}
async function complianceFailure(uid: string): Promise<string | null> {
  const p = (await db.get('complianceProfiles', uid))?.data;
  if (!p || p.kycStatus !== 'verified') return 'Identity verification is not approved.';
  if (p.amlStatus !== 'clear') return 'Compliance screening is pending or requires review.';
  const country = clean(p.countryCode, 2).toUpperCase();
  const allowed = (process.env.IMVEST_ALLOWED_INVESTOR_COUNTRIES || 'RW').split(',').map((x) => x.trim().toUpperCase());
  if (!country || !allowed.includes(country) || p.jurisdictionStatus !== 'eligible') return 'Verified jurisdiction is not eligible.';
  if (p.provider !== process.env.IMVEST_KYC_PROVIDER || !p.providerReference || !p.screeningReference
    || !Number(p.verifiedAtMs) || Number(p.verifiedAtMs) < Date.now() - 365 * 86400000
    || Number(p.verifiedAtMs) > Date.now() + 300000) return 'Provider verification is missing, expired or from an unconfigured provider.';
  if (Number(p.expiresAtMs) <= Date.now()) return 'Provider verification has expired.';
  return null;
}
async function postDepositJournal(uid: string, intentId: string, sessionId: string, amount: number) {
  const txId = sha('deposit:' + intentId);
  if (await db.get('financialIdempotency', txId)) return txId;
  const lines: Array<{ accountId: string; side: 'debit' | 'credit'; normalSide: 'debit' | 'credit'; amountMinor: number; ownerUid?: string }> = [
    { accountId: 'platform_cash_clearing_USD', side: 'debit', normalSide: 'debit', amountMinor: amount },
    { accountId: 'investor_' + sha(uid).slice(0, 32) + '_available_USD', side: 'credit', normalSide: 'credit', amountMinor: amount, ownerUid: uid },
  ];
  if (!validateBalancedJournal(lines, amount)) throw new Error('Journal is not balanced.');
  const debit = lines.filter((line) => line.side === 'debit').reduce((sum, line) => sum + line.amountMinor, 0);
  const credit = lines.filter((line) => line.side === 'credit').reduce((sum, line) => sum + line.amountMinor, 0);
  const wallet = await db.get('users', uid);
  if (!wallet) throw new Error('Investor wallet projection is missing.');
  const accounts = await Promise.all(lines.map((x) => db.get('ledgerAccounts', x.accountId)));
  const unique = new Map<string, { data: Obj | null; updateTime: string; normalSide: string; delta: number; ownerUid?: string }>();
  lines.forEach((line, i) => {
    const old = accounts[i]; const current = unique.get(line.accountId) || {
      data: old?.data || null, updateTime: old?.updateTime || '', normalSide: line.normalSide, delta: 0, ownerUid: line.ownerUid,
    };
    if (current.normalSide !== line.normalSide || (current.data && current.data.currency !== 'USD')) throw new Error('Ledger account configuration mismatch.');
    current.delta += line.side === line.normalSide ? amount : -amount;
    unique.set(line.accountId, current);
  });
  const now = Date.now(); const writes: Obj[] = [];
  for (const [accountId, a] of unique) {
    const balance = Number(a.data?.balanceMinor || 0) + a.delta;
    if (!Number.isSafeInteger(balance) || balance < 0) throw new Error('Ledger account balance invariant failed.');
    const data = { accountId, currency: 'USD', normalSide: a.normalSide, balanceMinor: balance,
      ownerUid: a.ownerUid || a.data?.ownerUid || null, createdAtMs: Number(a.data?.createdAtMs || now), updatedAtMs: now };
    writes.push(a.data ? db.updateWrite('ledgerAccounts', accountId, data, a.updateTime) : db.createWrite('ledgerAccounts', accountId, data));
  }
  writes.push(db.createWrite('ledgerTransactions', txId, {
    transactionId: txId, ownerUid: uid, source: 'stripe_checkout_deposit', providerReference: sessionId,
    amountMinor: amount, currency: 'USD', debitTotalMinor: debit, creditTotalMinor: credit, status: 'posted', createdAtMs: now,
  }));
  lines.forEach((line, i) => writes.push(db.createWrite('ledgerEntries', txId + '_' + i, {
    transactionId: txId, accountId: line.accountId, ownerUid: line.ownerUid || uid,
    side: line.side, amountMinor: amount, currency: 'USD', createdAtMs: now,
  })));
  writes.push(db.createWrite('financialIdempotency', txId, { transactionId: txId, source: 'stripe_checkout_deposit', createdAtMs: now }));
  writes.push(auditWrite('financial.deposit.posted', uid, 'payment_intent', intentId, { transactionId: txId, amountMinor: amount, currency: 'USD' }));
  const balance = Number(wallet.data.availableBalanceCents || 0) + amount;
  const deposited = Number(wallet.data.totalDepositedCents || 0) + amount;
  if (!Number.isSafeInteger(balance) || !Number.isSafeInteger(deposited)) throw new Error('Wallet projection overflow.');
  writes.push(db.createWrite('users/' + uid + '/ledgerTransactions', txId, {
    id: txId, ownerId: uid, ledgerSource: 'server', type: 'deposit', amountCents: amount, balanceAfterCents: balance,
    referenceTitle: 'Account funding', investmentId: '', method: 'Stripe hosted checkout', createdAtMs: now,
  }));
  writes.push({
    update: { name: 'projects/' + PROJECT + '/databases/' + DATABASE + '/documents/users/' + uid,
      fields: encodeFields({ availableBalanceCents: balance, totalDepositedCents: deposited, updatedAtMs: now, ledgerProjectionVersion: 1 }) },
    updateMask: { fieldPaths: ['availableBalanceCents', 'totalDepositedCents', 'updatedAtMs', 'ledgerProjectionVersion'] },
    currentDocument: { updateTime: wallet.updateTime },
  });
  await db.commit(writes);
  return txId;
}
async function stripePost(path: string, form: URLSearchParams, key: string) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error('Stripe secret missing.');
  const r = await fetch('https://api.stripe.com/v1' + path, {
    method: 'POST', headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': key },
    body: form, signal: AbortSignal.timeout(20000),
  });
  const d = await r.json().catch(() => ({})) as Obj;
  if (!r.ok) throw new Error('Payment provider rejected the request.');
  return d;
}
async function processStripe(raw: Buffer, signature: string) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!secret || !verifyStripeWebhookSignature(raw, signature, secret)) throw new Error('Invalid Stripe signature.');
  const event = JSON.parse(raw.toString('utf8')) as Obj;
  if (typeof event.id !== 'string' || typeof event.type !== 'string') throw new Error('Invalid Stripe event.');
  if (event.type !== 'checkout.session.completed') return;
  const session = obj(obj(event.data).object);
  if (session.payment_status !== 'paid' || typeof session.amount_total !== 'number' || !Number.isSafeInteger(session.amount_total)) throw new Error('Checkout is not confirmed paid.');
  if (process.env.NODE_ENV === 'production' && session.livemode !== true) throw new Error('A test-mode Stripe event cannot post to the production ledger.');
  const metadata = obj(session.metadata);
  const uid = clean(metadata.imvestUid, 128); const intentId = clean(metadata.imvestIntentId, 64);
  if (!uid || !intentId || clean(session.currency, 8).toUpperCase() !== 'USD') throw new Error('Payment metadata mismatch.');
  const intent = await db.get('paymentIntents', intentId);
  if (!intent || intent.data.ownerUid !== uid || intent.data.amountMinor !== session.amount_total || intent.data.currency !== 'USD') throw new Error('Payment intent mismatch.');
  if (intent.data.status === 'paid') return;
  const txId = await postDepositJournal(uid, intentId, clean(session.id, 128), Number(session.amount_total));
  const latest = await db.get('paymentIntents', intentId);
  if (latest && latest.data.status !== 'paid') await db.update('paymentIntents', intentId, {
    ...latest.data, status: 'paid', stripeSessionId: clean(session.id, 128),
    stripePaymentIntentId: clean(session.payment_intent, 128), ledgerTransactionId: txId, paidAtMs: Date.now(),
  }, latest.updateTime);
}

export function registerRawFinancialWebhooks(app: Express) {
  app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json', limit: '128kb' }), async (req: Request, res: Response) => {
    if (!Buffer.isBuffer(req.body)) { res.status(400).json({ error: 'Raw body required.' }); return; }
    try { await processStripe(req.body, req.header('stripe-signature') || ''); res.status(200).json({ received: true }); }
    catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'stripe_webhook_failed', reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(400).json({ error: 'Webhook verification or ledger posting failed; retry delivery.' });
    }
  });
  app.post('/api/compliance/provider-webhook', express.raw({ type: 'application/json', limit: '64kb' }), async (req: Request, res: Response) => {
    if (!Buffer.isBuffer(req.body)) { res.status(400).json({ error: 'Raw body required.' }); return; }
    const secret = process.env.IMVEST_KYC_WEBHOOK_SECRET || '';
    if (!secret || !verifyProviderWebhookSignature(req.body, req.header('x-imvest-provider-signature') || '', req.header('x-imvest-provider-timestamp') || '', secret)) {
      res.status(401).json({ error: 'Invalid compliance-provider signature.' }); return;
    }
    try {
      const e = JSON.parse(req.body.toString('utf8')) as Obj;
      const eventId = clean(e.eventId, 128); const uid = clean(e.subjectUid, 128);
      const kyc = clean(e.kycStatus, 16); const aml = clean(e.amlStatus, 16);
      const country = clean(e.countryCode, 2).toUpperCase();
      const providerRef = clean(e.providerReference, 160); const screeningRef = clean(e.screeningReference, 160);
      if (!eventId || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid) || !['verified', 'pending', 'rejected'].includes(kyc)
        || !['clear', 'review', 'blocked'].includes(aml) || !/^[A-Z]{2}$/.test(country) || !providerRef || !screeningRef) {
        res.status(400).json({ error: 'Normalized provider event is incomplete.' }); return;
      }
      const eventDocId = sha('kyc:' + eventId);
      if (await db.get('complianceProviderEvents', eventDocId)) { res.status(200).json({ received: true, duplicate: true }); return; }
      const allowed = (process.env.IMVEST_ALLOWED_INVESTOR_COUNTRIES || 'RW').split(',').map((x) => x.trim().toUpperCase());
      const now = Date.now();
      const verifiedAtMs = kyc === 'verified' ? Number(e.verifiedAtMs || now) : null;
      const expiresAtMs = Number(e.expiresAtMs || now + 365 * 86400000);
      if ((kyc === 'verified' && (!Number.isSafeInteger(verifiedAtMs) || Number(verifiedAtMs) > now + 300000 || Number(verifiedAtMs) < now - 365 * 86400000))
        || !Number.isSafeInteger(expiresAtMs) || expiresAtMs <= now || expiresAtMs > now + 2 * 365 * 86400000) {
        res.status(400).json({ error: 'Provider verification timestamps are invalid or expired.' }); return;
      }
      const profile = { uid, provider: clean(process.env.IMVEST_KYC_PROVIDER, 80), providerReference: providerRef,
        screeningReference: screeningRef, kycStatus: kyc, amlStatus: aml, countryCode: country,
        jurisdictionStatus: allowed.includes(country) ? 'eligible' : 'restricted',
        verifiedAtMs, expiresAtMs, updatedAtMs: now, lastProviderEventId: eventId };
      const old = await db.get('complianceProfiles', uid);
      const writes = [db.createWrite('complianceProviderEvents', eventDocId, { eventId, uid, receivedAtMs: now })];
      writes.push(old ? db.updateWrite('complianceProfiles', uid, profile, old.updateTime) : db.createWrite('complianceProfiles', uid, profile));
      writes.push(auditWrite('compliance.profile.updated', 'provider:' + clean(process.env.IMVEST_KYC_PROVIDER, 80), 'investor', uid, { kycStatus: kyc, amlStatus: aml, jurisdictionStatus: profile.jurisdictionStatus }));
      await db.commit(writes); res.status(200).json({ received: true });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'compliance_webhook_failed', reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(500).json({ error: 'Compliance event could not be saved; retry delivery.' });
    }
  });
}

async function stripeGet(path: string): Promise<Obj> {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new Error('Stripe secret missing.');
  const r = await fetch('https://api.stripe.com/v1' + path, {
    headers: { Authorization: 'Bearer ' + secret }, cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const d = await r.json().catch(() => ({})) as Obj;
  if (!r.ok) throw new Error('Payment provider reconciliation lookup failed.');
  return d;
}

export function registerFinancialRoutes(app: Express) {
  app.get('/api/financial/readiness', async (req, res) => {
    if (!(await auth(req, true))) { res.status(403).json({ error: 'Administrator authentication required.' }); return; }
    const blockers = launchBlockers(); res.setHeader('Cache-Control', 'no-store');
    res.json({ depositsEnabled: blockers.length === 0, payoutsEnabled: false, investmentExecutionEnabled: false,
      ledgerConfigured: db.configured(), blockers,
      remaining: ['Payout provider, beneficiary verification, fund reservation and reconciliation are not integrated.',
        'Investment execution, inventory reservation, contract lifecycle and settlement require a separate release.',
        'Production blockchain deployment and independent contract audit remain external requirements.'] });
  });
  app.get('/api/admin/security/events', async (req, res) => {
    const admin = await auth(req, true);
    if (!admin) { res.status(403).json({ error: 'Administrator authentication with MFA is required.' }); return; }
    if (!rateAllowed('audit:' + admin.sub, 10)) { res.status(429).json({ error: 'Audit stream rate limit reached.' }); return; }
    try {
      const events = await db.recent('securityAuditEvents', 100);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ events });
    } catch { res.status(503).json({ error: 'Security audit stream is unavailable.' }); }
  });
  app.get('/api/admin/payments/reconciliation', async (req, res) => {
    const c = await auth(req, true);
    if (!c) { res.status(403).json({ error: 'Administrator authentication with MFA is required.' }); return; }
    if (!rateAllowed('reconciliation:' + c.sub, 2)) { res.status(429).json({ error: 'Reconciliation rate limit reached.' }); return; }
    if (!db.configured() || !process.env.STRIPE_SECRET_KEY) { res.status(503).json({ error: 'Reconciliation dependencies are not configured.' }); return; }
    try {
      const intents = await db.recent('paymentIntents', 25);
      const checked: Obj[] = []; const exceptions: Obj[] = [];
      for (const intent of intents) {
        const intentId = clean(intent.intentId, 64);
        const sessionId = clean(intent.stripeSessionId, 128);
        if (!intentId || !sessionId) continue;
        const provider = await stripeGet('/checkout/sessions/' + encodeURIComponent(sessionId));
        const paid = provider.payment_status === 'paid';
        const ledger = await db.get('financialIdempotency', sha('deposit:' + intentId));
        const matches = paid === (intent.status === 'paid') && paid === Boolean(ledger)
          && Number(provider.amount_total) === Number(intent.amountMinor)
          && clean(provider.currency, 8).toUpperCase() === 'USD';
        const row = { intentId, sessionId, internalStatus: intent.status, providerStatus: clean(provider.payment_status, 24),
          amountMinor: Number(intent.amountMinor), ledgerPosted: Boolean(ledger), matches };
        checked.push(row);
        if (!matches) exceptions.push(row);
      }
      await db.create('securityAuditEvents', sha(randomUUID()), {
        action: 'payments.reconciliation.executed', actorUid: c.sub, resourceType: 'payment_intents',
        resourceId: 'recent-25', outcome: exceptions.length ? 'exception' : 'success',
        metadata: { checked: checked.length, exceptionCount: exceptions.length }, createdAtMs: Date.now(),
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ checked: checked.length, exceptionCount: exceptions.length, exceptions, checkedAtMs: Date.now(),
        note: 'Read-only reconciliation report for the most recent 25 intents. Exceptions require manual investigation; this endpoint never changes balances.' });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'payment_reconciliation_failed', actorUid: c.sub, reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(503).json({ error: 'Provider reconciliation could not be completed.' });
    }
  });
  app.get('/api/compliance/status', async (req, res) => {
    const c = await auth(req);
    if (!c) { res.status(401).json({ error: 'Verified sign-in required.' }); return; }
    try {
      const p = (await db.get('complianceProfiles', c.sub))?.data;
      res.setHeader('Cache-Control', 'no-store');
      res.json({ kycStatus: p?.kycStatus || 'not_started', amlStatus: p?.amlStatus || 'not_screened',
        jurisdictionStatus: p?.jurisdictionStatus || 'unknown', countryCode: p?.countryCode || null, verifiedAtMs: p?.verifiedAtMs || null });
    } catch { res.status(503).json({ error: 'Compliance service unavailable.' }); }
  });
  app.get('/api/payments/status', (_req, res) => {
    const ready = launchBlockers().length === 0;
    res.json({ mode: ready ? 'live' : 'disabled',
      provider: ready ? 'Stripe hosted checkout' : 'Funding locked pending provider, compliance, custody, legal and audit gates',
      supportsHostedCheckout: ready, supportedCurrencies: ready ? ['USD'] : [],
      depositMethods: ready ? [{ id: 'card_hosted', label: 'Secure hosted card checkout', feeBps: 0, eta: 'Provider confirmation required' }] : [],
      payoutRail: 'Disabled pending verified beneficiary payout adapter and reconciliation' });
  });
  app.post('/api/payments/checkout', async (req, res) => {
    const c = await auth(req);
    if (!c) { res.status(401).json({ error: 'Verified sign-in required.' }); return; }
    if (Math.floor(Date.now() / 1000) - c.auth_time > 600) { res.status(401).json({ error: 'Re-authenticate with MFA immediately before a financial action.' }); return; }
    if (!rateAllowed('checkout:' + c.sub, 4)) { res.status(429).json({ error: 'Checkout rate limit reached.' }); return; }
    const blockers = launchBlockers();
    if (blockers.length) { res.status(503).json({ error: 'Deposits are locked until every launch gate passes. No charge or balance change occurred.', code: 'FINANCIAL_LAUNCH_BLOCKED' }); return; }
    try {
      if (!db.configured()) { res.status(503).json({ error: 'Server ledger unavailable.' }); return; }
      const failure = await complianceFailure(c.sub);
      if (failure) { res.status(403).json({ error: failure, code: 'COMPLIANCE_NOT_CLEARED' }); return; }
      const amount = Number(req.body?.amountCents); const currency = clean(req.body?.currency, 3).toUpperCase();
      const key = req.header('idempotency-key') || '';
      if (!Number.isSafeInteger(amount) || amount < 500 || amount > 100000000 || currency !== 'USD'
        || !/^[a-zA-Z0-9_-]{8,128}$/.test(key)) { res.status(400).json({ error: 'Use a valid USD amount and unique idempotency key.' }); return; }
      const intentId = sha(c.sub + ':' + key); let intent = await db.get('paymentIntents', intentId);
      if (intent && (intent.data.ownerUid !== c.sub || intent.data.amountMinor !== amount || intent.data.currency !== currency)) {
        res.status(409).json({ error: 'Idempotency key reused with different details.' }); return;
      }
      if (intent?.data.status === 'paid') { res.status(409).json({ error: 'Deposit is already paid.' }); return; }
      if (intent?.data.checkoutUrl) {
        res.json({ mode: 'live', sessionId: intent.data.stripeSessionId, checkoutUrl: intent.data.checkoutUrl,
          status: 'requires_redirect', amountCents: amount, currency, convertedDisplayAmount: amount / 100, fxRate: 1,
          feeCents: 0, methodLabel: 'Secure hosted checkout', createdAtMs: intent.data.createdAtMs }); return;
      }
      if (!intent) {
        try { await db.create('paymentIntents', intentId, { intentId, ownerUid: c.sub, amountMinor: amount, currency, status: 'pending', provider: 'stripe', createdAtMs: Date.now() }); }
        catch { /* concurrent retry loads the existing intent */ }
        intent = await db.get('paymentIntents', intentId);
      }
      if (!intent) throw new Error('Payment intent could not be persisted.');
      const appUrl = process.env.APP_URL || ''; const origin = new URL(appUrl);
      if (process.env.NODE_ENV === 'production' && origin.protocol !== 'https:') throw new Error('Production checkout requires HTTPS APP_URL.');
      const form = new URLSearchParams();
      form.set('mode', 'payment'); form.set('success_url', origin.origin + '/?payment=success&session_id={CHECKOUT_SESSION_ID}');
      form.set('cancel_url', origin.origin + '/?payment=cancel'); form.set('client_reference_id', c.sub);
      form.set('line_items[0][quantity]', '1'); form.set('line_items[0][price_data][currency]', 'usd');
      form.set('line_items[0][price_data][unit_amount]', String(amount));
      form.set('line_items[0][price_data][product_data][name]', 'Imvest account funding');
      form.set('metadata[imvestUid]', c.sub); form.set('metadata[imvestIntentId]', intentId);
      const session = await stripePost('/checkout/sessions', form, 'imvest-checkout-' + intentId);
      const sessionId = clean(session.id, 128); const checkoutUrl = clean(session.url, 2000);
      if (!sessionId || !checkoutUrl || !checkoutUrl.startsWith('https://checkout.stripe.com/')) throw new Error('Invalid hosted checkout response.');
      const latest = await db.get('paymentIntents', intentId);
      if (latest) await db.update('paymentIntents', intentId, { ...latest.data, status: 'checkout_created', stripeSessionId: sessionId, checkoutUrl }, latest.updateTime);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ mode: 'live', sessionId, checkoutUrl, status: 'requires_redirect', amountCents: amount, currency,
        convertedDisplayAmount: amount / 100, fxRate: 1, feeCents: 0, methodLabel: 'Secure hosted checkout', createdAtMs: intent.data.createdAtMs });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'checkout_create_failed', uid: c.sub, reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(503).json({ error: 'Secure checkout unavailable. No funds were credited.', code: 'CHECKOUT_UNAVAILABLE' });
    }
  });
  app.post('/api/payments/payout', async (req, res) => {
    if (!(await auth(req))) { res.status(401).json({ error: 'Verified sign-in required.' }); return; }
    res.status(503).json({ error: 'Payouts are locked until a supported provider, verified beneficiary, atomic reservation, dual approval and reconciliation are implemented.', code: 'PAYOUTS_NOT_READY' });
  });
  app.get('/api/admin/assets/:assetId/verification-case', async (req, res) => {
    const c = await auth(req, true);
    if (!c) { res.status(403).json({ error: 'Administrator authentication with MFA is required.' }); return; }
    const id = clean(req.params.assetId, 64);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) { res.status(400).json({ error: 'Invalid asset ID.' }); return; }
    try {
      const record = await db.get('assetVerificationCases', id);
      if (!record) { res.status(404).json({ error: 'Due-diligence case not found.' }); return; }
      const asset = await db.get('assets', id);
      const stale = !asset || assetFingerprint(asset.data) !== record.data.assetFingerprint;
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ...record.data, stale });
    } catch { res.status(503).json({ error: 'Due-diligence case is unavailable.' }); }
  });
  app.post('/api/admin/assets/:assetId/publish', async (req, res) => {
    const c = await auth(req, true);
    if (!c) { res.status(403).json({ error: 'Administrator authentication with MFA is required.' }); return; }
    const id = clean(req.params.assetId, 64);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) { res.status(400).json({ error: 'Invalid asset ID.' }); return; }
    try {
      const asset = await db.get('assets', id);
      const verification = await db.get('assetVerificationCases', id);
      if (!asset || !verification || verification.data.status !== 'approved' || Number(verification.data.approvalCount) < 2) {
        res.status(409).json({ error: 'Two independent due-diligence approvals are required before publication.' }); return;
      }
      const fingerprint = assetFingerprint(asset.data);
      if (fingerprint !== verification.data.assetFingerprint) {
        res.status(409).json({ error: 'Asset terms or evidence changed after review. Submit a new due-diligence case before publishing.' }); return;
      }
      if (asset.data.status === 'published') { res.json({ assetId: id, status: 'published', alreadyPublished: true }); return; }
      if (asset.data.status !== 'draft') { res.status(409).json({ error: 'Only a draft asset can be published.' }); return; }
      const now = Date.now();
      await db.commit([
        db.updateWrite('assets', id, { ...asset.data, status: 'published', publishedAtMs: now, updatedAtMs: now }, asset.updateTime),
        db.updateWrite('assetVerificationCases', id, { ...verification.data, lastPublicationCheckAtMs: now }, verification.updateTime),
        auditWrite('asset.published', c.sub, 'asset', id, { assetFingerprint: fingerprint, approvalCount: verification.data.approvalCount }),
      ]);
      res.json({ assetId: id, status: 'published', publishedAtMs: now });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'asset_publish_failed', assetId: id, actorUid: c.sub, reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(409).json({ error: 'Publication could not be committed. Refresh the asset and verification case.' });
    }
  });
  app.post('/api/admin/assets/:assetId/verification-case', async (req, res) => {
    const c = await auth(req, true);
    if (!c) { res.status(403).json({ error: 'Administrator authentication required.' }); return; }
    const id = clean(req.params.assetId, 64);
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !db.configured()) { res.status(400).json({ error: 'Invalid asset or database unavailable.' }); return; }
    const types = ['ownership', 'operator_agreement', 'insurance', 'valuation', 'financial_model', 'legal_review'];
    const evidence: Obj[] = Array.isArray(req.body?.evidence) ? (req.body.evidence as unknown[]).map((entry: unknown) => obj(entry)) : [];
    if (evidence.length !== types.length) { res.status(400).json({ error: 'Six evidence documents are required.' }); return; }
    try {
      if (!(await db.get('assets', id))) { res.status(404).json({ error: 'Asset not found.' }); return; }
      const checked: Obj[] = [];
      for (const type of types) {
        const item = evidence.find((entry: Obj) => entry.type === type); const path = clean(item?.storagePath, 400);
        const hash = clean(item?.sha256, 64).toLowerCase();
        if (!path.startsWith('private-diligence/' + id + '/') || !/^[a-f0-9]{64}$/.test(hash)) {
          res.status(400).json({ error: 'Evidence must be private, asset-specific and include SHA-256.' }); return;
        }
        const meta = await db.storageMetadata(path); const custom = obj(meta?.metadata);
        if (!meta || Number(meta.size || 0) <= 0 || Number(meta.size || 0) > 20 * 1024 * 1024
          || !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(String(meta.contentType || ''))
          || clean(custom.sha256, 64).toLowerCase() !== hash) {
          res.status(400).json({ error: 'Evidence missing, unsupported, oversized, or SHA-256 metadata mismatch.' }); return;
        }
        const actualHash = await db.storageSha256(path);
        if (actualHash !== hash) { res.status(400).json({ error: 'Evidence bytes do not match the submitted SHA-256 digest.' }); return; }
        checked.push({ type, storagePath: path, sha256: hash, size: Number(meta.size), contentType: String(meta.contentType) });
      }
      const old = await db.get('assetVerificationCases', id);
      const currentAsset = await db.get('assets', id);
      if (!currentAsset) { res.status(404).json({ error: 'Asset was removed during verification submission.' }); return; }
      const currentFingerprint = assetFingerprint(currentAsset.data);
      if (old && !['rejected', 'withdrawn'].includes(String(old.data.status))
        && !(old.data.status === 'approved' && old.data.assetFingerprint !== currentFingerprint)) {
        res.status(409).json({ error: 'An active or current approved case already exists.' }); return;
      }
      const now = Date.now(); const record = { assetId: id, status: 'submitted', revision: Number(old?.data.revision || 0) + 1,
        submittedBy: c.sub, assetFingerprint: currentFingerprint, evidence: checked, approvals: [], approvalCount: 0,
        submittedAtMs: now, updatedAtMs: now };
      const caseWrite = old ? db.updateWrite('assetVerificationCases', id, record, old.updateTime) : db.createWrite('assetVerificationCases', id, record);
      await db.commit([caseWrite, auditWrite('asset.diligence.submitted', c.sub, 'asset', id, { evidenceCount: checked.length, revision: record.revision })]);
      res.status(201).json({ assetId: id, status: 'submitted', evidenceCount: checked.length, requiresIndependentApprovals: 2 });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'asset_diligence_submit_failed', assetId: id, reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(503).json({ error: 'Evidence verification or persistence failed.' });
    }
  });
  app.post('/api/admin/assets/:assetId/verification-review', async (req, res) => {
    const c = await auth(req, true);
    if (!c) { res.status(403).json({ error: 'Administrator authentication required.' }); return; }
    const id = clean(req.params.assetId, 64); const decision = clean(req.body?.decision, 16); const checklist = obj(req.body?.checklist);
    const required = ['ownershipConfirmed', 'operatorAgreementConfirmed', 'insuranceConfirmed', 'valuationReviewed', 'financialModelReviewed', 'legalReviewConfirmed'];
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !['approve', 'reject'].includes(decision)) { res.status(400).json({ error: 'Invalid review.' }); return; }
    if (decision === 'approve' && required.some((key) => checklist[key] !== true)) { res.status(400).json({ error: 'All review checklist items must be confirmed.' }); return; }
    try {
      const old = await db.get('assetVerificationCases', id);
      if (!old || !['submitted', 'reviewing'].includes(String(old.data.status))) { res.status(404).json({ error: 'Reviewable case not found.' }); return; }
      const approvals = Array.isArray(old.data.approvals) ? old.data.approvals as Obj[] : [];
      if (old.data.submittedBy === c.sub || approvals.some((x) => x.uid === c.sub)) { res.status(403).json({ error: 'Submitter cannot approve; each reviewer may act once.' }); return; }
      const now = Date.now(); const nextApprovals = approvals.concat([{ uid: c.sub, decision, checklist: decision === 'approve' ? required.reduce((o, k) => ({ ...o, [k]: true }), {} as Obj) : {}, notes: clean(req.body?.notes, 1200), reviewedAtMs: now }]);
      const count = nextApprovals.filter((x) => x.decision === 'approve').length;
      const status = decision === 'reject' ? 'rejected' : count >= 2 ? 'approved' : 'reviewing';
      await db.commit([
        db.updateWrite('assetVerificationCases', id, { ...old.data, approvals: nextApprovals, approvalCount: count, status, updatedAtMs: now }, old.updateTime),
        auditWrite('asset.diligence.reviewed', c.sub, 'asset', id, { decision, status, approvalCount: count }),
      ]);
      res.json({ assetId: id, status, approvalCount: count, requiresIndependentApprovals: 2 });
    } catch (e) {
      console.error(JSON.stringify({ level: 'error', event: 'asset_diligence_review_failed', assetId: id, reason: e instanceof Error ? e.message : 'unknown' }));
      res.status(409).json({ error: 'Concurrent review conflict; reload the case.' });
    }
  });
}
