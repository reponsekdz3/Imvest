import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, storage } from '../lib/firebase';
import type { AssetCategory, AssetPublicationStatus, ManagedAsset } from '../types';

const ASSETS_COLLECTION = 'assets';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

function assertAdmin() {
  if (!auth.currentUser) throw new Error('Sign in with an administrator account first.');
}

function safeAssetId(value: string) {
  const id = value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!id || id.length > 64) throw new Error('Asset code must produce a valid ID of 1–64 characters.');
  return id;
}

export async function listManagedAssets(isAdmin: boolean): Promise<ManagedAsset[]> {
  const assetsRef = collection(db, ASSETS_COLLECTION);
  const snapshot = await getDocs(
    isAdmin
      ? query(assetsRef, orderBy('updatedAtMs', 'desc'))
      : query(assetsRef, where('status', '==', 'published'))
  );
  return snapshot.docs.map((item) => item.data() as ManagedAsset).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function uploadManagedAssetImage(
  assetId: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<{ downloadUrl: string; storagePath: string }> {
  assertAdmin();
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Choose a JPG, PNG, WebP or AVIF image.');
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image must be smaller than 8 MB.');
  }
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const storagePath = `assets/${safeAssetId(assetId)}/cover.${extension}`;
  const task = uploadBytesResumable(ref(storage, storagePath), file, {
    contentType: file.type,
    customMetadata: { uploadedBy: auth.currentUser?.uid ?? '' },
  });
  const downloadUrl = await new Promise<string>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) => onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)),
      reject,
      async () => resolve(await getDownloadURL(task.snapshot.ref))
    );
  });
  return { downloadUrl, storagePath };
}

export async function saveManagedAsset(
  asset: ManagedAsset,
  previousStoragePath?: string
): Promise<void> {
  assertAdmin();
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Administrator session expired. Sign in again.');
  if (!asset.imageUrl || !asset.imageStoragePath) {
    throw new Error('Upload an asset image before saving this listing.');
  }
  if (!Number.isSafeInteger(asset.unitPriceCents) || asset.unitPriceCents <= 0) {
    throw new Error('Enter a valid asset price.');
  }
  if (!Number.isInteger(asset.returnRateBps) || asset.returnRateBps < 1 || asset.returnRateBps > 10000) {
    throw new Error('Profit target must be between 0.01% and 100%.');
  }
  if (!Number.isInteger(asset.termDays) || asset.termDays < 1 || asset.termDays > 1825) {
    throw new Error('Term must be between 1 and 1,825 days.');
  }
  const requestedStatus = asset.status;
  await setDoc(doc(db, ASSETS_COLLECTION, asset.id), {
    ...asset,
    status: requestedStatus === 'published' ? 'draft' : requestedStatus,
    createdBy: asset.createdBy || currentUser.uid,
    updatedAtMs: Date.now(),
    updatedAt: serverTimestamp(),
    ...(asset.createdAtMs ? {} : { createdAt: serverTimestamp() }),
  }, { merge: true });
  if (requestedStatus === 'published') {
    const token = await currentUser.getIdToken();
    const response = await fetch('/api/admin/assets/' + encodeURIComponent(asset.id) + '/publish', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
    });
    const result = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) throw new Error(result.error || 'Asset publication was blocked by due-diligence checks.');
  }
  if (previousStoragePath && previousStoragePath !== asset.imageStoragePath) {
    await deleteObject(ref(storage, previousStoragePath)).catch(() => undefined);
  }
}

export async function removeManagedAsset(asset: ManagedAsset): Promise<void> {
  assertAdmin();
  await deleteDoc(doc(db, ASSETS_COLLECTION, asset.id));
  if (asset.imageStoragePath) {
    await deleteObject(ref(storage, asset.imageStoragePath)).catch(() => undefined);
  }
}

export function makeManagedAsset(input: {
  id: string;
  title: string;
  code: string;
  category: AssetCategory;
  unitPriceCents: number;
  returnRateBps: number;
  minReturnBps: number;
  termDays: number;
  availableUnits: number;
  totalUnits: number;
  operatorRegion: string;
  riskTier: 'Conservative' | 'Balanced' | 'Growth';
  summary: string;
  imageUrl: string;
  imageStoragePath: string;
  status: AssetPublicationStatus;
  createdBy: string;
  createdAtMs?: number;
}): ManagedAsset {
  const now = Date.now();
  const priceDollars = input.unitPriceCents / 100;
  return {
    ...input,
    priceChange30dPct: 0,
    expressSeconds: 0,
    offeringWindowHours: 0,
    utilizationPct: 0,
    payoutSchedule: 'Indicative target only — contractual cashflows not verified',
    highlights: ['Administrator-managed listing', 'Terms subject to due diligence and approval'],
    specs: [
      { label: 'Listing code', value: input.code },
      { label: 'Asset location', value: input.operatorRegion },
      { label: 'Contract term', value: `${input.termDays} days` },
      { label: 'Available units', value: String(input.availableUnits) },
    ],
    priceHistory: [{ label: 'Listed', priceDollars, yieldPct: input.returnRateBps / 100 }],
    createdAtMs: input.createdAtMs ?? now,
    updatedAtMs: now,
  };
}

export type DiligenceEvidenceType =
  | 'ownership'
  | 'operator_agreement'
  | 'insurance'
  | 'valuation'
  | 'financial_model'
  | 'legal_review';

export async function uploadDiligenceEvidence(
  assetId: string,
  type: DiligenceEvidenceType,
  file: File,
  onProgress: (percent: number) => void
): Promise<{ storagePath: string; sha256: string }> {
  assertAdmin();
  const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) throw new Error('Due-diligence evidence must be a PDF, JPG, PNG or WebP file.');
  if (file.size <= 0 || file.size > 20 * 1024 * 1024) throw new Error('Each evidence file must be between 1 byte and 20 MB.');
  if (!globalThis.crypto?.subtle) throw new Error('Secure SHA-256 hashing is unavailable in this browser.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const extension = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = 'private-diligence/' + safeAssetId(assetId) + '/' + type + '-' + globalThis.crypto.randomUUID() + '.' + extension;
  const task = uploadBytesResumable(ref(storage, storagePath), file, {
    contentType: file.type,
    customMetadata: { sha256, evidenceType: type, uploadedBy: auth.currentUser?.uid ?? '' },
  });
  await new Promise<void>((resolve, reject) => {
    task.on('state_changed',
      (snapshot) => onProgress(Math.round(snapshot.bytesTransferred / snapshot.totalBytes * 100)),
      reject,
      () => resolve()
    );
  });
  return { storagePath, sha256 };
}

export async function getDiligenceEvidenceUrl(storagePath: string): Promise<string> {
  assertAdmin();
  if (!storagePath.startsWith('private-diligence/')) throw new Error('Invalid private evidence path.');
  return getDownloadURL(ref(storage, storagePath));
}
