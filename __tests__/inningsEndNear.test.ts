import type { MatchSummary } from '../src/types/match';
import { createLiveMatch } from '../src/utils/createLiveMatch';
import { inningsEndNear } from '../src/utils/inningsEndNear';

type Score = { runs?: number; wickets?: number; overs?: [number, number] };

function at(active: 0 | 1, score: Score, firstRuns = 0): MatchSummary {
  const m = createLiveMatch({ id: 'm', teamAName: 'A', teamBName: 'B', oversPerSide: 5, wicketsPerSide: 6 });
  const innings = [...m.innings] as MatchSummary['innings'];
  innings[0] = { ...innings[0], runs: firstRuns };
  innings[active] = {
    ...innings[active],
    runs: score.runs ?? 0,
    wickets: score.wickets ?? 0,
    overs: { fullOvers: score.overs?.[0] ?? 0, balls: score.overs?.[1] ?? 0 },
  };
  return { ...m, innings, scoringActiveInnings: active };
}

it('is false early in an innings', () => {
  expect(inningsEndNear(at(0, {}))).toBe(false);
  expect(inningsEndNear(at(0, { runs: 40, wickets: 4, overs: [3, 5] }))).toBe(false);
  expect(inningsEndNear(at(1, { runs: 10 }, 60))).toBe(false);
});

it('is true from the last over and at the last wicket', () => {
  expect(inningsEndNear(at(0, { overs: [4, 0] }))).toBe(true);
  expect(inningsEndNear(at(0, { wickets: 5 }))).toBe(true);
});

it('is true when a chase is nearly done', () => {
  expect(inningsEndNear(at(1, { runs: 50 }, 60))).toBe(false); // 11 to get
  expect(inningsEndNear(at(1, { runs: 51 }, 60))).toBe(true); // 10 to get
});

it('is true once the match is completed', () => {
  expect(inningsEndNear({ ...at(0, {}), status: 'completed' })).toBe(true);
});
