import React, { useState } from 'react';
import {
  ArrowLeft,
  KeyRound,
  Lock,
  LogOut,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';

interface AdminLoginPageProps {
  onBackToPublic: () => void;
}

export function AdminLoginPage({ onBackToPublic }: AdminLoginPageProps) {
  const {
    user,
    isAdmin,
    adminSessionActive,
    isMutating,
    mfaResolver,
    mfaHints,
    signInAdminWithEmail,
    signInAdminWithGoogle,
    submitMfaChallenge,
    cancelMfaChallenge,
    signOut,
  } = useTournament();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await signInAdminWithEmail(email, password);
    setPassword('');
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await submitMfaChallenge(totpCode);
    if (ok) {
      setTotpCode('');
    }
  };

  const isNonAdminSignedIn = Boolean(user && (!isAdmin || !adminSessionActive));

  return (
    <div className="min-h-screen bg-[#060606] text-white relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Centered Golden Trophy Championship Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden flex items-center justify-center bg-[#060606]"
      >
        <div className="absolute inset-0 dls-trophy-halo" />
        <div className="relative flex items-center justify-center w-full h-full p-6">
          <img
            src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="w-[min(86vw,540px)] max-h-[82vh] h-auto object-contain opacity-35 dls-trophy-edge-fade drop-shadow-[0_0_55px_rgba(212,175,55,0.28)]"
          />
        </div>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(6, 6, 6, 0.32) 0%, rgba(6, 6, 6, 0.72) 60%, rgba(6, 6, 6, 0.94) 100%)',
          }}
        />
      </div>

      {/* Standalone Admin Portal Card */}
      <div className="relative z-10 w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={onBackToPublic}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d0d0d]/90 border border-[#D4AF37]/30 text-xs font-semibold text-[#D4AF37] hover:text-white hover:border-[#FFD700] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Public Dashboard
        </button>

        <div className="dls-gold-panel rounded-2xl p-6 sm:p-7 space-y-5 shadow-2xl">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#FFD700]/15 border border-[#FFD700]/55 flex items-center justify-center shrink-0">
              {mfaResolver ? (
                <KeyRound className="w-6 h-6 text-[#FFD700]" />
              ) : (
                <Shield className="w-6 h-6 text-[#FFD700]" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-[#D4AF37]">
                DLS Tournament 2027
              </div>
              <h1 className="font-display text-2xl font-extrabold text-[#FFD700] uppercase leading-tight">
                {mfaResolver ? 'Two-Factor Verification' : 'Administrator Login'}
              </h1>
            </div>
          </div>

          <p className="text-xs text-[#B8B8B8] leading-relaxed">
            {mfaResolver
              ? 'Enter the 6-digit verification code from your enrolled Authenticator App to complete administrator sign-in.'
              : 'Restricted control gateway. Only server-authorized tournament administrators can enter results, approve clubs, inspect evidence, or modify settings.'}
          </p>

          {/* Non-Admin Access Denial Banner */}
          {!mfaResolver && isNonAdminSignedIn && user && (
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/45 text-xs text-rose-200 space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-rose-300 uppercase">Access Denied</div>
                  <p className="mt-0.5">
                    Account <strong>{user.email || user.uid}</strong> is a standard player account and does not hold an active administrator session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141414] border border-rose-500/35 text-white font-semibold hover:bg-[#1f1f1f] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out & Switch Account
              </button>
            </div>
          )}

          {/* 2FA MFA Challenge Step */}
          {mfaResolver ? (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-xs text-[#B8B8B8]">
                Enrolled Factor:{' '}
                <strong className="text-[#FFD700]">
                  {mfaHints[0]?.displayName || 'Authenticator App (TOTP)'}
                </strong>
              </div>
              <div>
                <label htmlFor="admin-mfa-code" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
                  6-Digit Authenticator Code
                </label>
                <input
                  id="admin-mfa-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3 rounded-lg bg-[#080808] border border-[#D4AF37]/45 text-center font-mono text-xl tracking-[0.4em] text-[#FFD700] focus:outline-none focus:border-[#FFD700]"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTotpCode('');
                    cancelMfaChallenge();
                  }}
                  className="px-4 py-2.5 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-xs font-semibold text-white hover:bg-[#1f1f1f] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isMutating || totpCode.length !== 6}
                  className="flex-1 py-2.5 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50"
                >
                  Verify & Enter Admin Control
                </button>
              </div>
            </form>
          ) : (
            <>
              <form onSubmit={handlePasswordLogin} className="space-y-3.5">
                <div>
                  <label htmlFor="adm-login-email" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                    Administrator Email
                  </label>
                  <input
                    id="adm-login-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter administrator email"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/35 text-sm text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <div>
                  <label htmlFor="adm-login-pass" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                    Password
                  </label>
                  <input
                    id="adm-login-pass"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/35 text-sm text-white focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isMutating}
                  className="w-full py-2.5 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  Sign In as Administrator
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#D4AF37]/20" />
                <span className="px-3 text-xs text-[#8f8f8f]">OR</span>
                <div className="flex-grow border-t border-[#D4AF37]/20" />
              </div>

              <button
                type="button"
                disabled={isMutating}
                onClick={() => void signInAdminWithGoogle()}
                className="w-full py-2.5 px-4 rounded-lg bg-[#141414] border border-[#D4AF37]/40 hover:border-[#FFD700] text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                Continue with Authorized Google Account
              </button>
            </>
          )}

          <div className="pt-3 border-t border-[#D4AF37]/20 flex items-center justify-between text-[11px] text-[#8f8f8f]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              Role-Verified Session
            </span>
            <span>Auto-expires after 15m idle</span>
          </div>
        </div>
      </div>
    </div>
  );
}
