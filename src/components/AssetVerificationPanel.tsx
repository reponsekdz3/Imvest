import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ExternalLink, FileText, LoaderCircle, RefreshCw, ShieldAlert, UploadCloud } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  getDiligenceEvidenceUrl,
  uploadDiligenceEvidence,
  type DiligenceEvidenceType,
} from '../services/assetManagementService';
import type { ManagedAsset } from '../types';

const EVIDENCE_TYPES: Array<{ value: DiligenceEvidenceType; label: string; description: string }> = [
  { value: 'ownership', label: 'Asset ownership / title', description: 'Title, registration, ownership chain or legally equivalent evidence.' },
  { value: 'operator_agreement', label: 'Operator agreement', description: 'Executed operating, lease, concession or service agreement.' },
  { value: 'insurance', label: 'Insurance', description: 'Current policy, coverage limits, exclusions and beneficiary.' },
  { value: 'valuation', label: 'Independent valuation', description: 'Dated valuation and the qualified valuer’s details.' },
  { value: 'financial_model', label: 'Cashflow and financial model', description: 'Source data, assumptions, costs, reserves and downside cases.' },
  { value: 'legal_review', label: 'Legal / regulatory review', description: 'Country-specific counsel review and required approvals.' },
];
type EvidenceFile = { type: DiligenceEvidenceType; storagePath: string; sha256: string; size?: number; contentType?: string };
type Review = { uid: string; decision: string; notes?: string; reviewedAtMs: number };
type VerificationCase = {
  assetId: string; status: string; revision: number; submittedBy: string; stale?: boolean;
  evidence: EvidenceFile[]; approvals: Review[]; approvalCount: number; submittedAtMs: number;
};
const emptyFiles = (): Record<DiligenceEvidenceType, File | null> => ({
  ownership: null, operator_agreement: null, insurance: null, valuation: null, financial_model: null, legal_review: null,
});
const checklistLabels: Array<{ key: string; label: string }> = [
  { key: 'ownershipConfirmed', label: 'Ownership and title evidence checked' },
  { key: 'operatorAgreementConfirmed', label: 'Operator agreement and counterparties checked' },
  { key: 'insuranceConfirmed', label: 'Insurance scope and validity checked' },
  { key: 'valuationReviewed', label: 'Independent valuation reviewed' },
  { key: 'financialModelReviewed', label: 'Cashflow model and downside assumptions reviewed' },
  { key: 'legalReviewConfirmed', label: 'Legal and jurisdiction review confirmed' },
];

