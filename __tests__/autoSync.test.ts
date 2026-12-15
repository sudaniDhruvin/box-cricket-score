import { startAutoSync } from '../src/api/autoSync';
import { syncMatches } from '../src/api/cloudSync';
import { useMatchStore } from '../src/store/useMatchStore';
import { createLiveMatch } from '../src/utils/createLiveMatch';

jest.mock('../src/api/cloudSync', () => ({ syncMatches: jest.fn() }));
jest.mock('../src/api/session', () => ({ getAccessToken: () => 'token' }));

const sync = syncMatches as jest.MockedFunction<typeof syncMatches>;
const flush = () => Promise.resolve().then(() => Promise.resolve());

beforeEach(() => {
  jest.useFakeTimers();
  sync.mockReset();
  sync.mockResolvedValue({ uploaded: 0, downloaded: 0, deleted: 0 });
  useMatchStore.setState({ matches: [], cloudDeletions: [] });
});

afterEach(() => jest.useRealTimers());

it('syncs at start, soon after an innings switch, and retries after a failure', async () => {
  const stop = startAutoSync(7);
  jest.advanceTimersByTime(0);
  await flush();
  expect(sync).toHaveBeenCalledTimes(1);

  useMatchStore.getState().addMatch(
    createLiveMatch({ id: 'm', teamAName: 'A', teamBName: 'B', oversPerSide: 5, wicketsPerSide: 4 }),
  );
  // An ordinary change waits for the once-a-minute slot.
  jest.advanceTimersByTime(5_000);
  await flush();
  expect(sync).toHaveBeenCalledTimes(1);

  sync.mockRejectedValueOnce(new Error('offline'));
  useMatchStore.getState().updateMatch('m', x => ({ ...x, scoringActiveInnings: 1 }));
  jest.advanceTimersByTime(2_000);
  await flush();
  expect(sync).toHaveBeenCalledTimes(2);

  jest.advanceTimersByTime(30_000);
  await flush();
  expect(sync).toHaveBeenCalledTimes(3);

  stop();
});
