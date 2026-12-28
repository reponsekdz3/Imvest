# Imvest

Imvest is intended to become an asset-backed investment marketplace for verified opportunities such as electronics, commercial equipment, industrial machinery, energy infrastructure, and vehicles.

The product direction is to connect **asset discovery → due diligence → investment allocation → asset operations → settlement → investor payout** in one transparent platform.

## Current stack

- React 19, TypeScript, Vite 8, Tailwind CSS 4
- Express API server
- Firebase Authentication and Firestore client integration
- Recharts for portfolio and market visualizations
- Live foreign-exchange and public market benchmark feeds with clearly identified reference fallbacks

## Run locally

Requirements: Node.js 22+ or Bun.

```bash
npm install
npm run dev
```

The development server starts the Express API and Vite middleware together. Production build:

```bash
npm run build
npm start
```

Copy `.env.example` to `.env` and configure only server-side secrets in the deployment environment. Never commit provider keys or private credentials.

## Product areas

- Overview: portfolio snapshot, maturity monitoring, market indicators.
- Marketplace: category filters, search, sorting, comparison, asset details, and clearly marked illustrative terms. The current catalogue is not live verified inventory.
- Portfolio: active and matured positions.
- Wallet: deposit and payout interface (financial routes currently fail closed).
- Management: watchlists, alerts, and settings.

## Homepage and trust experience

- Responsive investor welcome area with direct routes to the marketplace, watchlist and portfolio.
- Top-invested rankings and recent activity are read only from privacy-filtered public aggregates written by the trusted ledger; empty or unavailable feeds never fall back to fabricated rankings.
- Ranking concentration bars show each asset's share of the five displayed entries, not the entire marketplace.
- Blockchain registry status and asset-record fingerprint verification are separate from legal ownership or investment-performance claims.
- AI due-diligence review is an administrator-only evidence-gap assistant. It does not certify an asset or approve an offering.

## Quality gates

Run the automated checks before proposing a release:

```bash
bun install --frozen-lockfile
bun run lint
bun run test
bun run build
```

The investment-math tests use explicit fixtures and assert that new accounts start with zero balances and no fabricated positions or transactions. These are calculation and validation tests, not proof that payment rails, asset custody, or investment execution are live.

## Financial safety status

The server now includes a Firestore REST-backed double-entry journal, atomic idempotency records, Stripe Checkout creation, and a raw-body signature-verified Stripe webhook that credits the ledger and wallet projection only after a confirmed paid event. A normalized, timestamped HMAC-signed KYC/AML provider webhook writes server-owned compliance profiles and derives jurisdiction eligibility from the configured country allowlist. Deposits remain fail-closed. The current release explicitly blocks funding because payout execution, investment allocation/settlement and refund/dispute reversal posting are not implemented; it will not accept funds that investors cannot reliably use or withdraw. Payouts and investment execution remain disabled because their provider and settlement lifecycles are not yet integrated.

Asset publication now requires a server-owned due-diligence case with six private evidence files, Storage object metadata checks and matching SHA-256 metadata. Two distinct administrators must independently approve the review checklist before Firestore rules permit publication. This verifies document integrity and reviewer separation, not the truth of ownership claims or legal title.



**Imvest is not currently production-ready for real-money investment or payouts.** The app now has a server-authoritative Firestore ledger for confirmed USD deposits. Legacy balances remain hidden until the server stamps a ledger projection version; client financial writes remain denied. The administrator AI review endpoint also requires a verified Firebase email, an administrator claim, and a recent authentication session. Financial Firestore writes from browser clients are denied by the current rules.

Deposits return HTTP 503 while launch gates are closed. When activated after external approvals, authenticated payment intents and raw-body signed Stripe webhooks post double-entry journal entries and update the server-owned wallet projection atomically. Payouts remain disabled until a Rwanda-supported provider, verified beneficiary, reservation, dual approval and reconciliation are implemented. A checkout redirect is never proof of payment.

The sample catalogue, sample price histories, estimated target rates, and prior demo balances are not verified offerings or investor performance. New accounts start with a zero balance and no sample positions. Read [PRODUCTION_FINANCIAL_SECURITY.md](./PRODUCTION_FINANCIAL_SECURITY.md) for the release blockers, required architecture, and staged delivery plan.

## Financial product principles

- Projected return is an estimate, not a guarantee.
- Each offering must disclose principal, term, fees, operating assumptions, utilization, reserves, downside scenarios, liquidity, and loss risk.
- Asset ownership, operator agreements, insurance, maintenance, valuation, and actual cashflows require verifiable evidence.
- Investor funds, platform revenue, operating reserves, and asset-level cashflows must be accounted for separately.
- Country-specific investment, securities, custody, payments, AML/KYC, and consumer-protection requirements must be reviewed before launch.

## Design direction

Imvest uses a light, warm-neutral interface with dark-orange accents, Manrope and DM Sans typography, responsive desktop navigation, and a compact mobile bottom dock.
