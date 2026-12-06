import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MailCheck,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { formatUgandanPhonePretty, maskPhoneForDisplay } from '../utils/phone';
import { AuthEvidenceImage, compressImageFileToBase64 } from './AuthMedia';
import { PlayerAuthPanel } from './PlayerAuthPanel';

export function TeamVerificationSection() {
  const {
    user,
    userAccount,
    playerVerificationReady,
    myTeam,
    firebaseStorageStatus,
    isMutating,
    resendVerificationEmail,
    refreshAuthUser,
    signOut,
    verifyAndRegisterTeam,
    requestTeamUnlock,
    pushToast,
  } = useTournament();

  // Team Registration states
  const [fullName, setFullName] = useState(userAccount?.fullName || user?.displayName || '');
  const [clubName, setClubName] = useState('');
  const [profilePreview, setProfilePreview] = useState('');
  const [squadPreview, setSquadPreview] = useState('');
  const [aiFeedback, setAiFeedback] = useState<{ passed: boolean; reason: string } | null>(null);
  const [showFullPhone, setShowFullPhone] = useState(false);

  useEffect(() => {
    if (!fullName && (userAccount?.fullName || user?.displayName)) {
      setFullName(userAccount?.fullName || user?.displayName || '');
    }
  }, [userAccount, user, fullName]);

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'profile' | 'squad'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b64 = await compressImageFileToBase64(file, 1400);
      if (target === 'profile') setProfilePreview(b64);
      else setSquadPreview(b64);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleTeamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profilePreview || !squadPreview) {
      pushToast('error', 'Upload both your DLS 27 Club Profile screenshot and Squad screenshot.');
      return;
    }
    try {
      const res = await verifyAndRegisterTeam(
        fullName || userAccount?.fullName || user?.displayName || '',
        clubName,
        profilePreview,
        squadPreview
      );
      setAiFeedback({ passed: res.aiPassed, reason: res.reason });
    } catch {
      // Toast already shown by context
    }
  };

  const verifiedPhoneValue = user?.phoneNumber || userAccount?.phoneNumber || '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            My Team & Anti-Cheat Verification
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            One player = One account = One locked DLS 27 club · Register with your Ugandan (+256) phone or email
          </p>
        </div>
        {user && (
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-xs font-semibold text-white hover:border-[#FFD700] cursor-pointer self-start sm:self-auto"
          >
            <LogOut className="w-3.5 h-3.5 text-[#FFD700]" />
            <span>Sign Out</span>
          </button>
        )}
      </div>

      {/* Step 1: Account Sign-In / Phone +256 Registration Gate */}
      {!user ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <PlayerAuthPanel
            heading="Player Login & Phone Registration"
            subheading="No email required. Verify your Ugandan (+256) phone number with SMS or use optional email."
          />

          <div className="dls-metallic-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#FFD700]">
              <ShieldCheck className="w-5 h-5" />
              <h2 className="font-display text-xl font-bold text-white uppercase">
                How Fair-Play Team Lock Works
              </h2>
            </div>
            <ul className="space-y-3 text-xs text-[#B8B8B8] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-[#FFD700] font-bold">01</span>
                <span>
                  Create one verified account using your Ugandan phone number (+256) via SMS OTP — no email address needed. Duplicate accounts per phone are blocked.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-[#FFD700] font-bold">02</span>
                <span>
                  Upload two genuine screenshots from Dream League Soccer 27: your Club Profile screen and your Squad Management screen.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-[#FFD700] font-bold">03</span>
                <span>
                  AI reads your official Club Name, Team Rating, and players, then permanently links your club to your Player ID.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="font-mono text-[#FFD700] font-bold">04</span>
                <span>
                  Private phone numbers stay hidden from the public and are only visible to you and the Tournament Administrator.
                </span>
              </li>
            </ul>
          </div>
        </div>
      ) : !playerVerificationReady ? (
        <div className="dls-metallic-panel rounded-xl p-6 space-y-4 border-[#FFD700]/45 max-w-2xl">
          <div className="flex items-start gap-3">
            <MailCheck className="w-6 h-6 text-[#FFD700] shrink-0" />
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-white uppercase">
                Verify Your Email Address
              </h2>
              <p className="text-xs text-[#B8B8B8] leading-relaxed">
                We sent a verification link to <strong className="text-white">{user.email}</strong>. Click the link in your email, then press Refresh Verification Status below (or sign out to verify with a Ugandan +256 phone number instead).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={refreshAuthUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg dls-gold-button text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Verification Status
            </button>
            <button
              type="button"
              onClick={resendVerificationEmail}
              className="px-4 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-white text-xs font-medium hover:border-[#FFD700] cursor-pointer"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      ) : userAccount?.accountStatus === 'suspended' ? (
        <div className="dls-metallic-panel rounded-xl p-6 border-rose-500/45 space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-rose-400">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="font-display text-xl font-bold uppercase">Account Suspended</h2>
          </div>
          <p className="text-xs text-[#B8B8B8]">
            This account has been suspended by the Tournament Administrator due to a fair-play review. Contact the administrator if you believe this is an error.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Verified Player Identity Bar (Private to owner) */}
          <div className="dls-metallic-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {verifiedPhoneValue ? 'Ugandan Phone Verified' : 'Email Verified'}
              </span>
              <span className="text-white font-semibold">
                {userAccount?.fullName || user.displayName || 'Verified Player'}
              </span>
              {verifiedPhoneValue && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[#FFD700]">
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>
                    {showFullPhone
                      ? formatUgandanPhonePretty(verifiedPhoneValue)
                      : maskPhoneForDisplay(verifiedPhoneValue)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowFullPhone((s) => !s)}
                    className="p-1 text-[#B8B8B8] hover:text-white cursor-pointer"
                    aria-label={showFullPhone ? 'Hide phone number' : 'Show phone number'}
                  >
                    {showFullPhone ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </span>
              )}
              {(user.email || userAccount?.email) && (
                <span className="text-[#B8B8B8]">{user.email || userAccount?.email}</span>
              )}
            </div>
            <div className="font-mono text-[11px] text-[#8f8f8f]">
              Player ID: <span className="text-[#D4AF37]">{user.uid.slice(0, 10)}...</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Locked Team Identity Card OR Registration Form */}
          {myTeam && myTeam.locked ? (
            <div className="dls-gold-panel rounded-xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-lg bg-[#FFD700]/15 border border-[#FFD700]/50 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-6 h-6 text-[#FFD700]" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider">
                      {myTeam.verificationStatus === 'approved'
                        ? 'Admin Approved & Locked'
                        : myTeam.verificationStatus === 'unlock_requested'
                        ? 'Unlock Requested (Locked)'
                        : 'AI Verified & Locked'}
                    </div>
                    <h2 className="font-display text-2xl font-extrabold text-white">
                      {myTeam.clubName}
                    </h2>
                  </div>
                </div>
                <Lock className="w-5 h-5 text-[#FFD700] shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/25">
                  <div className="text-[#8f8f8f]">Manager Name</div>
                  <div className="font-semibold text-white mt-0.5">{myTeam.fullName}</div>
                </div>
                <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/25">
                  <div className="text-[#8f8f8f]">Team Rating</div>
                  <div className="font-mono font-bold text-[#FFD700] mt-0.5">
                    {myTeam.teamRating > 0 ? `${myTeam.teamRating} OVR` : 'Pending Rating'}
                  </div>
                </div>
              </div>

              {myTeam.extractedPlayers?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#D4AF37] uppercase">
                    Verified Squad Players
                  </div>
                  <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 text-xs text-[#B8B8B8] leading-relaxed">
                    {myTeam.extractedPlayers.join(' · ')}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/25">
                <span className="text-xs text-[#B8B8B8]">
                  {myTeam.assignedSlotNumber > 0
                    ? `Assigned to Slot #${myTeam.assignedSlotNumber}`
                    : 'Awaiting group slot assignment by Admin'}
                </span>
                {myTeam.verificationStatus !== 'unlock_requested' && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={requestTeamUnlock}
                    className="px-3.5 py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/35 text-[#FFD700] text-xs font-semibold hover:bg-[#1e1a11] cursor-pointer disabled:opacity-50"
                  >
                    Request Unlock from Admin
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleTeamSubmit} className="dls-metallic-panel rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#FFD700]" />
                <h2 className="font-display text-xl font-bold text-white uppercase">
                  Verify & Lock Your DLS 27 Team
                </h2>
              </div>

              {myTeam?.verificationStatus === 'rejected' && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200">
                  Previous verification was declined: {myTeam.aiNotes}
                </div>
              )}

              {aiFeedback && !aiFeedback.passed && (
                <div className="p-3 rounded-lg bg-[#18130a] border border-[#FFD700]/40 text-xs text-[#FFD700]">
                  AI Review Note: {aiFeedback.reason}
                </div>
              )}

              <div>
                <label htmlFor="team-full-name" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Player Full Name
                </label>
                <input
                  id="team-full-name"
                  type="text"
                  required
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your name in tournament"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div>
                <label htmlFor="team-club-name" className="block text-xs font-medium text-[#B8B8B8] mb-1">
                  Exact DLS 27 Club Name
                </label>
                <input
                  id="team-club-name"
                  type="text"
                  required
                  maxLength={80}
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="Must match your DLS 27 screenshot"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block p-3.5 rounded-lg bg-[#080808] border border-dashed border-[#D4AF37]/40 hover:border-[#FFD700] cursor-pointer space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FFD700]">
                    <Upload className="w-4 h-4" />
                    <span>1. Club Profile Screenshot</span>
                  </div>
                  <p className="text-[11px] text-[#8f8f8f]">
                    Shows club name, crest & rating
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, 'profile')}
                    className="sr-only"
                  />
                  {profilePreview && (
                    <img
                      src={profilePreview}
                      alt="Club profile preview"
                      className="w-full h-24 object-contain rounded border border-[#D4AF37]/30"
                    />
                  )}
                </label>

                <label className="block p-3.5 rounded-lg bg-[#080808] border border-dashed border-[#D4AF37]/40 hover:border-[#FFD700] cursor-pointer space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#FFD700]">
                    <Upload className="w-4 h-4" />
                    <span>2. Squad Screen Screenshot</span>
                  </div>
                  <p className="text-[11px] text-[#8f8f8f]">
                    Shows starting lineup & OVR
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFilePick(e, 'squad')}
                    className="sr-only"
                  />
                  {squadPreview && (
                    <img
                      src={squadPreview}
                      alt="Squad preview"
                      className="w-full h-24 object-contain rounded border border-[#D4AF37]/30"
                    />
                  )}
                </label>
              </div>

              <button
                type="submit"
                disabled={isMutating}
                className="w-full py-3 px-4 rounded-lg dls-gold-button font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {isMutating ? 'AI Checking Screenshots...' : 'Verify & Lock My Team'}
              </button>
            </form>
          )}

          {/* Stored Private Evidence Preview Panel */}
          <div className="dls-metallic-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#FFD700]" />
                <h2 className="font-display text-xl font-bold text-white uppercase">
                  Saved Verification Evidence
                </h2>
              </div>
              <span className="text-xs text-[#8f8f8f]">
                {firebaseStorageStatus === 'connected'
                  ? 'Firebase Storage · Private'
                  : 'Private Evidence Vault'}
              </span>
            </div>

            {!myTeam ? (
              <div className="p-8 text-center text-xs text-[#B8B8B8] border border-[#D4AF37]/15 rounded-lg bg-[#080808]">
                Upload your DLS 27 Club Profile and Squad screenshots to store your verified team evidence here.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#D4AF37]">Club Profile</div>
                    <AuthEvidenceImage
                      evidenceId={myTeam.clubProfileEvidenceId}
                      alt="Verified Club Profile"
                      className="w-full h-44"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#D4AF37]">Locked Squad</div>
                    <AuthEvidenceImage
                      evidenceId={myTeam.squadEvidenceId}
                      alt="Verified Squad"
                      className="w-full h-44"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/20 text-xs text-[#B8B8B8]">
                  <strong className="text-[#FFD700]">AI Notes:</strong> {myTeam.aiNotes}
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
