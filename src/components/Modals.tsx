import React, { useEffect, useState } from 'react';
import { Lock, Plus, Trash2, Trophy, UserPlus, X } from 'lucide-react';
import { useTournament } from '../context/TournamentContext';
import { GoalScorerEntry, GroupFixture, KnockoutMatch, ParticipantSlot } from '../types/tournament';
import { SaveStatusBanner } from './SaveStatusBanner';

interface SlotModalProps {
  slot: ParticipantSlot | null;
  onClose: () => void;
  onOpenAdminLogin?: () => void;
}

export function SlotAllocationModal({ slot, onClose, onOpenAdminLogin }: SlotModalProps) {
  const { fillOrUpdateSlot, clearVacantSlot, isAdmin, adminSessionActive, isMutating, settings } =
    useTournament();
  const canEditAsAdmin = Boolean(isAdmin && adminSessionActive);
  const [playerName, setPlayerName] = useState('');
  const [clubName, setClubName] = useState('');

  useEffect(() => {
    if (slot) {
      setPlayerName(slot.status === 'vacant' ? '' : slot.playerName);
      setClubName(slot.status === 'vacant' ? '' : slot.clubName);
    }
  }, [slot]);

  if (!slot) return null;

  const isLockedSeed = slot.isSeeded && settings.lockSeededParticipants;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await fillOrUpdateSlot(slot.slotNumber, playerName, clubName);
      onClose();
    } catch {
      // SaveStatusBanner displays error and Retry button inside the modal
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slot-modal-title"
    >
      <div className="w-full max-w-md dls-metallic-panel rounded-xl overflow-hidden shadow-2xl">
        <div className="dls-silver-strip flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/25">
          <div>
            <h2 id="slot-modal-title" className="font-display text-xl font-bold tracking-wide text-[#FFD700] uppercase">
              Group {slot.groupId} · Slot #{slot.slotNumber}
            </h2>
            <p className="text-xs text-[#B8B8B8]">
              {slot.status === 'vacant' ? 'Assign player to OPEN SPACE' : `Manage player ${slot.playerName}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#B8B8B8] hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <SaveStatusBanner compact />
          {!canEditAsAdmin ? (
            <div className="space-y-4">
              <p className="text-sm text-[#B8B8B8]">
                Only a verified Tournament Administrator with an active Admin Session can add or edit players in group slots.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminLogin?.();
                }}
                className="w-full py-2.5 px-4 rounded-lg dls-gold-button font-bold text-sm transition-colors cursor-pointer"
              >
                Open Administrator Login
              </button>
            </div>
          ) : isLockedSeed ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-[#141414] border border-[#D4AF37]/30">
                <Lock className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
                <p className="text-xs text-[#B8B8B8] leading-relaxed">
                  Slot #{slot.slotNumber} ({slot.playerName}) is protected by slot lock. Turn off slot lock protection in Settings if you need to edit this entry.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-lg bg-[#181818] border border-[#D4AF37]/25 text-white text-sm font-medium hover:bg-[#222222] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="slot-player-name" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
                  Player Name
                </label>
                <input
                  id="slot-player-name"
                  type="text"
                  required
                  maxLength={60}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Enter player name"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>
              <div>
                <label htmlFor="slot-club-name" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
                  DLS 27 Club Name (Optional)
                </label>
                <input
                  id="slot-club-name"
                  type="text"
                  maxLength={80}
                  value={clubName}
                  onChange={(e) => setClubName(e.target.value)}
                  placeholder="e.g. Royal Gold FC"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#080808] border border-[#D4AF37]/30 text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {slot.status === 'filled' && !slot.isSeeded ? (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={async () => {
                      try {
                        await clearVacantSlot(slot.slotNumber);
                        onClose();
                      } catch {
                        // Error surfaced in SaveStatusBanner
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Reset to OPEN SPACE
                  </button>
                ) : (
                  <span className="text-xs text-[#B8B8B8]">Position #{slot.groupOrder} in Group {slot.groupId}</span>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-[#181818] border border-[#D4AF37]/20 text-white text-sm font-medium hover:bg-[#242424] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isMutating}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg dls-gold-button text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    Save Player
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

interface MatchScoreModalProps {
  mode: 'fixture' | 'knockout';
  fixture?: GroupFixture | null;
  knockoutMatch?: KnockoutMatch | null;
  onClose: () => void;
  onOpenAdminLogin?: () => void;
}

export function MatchScoreModal({
  mode,
  fixture,
  knockoutMatch,
  onClose,
  onOpenAdminLogin,
}: MatchScoreModalProps) {
  const {
    slots,
    settings,
    isAdmin,
    adminSessionActive,
    isMutating,
    saveFixtureResult,
    resetFixtureResult,
    saveKnockoutResult,
    resetKnockoutResult,
  } = useTournament();
  const canEditAsAdmin = Boolean(isAdmin && adminSessionActive);

  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [homePen, setHomePen] = useState(0);
  const [awayPen, setAwayPen] = useState(0);
  const [notes, setNotes] = useState('');
  const [scorers, setScorers] = useState<GoalScorerEntry[]>([]);
  const [newScorerName, setNewScorerName] = useState('');
  const [newScorerSlot, setNewScorerSlot] = useState<number>(0);
  const [newScorerGoals, setNewScorerGoals] = useState(1);

  const activeItem = mode === 'fixture' ? fixture : knockoutMatch;

  useEffect(() => {
    if (mode === 'fixture' && fixture) {
      setHomeScore(fixture.homeScore >= 0 ? fixture.homeScore : 0);
      setAwayScore(fixture.awayScore >= 0 ? fixture.awayScore : 0);
      setNotes(fixture.notes || '');
      setScorers(fixture.scorers || []);
      setNewScorerSlot(fixture.homeSlotNumber);
    } else if (mode === 'knockout' && knockoutMatch) {
      setHomeScore(knockoutMatch.homeScore >= 0 ? knockoutMatch.homeScore : 0);
      setAwayScore(knockoutMatch.awayScore >= 0 ? knockoutMatch.awayScore : 0);
      setHomePen(knockoutMatch.homePenalties >= 0 ? knockoutMatch.homePenalties : 4);
      setAwayPen(knockoutMatch.awayPenalties >= 0 ? knockoutMatch.awayPenalties : 3);
      setScorers(knockoutMatch.scorers || []);
      setNewScorerSlot(knockoutMatch.homeSlotNumber);
    }
    setNewScorerName('');
    setNewScorerGoals(1);
  }, [mode, fixture, knockoutMatch]);

  if (!activeItem) return null;

  const homeSlotNum = activeItem.homeSlotNumber;
  const awaySlotNum = activeItem.awaySlotNumber;
  const homeSlot = slots.find((s) => s.slotNumber === homeSlotNum);
  const awaySlot = slots.find((s) => s.slotNumber === awaySlotNum);
  const homeName = homeSlot && homeSlot.status === 'filled' ? homeSlot.playerName : 'OPEN SPACE';
  const awayName = awaySlot && awaySlot.status === 'filled' ? awaySlot.playerName : 'OPEN SPACE';
  const readyToPlay =
    homeSlotNum > 0 &&
    awaySlotNum > 0 &&
    homeSlot?.status === 'filled' &&
    awaySlot?.status === 'filled';

  const groupLocked =
    mode === 'fixture' && fixture ? settings.lockedGroups?.includes(fixture.groupId) : false;

  const handleAddScorer = () => {
    const chosenSlot = newScorerSlot || homeSlotNum;
    const fallbackName =
      chosenSlot === homeSlotNum ? homeName : chosenSlot === awaySlotNum ? awayName : '';
    const finalName = (newScorerName.trim() || fallbackName).slice(0, 60);
    if (!finalName || chosenSlot <= 0) return;

    setScorers((prev) => {
      const idx = prev.findIndex(
        (s) => s.slotNumber === chosenSlot && s.playerName.toLowerCase() === finalName.toLowerCase()
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          goals: Math.min(30, updated[idx].goals + Math.max(1, newScorerGoals)),
        };
        return updated;
      }
      return [
        ...prev.slice(0, 19),
        { playerName: finalName, slotNumber: chosenSlot, goals: Math.max(1, newScorerGoals) },
      ];
    });
    setNewScorerName('');
    setNewScorerGoals(1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (mode === 'fixture' && fixture) {
        await saveFixtureResult(fixture.id, homeScore, awayScore, scorers, notes);
        onClose();
      } else if (mode === 'knockout' && knockoutMatch) {
        const isDraw = homeScore === awayScore;
        await saveKnockoutResult(
          knockoutMatch.id,
          homeScore,
          awayScore,
          isDraw ? homePen : -1,
          isDraw ? awayPen : -1,
          scorers
        );
        onClose();
      }
    } catch {
      // SaveStatusBanner displays error and Retry inside modal
    }
  };

  const titleText =
    mode === 'fixture' && fixture
      ? `Group ${fixture.groupId} · Matchday ${fixture.matchday}`
      : knockoutMatch?.label || 'Knockout Match';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-modal-title"
    >
      <div className="w-full max-w-lg dls-metallic-panel rounded-xl overflow-hidden max-h-[90vh] flex flex-col shadow-2xl">
        <div className="dls-silver-strip flex items-center justify-between px-5 py-4 border-b border-[#D4AF37]/25">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-4 h-4 text-[#FFD700]" />
            <div>
              <h2 id="match-modal-title" className="font-display text-xl font-bold tracking-wide text-[#FFD700] uppercase">
                {titleText}
              </h2>
              <p className="text-xs text-[#B8B8B8]">
                {homeName} vs {awayName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#B8B8B8] hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          <SaveStatusBanner compact />
          {!canEditAsAdmin ? (
            <div className="space-y-4">
              <p className="text-sm text-[#B8B8B8]">
                Only a verified Tournament Administrator with an active Admin Session can enter or edit official match scores.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminLogin?.();
                }}
                className="w-full py-2.5 px-4 rounded-lg dls-gold-button font-bold text-sm transition-colors cursor-pointer"
              >
                Open Administrator Login
              </button>
            </div>
          ) : groupLocked ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3.5 rounded-lg bg-[#141414] border border-[#D4AF37]/35">
                <Lock className="w-4 h-4 text-[#FFD700] shrink-0 mt-0.5" />
                <p className="text-xs text-[#B8B8B8] leading-relaxed">
                  All 6 matches in Group {fixture?.groupId} are finished and the table is locked. Unlock Group {fixture?.groupId} inside Admin Control before editing scores.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-lg bg-[#181818] border border-[#D4AF37]/25 text-white text-sm font-medium hover:bg-[#222222] cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : !readyToPlay ? (
            <div className="space-y-4">
              <p className="text-sm text-[#FFD700]/90">
                Both players must be filled before entering a score for this match.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 rounded-lg bg-[#181818] border border-[#D4AF37]/25 text-white text-sm font-medium hover:bg-[#222222] cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Scoreboard Inputs */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 p-4 rounded-lg bg-[#080808] border border-[#D4AF37]/30">
                <div className="text-center space-y-2">
                  <div className="text-sm font-semibold text-white truncate">{homeName}</div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={homeScore}
                    onChange={(e) => setHomeScore(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                    aria-label={`${homeName} score`}
                    className="w-20 mx-auto block text-center font-mono text-2xl font-bold tabular-nums py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/40 text-[#FFD700] focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
                <span className="font-display text-2xl font-bold text-[#9C7925]">VS</span>
                <div className="text-center space-y-2">
                  <div className="text-sm font-semibold text-white truncate">{awayName}</div>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={awayScore}
                    onChange={(e) => setAwayScore(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                    aria-label={`${awayName} score`}
                    className="w-20 mx-auto block text-center font-mono text-2xl font-bold tabular-nums py-2 rounded-lg bg-[#141414] border border-[#D4AF37]/40 text-[#FFD700] focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              </div>

              {/* Knockout Penalty Shootout if tied */}
              {mode === 'knockout' && homeScore === awayScore && (
                <div className="p-3.5 rounded-lg bg-[#141414] border border-[#FFD700]/40 space-y-3">
                  <div className="text-xs font-semibold text-[#FFD700] uppercase tracking-wide">
                    Penalty Shootout Winner Required
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#B8B8B8] mb-1">{homeName} Pens</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={homePen}
                        onChange={(e) => setHomePen(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
                        className="w-full px-3 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#B8B8B8] mb-1">{awayName} Pens</label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={awayPen}
                        onChange={(e) => setAwayPen(Math.max(0, Math.min(30, Number(e.target.value) || 0)))}
                        className="w-full px-3 py-1.5 rounded bg-[#080808] border border-[#D4AF37]/30 font-mono text-sm text-white tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Goal Scorers Attribution */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wide">
                    Goal Scorers (Optional)
                  </span>
                  <span className="text-xs text-[#B8B8B8]">Counts automatically</span>
                </div>

                <div className="grid grid-cols-[1fr_1fr_64px_auto] gap-2">
                  <select
                    value={newScorerSlot}
                    onChange={(e) => setNewScorerSlot(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                    aria-label="Team side"
                  >
                    <option value={homeSlotNum}>{homeName}</option>
                    <option value={awaySlotNum}>{awayName}</option>
                  </select>
                  <input
                    type="text"
                    maxLength={60}
                    value={newScorerName}
                    onChange={(e) => setNewScorerName(e.target.value)}
                    placeholder="Player name"
                    className="px-2.5 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newScorerGoals}
                    onChange={(e) => setNewScorerGoals(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                    className="px-2 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-xs font-mono text-center text-white tabular-nums"
                    aria-label="Goals count"
                  />
                  <button
                    type="button"
                    onClick={handleAddScorer}
                    className="px-3 py-2 rounded-lg bg-[#1a1a1a] border border-[#D4AF37]/35 hover:bg-[#242424] text-[#FFD700] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>

                {scorers.length > 0 && (
                  <div className="divide-y divide-[#D4AF37]/15 rounded-lg border border-[#D4AF37]/25 bg-[#080808]">
                    {scorers.map((sc, idx) => (
                      <div key={`${sc.slotNumber}-${sc.playerName}-${idx}`} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 text-white">
                          <span className="font-medium">{sc.playerName}</span>
                          <span className="text-[#9C7925]">·</span>
                          <span className="text-[#B8B8B8]">
                            {sc.slotNumber === homeSlotNum ? homeName : awayName}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-[#FFD700] tabular-nums">
                            {sc.goals} {sc.goals === 1 ? 'goal' : 'goals'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setScorers((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[#B8B8B8] hover:text-rose-400 cursor-pointer"
                            aria-label={`Remove ${sc.playerName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {mode === 'fixture' && (
                <div>
                  <label htmlFor="match-notes" className="block text-xs font-medium text-[#B8B8B8] mb-1.5">
                    Match Note (Optional)
                  </label>
                  <input
                    id="match-notes"
                    type="text"
                    maxLength={200}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Great match, clean sheet"
                    className="w-full px-3.5 py-2 rounded-lg bg-[#080808] border border-[#D4AF37]/25 text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#FFD700]"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#D4AF37]/20">
                {activeItem.status === 'completed' ? (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={async () => {
                      try {
                        if (mode === 'fixture' && fixture) {
                          await resetFixtureResult(fixture.id);
                        } else if (mode === 'knockout' && knockoutMatch) {
                          await resetKnockoutResult(knockoutMatch.id);
                        }
                        onClose();
                      } catch {
                        // SaveStatusBanner displays error and Retry
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Score
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-[#181818] border border-[#D4AF37]/20 text-white text-sm font-medium hover:bg-[#242424] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isMutating}
                    className="px-4 py-2 rounded-lg dls-gold-button text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Save Score
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