async function adminFetch(url: string, init: RequestInit = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with an administrator account first.');
  const token = await user.getIdToken();
  const response = await fetch(url, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: 'Bearer ' + token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(String(payload.error || 'Administrator request failed.'));
  return payload;
}

export function AssetVerificationPanel({ assets }: { assets: ManagedAsset[] }) {
  const [assetId, setAssetId] = useState(assets[0]?.id || '');
  const [files, setFiles] = useState<Record<DiligenceEvidenceType, File | null>>(emptyFiles);
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [record, setRecord] = useState<VerificationCase | null>(null);
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!assetId && assets[0]) setAssetId(assets[0].id);
  }, [assetId, assets]);

  const loadCase = async () => {
    if (!assetId) return;
    setError('');
    try {
      const payload = await adminFetch('/api/admin/assets/' + encodeURIComponent(assetId) + '/verification-case');
      const next = payload as unknown as VerificationCase;
      setRecord(next);
      const urls: Record<string, string> = {};
      await Promise.all((next.evidence || []).map(async (item) => {
        try { urls[item.type] = await getDiligenceEvidenceUrl(item.storagePath); } catch { /* private evidence may have been removed */ }
      }));
      setEvidenceUrls(urls);
    } catch (err) {
      setRecord(null);
      setEvidenceUrls({});
      if (err instanceof Error && !err.message.toLowerCase().includes('not found')) setError(err.message);
    }
  };

  useEffect(() => {
    let active = true;
    if (assetId) {
      void adminFetch('/api/admin/assets/' + encodeURIComponent(assetId) + '/verification-case')
        .then(async (payload) => {
          if (!active) return;
          const next = payload as unknown as VerificationCase;
          setRecord(next);
          const urls: Record<string, string> = {};
          await Promise.all((next.evidence || []).map(async (item) => {
            try { urls[item.type] = await getDiligenceEvidenceUrl(item.storagePath); } catch { /* removed evidence */ }
          }));
          if (active) setEvidenceUrls(urls);
        })
        .catch(() => { if (active) { setRecord(null); setEvidenceUrls({}); } });
    } else { setRecord(null); setEvidenceUrls({}); }
    return () => { active = false; };
  }, [assetId]);

  const submitEvidence = async () => {
    if (!assetId || EVIDENCE_TYPES.some((item) => !files[item.value])) {
      setError('Choose all six required evidence documents before submitting.');
      return;
    }
    setBusy(true); setProgress(0); setError(''); setNotice('');
    try {
      const uploaded: EvidenceFile[] = [];
      for (let i = 0; i < EVIDENCE_TYPES.length; i += 1) {
        const item = EVIDENCE_TYPES[i];
        const file = files[item.value];
        if (!file) throw new Error('Missing ' + item.label + ' document.');
        const result = await uploadDiligenceEvidence(assetId, item.value, file, (part) => {
          setProgress(Math.round(((i + part / 100) / EVIDENCE_TYPES.length) * 100));
        });
        uploaded.push({ type: item.value, ...result });
      }
      await adminFetch('/api/admin/assets/' + encodeURIComponent(assetId) + '/verification-case', {
        method: 'POST', body: JSON.stringify({ evidence: uploaded }),
      });
      setFiles(emptyFiles());
      setNotice('Evidence uploaded and submitted. Two different administrators must now review it.');
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit due-diligence evidence.');
    } finally { setBusy(false); setProgress(0); }
  };

  const review = async (decision: 'approve' | 'reject') => {
    if (!assetId) return;
    if (decision === 'approve' && checklistLabels.some((item) => checklist[item.key] !== true)) {
      setError('Confirm every review item before approving.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      await adminFetch('/api/admin/assets/' + encodeURIComponent(assetId) + '/verification-review', {
        method: 'POST',
        body: JSON.stringify({ decision, checklist, notes }),
      });
      setNotice(decision === 'approve' ? 'Independent review recorded.' : 'Due-diligence case rejected.');
      setChecklist({}); setNotes('');
      await loadCase();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review could not be submitted.');
    } finally { setBusy(false); }
  };

  const currentUid = auth.currentUser?.uid || '';
  const alreadyReviewed = Boolean(record?.approvals?.some((item) => item.uid === currentUid));
  const canReview = Boolean(record && ['submitted', 'reviewing'].includes(record.status)
    && record.submittedBy !== currentUid && !alreadyReviewed && record.approvalCount < 2);

  return (
    <section className="space-y-4 rounded-2xl border border-[#E9D1C3] bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1E8] text-[#8F2F12]"><ClipboardCheck className="h-5 w-5" /></span>
          <div><h3 className="font-display text-base font-bold text-[#28170F]">Asset due diligence and verification</h3>
            <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-[#806A5E]">Six private evidence files, integrity checks and two-person review are required before a listing can be published. Review approval is not a legal title guarantee.</p></div>
        </div>
        <button type="button" onClick={() => void loadCase()} disabled={!assetId || busy} className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#E8DCD4] px-3 text-[11px] font-bold text-[#63331F]"><RefreshCw className="h-3.5 w-3.5" /> Refresh case</button>
      </div>

      <label className="block space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Asset to verify</span>
        <select value={assetId} onChange={(event) => setAssetId(event.target.value)} className="admin-input">
          {assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.title} · {asset.code}</option>)}
        </select>
      </label>

      {record && !record.stale ? (
        <div className="space-y-3 rounded-xl border border-[#E8DCD4] bg-[#FFFCFA] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="text-xs font-bold text-[#28170F]">Case revision {record.revision}</p><p className="mt-1 text-[10px] text-[#806A5E]">Submitted by {record.submittedBy}</p></div>
            <span className="rounded-full bg-[#FFF1E8] px-2.5 py-1 text-[10px] font-bold uppercase text-[#8F2F12]">{record.status} · {record.approvalCount}/2 approvals</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(record.evidence || []).map((item) => <div key={item.type} className="flex items-center justify-between gap-2 rounded-lg border border-[#EEE1DA] bg-white p-2.5">
              <div className="min-w-0"><p className="truncate text-[11px] font-bold text-[#422719]">{EVIDENCE_TYPES.find((x) => x.value === item.type)?.label || item.type}</p><p className="truncate font-mono text-[9px] text-[#927E72]">{item.sha256}</p></div>
              {evidenceUrls[item.type] ? <a href={evidenceUrls[item.type]} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-[#8F2F12]">Open <ExternalLink className="h-3 w-3" /></a> : <FileText className="h-4 w-4 shrink-0 text-[#A58A7C]" />}
            </div>)}
          </div>
          <div className="space-y-1">
            {(record.approvals || []).map((item, index) => <p key={item.uid + index} className="text-[10px] text-[#806A5E]">Reviewer {index + 1}: {item.decision} · {item.uid}</p>)}
          </div>
          {canReview && <div className="space-y-3 border-t border-[#E8DCD4] pt-3">
            <p className="text-xs font-bold text-[#28170F]">Independent reviewer checklist</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {checklistLabels.map((item) => <label key={item.key} className="flex items-start gap-2 text-[11px] text-[#5F463A]"><input type="checkbox" checked={Boolean(checklist[item.key])} onChange={(event) => setChecklist((old) => ({ ...old, [item.key]: event.target.checked }))} className="mt-0.5 accent-[#8F2F12]" />{item.label}</label>)}
            </div>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} maxLength={1200} placeholder="Review notes and any unresolved risks…" className="admin-input resize-y" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void review('approve')} disabled={busy} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#176B42] px-3 text-[11px] font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> Approve checklist</button>
              <button type="button" onClick={() => void review('reject')} disabled={busy} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-[#F1D8D5] px-3 text-[11px] font-bold text-[#A12D24] disabled:opacity-50"><ShieldAlert className="h-4 w-4" /> Reject case</button>
            </div>
            {record.submittedBy === currentUid && <p className="text-[10px] text-[#927E72]">The submitter cannot approve their own case. A different administrator must review it.</p>}
            {alreadyReviewed && <p className="text-[10px] text-[#927E72]">You have already submitted a review for this case. A different administrator is required.</p>}
          </div>}
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-dashed border-[#DCC4B6] bg-[#FFFAF7] p-3">
          {record?.stale && <p className="rounded-lg border border-[#EBC9B7] bg-[#FFF1E8] px-3 py-2 text-[11px] text-[#8F2F12]">Asset terms changed after the previous approval. Submit fresh evidence for a new independent review.</p>}
          <p className="text-xs font-bold text-[#422719]">Submit evidence for independent review</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EVIDENCE_TYPES.map((item) => <label key={item.value} className="space-y-1 rounded-lg border border-[#E8DCD4] bg-white p-3">
              <span className="block text-[11px] font-bold text-[#5F463A]">{item.label}</span>
              <span className="block min-h-8 text-[10px] leading-relaxed text-[#927E72]">{item.description}</span>
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={busy || !assetId} onChange={(event) => setFiles((old) => ({ ...old, [item.value]: event.target.files?.[0] || null }))} className="block w-full text-[10px] text-[#806A5E] file:mr-2 file:rounded-md file:border-0 file:bg-[#FFF1E8] file:px-2 file:py-1.5 file:text-[10px] file:font-bold file:text-[#8F2F12]" />
              {files[item.value] && <p className="truncate text-[9px] text-[#176B42]">{files[item.value]?.name}</p>}
            </label>)}
          </div>
          {busy && <div className="space-y-1"><div className="flex justify-between text-[10px] font-bold text-[#8F2F12]"><span>Uploading and verifying private evidence</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#F1E3DA]"><div className="h-full rounded-full bg-[#8F2F12]" style={{ width: progress + '%' }} /></div></div>}
          <button type="button" onClick={() => void submitEvidence()} disabled={busy || !assetId || EVIDENCE_TYPES.some((item) => !files[item.value])} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#8F2F12] px-4 text-xs font-bold text-white disabled:opacity-50"><UploadCloud className="h-4 w-4" /> Submit six evidence files</button>
        </div>
      )}
      {busy && !progress && <p className="inline-flex items-center gap-2 text-[10px] text-[#806A5E]"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Saving secure review…</p>}
      {error && <p role="alert" className="rounded-lg border border-[#F0C9C4] bg-[#FFF5F4] px-3 py-2 text-xs text-[#A12D24]">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-[#CDE9D8] bg-[#F0FAF4] px-3 py-2 text-xs text-[#176B42]">{notice}</p>}
    </section>
  );
}
