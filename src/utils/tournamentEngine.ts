import { GROUP_IDS } from '../data/initialSeed';
import {
  DisciplinaryRecord,
  GroupFixture,
  GroupId,
  KnockoutMatch,
  ParticipantSlot,
  ScorerLeaderboardRow,
  StandingRow,
  TournamentSettings,
} from '../types/tournament';

export function deduplicateGroupFixtures(fixtures: GroupFixture[]): GroupFixture[] {
  const seenIds = new Set<string>();
  const seenPairs = new Set<string>();
  const clean: GroupFixture[] = [];

  for (const fix of fixtures) {
    if (seenIds.has(fix.id)) continue;
    const minSlot = Math.min(fix.homeSlotNumber, fix.awaySlotNumber);
    const maxSlot = Math.max(fix.homeSlotNumber, fix.awaySlotNumber);
    const pairKey = `${fix.groupId}:${minSlot}-${maxSlot}`;
    if (seenPairs.has(pairKey)) continue;
    seenIds.add(fix.id);
    seenPairs.add(pairKey);
    clean.push(fix);
  }
  return clean;
}

function computeHeadToHeadMetric(
  slotA: number,
  slotB: number,
  tiedSlotSet: Set<number>,
  groupFixtures: GroupFixture[],
  settings: TournamentSettings
): number {
  let ptsA = 0;
  let ptsB = 0;
  let gdA = 0;
  let gdB = 0;
  let gfA = 0;
  let gfB = 0;

  for (const fix of groupFixtures) {
    if (fix.status !== 'completed' || fix.homeScore < 0 || fix.awayScore < 0) continue;
    if (!tiedSlotSet.has(fix.homeSlotNumber) || !tiedSlotSet.has(fix.awaySlotNumber)) continue;

    const applyScore = (slot: number, scored: number, conceded: number) => {
      const pts =
        scored > conceded
          ? settings.pointsForWin
          : scored === conceded
          ? settings.pointsForDraw
          : settings.pointsForLoss;
      if (slot === slotA) {
        ptsA += pts;
        gfA += scored;
        gdA += scored - conceded;
      } else if (slot === slotB) {
        ptsB += pts;
        gfB += scored;
        gdB += scored - conceded;
      }
    };

    applyScore(fix.homeSlotNumber, fix.homeScore, fix.awayScore);
    applyScore(fix.awaySlotNumber, fix.awayScore, fix.homeScore);
  }

  if (ptsB !== ptsA) return ptsB - ptsA;
  if (gdB !== gdA) return gdB - gdA;
  if (gfB !== gfA) return gfB - gfA;
  return 0;
}

export function isGroupCompleted(
  groupId: GroupId,
  slots: ParticipantSlot[],
  fixtures: GroupFixture[]
): boolean {
  const groupSlots = slots.filter((s) => s.groupId === groupId);
  if (groupSlots.length < 4 || groupSlots.some((s) => s.status !== 'filled')) {
    return false;
  }
  const uniqueFixtures = deduplicateGroupFixtures(
    fixtures.filter((f) => f.groupId === groupId)
  );
  const completedCount = uniqueFixtures.filter(
    (f) => f.status === 'completed' && f.homeScore >= 0 && f.awayScore >= 0
  ).length;
  return completedCount >= 6;
}

