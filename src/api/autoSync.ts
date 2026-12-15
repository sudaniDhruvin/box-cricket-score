import { AppState, type AppStateStatus } from 'react-native';
import { useMatchStore, type MatchListState } from '../store/useMatchStore';
import { syncMatches } from './cloudSync';
import { getAccessToken } from './session';

/**
 * Keeps a signed-in player's matches backed up without a trip to Profile:
 *
 * - at start (once signed in), and whenever the app goes to the background;
 * - soon after a milestone: an innings switch or a finished match;
 * - otherwise at most once a minute while a match has unsent changes.
 *
 * One sync at a time; a request during a sync runs once more after it.
 * Failures retry with a growing wait (30 s → 10 min) and never show errors:
 * the manual "sync" on Profile still reports them.
 */

const MILESTONE_DELAY_MS = 2_000;
const CHANGE_INTERVAL_MS = 60_000;
const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 10 * 60_000;

type Milestones = Map<string, string>;

/** innings index + status per match, to notice an innings switch or a finish. */
function milestones(state: MatchListState): Milestones {
  const map: Milestones = new Map();
  for (const m of state.matches) {
    map.set(m.id, `${m.scoringActiveInnings ?? 0}|${m.status ?? ''}`);
  }
  return map;
}

function hasPending(state: MatchListState, ownerId: number): boolean {
  return (
    state.cloudDeletions.some(d => d.ownerId === ownerId) ||
    state.matches.some(
      m =>
        m.syncMeta?.state !== 'synced' &&
        (m.syncMeta?.ownerId === undefined || m.syncMeta.ownerId === ownerId),
    )
  );
}

export function startAutoSync(ownerId: number): () => void {
  let stopped = false;
  let running = false;
  let again = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastRun = 0;

  const schedule = (delayMs: number) => {
    if (stopped) {
      return;
    }
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(run, Math.max(0, delayMs));
  };

  async function run() {
    timer = null;
    if (stopped || !getAccessToken()) {
      return;
    }
    if (running) {
      again = true;
      return;
    }
    running = true;
    lastRun = Date.now();
    try {
      await syncMatches(ownerId);
      failures = 0;
    } catch (error) {
      failures += 1;
      if (__DEV__) {
        console.warn('[AutoSync] failed', error);
      }
      const wait = Math.min(RETRY_BASE_MS * 2 ** (failures - 1), RETRY_MAX_MS);
      schedule(wait);
    } finally {
      running = false;
    }
    if (again && !stopped) {
      again = false;
      schedule(MILESTONE_DELAY_MS);
    }
  }

  let seen = milestones(useMatchStore.getState());
  const unsubscribe = useMatchStore.subscribe(state => {
    const next = milestones(state);
    let milestone = false;
    for (const [id, mark] of next) {
      const before = seen.get(id);
      if (before !== undefined && before !== mark) {
        milestone = true;
        break;
      }
    }
    seen = next;
    if (!hasPending(state, ownerId) || failures > 0) {
      return; // Nothing to send, or a retry is already scheduled.
    }
    if (milestone) {
      schedule(MILESTONE_DELAY_MS);
    } else if (!timer) {
      schedule(Math.max(MILESTONE_DELAY_MS, lastRun + CHANGE_INTERVAL_MS - Date.now()));
    }
  });

  const appState = AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next !== 'active' && hasPending(useMatchStore.getState(), ownerId)) {
      void run();
    }
  });

  schedule(0);

  return () => {
    stopped = true;
    if (timer) {
      clearTimeout(timer);
    }
    unsubscribe();
    appState.remove();
  };
}
