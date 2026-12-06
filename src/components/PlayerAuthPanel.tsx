import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { isStrongPassword, useTournament } from '../context/TournamentContext';
import { formatUgandanPhonePretty, normalizeUgandanPhone } from '../utils/phone';

interface PlayerAuthPanelProps {
  compact?: boolean;
  heading?: string;
  subheading?: string;
}

type AuthTab = 'login' | 'signup' | 'recover';
type AuthChannel = 'phone' | 'email';

interface StatusBanner {
  type: 'error' | 'success' | 'info';
  message: string;
}

export function PlayerAuthPanel({
  compact = false,
  heading,
  subheading,
}: PlayerAuthPanelProps) {
  const {
    isMutating,
    phoneOtpPendingPhone,
    sendPhoneOtp,
    confirmPhoneOtpSignup,
    confirmPhoneOtpLogin,
    recoverAccountWithPhoneOtp,
    sendAccountPasswordReset,
    resetPhoneOtpFlow,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
  } = useTournament();

  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const recaptchaContainerId = `dls-recaptcha-${rawId}`;

  const [tab, setTab] = useState<AuthTab>('login');
  const [channel, setChannel] = useState<AuthChannel>('phone');
  const [statusBanner, setStatusBanner] = useState<StatusBanner | null>(null);

  // Phone + Optional Email Signup / Login / Recovery fields
  const [fullName, setFullName] = useState('');
  const [phoneInput, setPhoneInput] = useState('+256');
  const [otpCode, setOtpCode] = useState('');
  const [addOptionalEmail, setAddOptionalEmail] = useState(false);
  const [optionalEmail, setOptionalEmail] = useState('');
  const [password, setPassword] = useState('');

  // Email-only Login / Signup fields
  const [emailAddr, setEmailAddr] = useState('');
  const [emailPassword, setEmailPassword] = useState('');

  // Resend cooldown (seconds)
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Cleanly dispose reCAPTCHA & pending OTP state on unmount
  useEffect(() => {
    return () => {
      resetPhoneOtpFlow(recaptchaContainerId);
    };
  }, [recaptchaContainerId, resetPhoneOtpFlow]);

  const phoneValidation = useMemo(() => normalizeUgandanPhone(phoneInput), [phoneInput]);
  const pwTarget = channel === 'phone' ? password : emailPassword;
  const pwChecks = {
    len: pwTarget.length >= 8,
    upper: /[A-Z]/.test(pwTarget),
    lower: /[a-z]/.test(pwTarget),
    num: /[0-9]/.test(pwTarget),
    sym: /[^A-Za-z0-9]/.test(pwTarget),
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setOtpCode('');
    setResendCooldown(0);
    setStatusBanner(null);
    resetPhoneOtpFlow(recaptchaContainerId);
  };

  const switchChannel = (next: AuthChannel) => {
    setChannel(next);
    setOtpCode('');
    setResendCooldown(0);
    setStatusBanner(null);
    resetPhoneOtpFlow(recaptchaContainerId);
  };

  const handleSendSms = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setStatusBanner(null);

    if (tab === 'signup' && fullName.trim().length < 2) {
      setStatusBanner({
        type: 'error',
        message: 'Enter your full player name (at least 2 characters) before sending the SMS code.',
      });
      return;
    }

    if (!phoneValidation.valid) {
      setStatusBanner({
        type: 'error',
        message: phoneValidation.error || 'Enter a valid Ugandan phone number (+2567XXXXXXXX).',
      });
      return;
    }

    if (
      tab === 'signup' &&
      addOptionalEmail &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(optionalEmail.trim()) || !isStrongPassword(password))
    ) {
      setStatusBanner({
        type: 'error',
        message:
          'When linking an optional email, enter a valid email address and a strong password (8+ chars, A-Z, a-z, 0-9, symbol).',
      });
      return;
    }

    const res = await sendPhoneOtp(phoneInput, recaptchaContainerId);
    if (res.ok) {
      setResendCooldown(60);
      setOtpCode('');
      setStatusBanner({
        type: 'success',
        message: `SMS verification code sent to ${formatUgandanPhonePretty(res.normalizedPhone || phoneInput)}. Enter the 6-digit code below.`,
      });
    } else if (res.error) {
      setStatusBanner({ type: 'error', message: res.error });
    }
  };

  const handleResendSms = async () => {
    if (resendCooldown > 0 || isMutating) return;
    setStatusBanner(null);
    const target = phoneOtpPendingPhone || phoneInput;
    const res = await sendPhoneOtp(target, recaptchaContainerId);
    if (res.ok) {
      setResendCooldown(60);
      setOtpCode('');
      setStatusBanner({
        type: 'success',
        message: `New SMS verification code sent to ${formatUgandanPhonePretty(res.normalizedPhone || target)}.`,
      });
    } else if (res.error) {
      setStatusBanner({ type: 'error', message: res.error });
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    if (otpCode.length !== 6) {
      setStatusBanner({
        type: 'error',
        message: 'Enter all 6 digits of the SMS verification code.',
      });
      return;
    }

    let res: { ok: boolean; error?: string; message?: string };
    if (tab === 'signup') {
      res = await confirmPhoneOtpSignup({
        otpCode,
        fullName,
        optionalEmail: addOptionalEmail ? optionalEmail : '',
        password: addOptionalEmail ? password : '',
      });
    } else if (tab === 'login') {
      res = await confirmPhoneOtpLogin(otpCode);
    } else {
      res = await recoverAccountWithPhoneOtp({
        otpCode,
        optionalEmail: addOptionalEmail ? optionalEmail : '',
        newPassword: addOptionalEmail && password ? password : '',
      });
    }

    if (res.ok) {
      setStatusBanner({
        type: 'success',
        message: res.message || 'Phone verification complete!',
      });
    } else if (res.error) {
      setStatusBanner({ type: 'error', message: res.error });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    if (tab === 'signup') {
      await signUpWithEmail(fullName, emailAddr, emailPassword);
    } else if (tab === 'login') {
      await signInWithEmail(emailAddr, emailPassword);
    } else {
      const res = await sendAccountPasswordReset(emailAddr);
      if (res.ok) {
        setStatusBanner({ type: 'success', message: res.message || 'Password reset email sent.' });
      } else if (res.error) {
        setStatusBanner({ type: 'error', message: res.error });
      }
    }
  };

  return (
    <div className={`dls-metallic-panel rounded-xl ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'} space-y-4`}>
      {/* Persistent non-clipped host container for ephemeral per-request reCAPTCHA widgets */}
      <div id={recaptchaContainerId} className="min-h-0" />

      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-[#FFD700] shrink-0" />
          <h2 className="font-display text-lg sm:text-xl font-bold text-white uppercase tracking-wide">
            {heading ||
              (tab === 'login'
                ? 'Player Login'
                : tab === 'signup'
                ? 'Create Player Account'
                : 'Recover Player Account')}
          </h2>
        </div>
        {subheading && <p className="text-xs text-[#B8B8B8] leading-relaxed">{subheading}</p>}
      </div>

      {/* Primary Tabs: Login / Create Account / Recover */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#080808] border border-[#D4AF37]/25">
        <button
          type="button"
          onClick={() => switchTab('login')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            tab === 'login' ? 'dls-gold-button' : 'text-[#B8B8B8] hover:text-white'
          }`}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => switchTab('signup')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            tab === 'signup' ? 'dls-gold-button' : 'text-[#B8B8B8] hover:text-white'
          }`}
        >
          Create Account
        </button>
        <button
          type="button"
          onClick={() => switchTab('recover')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            tab === 'recover' ? 'dls-gold-button' : 'text-[#B8B8B8] hover:text-white'
          }`}
        >
          Recover
        </button>
      </div>

      {/* Ugandan Phone (+256) vs Optional Email Switch */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => switchChannel('phone')}
          className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            channel === 'phone'
              ? 'bg-[#FFD700]/15 border-[#FFD700] text-[#FFD700]'
              : 'bg-[#080808] border-[#D4AF37]/25 text-[#B8B8B8] hover:text-white'
          }`}
        >
          <Phone className="w-3.5 h-3.5 shrink-0" />
          <span>Phone (+256)</span>
        </button>
        <button
          type="button"
          onClick={() => switchChannel('email')}
          className={`min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            channel === 'email'
              ? 'bg-[#FFD700]/15 border-[#FFD700] text-[#FFD700]'
              : 'bg-[#080808] border-[#D4AF37]/25 text-[#B8B8B8] hover:text-white'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>Email (Optional)</span>
        </button>
      </div>

      {statusBanner && (
        <div
          role="alert"
          className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
            statusBanner.type === 'error'
              ? 'bg-red-950/50 border-red-500/50 text-red-200'
              : statusBanner.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-[#141108] border-[#FFD700]/45 text-[#FFE58F]'
          }`}
        >
          {statusBanner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{statusBanner.message}</span>
        </div>
      )}

      {channel === 'phone' ? (
        !phoneOtpPendingPhone ? (
          <form onSubmit={handleSendSms} noValidate className="space-y-3.5">
            {tab === 'signup' && (
              <div>
                <label htmlFor={`${rawId}-fullname`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Player Full Name
                </label>
                <input
                  id={`${rawId}-fullname`}
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (statusBanner?.type === 'error') setStatusBanner(null);
                  }}
                  placeholder="Enter your full name"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>
            )}

            <div>
              <label htmlFor={`${rawId}-phone`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                Ugandan Phone Number (+256) · No Email Required
              </label>
              <input
                id={`${rawId}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (statusBanner?.type === 'error') setStatusBanner(null);
                }}
                placeholder="+256771234567 or 0771234567"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
              />
              {phoneInput.trim().length > 4 && (
                <p
                  className={`mt-1 text-[11px] ${
                    phoneValidation.valid ? 'text-emerald-400' : 'text-[#D4AF37]'
                  }`}
                >
                  {phoneValidation.valid
                    ? `SMS format ready: ${formatUgandanPhonePretty(phoneValidation.e164)}`
                    : phoneValidation.error}
                </p>
              )}
              {tab === 'recover' && (
                <p className="mt-1.5 text-[11px] text-[#A8A8A8] leading-relaxed">
                  Recover your player account using only your verified Ugandan phone number (+256). No email address is required.
                </p>
              )}
            </div>

            {(tab === 'signup' || tab === 'recover') && (
              <div className="space-y-2.5 pt-1">
                <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 text-xs text-[#B8B8B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addOptionalEmail}
                    onChange={(e) => setAddOptionalEmail(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#FFD700] shrink-0"
                  />
                  <span>
                    {tab === 'signup'
                      ? 'Optional: Also link an email address & password (skip if you only use phone)'
                      : 'Optional: Link or update an email password after SMS recovery (not required)'}
                  </span>
                </label>

                {addOptionalEmail && (
                  <div className="p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/25 space-y-3">
                    <div>
                      <label htmlFor={`${rawId}-opt-email`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                        Optional Email Address
                      </label>
                      <input
                        id={`${rawId}-opt-email`}
                        type="email"
                        required={tab === 'signup' && addOptionalEmail}
                        value={optionalEmail}
                        onChange={(e) => setOptionalEmail(e.target.value)}
                        placeholder="optional@example.com"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#121212] border border-[#D4AF37]/30 text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                      />
                    </div>
                    <div>
                      <label htmlFor={`${rawId}-opt-pw`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                        {tab === 'recover' ? 'New Strong Password' : 'Password (for Email Login)'}
                      </label>
                      <input
                        id={`${rawId}-opt-pw`}
                        type="password"
                        required={addOptionalEmail}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#121212] border border-[#D4AF37]/30 text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px]">
                      <span className={pwChecks.len ? 'text-[#FFD700]' : 'text-[#777]'}>• 8+ characters</span>
                      <span className={pwChecks.upper ? 'text-[#FFD700]' : 'text-[#777]'}>• Uppercase</span>
                      <span className={pwChecks.lower ? 'text-[#FFD700]' : 'text-[#777]'}>• Lowercase</span>
                      <span className={pwChecks.num ? 'text-[#FFD700]' : 'text-[#777]'}>• Number (0-9)</span>
                      <span className={pwChecks.sym ? 'text-[#FFD700]' : 'text-[#777]'}>• Symbol</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isMutating}
              className="w-full min-h-[46px] py-3 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4" />
              <span>
                {isMutating
                  ? 'Sending SMS Code...'
                  : tab === 'recover'
                  ? 'SMS Recovery Code'
                  : 'Send SMS Code'}
              </span>
            </button>

            {isMutating && (
              <button
                type="button"
                onClick={() => {
                  resetPhoneOtpFlow(recaptchaContainerId);
                  setStatusBanner({
                    type: 'info',
                    message: 'SMS request cancelled. You can edit your number or try again.',
                  });
                }}
                className="w-full min-h-[38px] py-2 px-3 rounded-lg bg-[#141414] border border-[#D4AF37]/25 text-xs text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                Cancel SMS Request
              </button>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyPhoneOtp} noValidate className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#141108] border border-[#FFD700]/45 space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[#FFD700] uppercase">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>SMS Verification Code Sent</span>
              </div>
              <p className="text-xs text-[#E5E5E5]">
                Enter the 6-digit SMS code sent to{' '}
                <strong className="font-mono text-[#FFD700]">
                  {formatUgandanPhonePretty(phoneOtpPendingPhone)}
                </strong>
                .
              </p>
            </div>

            <div>
              <label htmlFor={`${rawId}-otp`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                6-Digit SMS Verification Code
              </label>
              <input
                id={`${rawId}-otp`}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (statusBanner?.type === 'error') setStatusBanner(null);
                }}
                placeholder="Enter 6-digit code"
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#080808] border border-[#FFD700]/50 font-mono text-xl font-bold tracking-[0.35em] text-center text-[#FFD700] placeholder:text-xs placeholder:tracking-normal placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            <button
              type="submit"
              disabled={isMutating || otpCode.length !== 6}
              className="w-full min-h-[46px] py-3 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isMutating ? 'VERIFYING...' : 'VERIFY CODE'}</span>
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={isMutating || resendCooldown > 0}
                onClick={() => void handleResendSms()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-xs font-semibold text-[#FFD700] hover:border-[#FFD700] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {resendCooldown > 0 ? `RESEND CODE (${resendCooldown}s)` : 'RESEND CODE'}
              </button>

              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  setOtpCode('');
                  setResendCooldown(0);
                  setStatusBanner(null);
                  resetPhoneOtpFlow(recaptchaContainerId);
                }}
                className="min-h-[40px] px-3 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/20 text-xs text-[#B8B8B8] hover:text-white cursor-pointer"
              >
                Change Phone Number
              </button>
            </div>
          </form>
        )
      ) : (
        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {tab === 'signup' && (
            <div>
              <label htmlFor={`${rawId}-em-name`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                Player Full Name
              </label>
              <input
                id={`${rawId}-em-name`}
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your tournament name"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>
          )}

          <div>
            <label htmlFor={`${rawId}-em-addr`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
              Email Address
            </label>
            <input
              id={`${rawId}-em-addr`}
              type="email"
              required
              value={emailAddr}
              onChange={(e) => setEmailAddr(e.target.value)}
              placeholder="player@example.com"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
            />
          </div>

          {tab !== 'recover' && (
            <div>
              <label htmlFor={`${rawId}-em-pw`} className="block text-xs font-medium text-[#B8B8B8] mb-1">
                Password
              </label>
              <input
                id={`${rawId}-em-pw`}
                type="password"
                required
                value={emailPassword}
                onChange={(e) => setEmailPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>
          )}

          {tab === 'signup' && (
            <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 grid grid-cols-2 gap-1.5 text-[11px]">
              <span className={pwChecks.len ? 'text-[#FFD700]' : 'text-[#777]'}>• 8+ characters</span>
              <span className={pwChecks.upper ? 'text-[#FFD700]' : 'text-[#777]'}>• Uppercase letter</span>
              <span className={pwChecks.lower ? 'text-[#FFD700]' : 'text-[#777]'}>• Lowercase letter</span>
              <span className={pwChecks.num ? 'text-[#FFD700]' : 'text-[#777]'}>• Number (0-9)</span>
              <span className={pwChecks.sym ? 'text-[#FFD700]' : 'text-[#777]'}>• Special symbol</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isMutating || (tab === 'signup' && !isStrongPassword(emailPassword))}
            className="w-full min-h-[46px] py-2.5 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {tab === 'recover' ? <KeyRound className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            <span>
              {tab === 'signup'
                ? 'Create Account with Email'
                : tab === 'recover'
                ? 'Send Password Reset Email'
                : 'Sign In with Email'}
            </span>
          </button>
        </form>
      )}

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-[#D4AF37]/20" />
        <span className="px-3 text-[11px] text-[#8f8f8f]">OR</span>
        <div className="flex-grow border-t border-[#D4AF37]/20" />
      </div>

      <button
        type="button"
        disabled={isMutating}
        onClick={signInWithGoogle}
        className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#141414] border border-[#D4AF37]/40 hover:border-[#FFD700] text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer disabled:opacity-50"
      >
        Continue with Google Account
      </button>
    </div>
  );
}
