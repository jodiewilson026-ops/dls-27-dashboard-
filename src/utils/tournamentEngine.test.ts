import assert from 'node:assert/strict';
import {
  DEFAULT_TOURNAMENT_SETTINGS,
  buildInitialFixtures,
  buildInitialKnockoutMatches,
  buildInitialSlots,
} from '../data/initialSeed';
import { DisciplinaryRecord, GroupFixture, ParticipantSlot } from '../types/tournament';
import {
  computeGroupStandings,
  computeTournamentStats,
  deduplicateGroupFixtures,
  isGroupCompleted,
  resolveSeedLabelToSlot,
} from './tournamentEngine';
import {
  formatUgandanPhonePretty,
  maskPhoneForDisplay,
  normalizeUgandanPhone,
  phoneToClaimKey,
} from './phone';

// Separate synthetic test dataset (never touches live tournament DB)
function runCalculationEngineTests() {
  // 0. Verify fresh tournament starts completely open with 32 OPEN SPACE slots across Groups A-H
  const freshSlots = buildInitialSlots();
  const freshFixtures = buildInitialFixtures();
  const freshKO = buildInitialKnockoutMatches();
  assert.equal(freshSlots.length, 32);
  assert.equal(freshSlots.filter((s) => s.status === 'vacant').length, 32);
  assert.equal(freshSlots.every((s) => s.playerName === 'OPEN SPACE' && !s.isSeeded), true);

  for (const gId of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const) {
    const groupOpen = freshSlots.filter((s) => s.groupId === gId && s.status === 'vacant');
    assert.equal(groupOpen.length, 4, `Group ${gId} must have 4 OPEN SPACES`);
  }

  const freshStandings = computeGroupStandings(freshSlots, freshFixtures, DEFAULT_TOURNAMENT_SETTINGS);
  const freshStats = computeTournamentStats(freshSlots, freshFixtures, freshKO, freshStandings);
  assert.equal(freshStats.totalParticipants, 0);
  assert.equal(freshStats.vacantSlots, 32);
  assert.equal(freshStats.totalGoalsScored, 0);
  assert.equal(freshStats.completedGroupMatches, 0);
  assert.equal(freshStandings.A[0].playerName, 'OPEN SPACE');
  assert.equal(freshStandings.A[0].points, 0);

  const slots: ParticipantSlot[] = freshSlots.map((s) => ({
    ...s,
    playerName: s.status === 'vacant' ? `TestPlayer${s.slotNumber}` : s.playerName,
    clubName: s.status === 'vacant' ? `TestClub${s.slotNumber}` : s.clubName,
    status: 'filled',
  }));

  const fixtures: GroupFixture[] = buildInitialFixtures();

  // 1. Verify incomplete group does NOT qualify participants
  const fixA = fixtures.filter((f) => f.groupId === 'A');
  fixA[0] = { ...fixA[0], homeScore: 3, awayScore: 0, status: 'completed' }; // Slot 1 beats Slot 2
  const updatedFixturesPartial = fixtures.map((f) => (f.id === fixA[0].id ? fixA[0] : f));

  assert.equal(isGroupCompleted('A', slots, updatedFixturesPartial), false);
  const partialStandings = computeGroupStandings(slots, updatedFixturesPartial, DEFAULT_TOURNAMENT_SETTINGS);
  assert.equal(partialStandings.A[0].points, 3);
  assert.equal(partialStandings.A[0].qualified, false, 'Must NOT qualify before all 6 group matches complete');
  assert.equal(resolveSeedLabelToSlot('1A', partialStandings), 0);

  // 2. Complete all 6 matches in Group A with a 2-way tie on PTS, GD, and GF resolved by Head-to-Head!
  // Let Slot 1 vs Slot 3 end 2-1 (Slot 1 wins H2H), and ensure both Slot 1 and Slot 3 finish with 6 pts, +2 GD, 4 GF!
  // Slot 1: beats Slot 3 (2-1), beats Slot 4 (2-0), loses to Slot 2 (0-1) -> 6 pts, GF 4, GA 2, GD +2
  // Slot 3: loses to Slot 1 (1-2), beats Slot 2 (2-0), beats Slot 4 (1-0) -> 6 pts, GF 4, GA 2, GD +2
  // Slot 2 vs Slot 4: Slot 2 wins 1-0 -> Slot 2 has 6 pts (beats 1 and 4, loses to 3): wait let's give Slot 2 a loss to Slot 4 (0-1) -> Slot 2 = 3 pts, Slot 4 = 3 pts!
  const groupAMatches: Record<string, [number, number]> = {
    'fix-A-1': [0, 1], // 1 vs 2 -> 0-1 (Slot 2 wins)
    'fix-A-2': [1, 0], // 3 vs 4 -> 1-0 (Slot 3 wins)
    'fix-A-3': [2, 1], // 1 vs 3 -> 2-1 (Slot 1 wins H2H vs Slot 3)
    'fix-A-4': [0, 1], // 2 vs 4 -> 0-1 (Slot 4 wins)
    'fix-A-5': [2, 0], // 1 vs 4 -> 2-0 (Slot 1 wins)
    'fix-A-6': [0, 2], // 2 vs 3 -> 0-2 (Slot 3 wins)
  };

  const completedFixtures = fixtures.map((f) => {
    const score = groupAMatches[f.id];
    if (!score) return f;
    return { ...f, homeScore: score[0], awayScore: score[1], status: 'completed' as const };
  });

  assert.equal(isGroupCompleted('A', slots, completedFixtures), true);
  const fullStandings = computeGroupStandings(slots, completedFixtures, DEFAULT_TOURNAMENT_SETTINGS);

  // Verify Slot 1 and Slot 3 both have 6 pts, +2 GD, 4 GF, and Slot 1 ranks #1 due to H2H win over Slot 3
  assert.equal(fullStandings.A[0].slotNumber, 1);
  assert.equal(fullStandings.A[0].points, 6);
  assert.equal(fullStandings.A[0].goalDifference, 2);
  assert.equal(fullStandings.A[0].goalsFor, 4);
  assert.equal(fullStandings.A[0].qualified, true);

  assert.equal(fullStandings.A[1].slotNumber, 3);
  assert.equal(fullStandings.A[1].points, 6);
  assert.equal(fullStandings.A[1].qualified, true);

  assert.equal(fullStandings.A[2].qualified, false);
  assert.equal(resolveSeedLabelToSlot('1A', fullStandings), 1);
  assert.equal(resolveSeedLabelToSlot('2A', fullStandings), 3);

  // 3. Verify Duplicate Fixture Prevention
  const dupFixtures = [...completedFixtures, { ...completedFixtures[0], id: 'fix-dup-test' }];
  assert.equal(deduplicateGroupFixtures(dupFixtures).length, 48);

  // 4. Verify Deleting/Resetting a Result reverses stats cleanly
  const revertedFixtures = completedFixtures.map((f) =>
    f.id === 'fix-A-5' ? { ...f, homeScore: -1, awayScore: -1, status: 'scheduled' as const } : f
  );
  const revertedStandings = computeGroupStandings(slots, revertedFixtures, DEFAULT_TOURNAMENT_SETTINGS);
  const slot1Reverted = revertedStandings.A.find((r) => r.slotNumber === 1)!;
  assert.equal(slot1Reverted.points, 3);
  assert.equal(slot1Reverted.played, 2);
  assert.equal(slot1Reverted.qualified, false);

  // 5. Verify Knockout Pairings structure
  const ko = buildInitialKnockoutMatches();
  assert.equal(ko.find((k) => k.id === 'R16-1')?.homeSeedLabel, '1A');
  assert.equal(ko.find((k) => k.id === 'R16-1')?.awaySeedLabel, '2B');
  assert.equal(ko.find((k) => k.id === 'R16-2')?.homeSeedLabel, '1B');
  assert.equal(ko.find((k) => k.id === 'R16-2')?.awaySeedLabel, '2A');

  // 6. Verify Stats Summary including Most Wins, Best GD & Highest Team Rating
  const ratedSlots = slots.map((s) =>
    s.slotNumber === 1 ? { ...s, teamRating: 92, verified: true } : s
  );
  const ratedStandings = computeGroupStandings(ratedSlots, completedFixtures, DEFAULT_TOURNAMENT_SETTINGS);
  const stats = computeTournamentStats(ratedSlots, completedFixtures, ko, ratedStandings);
  assert.equal(stats.completedGroupMatches, 6);
  assert.equal(stats.totalGoalsScored, 10);
  assert.equal(stats.winsCount, 6);
  assert.equal(stats.drawsCount, 0);
  assert.equal(stats.mostWinsLeader?.value, 2);
  assert.equal(stats.bestGoalDifferenceLeader?.value, 2);
  assert.equal(stats.highestRatedTeam?.slotNumber, 1);
  assert.equal(stats.highestRatedTeam?.value, 92);

  // 7. Verify Ugandan (+256) Phone Number Normalization & Privacy Masking
  assert.equal(normalizeUgandanPhone('+256 771 234 567').e164, '+256771234567');
  assert.equal(normalizeUgandanPhone('0701-234-567').e164, '+256701234567');
  assert.equal(normalizeUgandanPhone('256782111222').e164, '+256782111222');
  assert.equal(normalizeUgandanPhone('752998877').e164, '+256752998877');
  assert.equal(normalizeUgandanPhone('+2560771234567').e164, '+256771234567');
  assert.equal(normalizeUgandanPhone('+254712345678').valid, false);
  assert.equal(normalizeUgandanPhone('07712345').valid, false);
  assert.equal(phoneToClaimKey('+256771234567'), '256771234567');
  assert.equal(maskPhoneForDisplay('+256771234567'), '+256 77• ••• 567');
  assert.equal(formatUgandanPhonePretty('+256771234567'), '+256 771 234 567');

  // 8. Verify Active Disciplinary Point Deduction recalculates PTS & standings order
  const penalties: DisciplinaryRecord[] = [
    {
      id: 'disc-1',
      slotNumber: 1,
      playerName: 'TestPlayer1',
      groupId: 'A',
      recordType: 'point_deduction',
      pointsDeducted: 3,
      reason: 'Late match check-in',
      fixtureId: 'fix-A-1',
      status: 'active',
      issuedByName: 'Admin',
      issuedByUid: 'admin-1',
      visibility: 'public',
    },
    {
      id: 'disc-2-resolved',
      slotNumber: 3,
      playerName: 'TestPlayer3',
      groupId: 'A',
      recordType: 'point_deduction',
      pointsDeducted: 3,
      reason: 'Resolved appeal',
      fixtureId: '',
      status: 'resolved',
      issuedByName: 'Admin',
      issuedByUid: 'admin-1',
      visibility: 'public',
    },
  ];
  const penalizedStandings = computeGroupStandings(
    slots,
    completedFixtures,
    DEFAULT_TOURNAMENT_SETTINGS,
    penalties
  );
  assert.equal(penalizedStandings.A[0].slotNumber, 3);
  assert.equal(penalizedStandings.A[0].points, 6);
  assert.equal(penalizedStandings.A[0].pointsDeducted, 0);
  const slot1Penalized = penalizedStandings.A.find((r) => r.slotNumber === 1)!;
  assert.equal(slot1Penalized.points, 3);
  assert.equal(slot1Penalized.pointsDeducted, 3);

  console.log('ALL DLS 2027 CALCULATION ENGINE TESTS PASSED (9/9 suites).');
}

runCalculationEngineTests();
