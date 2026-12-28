import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  InvestmentPosition,
  LedgerTransaction,
  PortfolioState,
  UserWallet,
} from '../types';
import {
  MAX_ASSET_TITLE,
  MAX_DISPLAY_NAME,
  MAX_METHOD_LEN,
  MAX_REFERENCE_TITLE,
} from '../types';
import { createDefaultBankAccounts, createSeedState } from '../utils/investmentMath';

const LOCAL_STORAGE_KEY = 'imvest_portfolio_v2';

function clip(value: string, maxLen: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export function loadLocalState(): PortfolioState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PortfolioState;
      if (parsed && parsed.wallet && Array.isArray(parsed.investments) && Array.isArray(parsed.transactions)) {
        return {
          wallet: parsed.wallet,
          investments: parsed.investments,
          transactions: parsed.transactions,
          watchlist: Array.isArray(parsed.watchlist) ? parsed.watchlist : [],
          bankAccounts:
            Array.isArray(parsed.bankAccounts) && parsed.bankAccounts.length > 0
              ? parsed.bankAccounts
              : createDefaultBankAccounts(),
          payoutTransfers: Array.isArray(parsed.payoutTransfers)
            ? parsed.payoutTransfers
            : [],
          priceAlerts: Array.isArray(parsed.priceAlerts)
            ? parsed.priceAlerts
            : [],
          managementSettings: parsed.managementSettings,
        };
      }
    }
  } catch {
    // Fall back to fresh seed data if storage is unreadable
  }
  const seed = createSeedState();
  saveLocalState(seed);
  return seed;
}

export function saveLocalState(state: PortfolioState): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function resetLocalState(): PortfolioState {
  const seed = createSeedState();
  saveLocalState(seed);
  return seed;
}

function walletDocPayload(wallet: UserWallet, isCreate: boolean) {
  const base = {
    uid: wallet.uid,
    displayName: clip(wallet.displayName || 'Portfolio Owner', MAX_DISPLAY_NAME),
    availableBalanceCents: Math.max(0, Math.round(wallet.availableBalanceCents)),
    totalDepositedCents: Math.max(0, Math.round(wallet.totalDepositedCents)),
    totalWithdrawnCents: Math.max(0, Math.round(wallet.totalWithdrawnCents)),
    totalProfitSettledCents: Math.max(0, Math.round(wallet.totalProfitSettledCents)),
    updatedAt: serverTimestamp(),
  };
  return isCreate ? { ...base, createdAt: serverTimestamp() } : base;
}

