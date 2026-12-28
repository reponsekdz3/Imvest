import { useMemo, useState } from 'react';
import { AssetVerificationPanel } from './AssetVerificationPanel';
import {
  ImagePlus, LoaderCircle, Pencil, Plus, Save,
  Search, ShieldCheck, Trash2, UploadCloud, X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { makeManagedAsset, removeManagedAsset, saveManagedAsset, uploadManagedAssetImage } from '../services/assetManagementService';
import type { AssetCategory, AssetPublicationStatus, ManagedAsset } from '../types';

interface AssetAdminPanelProps {
  assets: ManagedAsset[];
  loading: boolean;
  onChanged: () => Promise<void>;
}

const CATEGORIES: Array<{ value: AssetCategory; label: string }> = [
  { value: 'electronics', label: 'Electronics & compute' },
  { value: 'drilling', label: 'Heavy machinery' },
  { value: 'vehicles', label: 'Luxury & fleet vehicles' },
  { value: 'energy', label: 'Energy & infrastructure' },
  { value: 'industrial', label: 'Industrial equipment' },
];

const blank = {
  title: '', code: '', category: 'electronics' as AssetCategory,
  price: '1000', profit: '10', minimumProfit: '5', termDays: '90',
  available: '1', total: '1', region: 'Kigali, Rwanda',
  risk: 'Balanced' as 'Conservative' | 'Balanced' | 'Growth',
  summary: '', status: 'draft' as AssetPublicationStatus,
};

function slug(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
}

export function AssetAdminPanel({ assets, loading, onChanged }: AssetAdminPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(blank);
  const [file, setFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | AssetPublicationStatus>('all');

  const filtered = useMemo(() => assets.filter((asset) => {
    const matchesSearch = `${asset.title} ${asset.code} ${asset.operatorRegion}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (filter === 'all' || asset.status === filter);
  }), [assets, search, filter]);

  const reset = () => {
    setEditingId(null);
    setForm(blank);
    setFile(null);
    setImagePreview('');
    setProgress(0);
    setError('');
    setNotice('');
  };

  const edit = (asset: ManagedAsset) => {
    setEditingId(asset.id);
    setForm({
      title: asset.title, code: asset.code, category: asset.category,
      price: (asset.unitPriceCents / 100).toString(),
      profit: (asset.returnRateBps / 100).toString(),
      minimumProfit: (asset.minReturnBps / 100).toString(),
      termDays: String(asset.termDays), available: String(asset.availableUnits),
      total: String(asset.totalUnits), region: asset.operatorRegion,
      risk: asset.riskTier, summary: asset.summary, status: asset.status,
    });
    setFile(null);
    setImagePreview(asset.imageUrl || '');
    setError('');
    setNotice('');
    document.getElementById('imvest-asset-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const selectFile = (next: File | null) => {
    setFile(next);
    if (next) setImagePreview(URL.createObjectURL(next));
    else if (!editingId) setImagePreview('');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const id = editingId || slug(form.code || form.title);
    const price = Number(form.price);
    const profit = Number(form.profit);
    const minimum = Number(form.minimumProfit);
    const term = Number(form.termDays);
    const available = Number(form.available);
    const total = Number(form.total);
    if (!id || !form.title.trim() || !form.code.trim()) return setError('Enter an asset name and unique asset code.');
    if (!editingId && assets.some((asset) => asset.id === id)) return setError('That asset code already exists. Choose a unique code.');
    if (![price, profit, minimum, term, available, total].every(Number.isFinite)) return setError('Check all numeric fields.');
    if (price <= 0 || profit <= 0 || profit > 100 || minimum < 0 || minimum > profit) return setError('Price must be positive; profit target must be 0.01–100% and minimum must not exceed it.');
    if (!Number.isInteger(term) || term < 1 || term > 1825 || !Number.isInteger(total) || total < 1 || !Number.isInteger(available) || available < 0 || available > total) return setError('Check term and inventory. Available units cannot exceed total units.');
    if (!file && !editingId) return setError('Upload a real image from your device before saving.');
    const existing = assets.find((asset) => asset.id === editingId);
    if (form.status === 'published' && !(file || existing?.imageUrl)) return setError('Upload a cover image before publishing.');

    setBusy(true);
    try {
      let imageUrl = existing?.imageUrl || '';
      let imageStoragePath = existing?.imageStoragePath || '';
      if (file) {
        const uploaded = await uploadManagedAssetImage(id, file, setProgress);
        imageUrl = uploaded.downloadUrl;
        imageStoragePath = uploaded.storagePath;
      }
      const asset = makeManagedAsset({
        id, title: form.title.trim(), code: form.code.trim().toUpperCase(),
        category: form.category, unitPriceCents: Math.round(price * 100),
        returnRateBps: Math.round(profit * 100), minReturnBps: Math.round(minimum * 100),
        termDays: term, availableUnits: available, totalUnits: total,
        operatorRegion: form.region.trim(), riskTier: form.risk,
        summary: form.summary.trim(), imageUrl, imageStoragePath,
        status: form.status, createdBy: existing?.createdBy || auth.currentUser?.uid || '',
        createdAtMs: existing?.createdAtMs,
      });
      await saveManagedAsset(asset, existing?.imageStoragePath);
      await onChanged();
      setNotice(form.status === 'published' ? 'Asset saved and published to the marketplace.' : 'Asset saved as a draft.');
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this asset.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const remove = async (asset: ManagedAsset) => {
    if (!window.confirm(`Permanently delete “${asset.title}” and its uploaded image?`)) return;
    setBusy(true);
    setError('');
    try {
      await removeManagedAsset(asset);
      await onChanged();
      if (editingId === asset.id) reset();
      setNotice('Asset and stored image deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this asset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-5 rounded-2xl border border-[#E9D1C3] bg-[#FFFCFA] p-4 sm:p-6 shadow-[0_10px_30px_rgba(76,37,18,.05)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#8F2F12] text-white"><ShieldCheck className="h-5 w-5" /></span>
          <div>
            <div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-[#28170F]">Asset administration</h2><span className="rounded-full bg-[#FCE9DE] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#8F2F12]">Admin access</span></div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#806A5E]">Create, price, publish and maintain marketplace listings. Profit rates are administrator-entered targets, not guaranteed returns or proof of asset cashflows.</p>
          </div>
        </div>
        <button type="button" onClick={() => { reset(); document.getElementById('imvest-asset-editor')?.scrollIntoView({ behavior: 'smooth' }); }} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#8F2F12] px-4 text-xs font-bold text-white hover:bg-[#74250E]"><Plus className="h-4 w-4" /> Add asset</button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['All assets', assets.length],
          ['Published', assets.filter((a) => a.status === 'published').length],
          ['Drafts', assets.filter((a) => a.status === 'draft').length],
          ['Archived', assets.filter((a) => a.status === 'archived').length],
        ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-[#F0E2DA] bg-white p-3"><p className="text-[10px] font-semibold uppercase tracking-wide text-[#8A776D]">{label}</p><p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#28170F]">{value}</p></div>)}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px]">
        <label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9A8174]" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search asset name, code or region" className="min-h-11 w-full rounded-xl border border-[#E8DCD4] bg-white pl-9 pr-3 text-sm outline-none focus:border-[#A64B2A]" /></label>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="min-h-11 rounded-xl border border-[#E8DCD4] bg-white px-3 text-sm outline-none focus:border-[#A64B2A]"><option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option><option value="archived">Archived</option></select>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {loading ? <div className="col-span-full rounded-xl bg-white p-8 text-center text-sm text-[#806A5E]">Loading assets from Firestore…</div> : filtered.length === 0 ? <div className="col-span-full rounded-xl border border-dashed border-[#E8DCD4] bg-white p-8 text-center text-sm text-[#806A5E]">No administrator-managed assets yet. Create your first listing below.</div> : filtered.map((asset) => <article key={asset.id} className="flex min-w-0 gap-3 rounded-xl border border-[#EEE1DA] bg-white p-3">
          {asset.imageUrl ? <img src={asset.imageUrl} alt={asset.title} className="h-24 w-28 shrink-0 rounded-lg bg-[#F5EEE9] object-cover" /> : <div className="flex h-24 w-28 shrink-0 items-center justify-center rounded-lg bg-[#F5EEE9] text-[#A58A7C]"><ImagePlus /></div>}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="truncate text-sm font-bold text-[#28170F]">{asset.title}</h3><p className="mt-0.5 text-[10px] font-mono text-[#8A776D]">{asset.code} · {asset.category}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase ${asset.status === 'published' ? 'bg-[#E9F6EF] text-[#176B42]' : asset.status === 'draft' ? 'bg-[#FFF2E8] text-[#9A421E]' : 'bg-[#F1F0EF] text-[#68615C]'}`}>{asset.status}</span></div>
            <p className="mt-2 text-xs font-bold text-[#8F2F12]">${(asset.unitPriceCents / 100).toLocaleString()} · {asset.returnRateBps / 100}% target</p>
            <p className="mt-1 text-[10px] text-[#8A776D]">{asset.termDays} days · {asset.availableUnits}/{asset.totalUnits} available</p>
            <div className="mt-2 flex gap-2"><button type="button" disabled={busy} onClick={() => edit(asset)} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#E8DCD4] px-2.5 text-[10px] font-bold text-[#63331F] hover:bg-[#FFF7F2]"><Pencil className="h-3 w-3" /> Edit</button><button type="button" disabled={busy} onClick={() => void remove(asset)} className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#F1D8D5] px-2.5 text-[10px] font-bold text-[#A12D24] hover:bg-[#FFF5F4]"><Trash2 className="h-3 w-3" /> Delete</button></div>
          </div>
        </article>)}
      </div>

      <AssetVerificationPanel assets={assets} />

      <form id="imvest-asset-editor" onSubmit={save} className="scroll-mt-24 space-y-4 rounded-xl border border-[#E8DCD4] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3"><div><h3 className="font-display text-base font-bold text-[#28170F]">{editingId ? 'Edit asset listing' : 'Create new asset'}</h3><p className="mt-1 text-[11px] text-[#806A5E]">All price and rate fields are stored as integer minor units / basis points.</p></div>{editingId && <button type="button" onClick={reset} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8DCD4] text-[#806A5E]" aria-label="Cancel editing"><X className="h-4 w-4" /></button>}</div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 sm:col-span-2"><span className="text-[11px] font-semibold text-[#5F463A]">Asset title *</span><input required maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Kigali commercial solar system" className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Unique asset code *</span><input required maxLength={64} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="E.G. ENR-001" disabled={Boolean(editingId)} className="admin-input disabled:bg-[#F4F0ED]" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Category *</span><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as AssetCategory })} className="admin-input">{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Asset price (USD) *</span><input required type="number" min="0.01" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Target profit rate (%) *</span><input required type="number" min="0.01" max="100" step="0.01" value={form.profit} onChange={(e) => setForm({ ...form, profit: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Minimum target (%)</span><input required type="number" min="0" max="100" step="0.01" value={form.minimumProfit} onChange={(e) => setForm({ ...form, minimumProfit: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Term (days) *</span><input required type="number" min="1" max="1825" step="1" value={form.termDays} onChange={(e) => setForm({ ...form, termDays: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Available units *</span><input required type="number" min="0" step="1" value={form.available} onChange={(e) => setForm({ ...form, available: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Total units *</span><input required type="number" min="1" step="1" value={form.total} onChange={(e) => setForm({ ...form, total: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Asset location / operator</span><input maxLength={120} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} className="admin-input" /></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Risk classification</span><select value={form.risk} onChange={(e) => setForm({ ...form, risk: e.target.value as typeof form.risk })} className="admin-input"><option>Conservative</option><option>Balanced</option><option>Growth</option></select></label>
          <label className="space-y-1"><span className="text-[11px] font-semibold text-[#5F463A]">Publication status</span><select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as AssetPublicationStatus })} className="admin-input"><option value="draft">Draft — admin only</option><option value="published">Published — marketplace</option><option value="archived">Archived — hidden</option></select></label>
          <label className="space-y-1 sm:col-span-2 lg:col-span-3"><span className="text-[11px] font-semibold text-[#5F463A]">Asset description *</span><textarea required minLength={10} maxLength={1200} rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="Describe the physical asset, its use and operator context…" className="admin-input resize-y" /></label>
        </div>

        <div className="rounded-xl border border-dashed border-[#DCC4B6] bg-[#FFFAF7] p-3 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {imagePreview ? <img src={imagePreview} alt="Selected asset cover preview" className="h-28 w-full rounded-lg bg-white object-cover sm:w-44" /> : <div className="flex h-28 w-full items-center justify-center rounded-lg bg-[#F5EDE7] text-[#A67E69] sm:w-44"><ImagePlus className="h-8 w-8" /></div>}
            <div className="min-w-0 flex-1"><p className="text-sm font-bold text-[#422719]">Asset cover image *</p><p className="mt-1 text-[11px] leading-relaxed text-[#806A5E]">Choose a JPG, PNG, WebP or AVIF file from this device. Max 8 MB. The original file is uploaded to protected Firebase Storage; no image URL field is accepted.</p><label className="mt-3 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#E3CDBF] bg-white px-3 text-xs font-bold text-[#7A351A] hover:bg-[#FFF2E9]"><UploadCloud className="h-4 w-4" /> Choose local image<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => selectFile(e.target.files?.[0] ?? null)} /></label>{file && <p className="mt-2 truncate text-[10px] text-[#806A5E]">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>}</div>
          </div>
          {busy && file && <div className="mt-3"><div className="mb-1 flex justify-between text-[10px] font-semibold text-[#8F2F12]"><span>Uploading image</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-[#F1E3DA]"><div className="h-full rounded-full bg-[#8F2F12] transition-all" style={{ width: `${progress}%` }} /></div></div>}
        </div>

        {error && <p role="alert" className="rounded-lg border border-[#F0C9C4] bg-[#FFF5F4] px-3 py-2 text-xs text-[#A12D24]">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-[#CDE9D8] bg-[#F0FAF4] px-3 py-2 text-xs text-[#176B42]">{notice}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" onClick={reset} disabled={busy} className="min-h-10 rounded-lg border border-[#E8DCD4] px-4 text-xs font-bold text-[#6E625B]">Clear form</button><button type="submit" disabled={busy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#8F2F12] px-5 text-xs font-bold text-white hover:bg-[#74250E] disabled:opacity-60">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{busy ? 'Saving asset…' : editingId ? 'Save changes' : 'Create asset'}</button></div>
      </form>
      <p className="text-[10px] leading-relaxed text-[#927E72]">Only accounts carrying the Firebase custom claim <code>admin: true</code> can access this workspace or write asset records and images. Publishing is blocked until the six-document due-diligence case is approved by two different administrators. Approval still does not replace legal title verification or regulatory authorization.</p>
    </section>
  );
}
