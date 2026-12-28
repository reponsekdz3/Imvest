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
