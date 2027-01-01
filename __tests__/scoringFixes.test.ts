import { canUndoBall, forgetBalls, rememberBall, undoBall } from '../src/store/undoHistory';
import { useMatchStore } from '../src/store/useMatchStore';
import { getPelletStyle } from '../src/theme/pelletColors';
import type { Delivery, InningsCrew, MatchSummary } from '../src/types/match';
import {
  applyDeliveryToMatch,
  byeDelivery,
  finalizeLiveMatchIfNeeded,
  isInningsComplete,
  prepareNextOverSlot,
  runsDelivery,
  wicketDelivery,
} from '../src/utils/applyScoringDelivery';
import { createLiveMatch } from '../src/utils/createLiveMatch';
import { countsAsLegalBall, tallyDeliveryRuns } from '../src/utils/deliveryScoring';
import {
  crewReady,
  fallOfWicketsFor,
  onlyRetiredLeft,
  partnershipsFor,
  placeBatter,
  placeBowler,
  strikeSwapsForDelivery,
  suggestedResult,
} from '../src/utils/playerScoring';
import { bowlerRunsConceded, batterRuns, matchPlayerLines } from '../src/utils/playerStats';

const quick = (over: Partial<Parameters<typeof createLiveMatch>[0]> = {}) =>
  createLiveMatch({ id: 'q', teamAName: 'A', teamBName: 'B', oversPerSide: 2, wicketsPerSide: 3, ...over });

function squadMatch(): MatchSummary {
  const match = createLiveMatch({
    id: 's',
    teamAName: 'North',
    teamBName: 'South',
    oversPerSide: 2,
    wicketsPerSide: 3,
    toss: { winnerSide: 0, elected: 'bat' },
    squads: [
      { players: [{ userId: 1, name: 'Asha' }, { userId: 2, name: 'Dev' }, { userId: 3, name: 'Rae' }] },
      { players: [{ userId: 8, name: 'Kai' }, { userId: 9, name: 'Noor' }, { userId: 10, name: 'Sam' }] },
    ],
  });
  const crew = placeBatter(placeBatter(match.crews![0], 1, 'striker')!, 2, 'nonStriker')!;
  return withCrew(match, placeBowler(crew, 9));
}
const withCrew = (match: MatchSummary, crew: InningsCrew): MatchSummary => ({
  ...match,
  crews: [crew, match.crews![1]],
});

/** Scores a ball the way the scoring panel does. */
function score(match: MatchSummary, delivery: Delivery): MatchSummary {
  const result = applyDeliveryToMatch(match, delivery);
  if (!result.ok) throw new Error(result.reason);
  rememberBall(match);
  return finalizeLiveMatchIfNeeded(result.match);
}
const retire = (id: number, crew: InningsCrew): Delivery => ({
  ...wicketDelivery('retired-hurt'),
  players: { strikerId: crew.strikerId!, bowlerId: crew.bowlerId!, dismissedId: id },
});
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

beforeEach(() => ['q', 's'].forEach(forgetBalls));

