import { createMMKV } from 'react-native-mmkv';
import type {
  InningsCrew,
  InningsExtras,
  MatchMargin,
  MatchStatus,
  MatchSummary,
  OversBowled,
  TeamInnings,
} from '../types/match';

/**
 * What a match looked like before each recent ball, kept on the phone so that
 * "Undo last ball" still works after leaving the scorer or restarting the app.
 *
 * A record holds only what a ball can change. Balls are only ever added at the
 * end of `overReplay`, so its length before the ball is enough to go back.
 * Team names, overs and players per side are not in it: undoing a ball keeps
 * later edits. It lives outside the match, so it is never uploaded or shared.
 */

const storage = createMMKV({ id: 'undo-history' });

export const UNDO_MAX = 40;

interface InningsBefore {
  runs: number;
  wickets: number;
  overs: OversBowled;
  fours: number;
  sixes: number;
  extras: InningsExtras;
  closed?: boolean;
  /** Overs in `overReplay`, and balls in the last of them. Null when there was no replay. */
  replay: [overs: number, ballsInLast: number] | null;
}

interface BallBefore {
  innings: [InningsBefore, InningsBefore];
  crews?: [InningsCrew, InningsCrew];
  scoringActiveInnings?: 0 | 1;
  status?: MatchStatus;
  winnerTeamId: string;
  loserTeamId: string;
  margin: MatchMargin;
  /** Deliveries in the whole match before this ball. */
  balls: number;
}

function ballCount(match: MatchSummary): number {
  return match.innings.reduce(
    (sum, inn) => sum + (inn.overReplay ?? []).reduce((n, over) => n + over.deliveries.length, 0),
    0,
  );
}

function inningsBefore(inn: TeamInnings): InningsBefore {
  const replay = inn.overReplay;
  return {
    runs: inn.runs,
    wickets: inn.wickets,
    overs: inn.overs,
    fours: inn.fours,
    sixes: inn.sixes,
    extras: inn.extras,
    ...(inn.closed ? { closed: true } : {}),
    replay: replay ? [replay.length, replay[replay.length - 1]?.deliveries.length ?? 0] : null,
  };
}

function restoreInnings(now: TeamInnings, before: InningsBefore): TeamInnings {
  const { replay, ...totals } = before;
  const overReplay = replay
    ? (now.overReplay ?? []).slice(0, replay[0]).map((over, index) =>
        index === replay[0] - 1
          ? { ...over, deliveries: over.deliveries.slice(0, replay[1]) }
          : over,
      )
    : undefined;
  return { ...now, closed: undefined, ...totals, overReplay };
}

function read(matchId: string): BallBefore[] {
  try {
    const raw = storage.getString(matchId);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as BallBefore[]) : [];
  } catch {
    return [];
  }
}

function write(matchId: string, history: BallBefore[]) {
  if (history.length === 0) {
    storage.remove(matchId);
  } else {
    storage.set(matchId, JSON.stringify(history));
  }
}

/** Call with the match as it was, once a ball has been accepted. */
export function rememberBall(before: MatchSummary): void {
  const entry: BallBefore = {
    innings: [inningsBefore(before.innings[0]), inningsBefore(before.innings[1])],
    ...(before.crews ? { crews: before.crews } : {}),
    scoringActiveInnings: before.scoringActiveInnings,
    status: before.status,
    winnerTeamId: before.winnerTeamId,
    loserTeamId: before.loserTeamId,
    margin: before.margin,
    balls: ballCount(before),
  };
  write(before.id, [...read(before.id), entry].slice(-UNDO_MAX));
}

function fits(match: MatchSummary, history: BallBefore[]): boolean {
  const last = history[history.length - 1];
  return last != null && last.balls + 1 === ballCount(match);
}

/** False when nothing is left, or the match was replaced meanwhile (e.g. by a newer copy from the cloud). */
export function canUndoBall(match: MatchSummary): boolean {
  return !match.locked && fits(match, read(match.id));
}

/** The match without its last ball, or null when that is not possible. */
export function undoBall(match: MatchSummary): MatchSummary | null {
  const history = read(match.id);
  if (match.locked || !fits(match, history)) {
    return null;
  }
  const before = history[history.length - 1];
  write(match.id, history.slice(0, -1));
  return {
    ...match,
    crews: before.crews,
    scoringActiveInnings: before.scoringActiveInnings,
    status: before.status,
    winnerTeamId: before.winnerTeamId,
    loserTeamId: before.loserTeamId,
    margin: before.margin,
    innings: [
      restoreInnings(match.innings[0], before.innings[0]),
      restoreInnings(match.innings[1], before.innings[1]),
    ],
  };
}

export function forgetBalls(matchId: string): void {
  storage.remove(matchId);
}
