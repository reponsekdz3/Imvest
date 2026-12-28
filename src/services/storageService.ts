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
  const wallet: UserWallet = {
    uid,
    displayName: String(walletData.displayName ?? displayName),
    // Older app versions wrote a fictional sample portfolio to Firestore.
    // Neutralize that exact seed fingerprint; never treat it as customer money.
    availableBalanceCents:
      Number(walletData.availableBalanceCents) === 1_592_040 &&
      Number(walletData.totalDepositedCents) === 3_000_000 &&
      Number(walletData.totalProfitSettledCents) === 87_040
        ? 0
        : Number(walletData.availableBalanceCents ?? 0),
    totalDepositedCents:
      Number(walletData.availableBalanceCents) === 1_592_040 &&
      Number(walletData.totalDepositedCents) === 3_000_000 &&
      Number(walletData.totalProfitSettledCents) === 87_040
        ? 0
        : Number(walletData.totalDepositedCents ?? 0),
    totalWithdrawnCents: Number(walletData.totalWithdrawnCents ?? 0),
    totalProfitSettledCents:
      Number(walletData.availableBalanceCents) === 1_592_040 &&
      Number(walletData.totalDepositedCents) === 3_000_000 &&
      Number(walletData.totalProfitSettledCents) === 87_040
        ? 0
        : Number(walletData.totalProfitSettledCents ?? 0),
    createdAtMs: Date.now(),
    updatedAtMs: Date.now(),
  };

  let investments: InvestmentPosition[] = [];
  const invPath = `users/${uid}/investments`;
  try {
    const invSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'investments'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    investments = invSnap.docs
      .filter((d) => !d.id.startsWith('inv-seed-'))
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id),
          ownerId: String(data.ownerId),
          assetId: String(data.assetId),
          assetTitle: String(data.assetTitle),
          category: data.category,
          units: Number(data.units),
          unitPriceCents: Number(data.unitPriceCents),
          principalCents: Number(data.principalCents),
          returnRateBps: Number(data.returnRateBps),
          expectedProfitCents: Number(data.expectedProfitCents),
          expectedPayoutCents: Number(data.expectedPayoutCents),
          termDays: Number(data.termDays),
          durationMs: Number(data.durationMs),
          cycleMode: data.cycleMode,
          startedAtMs: Number(data.startedAtMs),
          maturesAtMs: Number(data.maturesAtMs),
          status: data.status,
          settledAtMs: Number(data.settledAtMs ?? 0),
        } as InvestmentPosition;
      })
      .sort((a, b) => b.startedAtMs - a.startedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, invPath);
  }

  let transactions: LedgerTransaction[] = [];
  const txPath = `users/${uid}/transactions`;
  try {
    const txSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'transactions'),
        where('ownerId', '==', uid),
        orderBy('createdAtMs', 'desc'),
        limit(100)
      )
    );
    transactions = txSnap.docs.filter((d) => !d.id.startsWith('tx-seed-')).map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        ownerId: String(data.ownerId),
        type: data.type,
        amountCents: Number(data.amountCents),
        balanceAfterCents: Number(data.balanceAfterCents),
        referenceTitle: String(data.referenceTitle),
        investmentId: String(data.investmentId ?? ''),
        method: String(data.method ?? 'Wallet Balance'),
        createdAtMs: Number(data.createdAtMs),
      } as LedgerTransaction;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txPath);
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
