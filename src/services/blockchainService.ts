import type { CatalogAsset } from '../types';

export interface ChainStatus {
  status: 'not_configured' | 'ready' | 'wrong_network' | 'contract_missing' | 'unavailable';
  ready: boolean;
  expectedChainId: number;
  actualChainId: number | null;
  networkName: string;
  blockNumber: number | null;
  contractAddress: string | null;
  explorerBaseUrl: string | null;
  message: string;
}
interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
}
declare global { interface Window { ethereum?: Eip1193Provider } }
export interface ConnectedProofWallet { address: string; chainId: number }
export interface AssetProofResult {
  proofId: string; recordHash: string; transactionHash?: string; verified?: boolean;
}

const MASK_64 = (1n << 64n) - 1n;
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an,
  0x8000000080008000n, 0x000000000000808bn, 0x0000000080000001n,
  0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an,
  0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n,
  0x000000000000800an, 0x800000008000000an, 0x8000000080008081n,
  0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const RHO = [
  0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39,
  41, 45, 15, 21, 8, 18, 2, 61, 56, 14,
];
function rot(value: bigint, amount: number): bigint {
  if (!amount) return value & MASK_64;
  const shift = BigInt(amount);
  return ((value << shift) | (value >> (64n - shift))) & MASK_64;
}
function permutation(a: bigint[]): void {
  for (const rc of RC) {
    const c = new Array<bigint>(5).fill(0n);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) c[x] ^= a[x + 5 * y];
    const d = c.map((_, x) => c[(x + 4) % 5] ^ rot(c[(x + 1) % 5], 1));
    const t = a.map((v, i) => v ^ d[i % 5]);
    const b = new Array<bigint>(25).fill(0n);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
      b[y + 5 * ((2 * x + 3 * y) % 5)] = rot(t[x + 5 * y], RHO[x + 5 * y]);
    }
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      a[x + 5 * y] = b[x + 5 * y] ^
        ((~b[(x + 1) % 5 + 5 * y]) & b[(x + 2) % 5 + 5 * y]);
    }
    a[0] ^= rc;
  }
}
/** Ethereum Keccak-256 (not NIST SHA3-256), used for ABI selectors. */
function keccak256(bytes: Uint8Array): string {
  const rate = 136;
  const padded = new Uint8Array((Math.floor(bytes.length / rate) + 1) * rate);
  padded.set(bytes);
  padded[bytes.length] = 0x01;
  padded[padded.length - 1] |= 0x80;
  const state = new Array<bigint>(25).fill(0n);
  for (let offset = 0; offset < padded.length; offset += rate) {
    for (let laneIndex = 0; laneIndex < rate / 8; laneIndex++) {
      let lane = 0n;
      for (let byteIndex = 0; byteIndex < 8; byteIndex++) {
        lane |= BigInt(padded[offset + laneIndex * 8 + byteIndex]) << BigInt(byteIndex * 8);
      }
      state[laneIndex] ^= lane;
    }
    permutation(state);
  }
  const output: number[] = [];
  for (let lane = 0; lane < 4; lane++) for (let byte = 0; byte < 8; byte++) {
    output.push(Number((state[lane] >> BigInt(byte * 8)) & 0xffn));
  }
  return output.map((v) => v.toString(16).padStart(2, '0')).join('');
}
const selector = (signature: string) =>
  keccak256(new TextEncoder().encode(signature)).slice(0, 8);