export function computeGroupStandings(
  slots: ParticipantSlot[],
  fixtures: GroupFixture[],
  settings: TournamentSettings,
  disciplinaryRecords: DisciplinaryRecord[] = []
): Record<GroupId, StandingRow[]> {
  const result = {} as Record<GroupId, StandingRow[]>;
  const uniqueFixtures = deduplicateGroupFixtures(fixtures);
  const deductionBySlot = new Map<number, number>();
  for (const rec of disciplinaryRecords) {
    if (
      rec.status === 'active' &&
      rec.recordType === 'point_deduction' &&
      rec.slotNumber > 0 &&
      rec.pointsDeducted > 0
    ) {
      deductionBySlot.set(
        rec.slotNumber,
        (deductionBySlot.get(rec.slotNumber) || 0) + Math.trunc(rec.pointsDeducted)
      );
    }
  }

  GROUP_IDS.forEach((groupId) => {
    const groupSlots = slots
      .filter((s) => s.groupId === groupId)
      .sort((a, b) => a.groupOrder - b.groupOrder);

    const groupFixtures = uniqueFixtures.filter(
      (f) => f.groupId === groupId && f.status === 'completed' && f.homeScore >= 0 && f.awayScore >= 0
    );

    const groupCompleted = isGroupCompleted(groupId, slots, uniqueFixtures);

    const rows: StandingRow[] = groupSlots.map((slot) => {
      let played = 0;
      let won = 0;
      let drawn = 0;
      let lost = 0;
      let goalsFor = 0;
      let goalsAgainst = 0;

      if (slot.status === 'filled') {
        for (const fix of groupFixtures) {
          if (fix.homeSlotNumber === slot.slotNumber) {
            played += 1;
            goalsFor += fix.homeScore;
            goalsAgainst += fix.awayScore;
            if (fix.homeScore > fix.awayScore) won += 1;
            else if (fix.homeScore === fix.awayScore) drawn += 1;
            else lost += 1;
          } else if (fix.awaySlotNumber === slot.slotNumber) {
            played += 1;
            goalsFor += fix.awayScore;
            goalsAgainst += fix.homeScore;
            if (fix.awayScore > fix.homeScore) won += 1;
            else if (fix.awayScore === fix.homeScore) drawn += 1;
            else lost += 1;
          }
        }
      }

      const rawPoints =
        won * settings.pointsForWin +
        drawn * settings.pointsForDraw +
        lost * settings.pointsForLoss;
      const pointsDeducted = slot.status === 'filled' ? deductionBySlot.get(slot.slotNumber) || 0 : 0;
      const points = Math.max(0, rawPoints - pointsDeducted);

      return {
        pos: slot.groupOrder,
        slotNumber: slot.slotNumber,
        groupId,
        playerName: slot.status === 'vacant' ? 'OPEN SPACE' : slot.playerName,
        clubName: slot.clubName,
        isVacant: slot.status === 'vacant',
        isSeeded: slot.isSeeded,
        verified: Boolean(slot.verified),
        teamRating: slot.teamRating || 0,
        played,
        won,
        drawn,
        lost,
        goalsFor,
        goalsAgainst,
        goalDifference: goalsFor - goalsAgainst,
        points,
        pointsDeducted,
        qualified: false,
        inTopTwo: false,
        groupCompleted,
      };
    });

    // Primary sort: PTS -> GD -> GF
    rows.sort((a, b) => {
      if (a.isVacant !== b.isVacant) return a.isVacant ? 1 : -1;
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
      if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
      return a.slotNumber - b.slotNumber;
    });

    // Apply Head-to-Head + Admin Tie-Break inside buckets tied on (PTS, GD, GF)
    let i = 0;
    while (i < rows.length) {
      let j = i + 1;
      while (
        j < rows.length &&
        !rows[i].isVacant &&
        !rows[j].isVacant &&
        rows[j].points === rows[i].points &&
        rows[j].goalDifference === rows[i].goalDifference &&
        rows[j].goalsFor === rows[i].goalsFor
      ) {
        j += 1;
      }

      if (j - i > 1) {
        const tiedBucket = rows.slice(i, j);
        const tiedSlotSet = new Set(tiedBucket.map((r) => r.slotNumber));
        const tieOrder = settings.tieBreakSlotOrder || [];

        tiedBucket.sort((a, b) => {
          const h2h = computeHeadToHeadMetric(
            a.slotNumber,
            b.slotNumber,
            tiedSlotSet,
            groupFixtures,
            settings
          );
          if (h2h !== 0) return h2h;

          const idxA = tieOrder.indexOf(a.slotNumber);
          const idxB = tieOrder.indexOf(b.slotNumber);
          if (idxA !== -1 || idxB !== -1) {
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          }
          return a.slotNumber - b.slotNumber;
        });

        for (let k = 0; k < tiedBucket.length; k += 1) {
          rows[i + k] = tiedBucket[k];
        }
      }
      i = j;
    }

    rows.forEach((row, index) => {
      row.pos = index + 1;
      row.inTopTwo = !row.isVacant && index < settings.qualifiersPerGroup;
      row.qualified = groupCompleted && row.inTopTwo;
    });

    result[groupId] = rows;
  });

  return result;
}

