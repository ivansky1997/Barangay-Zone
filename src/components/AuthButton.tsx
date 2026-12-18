import { useState } from 'react';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { User } from 'firebase/auth';

interface AuthButtonProps {
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  darkSurface?: boolean;
  compact?: boolean;
}

export function AuthButton({
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  darkSurface = false,
  compact = false,
}: AuthButtonProps) {
  const [busy, setBusy] = useState(false);

  if (user) {
    return (
      <div className={`flex items-center gap-2 ${compact ? '' : 'w-full justify-between'}`}>
        <div className="flex items-center gap-2 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Account'}
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-full border border-slate-300/60 shrink-0 object-cover"
            />
          ) : (
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                darkSurface ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-white'
              }`}
            >
              {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          {!compact && (
            <div className="min-w-0">
              <div
                className={`truncate text-xs font-medium ${
                  darkSurface ? 'text-white' : 'text-slate-900'
                }`}
              >
                {user.displayName || user.email?.split('@')[0]}
              </div>
              <div
                className={`inline-flex items-center gap-1 truncate text-[10px] ${
                  darkSurface ? 'text-emerald-400' : 'text-emerald-700'
                }`}
              >
                {isAdmin && <ShieldCheck className="h-3 w-3 shrink-0" />}
                <span>{isAdmin ? 'Admin' : 'Verified'}</span>
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSignOut();
            } finally {
              setBusy(false);
            }
          }}
          title="Sign out"
          aria-label="Sign out"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors ${
            darkSurface
              ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onSignIn();
        } finally {
          setBusy(false);
        }
      }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
      } ${
        darkSurface
          ? 'bg-indigo-600 text-white hover:bg-indigo-500'
          : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
      }`}
    >
      <LogIn className="h-3.5 w-3.5 shrink-0" />
      <span>{busy ? 'Signing in...' : compact ? 'Sign In' : 'Sign in with Google'}</span>
    </button>
  );
}
