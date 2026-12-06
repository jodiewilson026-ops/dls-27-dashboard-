import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Copy,
  DoorOpen,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { AuthEvidenceImage, compressImageFileToBase64 } from './AuthMedia';
import { PlayerAuthPanel } from './PlayerAuthPanel';

interface MatchRoomSectionProps {
  initialFixtureId?: string | null;
}

export function MatchRoomSection({ initialFixtureId }: MatchRoomSectionProps) {
  const {
    user,
    isAdmin: hasAdminRole,
    adminSessionActive,
    isMutating,
    fixtures,
    slots,
    teams,
    matchRooms,
    matchSubmissions,
    createOrSyncMatchRoom,
    regenerateMatchCode,
    updateRoomFriendMatchCode,
    confirmOpponentTeamInMatchRoom,
    reportOpponentInMatchRoom,
    submitMatchScoreboard,
    confirmMatchSubmission,
    disputeMatchSubmission,
    pushToast,
  } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [editingCode, setEditingCode] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [disputeOpenId, setDisputeOpenId] = useState<string | null>(null);
  const [disputeReasonById, setDisputeReasonById] = useState<Record<string, string>>({});
  const [scoreboardPreview, setScoreboardPreview] = useState('');
  const [submissionFeedback, setSubmissionFeedback] = useState<{
    status: string;
    notes: string;
    score: string;
    clubs: string;
    confidence: number;
  } | null>(null);

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);
  const teamByUid = useMemo(() => new Map(teams.map((t) => [t.ownerUid, t])), [teams]);

  useEffect(() => {
    if (initialFixtureId) {
      setSelectedFixtureId(initialFixtureId);
    } else if (!selectedFixtureId && matchRooms.length > 0) {
      setSelectedFixtureId(matchRooms[0].fixtureId);
    }
  }, [initialFixtureId, matchRooms, selectedFixtureId]);

  const activeRoom = useMemo(
    () => matchRooms.find((r) => r.fixtureId === selectedFixtureId) || null,
    [matchRooms, selectedFixtureId]
  );

  const activeFixture = useMemo(
    () => fixtures.find((f) => f.id === selectedFixtureId) || null,
    [fixtures, selectedFixtureId]
  );

  const roomSubmissions = useMemo(
    () => matchSubmissions.filter((s) => s.fixtureId === selectedFixtureId),
    [matchSubmissions, selectedFixtureId]
  );

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      pushToast('success', `Copied Friend Match Code: ${code}`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('info', `Match Code: ${code}`);
    }
  };

  const handleScoreboardPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const b64 = await compressImageFileToBase64(file, 1400);
      setScoreboardPreview(b64);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmitScoreboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !scoreboardPreview) {
      pushToast('error', 'Upload your full-time DLS 27 scoreboard screenshot first.');
      return;
    }
    try {
      const res = await submitMatchScoreboard(activeRoom.fixtureId, scoreboardPreview);
      setSubmissionFeedback({
        status: res.aiVerificationStatus,
        notes: res.notes,
        score: `${res.extractedScoreOne} - ${res.extractedScoreTwo}`,
        clubs: `${res.extractedClubOne} vs ${res.extractedClubTwo}`,
        confidence: res.confidence,
      });
      setScoreboardPreview('');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Could not verify scoreboard.');
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    await reportOpponentInMatchRoom(activeRoom.fixtureId, reportReason);
    setReportReason('');
    setReportOpen(false);
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto">
        <PlayerAuthPanel
          heading="Private Match Rooms Login"
          subheading="Sign in with your Ugandan phone number (+256), email, or Google to open your private Match Room, view opponent squads, and upload scores."
        />
      </div>
    );
  }

  const slotOne = activeRoom ? slotMap.get(activeRoom.participantOneSlot) : undefined;
  const slotTwo = activeRoom ? slotMap.get(activeRoom.participantTwoSlot) : undefined;
  const teamOne = activeRoom ? teamByUid.get(activeRoom.participantOneUid) : undefined;
  const teamTwo = activeRoom ? teamByUid.get(activeRoom.participantTwoUid) : undefined;

  const isPlayerOne = Boolean(activeRoom && activeRoom.participantOneUid === user.uid);
  const isPlayerTwo = Boolean(activeRoom && activeRoom.participantTwoUid === user.uid);
  const iConfirmed =
    (isPlayerOne && activeRoom?.playerOneConfirmed) ||
    (isPlayerTwo && activeRoom?.playerTwoConfirmed);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Private Match Rooms
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            Only the 2 assigned players and the Administrator can enter each room
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
        {/* Room Selector Sidebar */}
        <div className="dls-metallic-panel rounded-xl overflow-hidden">
          <div className="dls-silver-strip px-4 py-3 border-b border-[#D4AF37]/20 text-xs font-bold text-[#FFD700] uppercase">
            Your Assigned Rooms ({matchRooms.length})
          </div>
          <div className="divide-y divide-[#D4AF37]/15 max-h-[500px] overflow-y-auto">
            {matchRooms.length === 0 ? (
              <div className="p-5 text-xs text-[#B8B8B8] space-y-3">
                <p>No private Match Rooms opened for your account yet.</p>
                {isAdmin && activeFixture && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => createOrSyncMatchRoom(activeFixture.id)}
                    className="w-full py-2 px-3 rounded-lg dls-gold-button text-xs font-bold cursor-pointer"
                  >
                    Open Room for Match #{activeFixture.matchNumber}
                  </button>
                )}
              </div>
            ) : (
              matchRooms.map((room) => {
                const s1 = slotMap.get(room.participantOneSlot);
                const s2 = slotMap.get(room.participantTwoSlot);
                const active = room.fixtureId === selectedFixtureId;
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => {
                      setSelectedFixtureId(room.fixtureId);
                      setSubmissionFeedback(null);
                    }}
                    className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                      active ? 'bg-[#D4AF37]/15 border-l-2 border-[#FFD700]' : 'hover:bg-[#17140d]'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-[#D4AF37]">{room.roundLabel}</div>
                    <div className="text-sm font-semibold text-white truncate mt-0.5">
                      {s1?.playerName || `Slot #${room.participantOneSlot}`} vs{' '}
                      {s2?.playerName || `Slot #${room.participantTwoSlot}`}
                    </div>
                    <div className="text-[11px] text-[#8f8f8f] capitalize mt-0.5">
                      Status: {room.matchStatus.replace(/_/g, ' ')}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Room View */}
        {!activeRoom ? (
          <div className="dls-metallic-panel rounded-xl p-8 text-center space-y-3">
            <DoorOpen className="w-10 h-10 text-[#9C7925] mx-auto" />
            <h2 className="font-display text-xl font-bold text-white uppercase">
              {selectedFixtureId ? 'Match Room Not Opened Yet' : 'Select a Match Room'}
            </h2>
            <p className="text-xs text-[#B8B8B8] max-w-md mx-auto">
              {selectedFixtureId && isAdmin
                ? 'Both players have not been linked into this private room yet. Click below to generate the private Match Room and Friend Match Code.'
                : 'Choose one of your assigned matches from the left to inspect your opponent’s verified club, copy your DLS Friend Match Code, and upload your scoreboard.'}
            </p>
            {selectedFixtureId && isAdmin && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() => createOrSyncMatchRoom(selectedFixtureId)}
                className="px-4 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Open Private Match Room Now
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Header & Friend Match Code */}
            <div className="dls-gold-panel rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider">
                  {activeRoom.roundLabel} · {activeFixture ? `Match #${activeFixture.matchNumber}` : activeRoom.fixtureId}
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                  {slotOne?.playerName} vs {slotTwo?.playerName}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#B8B8B8] mt-1">
                  <span>
                    Room Status: <strong className="text-white uppercase">{activeRoom.matchStatus.replace(/_/g, ' ')}</strong>
                  </span>
                  {activeFixture?.scheduledDate && (
                    <span>
                      Kick-off: <strong className="text-white">{activeFixture.scheduledDate}</strong>
                    </span>
                  )}
                  {activeFixture?.deadlineAt && (
                    <span className="text-amber-300 font-semibold">
                      Deadline: {activeFixture.deadlineAt}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#080808] border border-[#FFD700]/45 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#D4AF37] uppercase">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    DLS Friend Match Code
                  </span>
                  {(isPlayerOne || isPlayerTwo || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodeDraft(activeRoom.friendMatchCode);
                        setEditingCode((v) => !v);
                      }}
                      className="text-[11px] text-[#FFD700] hover:underline cursor-pointer"
                    >
                      {editingCode ? 'Cancel' : 'Enter DLS Code'}
                    </button>
                  )}
                </div>
                {editingCode ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await updateRoomFriendMatchCode(activeRoom.fixtureId, codeDraft);
                      setEditingCode(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={codeDraft}
                      onChange={(e) => setCodeDraft(e.target.value.toUpperCase())}
                      placeholder="Enter in-game DLS code"
                      className="w-36 px-2.5 py-1.5 rounded bg-[#141414] border border-[#D4AF37]/40 font-mono text-xs text-[#FFD700] uppercase focus:outline-none focus:border-[#FFD700]"
                    />
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-3 py-1.5 rounded-md dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Confirm Code
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-lg font-extrabold tracking-widest text-[#FFD700]">
                      {activeRoom.friendMatchCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(activeRoom.friendMatchCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md dls-gold-button text-xs font-bold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copied ? 'COPIED' : 'COPY CODE'}
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => regenerateMatchCode(activeRoom.fixtureId)}
                        title="Regenerate Friend Match Code"
                        className="p-1.5 rounded-md bg-[#181818] border border-[#D4AF37]/30 text-[#FFD700] hover:bg-[#242424] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Both Players' Locked Club & Squad Screenshots */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  label: 'Player 1 (Home)',
                  slot: slotOne,
                  team: teamOne,
                  confirmed: activeRoom.playerOneConfirmed,
                  confirmedAt: activeRoom.playerOneConfirmedAt,
                },
                {
                  label: 'Player 2 (Away)',
                  slot: slotTwo,
                  team: teamTwo,
                  confirmed: activeRoom.playerTwoConfirmed,
                  confirmedAt: activeRoom.playerTwoConfirmedAt,
                },
              ].map((side) => (
                <div key={side.label} className="dls-metallic-panel rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold text-[#D4AF37] uppercase">{side.label}</div>
                      <div className="text-base font-bold text-white flex items-center gap-1.5">
                        {side.slot?.playerName || side.team?.fullName}
                        <ShieldCheck className="w-4 h-4 text-[#FFD700]" />
                      </div>
                      <div className="text-xs text-[#B8B8B8]">
                        Club: <strong className="text-white">{side.team?.clubName || side.slot?.clubName}</strong>
                        {side.team?.teamRating ? ` · Rating ${side.team.teamRating}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        side.confirmed ? 'text-[#FFD700]' : 'text-[#8f8f8f]'
                      }`}
                    >
                      {side.confirmed ? 'Opponent Checked' : 'Pending Check'}
                    </span>
                  </div>

                  <AuthEvidenceImage
                    evidenceId={side.team?.squadEvidenceId || ''}
                    alt={`${side.slot?.playerName} verified squad`}
                    className="w-full h-44"
                  />

                  {side.confirmedAt && (
                    <div className="text-[11px] text-[#8f8f8f]">
                      Confirmed at {new Date(side.confirmedAt).toLocaleString()}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Pre-Match Verification Confirmation + Report Team */}
            <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-white uppercase">
                    Pre-Match Fair-Play Check
                  </h3>
                  <p className="text-xs text-[#B8B8B8]">
                    Compare the in-game DLS 27 team against the locked screenshot above before playing.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(isPlayerOne || isPlayerTwo) && (
                    <button
                      type="button"
                      disabled={isMutating || iConfirmed}
                      onClick={() => confirmOpponentTeamInMatchRoom(activeRoom.fixtureId)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {iConfirmed
                        ? 'TEAM CONFIRMED'
                        : "I HAVE CHECKED AND CONFIRMED THE OPPONENT'S TEAM"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setReportOpen((o) => !o)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-rose-500/45 text-rose-300 text-xs font-semibold hover:bg-rose-500/10 cursor-pointer"
                  >
                    <AlertOctagon className="w-4 h-4" />
                    REPORT TEAM
                  </button>
                </div>
              </div>

              {activeRoom.matchStatus === 'reported' && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200">
                  <strong>Flagged for Admin Review:</strong> {activeRoom.reportReason}
                </div>
              )}

              {reportOpen && (
                <form onSubmit={handleReportSubmit} className="p-4 rounded-lg bg-[#080808] border border-rose-500/35 space-y-3">
                  <label className="block text-xs font-semibold text-rose-300">
                    Why are you reporting this opponent?
                  </label>
                  <input
                    type="text"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="e.g. Opponent used a different club name or different squad rating"
                    className="w-full px-3 py-2 rounded-lg bg-[#121212] border border-rose-500/35 text-xs text-white focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-bold hover:bg-rose-400 cursor-pointer"
                    >
                      Send Report to Admin
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportOpen(false)}
                      className="px-3 py-2 rounded-lg bg-[#181818] text-[#B8B8B8] text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Post-Match AI Scoreboard Submission */}
            <div className="dls-metallic-panel rounded-xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#FFD700]" />
                <div>
                  <h3 className="font-display text-lg font-bold text-white uppercase">
                    Upload Final Match Scoreboard
                  </h3>
                  <p className="text-xs text-[#B8B8B8]">
                    Scoreboard screenshot is required. AI verifies both Club Names and scores before Admin approval.
                  </p>
                </div>
              </div>

              {submissionFeedback && (
                <div className="p-4 rounded-lg bg-[#080808] border border-[#FFD700]/45 space-y-1 text-xs">
                  <div className="font-bold text-[#FFD700] uppercase">
                    AI Status: {submissionFeedback.status.replace(/_/g, ' ')} ({submissionFeedback.confidence}% confidence)
                  </div>
                  <div className="text-white font-semibold">
                    Detected: {submissionFeedback.clubs} · Score {submissionFeedback.score}
                  </div>
                  <div className="text-[#B8B8B8]">{submissionFeedback.notes}</div>
                </div>
              )}

              <form onSubmit={handleSubmitScoreboard} className="space-y-3">
                <label className="block p-4 rounded-lg bg-[#080808] border border-dashed border-[#D4AF37]/40 hover:border-[#FFD700] cursor-pointer space-y-2 text-center">
                  <Upload className="w-5 h-5 text-[#FFD700] mx-auto" />
                  <div className="text-xs font-semibold text-white">
                    Click to select DLS 27 Full-Time Scoreboard Screenshot
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleScoreboardPick}
                    className="sr-only"
                  />
                  {scoreboardPreview && (
                    <img
                      src={scoreboardPreview}
                      alt="Scoreboard preview"
                      className="max-h-48 mx-auto rounded border border-[#D4AF37]/30 mt-2"
                    />
                  )}
                </label>

                <button
                  type="submit"
                  disabled={isMutating || !scoreboardPreview}
                  className="px-5 py-2.5 rounded-lg dls-gold-button text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isMutating ? 'AI Reading Scoreboard...' : 'Submit Scoreboard for AI Verification'}
                </button>
              </form>

              {roomSubmissions.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#D4AF37]/20">
                  <div className="text-xs font-semibold text-[#D4AF37] uppercase">
                    Match Submissions ({roomSubmissions.length})
                  </div>
                  {roomSubmissions.map((sub) => {
                    const isOpponent =
                      (isPlayerOne || isPlayerTwo) && sub.submittedByUid !== user.uid;
                    const oppStatus = sub.opponentConfirmationStatus || 'pending_opponent';
                    const isDisputingThis = disputeOpenId === sub.id;

                    return (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-lg bg-[#080808] border border-[#D4AF37]/25 space-y-3 text-xs"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="font-semibold text-white text-sm">
                              {sub.extractedClubOne} {sub.extractedScoreOne} - {sub.extractedScoreTwo} {sub.extractedClubTwo}
                            </div>
                            <div className="text-[#8f8f8f]">
                              AI: {sub.aiVerificationStatus.replace(/_/g, ' ')} ({sub.verificationConfidence}%) · {sub.aiNotes}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
                              <span
                                className={`font-semibold uppercase ${
                                  oppStatus === 'confirmed_by_opponent'
                                    ? 'text-emerald-400'
                                    : oppStatus === 'disputed_by_opponent'
                                    ? 'text-rose-400'
                                    : 'text-[#D4AF37]'
                                }`}
                              >
                                Opponent: {oppStatus.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={`font-bold uppercase ${
                                  sub.adminApprovalStatus === 'approved'
                                    ? 'text-[#FFD700]'
                                    : sub.adminApprovalStatus === 'rejected'
                                    ? 'text-rose-400'
                                    : 'text-[#B8B8B8]'
                                }`}
                              >
                                Admin: {sub.adminApprovalStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                            {sub.disputeReason && (
                              <div className="text-rose-300 text-[11px]">
                                Dispute Reason: {sub.disputeReason}
                              </div>
                            )}
                          </div>

                          {sub.scoreboardEvidenceId && (
                            <div className="w-28 shrink-0">
                              <AuthEvidenceImage
                                evidenceId={sub.scoreboardEvidenceId}
                                alt="Submitted match scoreboard"
                                className="w-28 h-16"
                              />
                            </div>
                          )}
                        </div>

                        {/* Opponent Score Confirmation & Dispute Controls */}
                        {isOpponent && sub.adminApprovalStatus === 'pending_admin' && (
                          <div className="pt-2 border-t border-[#D4AF37]/15 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {oppStatus !== 'confirmed_by_opponent' && (
                                <button
                                  type="button"
                                  disabled={isMutating}
                                  onClick={() => void confirmMatchSubmission(sub.id)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md dls-gold-button font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Confirm Match Score
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDisputeOpenId(isDisputingThis ? null : sub.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-rose-500/45 text-rose-300 font-semibold hover:bg-rose-500/10 cursor-pointer"
                              >
                                <AlertOctagon className="w-3.5 h-3.5" />
                                {isDisputingThis ? 'Cancel Dispute' : 'Dispute Score'}
                              </button>
                            </div>

                            {isDisputingThis && (
                              <form
                                onSubmit={async (e) => {
                                  e.preventDefault();
                                  await disputeMatchSubmission(sub.id, disputeReasonById[sub.id] || '');
                                  setDisputeOpenId(null);
                                }}
                                className="flex flex-col sm:flex-row gap-2 pt-1"
                              >
                                <input
                                  type="text"
                                  required
                                  value={disputeReasonById[sub.id] || ''}
                                  onChange={(e) =>
                                    setDisputeReasonById((p) => ({ ...p, [sub.id]: e.target.value }))
                                  }
                                  placeholder="Explain why this score is wrong (e.g. actual full-time score was 2-1)"
                                  className="flex-1 px-3 py-1.5 rounded bg-[#121212] border border-rose-500/40 text-white focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={isMutating}
                                  className="px-3.5 py-1.5 rounded bg-rose-600 text-white font-bold hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                                >
                                  Submit Dispute
                                </button>
                              </form>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
