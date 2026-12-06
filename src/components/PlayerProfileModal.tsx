import React, { useMemo } from 'react';
import { Calendar, CheckCircle2, DoorOpen, Lock, ShieldAlert, ShieldCheck, Trophy, X } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { AuthEvidenceImage } from './AuthMedia';

interface PlayerProfileModalProps {
  slotNumber: number | null;
  onClose: () => void;
  onOpenMatchRoom?: (fixtureId: string) => void;
}

export function PlayerProfileModal({ slotNumber, onClose, onOpenMatchRoom }: PlayerProfileModalProps) {
  const {
    user,
    isAdmin,
    adminSessionActive,
    slots,
    teams,
    standings,
    fixtures,
    knockoutMatches,
    matchRooms,
    disciplinaryRecords,
  } = useTournament();

  const hasActiveAdmin = Boolean(isAdmin && adminSessionActive);
  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);

  const slot = useMemo(
    () => (slotNumber ? slots.find((s) => s.slotNumber === slotNumber) || null : null),
    [slotNumber, slots]
  );

  const team = useMemo(() => {
    if (!slot) return null;
    if (slot.ownerUid) {
      const byOwner = teams.find((t) => t.ownerUid === slot.ownerUid);
      if (byOwner) return byOwner;
    }
    return teams.find((t) => t.assignedSlotNumber === slot.slotNumber) || null;
  }, [slot, teams]);

  const standingRow = useMemo(() => {
    if (!slot) return null;
    return standings[slot.groupId]?.find((r) => r.slotNumber === slot.slotNumber) || null;
  }, [slot, standings]);

  const playerDisciplinary = useMemo(() => {
    if (!slot) return [];
    return disciplinaryRecords.filter((d) => d.slotNumber === slot.slotNumber);
  }, [slot, disciplinaryRecords]);

  const upcomingGroupFixtures = useMemo(() => {
    if (!slot) return [];
    return fixtures.filter(
      (f) =>
        f.status !== 'completed' &&
        (f.homeSlotNumber === slot.slotNumber || f.awaySlotNumber === slot.slotNumber)
    );
  }, [slot, fixtures]);

  const matchHistory = useMemo(() => {
    if (!slot) return [];
    const groupDone = fixtures
      .filter(
        (f) =>
          f.status === 'completed' &&
          (f.homeSlotNumber === slot.slotNumber || f.awaySlotNumber === slot.slotNumber)
      )
      .map((f) => ({
        id: f.id,
        stageLabel: `Group ${f.groupId} · Round ${f.matchday}`,
        homeSlot: f.homeSlotNumber,
        awaySlot: f.awaySlotNumber,
        homeScore: f.homeScore,
        awayScore: f.awayScore,
        penalties: '',
      }));

    const koDone = knockoutMatches
      .filter(
        (k) =>
          k.status === 'completed' &&
          (k.homeSlotNumber === slot.slotNumber || k.awaySlotNumber === slot.slotNumber)
      )
      .map((k) => ({
        id: k.id,
        stageLabel: k.label,
        homeSlot: k.homeSlotNumber,
        awaySlot: k.awaySlotNumber,
        homeScore: k.homeScore,
        awayScore: k.awayScore,
        penalties:
          k.homePenalties >= 0 && k.awayPenalties >= 0
            ? ` (${k.homePenalties}-${k.awayPenalties}p)`
            : '',
      }));

    return [...koDone, ...groupDone];
  }, [slot, fixtures, knockoutMatches]);

  // Squad screenshot privacy check: visible to admin, the team owner, or an assigned match-room opponent
  const canViewSquadScreenshot = useMemo(() => {
    if (!team?.squadEvidenceId) return false;
    if (hasActiveAdmin) return true;
    if (!user) return false;
    if (team.ownerUid === user.uid) return true;
    return matchRooms.some(
      (r) =>
        (r.participantOneUid === user.uid && r.participantTwoUid === team.ownerUid) ||
        (r.participantTwoUid === user.uid && r.participantOneUid === team.ownerUid)
    );
  }, [team, hasActiveAdmin, user, matchRooms]);

  if (!slot || slot.status === 'vacant') return null;

  const rating = team?.teamRating || slot.teamRating || 0;
  const clubName = team?.clubName || slot.clubName || `${slot.playerName} FC`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-profile-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl dls-metallic-panel rounded-xl overflow-hidden border border-[#FFD700]/45 my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="dls-silver-strip px-5 py-4 border-b border-[#D4AF37]/25 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
              <span>Group {slot.groupId}</span>
              <span aria-hidden="true">·</span>
              <span>Slot #{String(slot.slotNumber).padStart(2, '0')}</span>
              {standingRow && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#FFD700]">Rank #{standingRow.pos}</span>
                </>
              )}
            </div>
            <h2
              id="player-profile-title"
              className="font-display text-2xl sm:text-3xl font-extrabold text-white mt-0.5 flex items-center gap-2"
            >
              <span className="truncate">{team?.fullName || slot.playerName}</span>
              {(slot.verified || team?.verificationStatus === 'approved' || team?.verificationStatus === 'ai_verified') && (
                <ShieldCheck className="w-5 h-5 text-[#FFD700] shrink-0" aria-label="Verified Club" />
              )}
            </h2>
            <div className="text-xs text-[#B8B8B8] mt-0.5">
              Registered Club: <strong className="text-[#FFD700]">{clubName}</strong>
              {rating > 0 ? ` · Team Rating ${rating} OVR` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-[#141414] border border-[#D4AF37]/30 text-[#B8B8B8] hover:text-white cursor-pointer shrink-0"
            aria-label="Close player profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* W / D / L / Points Summary */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {[
              { label: 'Wins', value: standingRow?.won ?? 0, gold: false },
              { label: 'Draws', value: standingRow?.drawn ?? 0, gold: false },
              { label: 'Losses', value: standingRow?.lost ?? 0, gold: false },
              { label: 'GF / GA', value: `${standingRow?.goalsFor ?? 0}/${standingRow?.goalsAgainst ?? 0}`, gold: false },
              {
                label: 'GD',
                value:
                  standingRow && standingRow.goalDifference > 0
                    ? `+${standingRow.goalDifference}`
                    : String(standingRow?.goalDifference ?? 0),
                gold: false,
              },
              { label: 'Total Points', value: standingRow?.points ?? 0, gold: true },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-center"
              >
                <div className="text-[11px] text-[#8f8f8f]">{item.label}</div>
                <div
                  className={`font-mono text-lg font-extrabold tabular-nums mt-0.5 ${
                    item.gold ? 'text-[#FFD700]' : 'text-white'
                  }`}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {/* Squad Screenshot Section */}
          <div className="p-4 rounded-xl bg-[#080808] border border-[#D4AF37]/25 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Registered Squad Verification
              </div>
              <span className="text-[11px] text-[#B8B8B8]">
                {team
                  ? team.locked
                    ? 'Identity Locked'
                    : team.verificationStatus.replace(/_/g, ' ')
                  : 'Awaiting screenshot upload'}
              </span>
            </div>

            {canViewSquadScreenshot && team?.squadEvidenceId ? (
              <div className="space-y-2">
                <AuthEvidenceImage
                  evidenceId={team.squadEvidenceId}
                  alt={`${slot.playerName} registered squad`}
                  className="w-full max-h-60 mx-auto"
                />
                {team.extractedPlayers?.length > 0 && (
                  <p className="text-[11px] text-[#B8B8B8]">
                    <strong className="text-white">Squad:</strong> {team.extractedPlayers.join(' · ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-[#101010] border border-[#D4AF37]/15 flex items-center gap-3 text-xs text-[#B8B8B8]">
                <Lock className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>
                  {team?.squadEvidenceId
                    ? 'Verified squad screenshot is private and unlocked automatically inside scheduled Match Rooms for assigned opponents and Administrators.'
                    : 'This participant has not uploaded squad screenshots yet.'}
                </span>
              </div>
            )}
          </div>

          {/* Upcoming Fixtures & Completed Match History */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Upcoming Fixtures */}
            <div className="rounded-xl bg-[#080808] border border-[#D4AF37]/25 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#D4AF37]/20 flex items-center gap-2 text-xs font-bold text-[#FFD700] uppercase">
                <Calendar className="w-3.5 h-3.5" />
                Upcoming Fixtures ({upcomingGroupFixtures.length})
              </div>
              <div className="divide-y divide-[#D4AF37]/15 max-h-56 overflow-y-auto text-xs">
                {upcomingGroupFixtures.length === 0 ? (
                  <div className="p-4 text-[#8f8f8f]">All group fixtures completed.</div>
                ) : (
                  upcomingGroupFixtures.map((fix) => {
                    const home = slotMap.get(fix.homeSlotNumber);
                    const away = slotMap.get(fix.awaySlotNumber);
                    const roomExists = matchRooms.some((r) => r.fixtureId === fix.id);
                    const canOpenRoom =
                      onOpenMatchRoom &&
                      roomExists &&
                      (hasActiveAdmin ||
                        (user &&
                          (home?.ownerUid === user.uid || away?.ownerUid === user.uid)));

                    return (
                      <div key={fix.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] text-[#D4AF37]">
                            Round {fix.matchday}
                            {fix.scheduledDate ? ` · ${fix.scheduledDate}` : ''}
                          </div>
                          <div className="font-semibold text-white truncate">
                            {home?.status === 'filled' ? home.playerName : 'OPEN SPACE'} vs{' '}
                            {away?.status === 'filled' ? away.playerName : 'OPEN SPACE'}
                          </div>
                        </div>
                        {canOpenRoom ? (
                          <button
                            type="button"
                            onClick={() => {
                              onOpenMatchRoom(fix.id);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#181818] border border-[#D4AF37]/35 text-[#FFD700] font-semibold cursor-pointer shrink-0"
                          >
                            <DoorOpen className="w-3 h-3" />
                            Room
                          </button>
                        ) : (
                          <span className="font-mono text-[#8f8f8f] shrink-0">VS</span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Match History */}
            <div className="rounded-xl bg-[#080808] border border-[#D4AF37]/25 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#D4AF37]/20 flex items-center gap-2 text-xs font-bold text-[#FFD700] uppercase">
                <Trophy className="w-3.5 h-3.5" />
                Match History ({matchHistory.length})
              </div>
              <div className="divide-y divide-[#D4AF37]/15 max-h-56 overflow-y-auto text-xs">
                {matchHistory.length === 0 ? (
                  <div className="p-4 text-[#8f8f8f]">No completed matches recorded yet.</div>
                ) : (
                  matchHistory.map((m) => {
                    const home = slotMap.get(m.homeSlot);
                    const away = slotMap.get(m.awaySlot);
                    const isHome = m.homeSlot === slot.slotNumber;
                    const myGoals = isHome ? m.homeScore : m.awayScore;
                    const oppGoals = isHome ? m.awayScore : m.homeScore;
                    const outcome = myGoals > oppGoals ? 'W' : myGoals < oppGoals ? 'L' : 'D';
                    return (
                      <div key={m.id} className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] text-[#D4AF37]">{m.stageLabel}</div>
                          <div className="font-semibold text-white truncate">
                            {home?.playerName} vs {away?.playerName}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-[#FFD700] tabular-nums">
                            {m.homeScore} - {m.awayScore}
                            {m.penalties}
                          </span>
                          <span
                            className={`w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold ${
                              outcome === 'W'
                                ? 'bg-[#FFD700]/20 text-[#FFD700]'
                                : outcome === 'L'
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-[#222222] text-[#B8B8B8]'
                            }`}
                          >
                            {outcome}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {playerDisciplinary.length > 0 && (
            <div className="rounded-xl bg-[#080808] border border-rose-500/35 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-rose-500/25 flex items-center gap-2 text-xs font-bold text-rose-300 uppercase">
                <ShieldAlert className="w-3.5 h-3.5" />
                Disciplinary History ({playerDisciplinary.length})
              </div>
              <div className="divide-y divide-[#D4AF37]/15 text-xs">
                {playerDisciplinary.map((rec) => (
                  <div key={rec.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-white uppercase">
                        {rec.recordType.replace(/_/g, ' ')}
                        {rec.recordType === 'point_deduction' && rec.pointsDeducted > 0
                          ? ` (-${rec.pointsDeducted} pts)`
                          : ''}
                      </div>
                      <div className="text-[#B8B8B8]">{rec.reason}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        rec.status === 'active'
                          ? 'bg-rose-500/15 text-rose-300 border border-rose-500/35'
                          : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#D4AF37]/20 bg-[#080808] flex items-center justify-between text-xs shrink-0">
          <span className="text-[#8f8f8f] inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
            DLS TOURNAMENT 2027 Official Player Dossier
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg dls-gold-button font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
