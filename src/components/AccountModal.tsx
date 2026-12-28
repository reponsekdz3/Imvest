import { X } from 'lucide-react';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  isSignedIn: boolean;
  userEmail: string | null;
  displayName: string;
  authBusy: boolean;
  authError: string | null;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onResetLocalDemo: () => void;
}

export function AccountModal({
  open,
  onClose,
  isSignedIn,
  userEmail,
  displayName,
  authBusy,
  authError,
  onSignInGoogle,
  onSignOut,
  onResetLocalDemo,
}: AccountModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="bg-white border border-[#E4E4E7] rounded-xl max-w-md w-full p-6 sm:p-8 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2
              id="account-modal-title"
              className="text-xl font-semibold text-[#111317]"
            >
              Account &amp; Sync
            </h2>
            <p className="text-sm text-[#52525B] mt-1">
              {isSignedIn
                ? 'Your profile, saved assets and preferences are synced to the cloud.'
                : 'Currently storing data locally in this browser. Sign in with Google to save across devices.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F1F4F8] hover:text-[#111317] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="border-t border-b border-[#E4E4E7] py-4 mb-6 space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-[#52525B]">Profile</span>
            <span className="font-medium text-[#111317]">{displayName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#52525B]">Storage</span>
            <span className="font-medium text-[#111317]">
              {isSignedIn ? 'Cloud Firestore' : 'Local browser'}
            </span>
          </div>
          {userEmail && (
            <div className="flex items-center justify-between">
              <span className="text-[#52525B]">Email</span>
              <span className="font-mono text-xs text-[#27272A]">
                {userEmail}
              </span>
            </div>
          )}
        </div>

        {authError && (
          <p
            role="alert"
            className="mb-4 text-sm text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5"
          >
            {authError}
          </p>
        )}

        <div className="space-y-3">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="w-full py-2.5 px-4 text-sm font-medium text-[#111317] border border-[#D4D4D8] hover:bg-[#F6F6F7] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              {authBusy ? 'Signing out...' : 'Sign out'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onSignInGoogle}
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'Connecting...' : 'Sign in with Google'}
              </button>
              <button
                type="button"
                onClick={onResetLocalDemo}
                className="w-full py-2.5 px-4 text-sm font-medium text-[#52525B] hover:text-[#111317] border border-[#E4E4E7] hover:bg-[#F6F6F7] rounded-lg transition-colors cursor-pointer"
              >
                Reset local workspace
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
