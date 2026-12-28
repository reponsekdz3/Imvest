# Imvest production upgrade — financial safety and delivery plan

## Changes in this branch

- Rebranded the primary desktop and mobile header from Meridian Assets to Imvest.
- Restored a light warm-neutral workspace with dark-orange accents and modern Manrope / DM Sans typography.
- Disabled deposit and payout API requests with explicit HTTP 503 responses until account binding, server-side ledger control, and payment-provider reconciliation are implemented. This replaces misleading sandbox "confirmed" deposits and simulated payout success with a fail-closed response.

## Financial integrity: release blockers

The original client architecture performed wallet, investment, and transaction mutations directly through Firebase client SDK calls. This branch now denies browser-side writes to financial wallet fields, investment positions and ledger transactions. This is a safety gate, not a replacement for a server-authoritative ledger. Do not enable live deposits, withdrawals, or investment purchases against this architecture.

Before real funds can be accepted, implement all of the following:

1. Firebase Admin token verification on every financial API route; require verified identity, KYC status, jurisdiction eligibility, and step-up authentication for withdrawals.
2. Server-only wallet and position writes. Remove client permission to change balances, principal, returns, or settlement status. Keep client access read-only for financial records.
3. A double-entry, append-only ledger with integer minor units, unique idempotency keys, immutable provider references, and atomic database transactions.
4. An approved payment provider (for example, an eligible Rwanda-supported collection provider after merchant approval) must create checkout only after an authenticated user request. Store a pending payment intent bound to the authenticated UID before redirecting.
5. Verify provider webhook signatures against the raw request body. Credit deposits only after a verified successful payment event, exactly once. Never credit based on a query parameter or success redirect.
6. Payout provider onboarding and beneficiary ownership verification. Reserve funds atomically, create the provider transfer, and reconcile paid/failed/reversed webhooks before final ledger posting.
7. A reconciliation job comparing provider balances, payment events, transfers, and internal ledger entries. Alert on unmatched events and negative or inconsistent balances.
8. Separate operating, custody, and investor funds. Add role-based admin approvals, dual control for manual adjustments, immutable audit events, fraud monitoring, and exportable statements.
9. Asset due diligence: proof of ownership, operator agreements, utilization evidence, insurance, maintenance, liquidity/exit assumptions, valuation methodology, and risk disclosures.
10. Legal review for the countries where investors and assets are located. Obtain any required investment, securities, custody, lending, payment, AML/KYC, and consumer-protection approvals before public fundraising.

## Product model

Imvest should distinguish the physical asset, the operating contract, and the investor position. Each offering needs independently reviewable purchase cost, deployment/operator, utilization assumptions, gross revenue, operating costs, reserve, platform fees, net distributable income, target maturity, actual maturity, and realized payout. The projected rate is an estimate, not a promise. Show downside scenarios and the possibility of partial or total loss.

## Delivery phases

- Phase A — secure foundation: backend authentication, database-owned ledger, access-control rules, webhook verification, idempotency, and audit trail.
- Phase B — real marketplace: verified asset records, search/filter/sort, evidence documents, valuation history, offering lifecycle, risk disclosures, and admin review workflow.
- Phase C — investor experience: portfolio analytics, settlement timeline, statements, watchlists, notifications, and responsive navigation.
- Phase D — payments and payouts: provider sandbox integration and automated tests first; production only after compliance approval, provider onboarding, webhook reconciliation, and independent security review.
- Phase E — operations: monitoring, alerting, incident response, reconciliation dashboard, support tooling, and disaster recovery.

## Interface and data status

- The desktop header and mobile bottom navigation use the light theme with a dark-orange visual system.
- FX and selected public macro benchmarks are retrieved through external APIs and identify live versus reference/fallback data.
- Asset listings, price histories, availability, utilization and target yield values are still illustrative catalogue data. They must be replaced with verified operator/asset feeds before being marketed as opportunities.
- Sector demand/utilization telemetry is intentionally empty until a verified operator data source exists.
- User preferences and watchlists are workspace features; automatic reinvestment, auto payout, bank linking, deposits, investment execution and settlement are not enabled.

## Honest status

The changes in this branch do not claim that live payments, custody, investment execution, or payouts are production-ready. The payment routes intentionally refuse transactions until the missing financial controls exist. The current marketplace catalogue, price-history charts, utilization values and projected rates are illustrative examples, not verified investment products, current valuations, real operator performance or realized investor returns. New accounts begin with zero balances and no seeded positions.


## Implemented backend foundation (not a production launch certification)

- Server-side Firestore REST access uses a service-account JWT exchange. Never expose the service-account JSON to the browser or commit it.
- Journal postings use integer USD minor units, equal debit/credit totals, append-only transaction/entry records, create-only idempotency keys, account update-time preconditions, and an atomic wallet projection update.
- Stripe Checkout is gated by explicit operator launch switches, legal/custody/audit references, a verified per-user KYC/AML profile and an allowed jurisdiction. A payment is credited only after validating the timestamped Stripe signature over the exact raw webhook body and matching the server-created intent.
- Compliance provider events use a timestamped HMAC-signed normalized webhook contract. The contracted KYC/AML vendor still needs an adapter that maps its authenticated screening results into this contract.
- Private due-diligence evidence is admin-only in Storage. The backend checks object existence, type, size and SHA-256 custom metadata. Two distinct admins must approve the checklist before publication.
- Payouts and investment execution remain disabled pending provider integrations, beneficiary verification, reserve/settlement logic, reconciliation and separate release testing.

Set the additional server secrets listed in .env.example. Launch switches and evidence-reference strings are operator-controlled gates, not proof that a regulator, custodian or auditor has approved the business.


## Audit and incident operations

- Server-written security audit events are append-only and available to administrators at GET /api/admin/security/events. Do not expose this endpoint to investor clients.
- Deposit journal, ledger entries, idempotency marker, wallet projection and audit event are written in one Firestore commit. A stale account update time or duplicate create-only key aborts the commit.
- Compliance provider events and asset-review actions write audit events in the same commit as their state changes.
- Export Cloud Run/hosting structured logs and Firestore audit records to a separately controlled retention destination. Configure alerts for webhook failures, repeated 401/403/429 responses, ledger commit conflicts, provider reconciliation mismatches, and sudden changes in deposit volume.
- Incident response: set IMVEST_ENABLE_REAL_DEPOSITS=false and IMVEST_FINANCIAL_LAUNCH_APPROVED=false; disable provider webhooks at the provider; preserve audit and provider event IDs; rotate provider and service-account credentials; reconcile every provider event against ledger transaction and account totals before restoring service.
- Backups and point-in-time recovery must be enabled and restore-tested for the Firestore database. A backup is not a substitute for provider-side settlement reconciliation.


- An administrator-only read-only reconciliation endpoint compares recent Stripe Checkout sessions, internal payment intent state, and ledger idempotency records. It records exception counts but does not auto-adjust balances.
- Real deposits also require explicit operational controls for refunds, disputes and reconciliation. A Stripe webhook for successful checkout alone is not a complete payment lifecycle.
