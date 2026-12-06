import React, { useMemo } from 'react';
import { RefreshCw, ShieldCheck, Trophy } from 'lucide-react';
import { GROUP_IDS } from '../data/initialSeed';
import { useTournament } from '../context/TournamentContext';
import { KnockoutMatch } from '../types/tournament';

interface KnockoutBracketSectionProps {
  onSelectKnockout: (match: KnockoutMatch) => void;
}

export function KnockoutBracketSection({ onSelectKnockout }: KnockoutBracketSectionProps) {
  const {
    knockoutMatches,
    slots,
    standings,
    syncKnockoutFromStandings,
    isAdmin: hasAdminRole,
    adminSessionActive,
    isMutating,
  } = useTournament();
  const isAdmin = Boolean(hasAdminRole && adminSessionActive);

  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slotNumber, s])), [slots]);
  const byId = useMemo(
    () => new Map(knockoutMatches.map((k) => [k.id, k])),
    [knockoutMatches]
  );

  const completedGroupsCount = useMemo(
    () => GROUP_IDS.filter((g) => standings[g]?.[0]?.groupCompleted).length,
    [standings]
  );

  const grandFinal = byId.get('FINAL');
  const thirdPlace = byId.get('3RD');

  const championSlot =
    grandFinal && grandFinal.winnerSlotNumber > 0
      ? slotMap.get(grandFinal.winnerSlotNumber)
      : null;

  const thirdPlaceSlot =
    thirdPlace && thirdPlace.winnerSlotNumber > 0
      ? slotMap.get(thirdPlace.winnerSlotNumber)
      : null;

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || '?';

  const renderBracketCard = (matchId: string, highlightGold = false, compact = false) => {
    const match = byId.get(matchId);
    if (!match) return null;

    const home = slotMap.get(match.homeSlotNumber);
    const away = slotMap.get(match.awaySlotNumber);
    const homeReady = match.homeSlotNumber > 0 && home?.status === 'filled';
    const awayReady = match.awaySlotNumber > 0 && away?.status === 'filled';
    const homeName = homeReady ? home!.playerName : match.homeSeedLabel;
    const awayName = awayReady ? away!.playerName : match.awaySeedLabel;
    const isCompleted = match.status === 'completed';
    const homeWon = isCompleted && match.winnerSlotNumber === match.homeSlotNumber;
    const awayWon = isCompleted && match.winnerSlotNumber === match.awaySlotNumber;

    return (
      <button
        type="button"
        onClick={() => onSelectKnockout(match)}
        className={`w-full text-left rounded-xl overflow-hidden transition-all cursor-pointer ${
          highlightGold
            ? 'dls-gold-panel shadow-[0_0_25px_rgba(212,175,55,0.22)] hover:border-[#FFD700]'
            : 'dls-metallic-panel hover:border-[#FFD700]/65'
        }`}
      >
        {/* Top Tag Bar */}
        <div className="px-3 py-1.5 border-b border-[#D4AF37]/20 bg-black/60 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
          <span className={highlightGold ? 'text-[#FFD700]' : 'text-[#D4AF37]'}>
            {match.label}
          </span>
          <span className="text-[#8f8f8f]">
            {isCompleted
              ? match.homePenalties >= 0
                ? `PENS ${match.homePenalties}-${match.awayPenalties}`
                : 'FT'
              : homeReady && awayReady
              ? 'READY'
              : 'TBD'}
          </span>
        </div>

        {/* Team Rows */}
        <div className="divide-y divide-[#D4AF37]/15 text-xs">
          {[
            { name: homeName, ready: homeReady, won: homeWon, score: match.homeScore, verified: home?.verified },
            { name: awayName, ready: awayReady, won: awayWon, score: match.awayScore, verified: away?.verified },
          ].map((side, idx) => (
            <div
              key={idx}
              className={`px-3 ${compact ? 'py-2' : 'py-2.5'} flex items-center justify-between gap-2 ${
                side.won ? 'bg-[#D4AF37]/15 text-[#FFD700] font-bold' : 'text-white'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 border ${
                    side.won
                      ? 'bg-[#FFD700] text-[#080808] border-[#FFD700]'
                      : side.ready
                      ? 'bg-[#141414] text-[#D4AF37] border-[#D4AF37]/45'
                      : 'bg-[#0b0b0b] text-[#666666] border-[#D4AF37]/20'
                  }`}
                >
                  {side.ready ? getInitials(side.name) : idx === 0 ? '1' : '2'}
                </span>
                <span
                  className={`truncate ${
                    !side.ready ? 'font-mono text-[11px] text-[#8f8f8f]' : 'text-xs'
                  }`}
                >
                  {side.name}
                </span>
                {side.verified && <ShieldCheck className="w-3 h-3 text-[#FFD700] shrink-0" />}
              </div>
              <span
                className={`font-mono font-bold tabular-nums text-xs shrink-0 px-1.5 py-0.5 rounded ${
                  side.won
                    ? 'bg-[#FFD700] text-[#080808]'
                    : 'bg-[#080808] text-[#FFD700] border border-[#D4AF37]/20'
                }`}
              >
                {isCompleted ? side.score : '–'}
              </span>
            </div>
          ))}
        </div>

        {(match.scheduledDate || match.deadlineAt) && (
          <div className="px-3 py-1 border-t border-[#D4AF37]/15 bg-black/50 text-[10px] text-[#B8B8B8] flex items-center justify-between gap-2 truncate">
            <span>{match.scheduledDate || 'Scheduled'}</span>
            {match.deadlineAt && <span className="text-amber-300">DL: {match.deadlineAt}</span>}
          </div>
        )}
      </button>
    );
  };

  // Symmetrical Horizontal Pair Connector (Left side flows -> Right; Right side flows -> Left)
  const renderPairConnector = (direction: 'left-to-right' | 'right-to-left') => (
    <div className="flex flex-col justify-around h-full py-10">
      {[0, 1].map((idx) => (
        <div key={idx} className="relative flex-1 flex items-center">
          <svg
            viewBox="0 0 36 120"
            preserveAspectRatio="none"
            className="w-full h-28 overflow-visible"
            aria-hidden="true"
          >
            {direction === 'left-to-right' ? (
              <path
                d="M 0 18 H 18 V 102 H 0 M 18 60 H 36"
                fill="none"
                stroke="#D4AF37"
                strokeOpacity="0.55"
                strokeWidth="2"
              />
            ) : (
              <path
                d="M 36 18 H 18 V 102 H 36 M 18 60 H 0"
                fill="none"
                stroke="#D4AF37"
                strokeOpacity="0.55"
                strokeWidth="2"
              />
            )}
          </svg>
        </div>
      ))}
    </div>
  );

  const renderSingleConnector = (direction: 'left-to-right' | 'right-to-left') => (
    <div className="flex items-center justify-center h-full">
      <svg
        viewBox="0 0 36 220"
        preserveAspectRatio="none"
        className="w-full h-64 overflow-visible"
        aria-hidden="true"
      >
        {direction === 'left-to-right' ? (
          <path
            d="M 0 30 H 18 V 190 H 0 M 18 110 H 36"
            fill="none"
            stroke="#D4AF37"
            strokeOpacity="0.6"
            strokeWidth="2"
          />
        ) : (
          <path
            d="M 36 30 H 18 V 190 H 36 M 18 110 H 0"
            fill="none"
            stroke="#D4AF37"
            strokeOpacity="0.6"
            strokeWidth="2"
          />
        )}
      </svg>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header & Admin Sync Control */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFD700] uppercase">
            Knockout Stage Bracket
          </h1>
          <p className="text-xs text-[#B8B8B8] mt-0.5">
            {completedGroupsCount}/8 groups finished · Top 2 from each completed group enter the Round of 16
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={isMutating}
            onClick={() => syncKnockoutFromStandings(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg dls-gold-button font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Update Bracket from Completed Groups
          </button>
        )}
      </div>

      {/* Champion & Podium Banner if decided */}
      {(championSlot || thirdPlaceSlot) && (
        <div className="dls-gold-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-lg overflow-hidden border border-[#FFD700]/50 shrink-0">
              <img
                src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
                alt="DLS 2027 Champion Trophy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="text-xs font-bold text-[#FFD700] uppercase tracking-wider">
                {championSlot ? 'DLS TOURNAMENT 2027 CHAMPION' : 'THIRD PLACE WINNER'}
              </div>
              <div className="font-display text-3xl font-extrabold text-white">
                {championSlot ? championSlot.playerName : thirdPlaceSlot?.playerName}
              </div>
            </div>
          </div>
          {thirdPlaceSlot && championSlot && (
            <div className="text-left sm:text-right">
              <div className="text-xs text-[#D4AF37] uppercase font-semibold">Third Place</div>
              <div className="text-base font-bold text-white">{thirdPlaceSlot.playerName}</div>
            </div>
          )}
        </div>
      )}

      {/* DLS TOURNAMENT 2027 Symmetrical Two-Sided Converging Bracket */}
      <div className="dls-metallic-panel rounded-xl p-5 overflow-x-auto">
        <div className="min-w-[1160px] space-y-4">
          {/* Column Stage Headers */}
          <div className="grid grid-cols-[180px_28px_172px_28px_168px_220px_168px_28px_172px_28px_180px] items-center text-center text-[11px] font-bold uppercase tracking-wider">
            <div className="text-[#D4AF37]">Round of 16</div>
            <div />
            <div className="text-[#D4AF37]">Quarter-Finals</div>
            <div />
            <div className="text-[#D4AF37]">Semi-Final 1</div>
            <div className="text-[#FFD700] flex items-center justify-center gap-1">
              <Trophy className="w-3.5 h-3.5" />
              Grand Final
            </div>
            <div className="text-[#D4AF37]">Semi-Final 2</div>
            <div />
            <div className="text-[#D4AF37]">Quarter-Finals</div>
            <div />
            <div className="text-[#D4AF37]">Round of 16</div>
          </div>

          {/* Symmetrical Opposing Tree Grid */}
          <div className="grid grid-cols-[180px_28px_172px_28px_168px_220px_168px_28px_172px_28px_180px] items-stretch min-h-[470px]">
            {/* LEFT R16 (A1vB2, B1vA2, C1vD2, D1vC2) */}
            <div className="flex flex-col justify-between gap-3">
              {renderBracketCard('R16-1', false, true)}
              {renderBracketCard('R16-2', false, true)}
              {renderBracketCard('R16-3', false, true)}
              {renderBracketCard('R16-4', false, true)}
            </div>

            {/* Connector L R16 -> QF */}
            {renderPairConnector('left-to-right')}

            {/* LEFT QF (QF-1, QF-2) */}
            <div className="flex flex-col justify-around py-8">
              {renderBracketCard('QF-1')}
              {renderBracketCard('QF-2')}
            </div>

            {/* Connector L QF -> SF1 */}
            {renderSingleConnector('left-to-right')}

            {/* LEFT SF (SF-1) */}
            <div className="flex items-center">
              {renderBracketCard('SF-1')}
            </div>

            {/* CENTER: GOLD TROPHY + GRAND FINAL + 3RD PLACE MATCH */}
            <div className="flex flex-col items-center justify-center px-3 gap-4 relative">
              {/* Connecting lines from SF-1 and SF-2 into Center Final */}
              <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-b from-[#FFD700] to-[#9C7925] shadow-[0_0_32px_rgba(255,215,0,0.3)] shrink-0">
                <img
                  src="/src/assets/images/dls_trophy_emblem_1796422986682.jpg"
                  alt="DLS Championship Gold Trophy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover rounded-full"
                />
              </div>

              <div className="w-full">
                {renderBracketCard('FINAL', true)}
              </div>

              <div className="w-full pt-2 border-t border-[#D4AF37]/25 space-y-1.5">
                <div className="text-center text-[10px] font-bold uppercase tracking-wider text-[#B8B8B8]">
                  Third-Place Playoff
                </div>
                {renderBracketCard('3RD', false, true)}
              </div>
            </div>

            {/* RIGHT SF (SF-2) */}
            <div className="flex items-center">
              {renderBracketCard('SF-2')}
            </div>

            {/* Connector R QF -> SF2 */}
            {renderSingleConnector('right-to-left')}

            {/* RIGHT QF (QF-3, QF-4) */}
            <div className="flex flex-col justify-around py-8">
              {renderBracketCard('QF-3')}
              {renderBracketCard('QF-4')}
            </div>

            {/* Connector R R16 -> QF */}
            {renderPairConnector('right-to-left')}

            {/* RIGHT R16 (E1vF2, F1vE2, G1vH2, H1vG2) */}
            <div className="flex flex-col justify-between gap-3">
              {renderBracketCard('R16-5', false, true)}
              {renderBracketCard('R16-6', false, true)}
              {renderBracketCard('R16-7', false, true)}
              {renderBracketCard('R16-8', false, true)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
