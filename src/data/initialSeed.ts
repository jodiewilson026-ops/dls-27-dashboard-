import {
  GroupFixture,
  GroupId,
  KnockoutMatch,
  ParticipantSlot,
  TournamentSettings,
} from '../types/tournament';

export const TOURNAMENT_ID = 'dls-2027';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'originaltribalchief016@gmail.com';
export const GROUP_IDS: GroupId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export const DEFAULT_TOURNAMENT_SETTINGS: TournamentSettings = {
  name: 'DLS TOURNAMENT 2027',
  season: '2027 Edition',
  pointsForWin: 3,
  pointsForDraw: 1,
  pointsForLoss: 0,
  qualifiersPerGroup: 2,
  registrationOpen: true,
  tournamentOpen: true,
  lockSeededParticipants: false,
  lockedGroups: [],
  tieBreakSlotOrder: [],
  kickoffDate: '2026-12-18',
  kickoffTime: '00:00',
  countdownEnabled: true,
  countdownPaused: false,
  tournamentStatusLabel: 'registration_open',
  championHistory: [],
  visibility: 'public',
};

// Generates 32 OPEN SPACE slots across Groups A-H (4 OPEN SPACES per group)
export function buildInitialSlots(): ParticipantSlot[] {
  const slots: ParticipantSlot[] = [];
  let slotCounter = 1;

  GROUP_IDS.forEach((groupId) => {
    for (let groupOrder = 1; groupOrder <= 4; groupOrder += 1) {
      const slotNumber = slotCounter++;
      slots.push({
        id: `slot-${slotNumber}`,
        slotNumber,
        groupId,
        groupOrder,
        playerName: 'OPEN SPACE',
        clubName: '',
        ownerUid: '',
        teamRating: 0,
        verified: false,
        status: 'vacant',
        isSeeded: false,
        visibility: 'public',
      });
    }
  });

  return slots;
}

// Generates exactly 6 round-robin fixtures per group = 48 group-stage fixtures total
export function buildInitialFixtures(): GroupFixture[] {
  const fixtures: GroupFixture[] = [];
  let matchCounter = 1;

  GROUP_IDS.forEach((groupId, groupIdx) => {
    const base = groupIdx * 4;
    const s1 = base + 1;
    const s2 = base + 2;
    const s3 = base + 3;
    const s4 = base + 4;

    const pairings: Array<{ matchday: 1 | 2 | 3; home: number; away: number }> = [
      { matchday: 1, home: s1, away: s2 },
      { matchday: 1, home: s3, away: s4 },
      { matchday: 2, home: s1, away: s3 },
      { matchday: 2, home: s2, away: s4 },
      { matchday: 3, home: s1, away: s4 },
      { matchday: 3, home: s2, away: s3 },
    ];

    pairings.forEach((pair, localIdx) => {
      fixtures.push({
        id: `fix-${groupId}-${localIdx + 1}`,
        groupId,
        matchNumber: matchCounter++,
        matchday: pair.matchday,
        homeSlotNumber: pair.home,
        awaySlotNumber: pair.away,
        homeScore: -1,
        awayScore: -1,
        scorers: [],
        status: 'scheduled',
        matchPhase: 'upcoming',
        scheduledDate: '',
        notes: '',
        visibility: 'public',
      });
    });
  });

  return fixtures;
}

export function buildInitialKnockoutMatches(): KnockoutMatch[] {
  const templates: Array<
    Omit<
      KnockoutMatch,
      | 'homeSlotNumber'
      | 'awaySlotNumber'
      | 'homeScore'
      | 'awayScore'
      | 'homePenalties'
      | 'awayPenalties'
      | 'winnerSlotNumber'
      | 'loserSlotNumber'
      | 'scorers'
      | 'status'
      | 'visibility'
    >
  > = [
    // LEFT SIDE BRACKET: A1 vs B2, B1 vs A2, C1 vs D2, D1 vs C2
    { id: 'R16-1', round: 'R16', matchOrder: 1, label: 'R16 · Match 1', homeSeedLabel: '1A', awaySeedLabel: '2B' },
    { id: 'R16-2', round: 'R16', matchOrder: 2, label: 'R16 · Match 2', homeSeedLabel: '1B', awaySeedLabel: '2A' },
    { id: 'R16-3', round: 'R16', matchOrder: 3, label: 'R16 · Match 3', homeSeedLabel: '1C', awaySeedLabel: '2D' },
    { id: 'R16-4', round: 'R16', matchOrder: 4, label: 'R16 · Match 4', homeSeedLabel: '1D', awaySeedLabel: '2C' },
    // RIGHT SIDE BRACKET: E1 vs F2, F1 vs E2, G1 vs H2, H1 vs G2
    { id: 'R16-5', round: 'R16', matchOrder: 5, label: 'R16 · Match 5', homeSeedLabel: '1E', awaySeedLabel: '2F' },
    { id: 'R16-6', round: 'R16', matchOrder: 6, label: 'R16 · Match 6', homeSeedLabel: '1F', awaySeedLabel: '2E' },
    { id: 'R16-7', round: 'R16', matchOrder: 7, label: 'R16 · Match 7', homeSeedLabel: '1G', awaySeedLabel: '2H' },
    { id: 'R16-8', round: 'R16', matchOrder: 8, label: 'R16 · Match 8', homeSeedLabel: '1H', awaySeedLabel: '2G' },
    // QUARTER-FINALS (Left: QF1, QF2 | Right: QF3, QF4)
    { id: 'QF-1', round: 'QF', matchOrder: 9, label: 'Quarter-Final 1', homeSeedLabel: 'Winner R16-1', awaySeedLabel: 'Winner R16-2' },
    { id: 'QF-2', round: 'QF', matchOrder: 10, label: 'Quarter-Final 2', homeSeedLabel: 'Winner R16-3', awaySeedLabel: 'Winner R16-4' },
    { id: 'QF-3', round: 'QF', matchOrder: 11, label: 'Quarter-Final 3', homeSeedLabel: 'Winner R16-5', awaySeedLabel: 'Winner R16-6' },
    { id: 'QF-4', round: 'QF', matchOrder: 12, label: 'Quarter-Final 4', homeSeedLabel: 'Winner R16-7', awaySeedLabel: 'Winner R16-8' },
    // SEMI-FINALS (Left: SF1 | Right: SF2)
    { id: 'SF-1', round: 'SF', matchOrder: 13, label: 'Semi-Final 1', homeSeedLabel: 'Winner QF-1', awaySeedLabel: 'Winner QF-2' },
    { id: 'SF-2', round: 'SF', matchOrder: 14, label: 'Semi-Final 2', homeSeedLabel: 'Winner QF-3', awaySeedLabel: 'Winner QF-4' },
    // THIRD-PLACE & GRAND FINAL
    { id: '3RD', round: '3RD', matchOrder: 15, label: 'Third-Place Match', homeSeedLabel: 'Loser SF-1', awaySeedLabel: 'Loser SF-2' },
    { id: 'FINAL', round: 'FINAL', matchOrder: 16, label: 'Grand Final', homeSeedLabel: 'Winner SF-1', awaySeedLabel: 'Winner SF-2' },
  ];

  return templates.map((item) => ({
    ...item,
    homeSlotNumber: 0,
    awaySlotNumber: 0,
    homeScore: -1,
    awayScore: -1,
    homePenalties: -1,
    awayPenalties: -1,
    winnerSlotNumber: 0,
    loserSlotNumber: 0,
    scorers: [],
    status: 'scheduled',
    visibility: 'public',
  }));
}
