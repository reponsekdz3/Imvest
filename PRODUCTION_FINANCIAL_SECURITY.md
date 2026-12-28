# Imvest production upgrade — financial safety and delivery plan

## Changes in this branch

- Rebranded the primary desktop and mobile header from Meridian Assets to Imvest.
- Introduced a dark-first workspace foundation with warm orange accent, stronger contrast, and consistent dark surfaces.
- Disabled deposit and payout API requests with explicit HTTP 503 responses until account binding, server-side ledger control, and payment-provider reconciliation are implemented. This replaces misleading sandbox "confirmed" deposits and simulated payout success with a fail-closed response.

## Financial integrity: release blockers

The current client architecture still performs wallet, investment, and transaction mutations from the browser through Firebase client SDK calls. Firestore rules currently permit authenticated users to change wallet balances and investment lifecycle fields. That is not a safe basis for real-money investment. Do not enable live deposits, withdrawals, or investment purchases against this architecture.

Before real funds can be accepted, implement all of the following:

1. Firebase Admin token verification on every financial API route; require verified identity, KYC status, jurisdiction eligibility, and step-up authentication for withdrawals.
2. Server-only wallet and position writes. Remove client permission to change balances, principal, returns, or settlement status. Keep client access read-only for financial records.
3. A double-entry, append-only ledger with integer minor units, unique idempotency keys, immutable provider references, and atomic database transactions.
4. Stripe hosted checkout (or an approved local payment provider) created only after an authenticated user request. Store a pending payment intent bound to the authenticated UID before redirecting.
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

## Honest status

The changes in this branch do not claim that live payments, custody, investment execution, or payouts are production-ready. The payment routes intentionally refuse transactions until the missing financial controls exist. Existing catalogue projections and browser-side portfolio logic must be treated as illustrative only, not as verified investment products or realized financial performance.
