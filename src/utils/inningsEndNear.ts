import type { MatchSummary } from '../types/match';
import { wicketsCapForMatch } from './applyScoringDelivery';
import { legalBallsBowled } from './cricketFormat';

/** Balls left, or runs still needed, from which an innings counts as nearly over. */
const LAST_BALLS = 6;
const LAST_RUNS = 10;

/**
 * Whether the innings being scored is over or could be within about an over:
 * the last over, the last wicket, or a chase with few runs to get.
 */
export function inningsEndNear(match: MatchSummary): boolean {
  if (match.status === 'completed') {
    return true;
  }
  const index = match.scoringActiveInnings ?? 0;
  const innings = match.innings[index];
  if (match.oversPerSide != null && match.oversPerSide > 0) {
    if (match.oversPerSide * 6 - legalBallsBowled(innings.overs) <= LAST_BALLS) {
      return true;
    }
  }
  if (wicketsCapForMatch(match) - innings.wickets <= 1) {
    return true;
  }
  return index === 1 && match.innings[0].runs + 1 - innings.runs <= LAST_RUNS;
}