const provider = (): Eip1193Provider => {
  if (typeof window === 'undefined' || !window.ethereum) {
    throw new Error('Install or open an EVM wallet such as MetaMask to use blockchain proofs.');
  }
  return window.ethereum;
};
const word = (value: string) => {
  if (!/^0x[a-fA-F0-9]{64}$/.test(value)) throw new Error('Invalid 32-byte proof value.');
  return value.slice(2).toLowerCase();
};
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return '{' + Object.keys(obj).sort().map((key) =>
      JSON.stringify(key) + ':' + canonical(obj[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}
async function digestAsset(asset: CatalogAsset) {
  const record = {
    id: asset.id, title: asset.title, code: asset.code, category: asset.category,
    unitPriceCents: asset.unitPriceCents, minReturnBps: asset.minReturnBps,
    returnRateBps: asset.returnRateBps, termDays: asset.termDays,
    availableUnits: asset.availableUnits, totalUnits: asset.totalUnits,
    operatorRegion: asset.operatorRegion, riskTier: asset.riskTier,
    payoutSchedule: asset.payoutSchedule, imageUrl: asset.imageUrl ?? null,
    summary: asset.summary, highlights: asset.highlights, specs: asset.specs,
    priceHistory: asset.priceHistory,
  };
  const hash = async (text: string) => {
    const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return '0x' + Array.from(new Uint8Array(data))
      .map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const recordHash = await hash(canonical(record));
  const proofId = await hash('imvest:asset:' + asset.id + ':' + recordHash);
  return { proofId, recordHash };
}
export async function fetchChainStatus(forceRefresh = false): Promise<ChainStatus> {
  try {
    const response = await fetch('/api/chain/status' + (forceRefresh ? '?refresh=1' : ''), { cache: 'no-store' });
    if (!response.ok) throw new Error('Chain status endpoint failed.');
    return await response.json() as ChainStatus;
  } catch {
    return {
      status: 'unavailable', ready: false, expectedChainId: 84532, actualChainId: null,
      networkName: 'Blockchain network', blockNumber: null, contractAddress: null,
      explorerBaseUrl: null, message: 'Blockchain status could not be reached from the server.',
    };
  }
}
export async function connectProofWallet(status: ChainStatus): Promise<ConnectedProofWallet> {
  if (!status.ready || !status.contractAddress) throw new Error('The proof registry is not deployed and configured.');
  const walletProvider = provider();
  const accounts = await walletProvider.request({ method: 'eth_requestAccounts' });
  const address = Array.isArray(accounts) ? accounts[0] : undefined;
  if (typeof address !== 'string' || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Error('The wallet did not return a valid account.');
  }
  const chainValue = await walletProvider.request({ method: 'eth_chainId' });
  const chainId = typeof chainValue === 'string' ? Number.parseInt(chainValue, 16) : Number.NaN;
  if (chainId !== status.expectedChainId) {
    throw new Error('Switch your wallet to ' + status.networkName + ' (chain ID ' + status.expectedChainId + ').');
  }
  const code = await walletProvider.request({ method: 'eth_getCode', params: [status.contractAddress, 'latest'] });
  if (typeof code !== 'string' || code === '0x' || /^0x0*$/.test(code)) {
    throw new Error('No deployed proof registry bytecode was found at this address.');
  }
  return { address, chainId };
}
export async function anchorAssetProof(asset: CatalogAsset, status: ChainStatus, wallet: ConnectedProofWallet) {
  if (!status.contractAddress) throw new Error('No proof registry contract is configured.');
  const { proofId, recordHash } = await digestAsset(asset);
  const data = '0x' + selector('anchorProof(bytes32,bytes32)') + word(proofId) + word(recordHash);
  const tx = await provider().request({ method: 'eth_sendTransaction', params: [{
    from: wallet.address, to: status.contractAddress, data,
  }] });
  if (typeof tx !== 'string' || !/^0x[a-fA-F0-9]{64}$/.test(tx)) {
    throw new Error('The wallet did not return a valid transaction hash.');
  }
  return { proofId, recordHash, transactionHash: tx };
}
export async function verifyAssetProof(asset: CatalogAsset, status: ChainStatus) {
  if (!status.contractAddress) throw new Error('No proof registry contract is configured.');
  const { proofId, recordHash } = await digestAsset(asset);
  const data = '0x' + selector('verifyProof(bytes32,bytes32)') + word(proofId) + word(recordHash);
  const result = await provider().request({
    method: 'eth_call', params: [{ to: status.contractAddress, data }, 'latest'],
  });
  if (typeof result !== 'string' || !/^0x[0-9a-fA-F]{64,}$/.test(result)) {
    throw new Error('The contract returned an invalid verification response.');
  }
  return { proofId, recordHash, verified: result.slice(-1).toLowerCase() === '1' };
}
