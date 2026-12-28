import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Download,
  Landmark,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  BankAccount,
  CurrencyCode,
  LedgerTransaction,
  PaymentGatewayStatus,
  PayoutTransfer,
  TransactionType,
  UserWallet,
} from '../types';
import {
  buildTransactionsCsv,
  formatCurrency,
  validateBankAccountInput,
  validateDepositInput,
  validateWithdrawalInput,
} from '../utils/investmentMath';

interface WalletViewProps {
  wallet: UserWallet;
  transactions: LedgerTransaction[];
  bankAccounts: BankAccount[];
  payoutTransfers: PayoutTransfer[];
  paymentStatus: PaymentGatewayStatus;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  pendingPayoutCents: number;
  openCount: number;
  initialTab?: 'deposit' | 'withdraw';
  onDepositCheckout: (amountCents: number, method: string) => Promise<void>;
  onWithdrawPayout: (amountCents: number, bankAccount: BankAccount) => Promise<void>;
  onAddBankAccount: (account: Omit<BankAccount, 'id' | 'isDefault' | 'addedAtMs'>) => void;
  onRemoveBankAccount: (id: string) => void;
  onSetDefaultBank: (id: string) => void;
}

const DEPOSIT_PRESETS = [500, 2500, 10000, 25000];

export function WalletView({
  wallet,
  transactions,
  bankAccounts,
  payoutTransfers,
  paymentStatus,
  currency,
  rates,
  pendingPayoutCents,
  openCount,
  initialTab = 'deposit',
  onDepositCheckout,
  onWithdrawPayout,
  onAddBankAccount,
  onRemoveBankAccount,
  onSetDefaultBank,
}: WalletViewProps) {
  const [actionTab, setActionTab] = useState<'deposit' | 'withdraw'>(initialTab);
  const [depositAmount, setDepositAmount] = useState('5000');
  const [depositMethod, setDepositMethod] = useState(
    paymentStatus.depositMethods[0]?.id ?? 'card_hosted'
  );
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositBusy, setDepositBusy] = useState(false);

  const defaultBankId =
    bankAccounts.find((b) => b.isDefault)?.id ?? bankAccounts[0]?.id ?? '';
  const [selectedBankId, setSelectedBankId] = useState(defaultBankId);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [showAddBank, setShowAddBank] = useState(false);
  const [bankName, setBankName] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountType, setAccountType] = useState<'checking' | 'savings'>('checking');
  const [last4, setLast4] = useState('');
  const [bankFormError, setBankFormError] = useState<string | null>(null);

  const [txFilter, setTxFilter] = useState<'all' | TransactionType>('all');
  const [txSearch, setTxSearch] = useState('');

  const activeBank =
    bankAccounts.find((b) => b.id === selectedBankId) ??
    bankAccounts.find((b) => b.isDefault) ??
    bankAccounts[0] ??
    null;

  const selectedMethodObj =
    paymentStatus.depositMethods.find((m) => m.id === depositMethod) ??
    paymentStatus.depositMethods[0];

  const depositPreviewCents = useMemo(() => {
    const res = validateDepositInput(depositAmount);
    return res.valid && res.amountCents ? res.amountCents : null;
  }, [depositAmount]);

  const withdrawPreviewCents = useMemo(() => {
    const res = validateWithdrawalInput(withdrawAmount, wallet.availableBalanceCents);
    return res.valid && res.amountCents ? res.amountCents : null;
  }, [withdrawAmount, wallet.availableBalanceCents]);

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txFilter !== 'all' && tx.type !== txFilter) return false;
      if (!q) return true;
      return (
        tx.referenceTitle.toLowerCase().includes(q) ||
        tx.method.toLowerCase().includes(q) ||
        tx.id.toLowerCase().includes(q)
      );
    });
  }, [transactions, txFilter, txSearch]);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentStatus.supportsHostedCheckout || paymentStatus.mode !== 'live') {
      setDepositError('Deposits are not enabled yet. Secure provider onboarding, authenticated payment intents, and verified webhooks are still required.');
      return;
    }
    const result = validateDepositInput(depositAmount);
    if (!result.valid || !result.amountCents) {
      setDepositError(result.error ?? 'Enter a valid deposit amount.');
      return;
    }
    setDepositError(null);
    setDepositBusy(true);
    try {
      await onDepositCheckout(result.amountCents, depositMethod);
      setDepositAmount('');
    } catch (err) {
      setDepositError(
        err instanceof Error ? err.message : 'Unable to start checkout session.'
      );
    } finally {
      setDepositBusy(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentStatus.mode !== 'live') {
      setWithdrawError('Withdrawals are not enabled yet. Beneficiary verification and real transfer reconciliation are required.');
      return;
    }
    const result = validateWithdrawalInput(
      withdrawAmount,
      wallet.availableBalanceCents
    );
    if (!result.valid || !result.amountCents) {
      setWithdrawError(result.error ?? 'Enter a valid payout amount.');
      return;
    }
    if (!activeBank) {
      setWithdrawError('Connect a bank account below before requesting a payout.');
      return;
    }
    setWithdrawError(null);
    setWithdrawBusy(true);
    try {
      await onWithdrawPayout(result.amountCents, activeBank);
      setWithdrawAmount('');
    } catch (err) {
      setWithdrawError(
        err instanceof Error ? err.message : 'Unable to initiate bank payout.'
      );
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleAddBankSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentStatus.mode !== 'live') {
      setBankFormError('Bank accounts can only be linked through the approved payment provider.');
      return;
    }
    const result = validateBankAccountInput(bankName, accountHolder, last4);
    if (!result.valid || !result.last4) {
      setBankFormError(result.error ?? 'Check bank account details.');
      return;
    }
    setBankFormError(null);
    onAddBankAccount({
      bankName: bankName.trim(),
      accountHolder: accountHolder.trim(),
      accountType,
      last4: result.last4,
    });
    setBankName('');
    setAccountHolder('');
    setAccountType('checking');
    setLast4('');
    setShowAddBank(false);
  };

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(filteredTx);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `imvest-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const isLiveGateway = paymentStatus.mode === 'live' && paymentStatus.supportsHostedCheckout;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#111317]">
            Wallet, Gateway &amp; Bank Payouts
          </h1>
          <p className="text-sm text-[#52525B] mt-1.5">
            Review account activity and payout records. Funding and withdrawals remain locked until regulated payment rails are verified.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#27272A] bg-white border border-[#E4E4E7] rounded-lg px-3.5 py-2 self-start sm:self-auto shrink-0">
          <Lock className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
          <span className="font-medium">
            {isLiveGateway ? 'Verified payment provider active' : 'Payment services not yet enabled'}
          </span>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b sm:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1.5">
            Available Balance
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums">
            {formatCurrency(wallet.availableBalanceCents, true, currency, rates)}
          </p>
          {currency !== 'USD' && (
            <p className="text-[11px] font-mono text-[#71717A] mt-1 tabular-nums">
              {formatCurrency(wallet.availableBalanceCents)} USD base
            </p>
          )}
        </div>
        <div className="p-5 sm:p-6 border-b lg:border-r lg:border-b-0 border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1.5">
            Total Deposited
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums">
            {formatCurrency(wallet.totalDepositedCents, true, currency, rates)}
          </p>
          <p className="text-[11px] text-[#71717A] mt-1">
            Fees will be shown before a provider-authorized transaction
          </p>
        </div>
        <div className="p-5 sm:p-6 border-b sm:border-b-0 sm:border-r border-[#E4E4E7]">
          <p className="text-xs font-medium text-[#52525B] mb-1.5">
            Bank Payouts Sent
          </p>
          <p className="font-mono text-2xl font-semibold text-[#111317] tabular-nums">
            {formatCurrency(wallet.totalWithdrawnCents, true, currency, rates)}
          </p>
          <p className="text-[11px] text-[#71717A] mt-1 tabular-nums">
            {payoutTransfers.length} recorded transfer{payoutTransfers.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#52525B] mb-1.5">
            Settled Profit
          </p>
          <p className="font-mono text-2xl font-semibold text-[#C2410C] tabular-nums">
            {formatCurrency(wallet.totalProfitSettledCents, true, currency, rates)}
          </p>
          <p className="text-[11px] text-[#71717A] mt-1 tabular-nums">
            {openCount} open contract{openCount === 1 ? '' : 's'} maturing
          </p>
        </div>
      </div>

      {/* Funding Gateway & Settlement Rail Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center gap-1 p-1 bg-[#F4F4F5] rounded-lg w-fit mb-6">
            <button
              type="button"
              onClick={() => {
                setActionTab('deposit');
                setWithdrawError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                actionTab === 'deposit'
                  ? 'bg-white text-[#111317] shadow-sm'
                  : 'text-[#52525B] hover:text-[#111317]'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Deposit Funds
            </button>
            <button
              type="button"
              onClick={() => {
                setActionTab('withdraw');
                setDepositError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                actionTab === 'withdraw'
                  ? 'bg-white text-[#111317] shadow-sm'
                  : 'text-[#52525B] hover:text-[#111317]'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              Bank Payout
            </button>
          </div>

          {actionTab === 'deposit' ? (
            <form onSubmit={handleDepositSubmit} className="space-y-5 flex-1 flex flex-col">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="deposit-amount-input"
                    className="text-sm font-medium text-[#111317]"
                  >
                    Deposit amount (USD base)
                  </label>
                  {currency !== 'USD' && depositPreviewCents !== null && (
                    <span className="text-xs font-mono text-[#C2410C] tabular-nums">
                      ≈ {formatCurrency(depositPreviewCents, true, currency, rates)}
                    </span>
                  )}
                </div>
                <input
                  id="deposit-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={depositAmount}
                  onChange={(e) => {
                    setDepositAmount(e.target.value);
                    setDepositError(null);
                  }}
                  placeholder="5000.00"
                  className="w-full px-3.5 py-2.5 border border-[#D4D4D8] rounded-lg font-mono text-base tabular-nums focus:border-[#C2410C] focus:outline-none min-h-[44px]"
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  {DEPOSIT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDepositAmount(String(preset));
                        setDepositError(null);
                      }}
                      className="px-3 py-1.5 text-xs font-mono font-medium text-[#27272A] border border-[#D4D4D8] hover:bg-[#F6F6F7] rounded-md transition-colors cursor-pointer tabular-nums"
                    >
                      +${preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-sm font-medium text-[#111317]">
                  Payment rail
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {paymentStatus.depositMethods.map((m) => {
                    const selected = depositMethod === m.id;
                    const Icon = m.id === 'card_hosted' ? CreditCard : m.id === 'ach_bank' ? Landmark : Building2;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setDepositMethod(m.id)}
                        className={`text-left p-3 rounded-lg border transition-colors cursor-pointer flex flex-col gap-1.5 ${
                          selected
                            ? 'border-[#C2410C] bg-[#FFF7ED]'
                            : 'border-[#E4E4E7] bg-white hover:bg-[#F9FAFB]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 ${
                            selected ? 'text-[#C2410C]' : 'text-[#71717A]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-[#111317] leading-snug">
                          {m.label}
                        </span>
                        <span className="text-[11px] text-[#52525B] leading-tight">
                          {m.eta}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {paymentStatus.depositMethods.length === 0 && (
                  <div className="rounded-xl border border-[#F0D9CD] bg-[#FFF7F2] p-4">
                    <p className="flex items-center gap-2 text-sm font-bold text-[#74250E]">
                      <Lock className="h-4 w-4" /> Deposits are temporarily unavailable
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#805E4D]">
                      Imvest has not connected an approved payment account or verified settlement webhook. No card, mobile-money, or bank transfer is being accepted here.
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-[#F6F6F7] border border-[#F4F4F5] p-3.5 text-xs text-[#3F3F46] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>Gateway fee</span>
                  <span className="font-mono font-medium text-[#111317] tabular-nums">
                    {formatCurrency(0, true, currency, rates)}
                    {selectedMethodObj ? ` (${(selectedMethodObj.feeBps / 100).toFixed(2)}%)` : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Card &amp; bank credentials</span>
                  <span className="font-medium text-[#C2410C]">Never collected here</span>
                </div>
                <p className="pt-1.5 border-t border-[#E4E4E7] leading-relaxed text-[#52525B]">
                  {isLiveGateway
                    ? 'You will be redirected to the provider’s hosted, encrypted checkout. Wallet credit will occur only after server verification.'
                    : 'No funds are accepted in this environment. A return URL or browser action can never credit your wallet.'}
                </p>
              </div>

              {depositError && (
                <p
                  role="alert"
                  className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5"
                >
                  {depositError}
                </p>
              )}

              <div className="mt-auto pt-1">
                <button
                  type="submit"
                  disabled={depositBusy || !isLiveGateway}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer min-h-[44px]"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {depositBusy
                    ? 'Initializing Checkout...'
                    : isLiveGateway
                    ? 'Proceed to Secure Checkout'
                    : 'Deposits unavailable'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleWithdrawSubmit} className="space-y-5 flex-1 flex flex-col">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="withdraw-amount-input"
                    className="text-sm font-medium text-[#111317]"
                  >
                    Payout amount (USD base)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawAmount((wallet.availableBalanceCents / 100).toFixed(2));
                      setWithdrawError(null);
                    }}
                    className="text-xs font-medium text-[#C2410C] hover:text-[#9A3412] cursor-pointer"
                  >
                    Use max ({formatCurrency(wallet.availableBalanceCents)})
                  </button>
                </div>
                <input
                  id="withdraw-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={withdrawAmount}
                  onChange={(e) => {
                    setWithdrawAmount(e.target.value);
                    setWithdrawError(null);
                  }}
                  placeholder="1000.00"
                  className="w-full px-3.5 py-2.5 border border-[#D4D4D8] rounded-lg font-mono text-base tabular-nums focus:border-[#C2410C] focus:outline-none min-h-[44px]"
                />
                {currency !== 'USD' && withdrawPreviewCents !== null && (
                  <p className="text-xs font-mono text-[#C2410C] tabular-nums">
                    Equivalent payout: {formatCurrency(withdrawPreviewCents, true, currency, rates)}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="withdraw-bank-select"
                  className="block text-sm font-medium text-[#111317]"
                >
                  Connected bank destination
                </label>
                {bankAccounts.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed border-[#CBD5E1] text-xs text-[#52525B] flex items-center justify-between gap-3">
                    <span>No bank account linked yet.</span>
                    <button
                      type="button"
                      onClick={() => setShowAddBank(true)}
                      className="text-[#C2410C] font-medium hover:underline cursor-pointer whitespace-nowrap"
                    >
                      + Link bank
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <select
                      id="withdraw-bank-select"
                      value={activeBank?.id ?? ''}
                      onChange={(e) => setSelectedBankId(e.target.value)}
                      className="w-full appearance-none pl-3.5 pr-10 py-2.5 border border-[#D4D4D8] rounded-lg text-sm bg-white focus:border-[#C2410C] focus:outline-none min-h-[44px] cursor-pointer"
                    >
                      {bankAccounts.map((bank) => (
                        <option key={bank.id} value={bank.id}>
                          {bank.bankName} · {bank.accountType === 'checking' ? 'Checking' : 'Savings'} •••• {bank.last4}
                          {bank.isDefault ? ' (Default)' : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-[#71717A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-[#F6F6F7] border border-[#F4F4F5] p-3.5 text-xs text-[#52525B] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span>Settlement rail</span>
                  <span className="font-medium text-[#8F2F12] text-right">{paymentStatus.payoutRail}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Estimated arrival</span>
                  <span className="font-medium text-[#111317]">1–2 business days</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Transfer fee</span>
                  <span className="font-mono font-medium text-[#C2410C]">$0.00</span>
                </div>
              </div>

              {withdrawError && (
                <p
                  role="alert"
                  className="text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5"
                >
                  {withdrawError}
                </p>
              )}

              <div className="mt-auto pt-1">
                <button
                  type="submit"
                  disabled={withdrawBusy || !activeBank || !isLiveGateway}
                  className="w-full sm:w-auto px-6 py-2.5 text-sm font-medium text-white bg-[#111317] hover:bg-[#C2410C] disabled:opacity-50 rounded-lg transition-colors cursor-pointer min-h-[44px]"
                >
                  {withdrawBusy ? 'Submitting Payout...' : isLiveGateway ? 'Request Bank Payout' : 'Payouts unavailable'}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Connected Bank Accounts Panel */}
        <aside className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-5 sm:p-6 flex flex-col gap-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#111317]">
                Connected Bank Accounts
              </h2>
              <p className="text-xs text-[#52525B] mt-1">
                Bank details appear here only after provider-side beneficiary verification.
              </p>
            </div>
            <button
              type="button"
              disabled={!isLiveGateway}
              onClick={() => {
                setShowAddBank((v) => !v);
                setBankFormError(null);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#C2410C] border border-[#D4D4D8] hover:bg-[#F6F6F7] rounded-lg transition-colors cursor-pointer shrink-0 min-h-[34px]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {showAddBank ? 'Cancel' : 'Provider setup pending'}
            </button>
          </div>

          {showAddBank && isLiveGateway && (
            <form
              onSubmit={handleAddBankSubmit}
              className="p-4 rounded-lg bg-[#F6F6F7] border border-[#E4E4E7] space-y-3"
            >
              <p className="text-[11px] font-medium text-[#27272A]">
                Link masked destination metadata. Never enter full account or routing numbers.
              </p>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank name (e.g. Chase, Barclays)"
                maxLength={60}
                className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px]"
              />
              <input
                type="text"
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Account holder name"
                maxLength={60}
                className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative">
                  <select
                    value={accountType}
                    onChange={(e) =>
                      setAccountType(e.target.value as 'checking' | 'savings')
                    }
                    aria-label="Account type"
                    className="w-full appearance-none pl-3 pr-8 py-2 bg-white border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px] cursor-pointer"
                  >
                    <option value="checking">Checking</option>
                    <option value="savings">Savings</option>
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={last4}
                  onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Last 4 digits"
                  aria-label="Last 4 digits only"
                  className="w-full px-3 py-2 bg-white border border-[#D4D4D8] rounded-lg font-mono text-xs tabular-nums focus:border-[#C2410C] focus:outline-none min-h-[38px]"
                />
              </div>

              {bankFormError && (
                <p role="alert" className="text-xs text-[#B91C1C]">
                  {bankFormError}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-2 text-xs font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer min-h-[38px]"
              >
                Save Masked Account
              </button>
            </form>
          )}

          <div className="space-y-2.5 flex-1">
            {bankAccounts.length === 0 ? (
              <p className="text-xs text-[#52525B] py-4 text-center border border-dashed border-[#E4E4E7] rounded-lg">
                Add a masked bank account to receive profit payouts.
              </p>
            ) : (
              bankAccounts.map((bank) => (
                <div
                  key={bank.id}
                  className="p-3.5 rounded-lg border border-[#E4E4E7] bg-[#FAFBFD] flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                      <Landmark className="w-4 h-4 text-[#27272A]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111317] truncate">
                        {bank.bankName}
                      </p>
                      <p className="text-xs text-[#52525B] mt-0.5 truncate">
                        {bank.accountHolder} ·{' '}
                        <span className="capitalize">{bank.accountType}</span>{' '}
                        <span className="font-mono text-[#111317]">•••• {bank.last4}</span>
                      </p>
                      <div className="mt-2 flex items-center gap-3">
                        {bank.isDefault ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#C2410C]">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Default payout
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSetDefaultBank(bank.id)}
                            className="text-[11px] font-medium text-[#52525B] hover:text-[#C2410C] cursor-pointer"
                          >
                            Set default
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveBankAccount(bank.id)}
                    aria-label={`Remove ${bank.bankName} ending ${bank.last4}`}
                    className="p-1.5 text-[#94A3B8] hover:text-[#B91C1C] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-lg bg-[#FFF7F2] border border-[#F0D9CD] p-3.5 text-xs text-[#805E4D] space-y-1.5">
            <p className="font-medium text-[#74250E] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C2410C]" aria-hidden="true" />
              Payout Destination Security
            </p>
            <p className="leading-relaxed">
              Stored labels are not bank verification. When enabled, the payment provider must verify the beneficiary before any profit payout is requested.
            </p>
          </div>

          <dl className="divide-y divide-[#F4F4F5] text-xs pt-3 border-t border-[#F4F4F5]">
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[#52525B]">Pending maturity payouts</dt>
              <dd className="font-mono font-semibold text-[#111317] tabular-nums">
                {formatCurrency(pendingPayoutCents, true, currency, rates)}
              </dd>
            </div>
            <div className="py-2 flex items-center justify-between gap-3">
              <dt className="text-[#52525B]">Deposit / payout limits</dt>
              <dd className="font-mono text-[#27272A] tabular-nums">Min $100 / $50</dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Bank Payout Transfer Tracker */}
      {payoutTransfers.length > 0 && (
        <section className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#E4E4E7]">
            <h2 className="text-base font-semibold text-[#111317]">
              Recent Bank Payout Transfers
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Settlement status for outbound transfers to connected accounts
            </p>
          </div>
          <div className="divide-y divide-[#F4F4F5]">
            {payoutTransfers.slice(0, 6).map((tr) => (
              <div
                key={tr.id}
                className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#111317] truncate">
                    {tr.destinationLabel}
                  </p>
                  <p className="text-xs text-[#52525B] font-mono tabular-nums mt-0.5">
                    {tr.id} · ETA: {tr.estimatedArrival}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span
                    className={`text-xs font-medium ${
                      tr.status === 'settled' ? 'text-[#C2410C]' : 'text-[#B45309]'
                    }`}
                  >
                    {tr.status === 'settled' ? 'Settled' : 'Processing'}
                  </span>
                  <span className="font-mono font-semibold text-[#111317] tabular-nums">
                    {formatCurrency(tr.amountCents, true, currency, rates)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Transaction Ledger */}
      <section className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E4E4E7] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#111317]">
              Transaction Ledger
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5 tabular-nums">
              {filteredTx.length} recorded entr{filteredTx.length === 1 ? 'y' : 'ies'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Search ledger"
                aria-label="Search transaction ledger"
                className="pl-9 pr-3 py-2 border border-[#D4D4D8] rounded-lg text-xs focus:border-[#C2410C] focus:outline-none min-h-[38px] w-full sm:w-48"
              />
            </div>

            <div className="relative">
              <select
                value={txFilter}
                onChange={(e) => setTxFilter(e.target.value as 'all' | TransactionType)}
                aria-label="Filter transactions by type"
                className="w-full appearance-none pl-3 pr-8 py-2 border border-[#D4D4D8] rounded-lg text-xs bg-white focus:border-[#C2410C] focus:outline-none min-h-[38px] cursor-pointer"
              >
                <option value="all">All types</option>
                <option value="deposit">Deposits</option>
                <option value="withdrawal">Payouts / Withdrawals</option>
                <option value="investment">Investments</option>
                <option value="payout">Contract Settlements</option>
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#111317] border border-[#D4D4D8] hover:bg-[#F6F6F7] rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#F4F4F5] text-xs font-medium text-[#52525B]">
                <th className="text-left px-6 py-3">Date</th>
                <th className="text-left px-4 py-3">Type</th>
                <th className="text-left px-4 py-3">Description</th>
                <th className="text-left px-4 py-3">Method</th>
                <th className="text-right px-4 py-3">Amount</th>
                <th className="text-right px-6 py-3">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5]">
              {filteredTx.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-10 text-center text-sm text-[#52525B]"
                  >
                    No transactions match the current filter.
                  </td>
                </tr>
              ) : (
                filteredTx.map((tx) => {
                  const isCredit = tx.type === 'deposit' || tx.type === 'payout';
                  return (
                    <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                      <td className="px-6 py-3.5 text-xs text-[#52525B] tabular-nums whitespace-nowrap">
                        {new Date(tx.createdAtMs).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#27272A] capitalize whitespace-nowrap">
                        {tx.type}
                      </td>
                      <td className="px-4 py-3.5 text-[#111317] max-w-[280px] truncate">
                        {tx.referenceTitle}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#52525B] whitespace-nowrap">
                        {tx.method}
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap ${
                          isCredit ? 'text-[#C2410C]' : 'text-[#111317]'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(tx.amountCents, true, currency, rates)}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs text-[#52525B] tabular-nums whitespace-nowrap">
                        {formatCurrency(tx.balanceAfterCents, true, currency, rates)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
