# Security Specification — Meridian Assets

## 1. Data Invariants
1. A user can only read or modify their own `/users/{userId}` wallet and subcollections (`investments`, `transactions`, `watchlist`).
2. `UserWallet` documents never store raw PII (email, phone, physical address) and require `uid == request.auth.uid`.
3. `InvestmentPosition` documents require `ownerId == request.auth.uid`, valid catalog category enum, positive principal/payout numbers, and `expectedPayoutCents == principalCents + expectedProfitCents`.
4. Once an `InvestmentPosition` reaches `status == 'settled'`, no further updates are permitted (terminal state lock).
5. `LedgerTransaction` documents are append-only; updates and deletes are denied.
6. All document IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.
7. All `createdAt` / `updatedAt` timestamps must match server `request.time`.
8. Unauthenticated or unverified (`email_verified != true`) writes are denied.

## 2. Dirty Dozen Payloads (Must Fail with PERMISSION_DENIED)
1. **Cross-user wallet read**: User B calls `get('/users/userA')`.
2. **Identity spoof on wallet create**: User A creates `/users/userA` with `uid: 'userB'`.
3. **Shadow field injection on wallet**: User A creates `/users/userA` with extra field `isAdmin: true`.
4. **Negative balance write**: User A sets `availableBalanceCents: -5000`.
5. **Cross-user investment list**: User B queries `collection('/users/userA/investments')`.
6. **Owner mismatch on investment**: User A creates investment with `ownerId: 'userB'`.
7. **Invalid category enum**: User A creates investment with `category: 'crypto'`.
8. **Double settlement**: User A updates an investment where `existing().status == 'settled'`.
9. **Principal tampering on update**: User A modifies `principalCents` while settling an investment.
10. **Ledger deletion**: User A calls `delete('/users/userA/transactions/tx-1')`.
11. **Ledger mutation**: User A calls `update('/users/userA/transactions/tx-1', { amountCents: 999999 })`.
12. **Oversized ID poisoning**: User A writes `/users/userA/watchlist/${'a'.repeat(150)}`.

## 3. Verification Note
Security rules are linted with `@firebase/eslint-plugin-security-rules` and verified against the blueprint invariants prior to deployment via `DeployRules`.
