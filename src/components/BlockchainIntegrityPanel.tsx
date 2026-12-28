import { useEffect, useState } from 'react';
import { Activity, CheckCircle2, ExternalLink, Fingerprint, Link2, LockKeyhole, RefreshCw, ShieldAlert, ShieldCheck, Wallet } from 'lucide-react';
import type { CatalogAsset } from '../types';
import { anchorAssetProof, connectProofWallet, fetchChainStatus, verifyAssetProof, type ChainStatus, type ConnectedProofWallet } from '../services/blockchainService';

export function BlockchainIntegrityPanel({ assets, isAdmin }: { assets: CatalogAsset[]; isAdmin: boolean }) {
  const [status, setStatus] = useState<ChainStatus | null>(null);
  const [wallet, setWallet] = useState<ConnectedProofWallet | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [proofs, setProofs] = useState<Record<string, 'verified' | 'missing'>>({});
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    let active = true;
    void fetchChainStatus().then((next) => { if (active) setStatus(next); });
    return () => { active = false; };
  }, []);

  const connect = async () => {
    if (!status) return;
    setNotice(null);
    try {
      const next = await connectProofWallet(status);
      setWallet(next);
      setNotice({ text: 'Wallet connected. The registry contract still enforces owner authorization for writes.', tone: 'success' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Wallet connection failed.', tone: 'error' });
    }
  };
  const verify = async (asset: CatalogAsset) => {
    if (!status) return;
    setBusyId(asset.id); setNotice(null);
    try {
      const result = await verifyAssetProof(asset, status);
      setProofs((old) => ({ ...old, [asset.id]: result.verified ? 'verified' : 'missing' }));
      setNotice({ text: result.verified
        ? 'The current asset record hash matches the immutable on-chain proof.'
        : 'No matching proof exists for this exact asset record version.', tone: result.verified ? 'success' : 'error' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Proof verification failed.', tone: 'error' });
    } finally { setBusyId(null); }
  };
  const anchor = async (asset: CatalogAsset) => {
    if (!status || !wallet) return;
    setBusyId(asset.id); setNotice(null);
    try {
      const result = await anchorAssetProof(asset, status, wallet);
      const link = status.explorerBaseUrl ? status.explorerBaseUrl.replace(/\/$/, '') + '/tx/' + result.transactionHash : result.transactionHash;
      setProofs((old) => ({ ...old, [asset.id]: 'missing' }));
      setNotice({ text: 'Transaction submitted. Confirm it on the network, then verify again. Transaction: ' + link, tone: 'success' });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'Proof transaction failed.', tone: 'error' });
    } finally { setBusyId(null); }
  };

  return <section className="overflow-hidden rounded-[24px] border border-[#E8DED7] bg-white shadow-[0_14px_40px_rgba(57,30,18,.05)]">
    <div className="flex flex-col gap-4 border-b border-[#F0E8E3] bg-[linear-gradient(115deg,#FFFAF6_0%,#FFFFFF_62%,#FFF2E9_100%)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#8F2F12] text-white"><Fingerprint className="h-5 w-5" /></span><div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-[#A35A3C]">Blockchain integrity layer</p><h2 className="mt-1 text-lg font-extrabold tracking-tight text-[#241810]">Verifiable asset records</h2><p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#806A5E]">SHA-256 fingerprints are anchored on-chain. This proves a record version existed; it does not prove legal ownership or financial performance.</p></div></div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" onClick={() => { setRefreshingStatus(true); void fetchChainStatus(true).then(setStatus).finally(() => setRefreshingStatus(false)); }} disabled={refreshingStatus} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#E2C8BA] bg-white px-3.5 text-xs font-bold text-[#77351D] disabled:opacity-50"><RefreshCw className={"h-3.5 w-3.5 " + (refreshingStatus ? "animate-spin" : "")} />{refreshingStatus ? "Checking…" : "Refresh network"}</button>
        {status?.ready && <button type="button" onClick={() => void connect()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#E2C8BA] bg-white px-3.5 text-xs font-bold text-[#77351D]"><Wallet className="h-4 w-4" />{wallet ? wallet.address.slice(0, 6) + '…' + wallet.address.slice(-4) : 'Connect proof wallet'}</button>}
      </div>
    </div>
    <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6">
      <div className="rounded-2xl border border-[#EFE6E0] bg-[#FFFCFA] p-4"><div className="flex items-center gap-2 text-[#8F2F12]"><Link2 className="h-4 w-4" /><span className="text-[11px] font-bold">Network</span></div><p className="mt-2 text-sm font-extrabold text-[#2A1C15]">{status?.networkName ?? 'Checking…'}</p><p className="mt-1 text-[10px] text-[#8C7B70]">Expected {status?.expectedChainId ?? '—'} · Connected {status?.actualChainId ?? '—'}</p></div>
      <div className="rounded-2xl border border-[#EFE6E0] bg-[#FFFCFA] p-4"><div className="flex items-center gap-2 text-[#8F2F12]"><Activity className="h-4 w-4" /><span className="text-[11px] font-bold">Latest block</span></div><p className="mt-2 font-mono text-sm font-extrabold text-[#2A1C15]">{status?.blockNumber?.toLocaleString() ?? '—'}</p><p className="mt-1 text-[10px] text-[#8C7B70]">RPC-reported head block</p></div>
      <div className="rounded-2xl border border-[#EFE6E0] bg-[#FFFCFA] p-4"><div className="flex items-center gap-2 text-[#8F2F12]"><ShieldCheck className="h-4 w-4" /><span className="text-[11px] font-bold">Registry status</span></div><p className="mt-2 text-sm font-extrabold text-[#2A1C15]">{status?.ready ? 'Contract detected' : status?.status === 'not_configured' ? 'Not deployed' : status?.status === 'unavailable' ? 'Unavailable' : 'Not ready'}</p><p className="mt-1 text-[10px] leading-relaxed text-[#8C7B70]">{status?.message ?? 'Checking network and bytecode…'}</p>{status?.contractAddress && <p className="mt-2 break-all font-mono text-[9px] text-[#9A897D]">{status.contractAddress}</p>}</div>
    </div>
    {!status?.ready ? <div className="mx-5 mb-5 flex items-start gap-3 rounded-2xl border border-[#F0D8C9] bg-[#FFFAF6] p-4 sm:mx-6 sm:mb-6"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#A84B27]" /><div><p className="text-xs font-bold text-[#71361D]">Blockchain proofs are not active yet</p><p className="mt-1 text-[11px] leading-relaxed text-[#856B5E]">Configure the server RPC and deploy the registry contract before any on-chain verification is claimed.</p></div></div> :
      <div className="border-t border-[#F0E8E3] px-5 py-5 sm:px-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-extrabold text-[#2A1C15]">Current asset fingerprints</h3><p className="mt-0.5 text-[10px] text-[#8C7B70]">Material listing edits produce a new immutable proof version.</p></div>{status.explorerBaseUrl && status.contractAddress && <a href={status.explorerBaseUrl.replace(/\/$/, '') + '/address/' + status.contractAddress} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] font-bold text-[#8F2F12]">View contract <ExternalLink className="h-3 w-3" /></a>}</div>
        <div className="divide-y divide-[#F3ECE7]">{assets.slice(0, 5).map((asset) => <div key={asset.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-xs font-bold text-[#342219]">{asset.title}</p><p className="mt-0.5 font-mono text-[10px] text-[#947F73]">{asset.code} · {proofs[asset.id] === 'verified' ? 'Verified current record' : proofs[asset.id] === 'missing' ? 'No matching proof' : 'Not checked'}</p></div><div className="flex gap-2"><button type="button" disabled={busyId === asset.id} onClick={() => void verify(asset)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#E6D9D0] px-3 text-[10px] font-bold text-[#634A3D] disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />{busyId === asset.id ? 'Checking…' : 'Verify'}</button>{isAdmin && wallet && <button type="button" disabled={busyId === asset.id} onClick={() => void anchor(asset)} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#8F2F12] px-3 text-[10px] font-bold text-white disabled:opacity-50"><LockKeyhole className="h-3.5 w-3.5" />Anchor version</button>}</div></div>)}</div>
        {isAdmin && !wallet && <p className="mt-3 text-[10px] text-[#8C7B70]">An administrator session and the registry owner's wallet are required to anchor asset metadata.</p>}
      </div>}
    {notice && <div role="status" className={'mx-5 mb-5 rounded-xl border px-3 py-2 text-[11px] leading-relaxed sm:mx-6 sm:mb-6 ' + (notice.tone === 'success' ? 'border-[#CDE9D8] bg-[#F0FAF4] text-[#176B42]' : 'border-[#F0C9C4] bg-[#FFF5F4] text-[#A12D24]')}>{notice.text}</div>}
  </section>;
}