export function computeTopScorers(
  slots: ParticipantSlot[],
  fixtures: GroupFixture[],
  knockoutMatches: KnockoutMatch[]
): ScorerLeaderboardRow[] {
  const slotMap = new Map<number, ParticipantSlot>();
  slots.forEach((s) => slotMap.set(s.slotNumber, s));

  const uniqueFixtures = deduplicateGroupFixtures(fixtures);
  const matchesPlayedBySlot = new Map<number, number>();
  const incrementPlayed = (slotNum: number) => {
    if (slotNum > 0) {
      matchesPlayedBySlot.set(slotNum, (matchesPlayedBySlot.get(slotNum) || 0) + 1);
    }
  };

  const scorerMap = new Map<
    string,
    {
      playerName: string;
      slotNumber: number;
      goals: number;
    }
  >();

  const addGoals = (playerName: string, slotNumber: number, goals: number) => {
    if (goals <= 0 || slotNumber <= 0) return;
    const cleanName = playerName.trim();
    const key = `${slotNumber}::${cleanName.toLowerCase()}`;
    const prev = scorerMap.get(key);
    if (prev) {
      prev.goals += goals;
    } else {
      scorerMap.set(key, {
        playerName: cleanName,
        slotNumber,
        goals,
      });
    }
  };

  for (const fix of uniqueFixtures) {
    if (fix.status !== 'completed' || fix.homeScore < 0 || fix.awayScore < 0) continue;
    incrementPlayed(fix.homeSlotNumber);
    incrementPlayed(fix.awaySlotNumber);

    const homeScorers = fix.scorers.filter((s) => s.slotNumber === fix.homeSlotNumber);
    const awayScorers = fix.scorers.filter((s) => s.slotNumber === fix.awaySlotNumber);

    if (homeScorers.length > 0) {
      homeScorers.forEach((s) => addGoals(s.playerName, fix.homeSlotNumber, s.goals));
    } else if (fix.homeScore > 0) {
      const homeSlot = slotMap.get(fix.homeSlotNumber);
      if (homeSlot && homeSlot.status === 'filled') {
        addGoals(homeSlot.playerName, fix.homeSlotNumber, fix.homeScore);
      }
    }

    if (awayScorers.length > 0) {
      awayScorers.forEach((s) => addGoals(s.playerName, fix.awaySlotNumber, s.goals));
    } else if (fix.awayScore > 0) {
      const awaySlot = slotMap.get(fix.awaySlotNumber);
      if (awaySlot && awaySlot.status === 'filled') {
        addGoals(awaySlot.playerName, fix.awaySlotNumber, fix.awayScore);
      }
    }
  }

  for (const ko of knockoutMatches) {
    if (ko.status !== 'completed' || ko.homeScore < 0 || ko.awayScore < 0) continue;
    incrementPlayed(ko.homeSlotNumber);
    incrementPlayed(ko.awaySlotNumber);

    const homeScorers = ko.scorers.filter((s) => s.slotNumber === ko.homeSlotNumber);
    const awayScorers = ko.scorers.filter((s) => s.slotNumber === ko.awaySlotNumber);

    if (homeScorers.length > 0) {
      homeScorers.forEach((s) => addGoals(s.playerName, ko.homeSlotNumber, s.goals));
    } else if (ko.homeScore > 0) {
      const homeSlot = slotMap.get(ko.homeSlotNumber);
      if (homeSlot && homeSlot.status === 'filled') {
        addGoals(homeSlot.playerName, ko.homeSlotNumber, ko.homeScore);
      }
    }

    if (awayScorers.length > 0) {
      awayScorers.forEach((s) => addGoals(s.playerName, ko.awaySlotNumber, s.goals));
    } else if (ko.awayScore > 0) {
      const awaySlot = slotMap.get(ko.awaySlotNumber);
      if (awaySlot && awaySlot.status === 'filled') {
        addGoals(awaySlot.playerName, ko.awaySlotNumber, ko.awayScore);
      }
    }
  }

  const rows: ScorerLeaderboardRow[] = Array.from(scorerMap.values())
    .map((entry) => {
      const slot = slotMap.get(entry.slotNumber);
      const mp = matchesPlayedBySlot.get(entry.slotNumber) || 1;
      return {
        rank: 0,
        playerName: entry.playerName,
        slotNumber: entry.slotNumber,
        participantName: slot && slot.status === 'filled' ? slot.playerName : `Slot #${entry.slotNumber}`,
        groupId: slot ? slot.groupId : 'A',
        goals: entry.goals,
        matchesPlayed: mp,
        goalsPerMatch: Number((entry.goals / mp).toFixed(2)),
      };
    })
    .sort((a, b) => {
      if (b.goals !== a.goals) return b.goals - a.goals;
      if (b.goalsPerMatch !== a.goalsPerMatch) return b.goalsPerMatch - a.goalsPerMatch;
      return a.playerName.localeCompare(b.playerName);
    });

  rows.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return rows;
}

export interface HighestScoringMatchSummary {
  label: string;
  homeName: string;
  awayName: string;
  homeScore: number;
  awayScore: number;
  totalGoals: number;
}