describe('retired hurt', () => {
  it('is not a wicket or a ball, for the team or the players', () => {
    let match = score(squadMatch(), runsDelivery(4));
    match = score(match, retire(1, match.crews![0]));
    const innings = match.innings[0];
    expect(innings).toMatchObject({ runs: 4, wickets: 0, overs: { fullOvers: 0, balls: 1 } });
    expect(match.crews![0]).toMatchObject({ strikerId: null, nonStrikerId: 2, retiredIds: [1], dismissedIds: [] });
    expect(fallOfWicketsFor(innings)).toEqual([]);
    expect(partnershipsFor(innings)).toEqual([{ batterIds: [1, 2], runs: 4, balls: 1, unbroken: true }]);
    const lines = matchPlayerLines(match);
    expect(lines.find(l => l.userId === 1)?.batting).toMatchObject({ runs: 4, balls: 1, howOut: { kind: 'retired-hurt' } });
    expect(lines.find(l => l.userId === 9)?.bowling).toMatchObject({ legalBalls: 1, dots: 0, wickets: 0 });
  });

  it('does not end an over', () => {
    let match = squadMatch();
    for (let i = 0; i < 5; i++) match = score(match, runsDelivery(0));
    const result = applyDeliveryToMatch(match, retire(1, match.crews![0]));
    expect(result.ok && result.overJustCompleted).toBeFalsy();
  });

  it('lets the non-striker go off, and the batter come back and be out later', () => {
    let match = squadMatch();
    match = score(match, retire(2, match.crews![0]));
    expect(match.crews![0]).toMatchObject({ strikerId: 1, nonStrikerId: null });
    expect(crewReady(match.crews![0], 3)).toBe(false);
    match = withCrew(match, placeBatter(match.crews![0], 3, 'nonStriker')!);
    match = score(match, wicketDelivery('bowled'));
    // Batter 1 is out, 3 is still in, and 2 returns.
    match = withCrew(match, placeBatter(match.crews![0], 2, match.crews![0].strikerId == null ? 'striker' : 'nonStriker')!);
    expect(match.crews![0].retiredIds).toEqual([]);
    expect(crewReady(match.crews![0], 3)).toBe(true);
    match = score(match, runsDelivery(2));
    const line = () => matchPlayerLines(match).find(l => l.userId === 2)?.batting;
    expect(line()?.howOut.kind).toBe('not-out');
    match = score(match, { ...wicketDelivery('bowled'), players: { strikerId: 2, bowlerId: 9, dismissedId: 2 } });
    expect(line()?.howOut.kind).toBe('out');
    expect(match.innings[0].wickets).toBe(2);
  });

  it('lets the last fit batter go on alone, and the innings end if nobody can bat', () => {
    let match = squadMatch();
    match = score(match, wicketDelivery('bowled'));
    match = withCrew(match, placeBatter(match.crews![0], 3, 'striker')!);
    match = score(match, retire(3, match.crews![0]));
    expect(match.crews![0]).toMatchObject({ strikerId: 2, nonStrikerId: null });
    expect(crewReady(match.crews![0], 3)).toBe(true);
    match = score(match, wicketDelivery('bowled'));
    expect(onlyRetiredLeft(match.crews![0])).toBe(true);
    expect(isInningsComplete(match.innings[0], 2, 3)).toBe(false);
    expect(isInningsComplete({ ...match.innings[0], closed: true }, 2, 3)).toBe(true);
    const chase: MatchSummary = {
      ...match,
      scoringActiveInnings: 1,
      innings: [{ ...match.innings[0], runs: 5 }, { ...match.innings[1], closed: true }],
    };
    expect(suggestedResult(chase)).toMatchObject({ kind: 'win', teamName: 'North' });
  });

  it('keeps counting as before in matches saved earlier', () => {
    const old: Delivery = { type: 'wicket', label: 'Ret', wicketDismissal: 'retired-hurt' };
    expect(countsAsLegalBall(old)).toBe(true);
    expect(getPelletStyle(old).label).toBe('W');
    expect(getPelletStyle(wicketDelivery('retired-hurt')).label).toBe('Ret');
  });
});

describe('byes and leg byes', () => {
  it.each(['bye', 'leg-bye'] as const)('counts every run of a %s', type => {
    const match = score(quick(), byeDelivery(type, 4));
    expect(match.innings[0]).toMatchObject({ runs: 4, fours: 0, extras: { byes: 4 }, overs: { balls: 1 } });
    expect(batterRuns(byeDelivery(type, 4))).toBe(0);
    expect(bowlerRunsConceded(byeDelivery(type, 4))).toBe(0);
  });

  it('changes ends only for an odd number', () => {
    expect([1, 2, 3, 4].map(n => strikeSwapsForDelivery(byeDelivery('bye', n)))).toEqual([true, false, true, false]);
  });

  it('shows the runs, and reads older saves as one run', () => {
    expect(getPelletStyle(byeDelivery('bye', 4))).toMatchObject({ label: 'B4', a11yLabel: 'Bye, 4 runs' });
    expect(getPelletStyle(byeDelivery('leg-bye', 2)).label).toBe('Lb2');
    const old: Delivery = { type: 'bye', label: 'B' };
    expect(tallyDeliveryRuns(old)).toBe(1);
    expect(strikeSwapsForDelivery(old)).toBe(true);
    expect(getPelletStyle(old).label).toBe('B');
  });

  it('can win a chase', () => {
    const match = quick();
    const done = score(
      { ...match, scoringActiveInnings: 1, innings: [{ ...match.innings[0], runs: 3 }, match.innings[1]] },
      byeDelivery('bye', 4),
    );
    expect(done.status).toBe('completed');
  });
});

