# Imvest homepage, ledger rankings, AI review and blockchain proofs

## Top invested assets and activity

The homepage reads these Firestore collections:

- `marketMetrics/{assetId}`: `assetId`, `totalInvestedCents`, `investorCount`, `allocationCount`, `updatedAtMs`, `visibility: "public"`, `source: "ledger"`.
- `marketActivity/{eventId}`: `assetId`, `occurredAtMs`, `visibility: "public"`, `source: "ledger"`.

The browser can read qualifying public records; all client writes are denied. Publish these documents only from a trusted ledger/reconciliation worker after confirmed provider settlement and final double-entry ledger posting. Public activity must not expose investor names, email, phone, account references, wallet addresses or payment details. If no trusted data exists, the page shows an empty state, not fabricated rankings.

Deploy the updated rules and indexes after review: `firebase deploy --only firestore:rules,firestore:indexes`.

## Secure AI due-diligence review

The administrator-only review endpoint cryptographically verifies Firebase ID tokens against Google's secure-token signing certificates, checks the Firebase project audience and issuer, and requires the server-issued `admin: true` custom claim. It applies request limits and input bounds, then calls the Gemini Interactions API with `store: false`. The AI identifies evidence gaps from provided fields; it cannot authenticate ownership, operators, live prices, cashflows, legal status or profitability.

Set `FIREBASE_PROJECT_ID`, `GEMINI_API_KEY` and optionally `IMVEST_GEMINI_MODEL` in the server secret store. The default model is `gemini-helium`. Without a valid admin token or server key, the endpoint fails closed.

## On-chain asset proof registry

`contracts/ImvestProofRegistry.sol` stores a SHA-256 fingerprint for an asset-record version. It is not a payment, custody, tokenization or ownership contract.

1. Install Foundry and deploy to Base Sepolia first (chain ID `84532`).
2. Use a hardware-protected deployer. Transfer contract ownership to an independently reviewed multisig before production.
3. Deploy:

   ```bash
   forge create contracts/ImvestProofRegistry.sol:ImvestProofRegistry \
     --rpc-url "$IMVEST_CHAIN_RPC_URL" \
     --private-key "$DEPLOYER_PRIVATE_KEY"
   ```

4. Set server variables: `IMVEST_CHAIN_RPC_URL`, `IMVEST_CHAIN_ID=84532`, `IMVEST_CHAIN_NAME=Base Sepolia`, `IMVEST_PROOF_CONTRACT_ADDRESS`, and `IMVEST_CHAIN_EXPLORER_URL=https://sepolia.basescan.org`.
5. Restart the server. The chain status API checks the RPC chain ID and deployed bytecode before enabling on-chain proof actions.
6. The registry owner connects a wallet to anchor a listing fingerprint. The smart contract, not the UI, enforces owner-only writes.
7. Verify from the homepage. Material edits create new fingerprints; previous on-chain versions remain immutable.

A proof only establishes that the matching fingerprint was recorded at a block. It does not prove the underlying claim is true, establish legal title, show that an asset exists or is unencumbered, or prove returns. Do not anchor private documents or personal data.

## Security and release boundaries

- Server headers add anti-sniffing, clickjacking, referrer and permissions controls; API responses are not cached.
- AI requests require verified Firebase admin tokens, input bounds, structured output, rate limits and a server-side secret.
- The chain RPC URL stays server-side; no browser-held private key is used.
- The proof contract has owner-only writes, a pause switch and two-step ownership transfer. Obtain an independent Solidity audit before mainnet deployment.
- Deposits, withdrawals, investment execution and payouts remain disabled until KYC/eligibility, approved payment providers, signed webhooks, an idempotent double-entry ledger, beneficiary verification, reconciliation and legal approvals are completed.

## External activation still required

This implementation does not deploy Firebase rules or a contract, set production secrets, assign admin claims, populate actual ledger data, onboard a payment provider, or verify illustrative asset listings. Those steps require the operator's accounts, real evidence, approved providers and legal review.
