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
- Marketplace: category filters, search, sorting, comparison, asset details, projected terms.
- Portfolio: active and matured positions.
- Wallet: deposit and payout interface (financial routes currently fail closed).
- Management: watchlists, alerts, and settings.

## Financial safety status

**Imvest is not currently production-ready for real-money investment or payouts.** Current portfolio and investment workflows include browser-side state and Firebase client-side writes. These are not suitable as the authoritative ledger for real funds.

Deposit and payout endpoints have been deliberately disabled until authenticated server-side payment intents, verified provider webhooks, immutable ledger posting, beneficiary verification, and reconciliation are implemented. A checkout redirect or browser success URL is not proof of payment. Do not re-enable live money flows by simply adding a Stripe key.

Read [PRODUCTION_FINANCIAL_SECURITY.md](./PRODUCTION_FINANCIAL_SECURITY.md) for the release blockers, required architecture, and staged delivery plan.

## Financial product principles

- Projected return is an estimate, not a guarantee.
- Each offering must disclose principal, term, fees, operating assumptions, utilization, reserves, downside scenarios, liquidity, and loss risk.
- Asset ownership, operator agreements, insurance, maintenance, valuation, and actual cashflows require verifiable evidence.
- Investor funds, platform revenue, operating reserves, and asset-level cashflows must be accounted for separately.
- Country-specific investment, securities, custody, payments, AML/KYC, and consumer-protection requirements must be reviewed before launch.

## Design direction

Imvest uses a dark-first interface with warm orange accents, high-contrast typography, dense but readable financial data, and responsive desktop/mobile navigation.