describe('undo', () => {
  /** Leaving the scorer or restarting keeps only what was saved. */
  const reopened = plain;

  it('steps back through every ball after reopening, over breaks and both innings included', () => {
    const balls = [
      runsDelivery(4), byeDelivery('bye', 2), { type: 'wide', label: 'Wd', wideRuns: 0 } as Delivery,
      wicketDelivery('bowled'), runsDelivery(6), runsDelivery(0), runsDelivery(1),
      // Over 2 of the first innings, then the chase.
      runsDelivery(0), runsDelivery(0), runsDelivery(0), runsDelivery(0), runsDelivery(0), runsDelivery(0),
      runsDelivery(6), runsDelivery(6), runsDelivery(6),
    ];
    const before: MatchSummary[] = [];
    let match = quick();
    for (const ball of balls) {
      if ((match.scoringActiveInnings ?? 0) === 0 && isInningsComplete(match.innings[0], 2, 3)) {
        match = { ...match, scoringActiveInnings: 1 };
      }
      before.push(plain(match));
      match = score(match, ball);
      // The panel opens the next over once the summary is closed.
      const at = match.scoringActiveInnings ?? 0;
      const innings: MatchSummary['innings'] = [...match.innings];
      innings[at] = prepareNextOverSlot(innings[at]);
      match = { ...match, innings };
    }
    expect(match.status).toBe('completed');
    while (before.length > 0) {
      match = reopened(match);
      expect(canUndoBall(match)).toBe(true);
      match = undoBall(match)!;
      expect(plain(match)).toEqual(before.pop());
    }
    expect(canUndoBall(match)).toBe(false);
    expect(undoBall(match)).toBeNull();
  });

  it('brings back the batters, and an innings ended by mistake', () => {
    const start = squadMatch();
    let match = score(start, retire(1, start.crews![0]));
    match = { ...match, innings: [{ ...match.innings[0], closed: true }, match.innings[1]] };
    expect(plain(undoBall(match))).toEqual(plain(start));
  });

  it('keeps names and limits edited after the ball', () => {
    const scored = score(quick(), runsDelivery(4));
    const edited = {
      ...scored,
      oversPerSide: 5,
      innings: [{ ...scored.innings[0], teamName: 'New' }, scored.innings[1]] as MatchSummary['innings'],
    };
    const undone = undoBall(edited)!;
    expect(undone.innings[0]).toMatchObject({ teamName: 'New', runs: 0 });
    expect(undone.oversPerSide).toBe(5);
  });

  it('refuses when the match was replaced or locked', () => {
    const scored = score(quick(), runsDelivery(4));
    expect(canUndoBall({ ...scored, locked: true })).toBe(false);
    const other = applyDeliveryToMatch(scored, runsDelivery(1));
    expect(other.ok && canUndoBall(other.match)).toBe(false);
  });

  it('keeps the last 40 balls, and drops them with the match', () => {
    let match = quick({ oversPerSide: 20 });
    for (let i = 0; i < 45; i++) match = score(match, runsDelivery(0));
    for (let i = 0; i < 40; i++) match = undoBall(match)!;
    expect(match.innings[0].overs).toEqual({ fullOvers: 0, balls: 5 });
    expect(canUndoBall(match)).toBe(false);

    const kept = score(quick(), runsDelivery(1));
    useMatchStore.getState().addMatch(kept);
    useMatchStore.getState().removeMatch(kept.id);
    expect(canUndoBall(kept)).toBe(false);
  });
});