function investmentDocPayload(pos: InvestmentPosition) {
  return {
    id: pos.id,
    ownerId: pos.ownerId,
    assetId: pos.assetId,
    assetTitle: clip(pos.assetTitle, MAX_ASSET_TITLE),
    category: pos.category,
    units: pos.units,
    unitPriceCents: pos.unitPriceCents,
    principalCents: pos.principalCents,
    returnRateBps: pos.returnRateBps,
    expectedProfitCents: pos.expectedProfitCents,
    expectedPayoutCents: pos.expectedPayoutCents,
    termDays: pos.termDays,
    durationMs: pos.durationMs,
    cycleMode: pos.cycleMode,
    startedAtMs: pos.startedAtMs,
    maturesAtMs: pos.maturesAtMs,
    status: pos.status,
    settledAtMs: pos.settledAtMs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function transactionDocPayload(tx: LedgerTransaction) {
  return {
    id: tx.id,
    ownerId: tx.ownerId,
    type: tx.type,
    amountCents: Math.max(1, Math.round(tx.amountCents)),
    balanceAfterCents: Math.max(0, Math.round(tx.balanceAfterCents)),
    referenceTitle: clip(tx.referenceTitle, MAX_REFERENCE_TITLE),
    investmentId: tx.investmentId || '',
    method: clip(tx.method || 'Wallet Balance', MAX_METHOD_LEN),
    createdAtMs: tx.createdAtMs,
    createdAt: serverTimestamp(),
  };
}

export async function loadOrCreateCloudState(
  uid: string,
  displayName: string
): Promise<PortfolioState> {
  const walletPath = `users/${uid}`;
  let walletSnap;
  try {
    walletSnap = await getDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, walletPath);
  }

  if (!walletSnap.exists()) {
    const seed = createSeedState(uid, clip(displayName || 'Portfolio Owner', MAX_DISPLAY_NAME));
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid), walletDocPayload(seed.wallet, true));
      for (const pos of seed.investments) {
        batch.set(
          doc(db, 'users', uid, 'investments', pos.id),
          investmentDocPayload(pos)
        );
      }
      for (const tx of seed.transactions) {
        batch.set(
          doc(db, 'users', uid, 'transactions', tx.id),
          transactionDocPayload(tx)
        );
      }
      for (const assetId of seed.watchlist) {
        batch.set(doc(db, 'users', uid, 'watchlist', assetId), {
          assetId,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return seed;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, walletPath);
    }
  }

  const walletData = walletSnap.data();
  // Previous app versions could write client-generated demo deposits,
  // balances, positions and ledger rows. None were provider-verified.
  // Until a server-owned ledger can reconcile them, do not display those
  // historical client records as real investor money or contract positions.
  const hasServerLedger = walletData.ledgerProjectionVersion === 1;
  const wallet: UserWallet = {
    uid,
    displayName: String(walletData.displayName ?? displayName),
    availableBalanceCents: hasServerLedger ? Math.max(0, Number(walletData.availableBalanceCents || 0)) : 0,
    totalDepositedCents: hasServerLedger ? Math.max(0, Number(walletData.totalDepositedCents || 0)) : 0,
    totalWithdrawnCents: hasServerLedger ? Math.max(0, Number(walletData.totalWithdrawnCents || 0)) : 0,
    totalProfitSettledCents: hasServerLedger ? Math.max(0, Number(walletData.totalProfitSettledCents || 0)) : 0,
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  const investments: InvestmentPosition[] = [];
  let transactions: LedgerTransaction[] = [];
  if (hasServerLedger) {
    const transactionPath = `users/${uid}/ledgerTransactions`;
    try {
      const transactionSnap = await getDocs(query(
        collection(db, 'users', uid, 'ledgerTransactions'),
        where('ownerId', '==', uid),
        limit(100)
      ));
      transactions = transactionSnap.docs
        .map((item) => item.data() as LedgerTransaction)
        .filter((item) => (item as LedgerTransaction & { ledgerSource?: string }).ledgerSource === 'server')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, transactionPath);
    }
  }

  let watchlist: string[] = [];
  const watchPath = `users/${uid}/watchlist`;
  try {
    const watchSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'watchlist'),
        where('ownerId', '==', uid),
        limit(50)
      )
    );
    watchlist = watchSnap.docs.map((d) => String(d.data().assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, watchPath);
  }

  return { wallet, investments, transactions, watchlist };
}

export async function commitWalletAndTransaction(
  uid: string,
  nextWallet: UserWallet,
  tx: LedgerTransaction
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      availableBalanceCents: nextWallet.availableBalanceCents,
      totalDepositedCents: nextWallet.totalDepositedCents,
      totalWithdrawnCents: nextWallet.totalWithdrawnCents,
      totalProfitSettledCents: nextWallet.totalProfitSettledCents,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'transactions', tx.id), transactionDocPayload(tx));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function commitPurchase(
  uid: string,
  nextWallet: UserWallet,
  pos: InvestmentPosition,
  tx: LedgerTransaction
): Promise<void> {
  const path = `users/${uid}/investments/${pos.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      availableBalanceCents: nextWallet.availableBalanceCents,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'investments', pos.id), investmentDocPayload(pos));
    batch.set(doc(db, 'users', uid, 'transactions', tx.id), transactionDocPayload(tx));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function commitSettlement(
  uid: string,
  nextWallet: UserWallet,
  posId: string,
  settledAtMs: number,
  tx: LedgerTransaction
): Promise<void> {
  const path = `users/${uid}/investments/${posId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      availableBalanceCents: nextWallet.availableBalanceCents,
      totalProfitSettledCents: nextWallet.totalProfitSettledCents,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'investments', posId), {
      status: 'settled',
      settledAtMs,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'transactions', tx.id), transactionDocPayload(tx));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function commitAcceleratePositions(
  uid: string,
  updates: Array<{ id: string; maturesAtMs: number }>
): Promise<void> {
  if (updates.length === 0) return;
  const path = `users/${uid}/investments`;
  try {
    const batch = writeBatch(db);
    for (const item of updates) {
      batch.update(doc(db, 'users', uid, 'investments', item.id), {
        maturesAtMs: item.maturesAtMs,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleCloudWatchlistItem(
  uid: string,
  assetId: string,
  shouldSave: boolean
): Promise<void> {
  const path = `users/${uid}/watchlist/${assetId}`;
  try {
    if (shouldSave) {
      await setDoc(doc(db, 'users', uid, 'watchlist', assetId), {
        assetId,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'users', uid, 'watchlist', assetId));
    }
  } catch (error) {
    handleFirestoreError(
      error,
      shouldSave ? OperationType.CREATE : OperationType.DELETE,
      path
    );
  }
}
