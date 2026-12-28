# Imvest financial backend operator runbook

## Current deployment state

All money movement remains fail-closed by default. Real deposits are unconditionally blocked in this release because payout execution, investment allocation/settlement and refund/dispute reversal posting are not implemented. Configuring secrets or setting launch switches cannot bypass those code-level blockers. The Stripe adapter is present for controlled integration testing only. Payouts and investment execution are deliberately unavailable. This code is a backend foundation, not a legal, custody or security certification.

## Required server-only configuration

Set secrets in the hosting provider, never in Vite/browser variables:

- FIREBASE_PROJECT_ID and FIREBASE_DATABASE_ID for the Imvest Firestore database.
- FIREBASE_SERVICE_ACCOUNT_JSON: service-account JSON with only the Firestore data permissions and read-only access to the Firebase Storage bucket needed for diligence evidence.
- FIREBASE_STORAGE_BUCKET.
- STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET for an approved merchant account.
- IMVEST_KYC_PROVIDER and IMVEST_KYC_WEBHOOK_SECRET for the contracted KYC/AML provider adapter.
- APP_URL using HTTPS in production.
- IMVEST_ALLOWED_INVESTOR_COUNTRIES, initially RW unless counsel approves other countries.
- IMVEST_LEGAL_APPROVAL_REFERENCE, IMVEST_CUSTODY_APPROVAL_REFERENCE and IMVEST_INDEPENDENT_SECURITY_AUDIT_REFERENCE.
- Keep IMVEST_ENABLE_REAL_DEPOSITS=false and IMVEST_FINANCIAL_LAUNCH_APPROVED=false until all external checks are completed and signed off.

The reference variables are release gates, not proof of approvals. The KYC webhook is a normalized adapter contract, not a turnkey integration with any particular identity vendor. The vendor adapter must verify its own signature and map verified KYC, sanctions/AML and country results to the Imvest event schema before signing the normalized request.

## Ledger model

- ledgerAccounts: per-account balance projection, normal side and currency.
- ledgerTransactions: immutable posting header and balanced debit/credit totals.
- ledgerEntries: immutable debit/credit lines.
- financialIdempotency: create-only posting key.
- paymentIntents: server-created checkout intents bound to UID, amount and currency.
- users/{uid}/transactions: read-only investor activity projection.
- users/{uid}: wallet projection; server stamps ledgerProjectionVersion=1 only when a provider-confirmed deposit posts.
- complianceProfiles: provider-attested KYC/AML and jurisdiction result.
- securityAuditEvents: append-only operator, compliance and financial event trail.

Only USD deposits are supported by the initial Stripe adapter. Amounts are integer cents. The webhook must validate Stripe-Signature over the exact raw request body and only a paid checkout.session.completed event can post a deposit. Browser return URLs never update the ledger.

## KYC normalized webhook

POST /api/compliance/provider-webhook expects the raw JSON body and headers:
- x-imvest-provider-timestamp: Unix seconds, within five minutes.
- x-imvest-provider-signature: lowercase/uppercase hex HMAC-SHA256 of timestamp + "." + raw body, using IMVEST_KYC_WEBHOOK_SECRET.

Normalized JSON fields: eventId, subjectUid, kycStatus (verified/pending/rejected), amlStatus (clear/review/blocked), countryCode, providerReference, screeningReference, and optional verifiedAtMs/expiresAtMs. The backend calculates jurisdiction eligibility from IMVEST_ALLOWED_INVESTOR_COUNTRIES. Do not send identity documents, passport numbers, birth dates or other unnecessary personal data in this webhook.

## Asset due-diligence evidence

Upload six private documents for each asset under private-diligence/{assetId}/ with custom Storage metadata sha256 set to the lowercase SHA-256 digest of the file bytes. Required types: ownership, operator_agreement, insurance, valuation, financial_model and legal_review.

POST /api/admin/assets/{assetId}/verification-case with JSON:
- evidence: six objects with type, storagePath and sha256.

Two distinct administrator accounts, neither the submitter, must independently review using POST /api/admin/assets/{assetId}/verification-review. Approval requires all six checklist booleans. Firestore rules prevent publication unless the server-owned case status is approved with two approvals. Human reviewers remain responsible for confirming the evidence is genuine and legally sufficient.

## Readiness, audit and incident response

- GET /api/financial/readiness (administrator bearer token) reports current blockers and explicitly reports payouts/investment execution as disabled.
- GET /api/admin/security/events (administrator bearer token) returns recent audit events.
- GET /api/compliance/status (investor bearer token) returns only the authenticated investor's status.

For a suspected compromise, immediately disable both deposit launch flags, disable provider-side webhooks, revoke/rotate provider credentials and service-account keys, preserve provider event IDs and audit logs, and reconcile the entire affected period before re-enabling. Enable Firestore backups/PITR and test restoration in a separate environment. Configure external alerting and retention in the hosting provider; the application cannot provision those services on its own.


## Additional hard security gates

- Financial administrator endpoints require a verified Firebase ID token, the server-issued admin claim, a recent authentication session and a Firebase MFA second-factor claim.
- Checkout requires recent re-authentication (10 minutes) and production webhook events must be Stripe live mode.
- The in-process rate limiter is only a local defense. A distributed rate limiter/API gateway is still required; the financial launch gate deliberately remains blocked until one is integrated.