export interface TournamentPlayerStatHighlight {
  playerName: string;
  clubName: string;
  slotNumber: number;
  groupId: GroupId;
  value: number;
  detail: string;
}

export interface TournamentStatisticsSummary {
  totalParticipants: number;
  vacantSlots: number;
  totalGroups: number;
  totalGroupFixtures: number;
  completedGroupMatches: number;
  upcomingGroupMatches: number;
  completedKnockoutMatches: number;
  totalMatchesPlayed: number;
  totalGoalsScored: number;
  averageGoalsPerMatch: number;
  winsCount: number;
  drawsCount: number;
  groupStageProgressPct: number;
  qualifiedParticipantsCount: number;
  completedGroupsCount: number;
  highestScoringMatch: HighestScoringMatchSummary | null;
  mostWinsLeader: TournamentPlayerStatHighlight | null;
  bestGoalDifferenceLeader: TournamentPlayerStatHighlight | null;
  highestRatedTeam: TournamentPlayerStatHighlight | null;
  goalsByGroup: Array<{ groupId: GroupId; goals: number; completed: number; groupDone: boolean }>;
}

export function computeTournamentStats(
  slots: ParticipantSlot[],
  fixtures: GroupFixture[],
  knockoutMatches: KnockoutMatch[],
  standings: Record<GroupId, StandingRow[]>
): TournamentStatisticsSummary {
  const slotMap = new Map<number, ParticipantSlot>();
  slots.forEach((s) => slotMap.set(s.slotNumber, s));

  const uniqueFixtures = deduplicateGroupFixtures(fixtures);
  const totalParticipants = slots.filter((s) => s.status === 'filled').length;
  const vacantSlots = slots.filter((s) => s.status === 'vacant').length;
  const completedGroup = uniqueFixtures.filter(
    (f) => f.status === 'completed' && f.homeScore >= 0 && f.awayScore >= 0
  );
  const completedKO = knockoutMatches.filter(
    (k) => k.status === 'completed' && k.homeScore >= 0 && k.awayScore >= 0
  );

  let totalGoalsScored = 0;
  let winsCount = 0;
  let drawsCount = 0;
  let highestScoringMatch: HighestScoringMatchSummary | null = null;

  const inspectMatch = (
    label: string,
    homeSlotNum: number,
    awaySlotNum: number,
    homeScore: number,
    awayScore: number
  ) => {
    const sum = homeScore + awayScore;
    totalGoalsScored += sum;
    if (homeScore === awayScore) drawsCount += 1;
    else winsCount += 1;

    if (!highestScoringMatch || sum > highestScoringMatch.totalGoals) {
      const homeSlot = slotMap.get(homeSlotNum);
      const awaySlot = slotMap.get(awaySlotNum);
      highestScoringMatch = {
        label,
        homeName: homeSlot && homeSlot.status === 'filled' ? homeSlot.playerName : `Slot #${homeSlotNum}`,
        awayName: awaySlot && awaySlot.status === 'filled' ? awaySlot.playerName : `Slot #${awaySlotNum}`,
        homeScore,
        awayScore,
        totalGoals: sum,
      };
    }
  };

  completedGroup.forEach((f) => {
    inspectMatch(`Group ${f.groupId} · MD ${f.matchday}`, f.homeSlotNumber, f.awaySlotNumber, f.homeScore, f.awayScore);
  });

  completedKO.forEach((k) => {
    inspectMatch(k.label, k.homeSlotNumber, k.awaySlotNumber, k.homeScore, k.awayScore);
  });

  const totalMatchesPlayed = completedGroup.length + completedKO.length;
  const averageGoalsPerMatch =
    totalMatchesPlayed > 0 ? Number((totalGoalsScored / totalMatchesPlayed).toFixed(2)) : 0;

  const groupStageProgressPct =
    uniqueFixtures.length > 0 ? Math.round((completedGroup.length / uniqueFixtures.length) * 100) : 0;

  let qualifiedParticipantsCount = 0;
  let completedGroupsCount = 0;
  const allRows: StandingRow[] = [];
  GROUP_IDS.forEach((gId) => {
    const rows = standings[gId] || [];
    allRows.push(...rows.filter((r) => !r.isVacant));
    const qualifiedInGroup = rows.filter((r) => r.qualified).length;
    if (qualifiedInGroup > 0) {
      completedGroupsCount += 1;
      qualifiedParticipantsCount += qualifiedInGroup;
    }
  });

  // Include knockout wins in per-participant total wins & goal difference highlights
  const koWinsBySlot = new Map<number, number>();
  const koGdBySlot = new Map<number, number>();
  completedKO.forEach((k) => {
    if (k.winnerSlotNumber > 0) {
      koWinsBySlot.set(k.winnerSlotNumber, (koWinsBySlot.get(k.winnerSlotNumber) || 0) + 1);
    }
    const diff = k.homeScore - k.awayScore;
    if (k.homeSlotNumber > 0) koGdBySlot.set(k.homeSlotNumber, (koGdBySlot.get(k.homeSlotNumber) || 0) + diff);
    if (k.awaySlotNumber > 0) koGdBySlot.set(k.awaySlotNumber, (koGdBySlot.get(k.awaySlotNumber) || 0) - diff);
  });

  let mostWinsLeader: TournamentPlayerStatHighlight | null = null;
  let bestGoalDifferenceLeader: TournamentPlayerStatHighlight | null = null;
  let highestRatedTeam: TournamentPlayerStatHighlight | null = null;

  for (const row of allRows) {
    const totalWins = row.won + (koWinsBySlot.get(row.slotNumber) || 0);
    if (
      totalWins > 0 &&
      (!mostWinsLeader ||
        totalWins > mostWinsLeader.value ||
        (totalWins === mostWinsLeader.value && row.goalDifference > 0))
    ) {
      mostWinsLeader = {
        playerName: row.playerName,
        clubName: row.clubName || 'Club TBD',
        slotNumber: row.slotNumber,
        groupId: row.groupId,
        value: totalWins,
        detail: `${row.played} group matches · ${row.points} pts`,
      };
    }

    const totalGd = row.goalDifference + (koGdBySlot.get(row.slotNumber) || 0);
    if (
      row.played > 0 &&
      (!bestGoalDifferenceLeader || totalGd > bestGoalDifferenceLeader.value)
    ) {
      bestGoalDifferenceLeader = {
        playerName: row.playerName,
        clubName: row.clubName || 'Club TBD',
        slotNumber: row.slotNumber,
        groupId: row.groupId,
        value: totalGd,
        detail: `${row.goalsFor} GF / ${row.goalsAgainst} GA`,
      };
    }

    if (
      row.teamRating > 0 &&
      (!highestRatedTeam || row.teamRating > highestRatedTeam.value)
    ) {
      highestRatedTeam = {
        playerName: row.playerName,
        clubName: row.clubName || 'Club TBD',
        slotNumber: row.slotNumber,
        groupId: row.groupId,
        value: row.teamRating,
        detail: row.verified ? 'Verified DLS 27 Squad' : 'Registered Squad',
      };
    }
  }

  const goalsByGroup = GROUP_IDS.map((groupId) => {
    const groupMatches = completedGroup.filter((f) => f.groupId === groupId);
    const goals = groupMatches.reduce((acc, f) => acc + f.homeScore + f.awayScore, 0);
    const groupDone = isGroupCompleted(groupId, slots, uniqueFixtures);
    return {
      groupId,
      goals,
      completed: groupMatches.length,
      groupDone,
    };
  });

  return {
    totalParticipants,
    vacantSlots,
    totalGroups: GROUP_IDS.length,
    totalGroupFixtures: uniqueFixtures.length,
    completedGroupMatches: completedGroup.length,
    upcomingGroupMatches: uniqueFixtures.length - completedGroup.length,
    completedKnockoutMatches: completedKO.length,
    totalMatchesPlayed,
    totalGoalsScored,
    averageGoalsPerMatch,
    winsCount,
    drawsCount,
    groupStageProgressPct,
    qualifiedParticipantsCount,
    completedGroupsCount,
    highestScoringMatch,
    mostWinsLeader,
    bestGoalDifferenceLeader,
    highestRatedTeam,
    goalsByGroup,
  };
}

// Strict qualification: returns 0 unless the source group has completed all 6 matches
export function resolveSeedLabelToSlot(
  seedLabel: string,
  standings: Record<GroupId, StandingRow[]>,
  allowUnfinishedProjection = false
): number {
  const match = /^([12])([A-H])$/.exec(seedLabel.trim());
  if (!match) return 0;
  const rankIdx = Number(match[1]) - 1;
  const groupId = match[2] as GroupId;
  const rows = standings[groupId] || [];
  const candidate = rows[rankIdx];
  if (!candidate || candidate.isVacant) return 0;
  if (!allowUnfinishedProjection && !candidate.qualified) return 0;
  return candidate.slotNumber;
}
