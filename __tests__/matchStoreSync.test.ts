import { useMatchStore } from '../src/store/useMatchStore';
import { createLiveMatch } from '../src/utils/createLiveMatch';
import type { MatchSummary } from '../src/types/match';

const OWNER = 7;

function newMatch(id: string): MatchSummary {
  return createLiveMatch({
    id,
    teamAName: 'A',
    teamBName: 'B',
    oversPerSide: 5,
    wicketsPerSide: 4,
  });
}

const find = (id: string) =>
  useMatchStore.getState().matches.find(m => m.id === id)!;

beforeEach(() => {
  useMatchStore.setState({ matches: [], cloudDeletions: [] });
});

describe('markMatchSynced (B3)', () => {
  it('marks synced when nothing changed during the upload', () => {
    useMatchStore.getState().addMatch(newMatch('m1'));
    const sent = find('m1').syncMeta!.updatedAt;
    useMatchStore.getState().markMatchSynced('m1', OWNER, 'm1', 1, sent, sent);
    expect(find('m1').syncMeta).toMatchObject({ state: 'synced', ownerId: OWNER, revision: 1 });
  });

  it('keeps a match pending when balls were scored during the upload', () => {
    useMatchStore.getState().addMatch(newMatch('m2'));
    const sent = find('m2').syncMeta!.updatedAt;
    const later = new Date(Date.parse(sent) + 5000).toISOString();
    useMatchStore.setState(s => ({
      matches: s.matches.map(m =>
        m.id === 'm2'
          ? { ...m, syncMeta: { ...m.syncMeta!, state: 'pending', updatedAt: later } }
          : m,
      ),
    }));
    useMatchStore.getState().markMatchSynced('m2', OWNER, 'm2', 1, sent, sent);
    expect(find('m2').syncMeta).toMatchObject({
      state: 'pending',
      updatedAt: later,
      ownerId: OWNER,
      clientId: 'm2',
    });
  });
});

describe('clearAllMatches (B4)', () => {
  it('clears this phone without queueing cloud deletions', () => {
    useMatchStore.getState().addMatch(newMatch('m3'));
    const sent = find('m3').syncMeta!.updatedAt;
    useMatchStore.getState().markMatchSynced('m3', OWNER, 'm3', 1, sent, sent);
    useMatchStore.getState().clearAllMatches();
    expect(useMatchStore.getState().matches).toHaveLength(0);
    expect(useMatchStore.getState().cloudDeletions).toHaveLength(0);
  });

  it('still deletes from the cloud when one match is removed on purpose', () => {
    useMatchStore.getState().addMatch(newMatch('m4'));
    const sent = find('m4').syncMeta!.updatedAt;
    useMatchStore.getState().markMatchSynced('m4', OWNER, 'm4', 1, sent, sent);
    useMatchStore.getState().removeMatch('m4');
    expect(useMatchStore.getState().cloudDeletions).toEqual([{ ownerId: OWNER, clientId: 'm4' }]);
  });
});

describe('importMatch', () => {
  it('keeps a server copy as synced and never duplicates it', () => {
    const m = newMatch('g1');
    useMatchStore.getState().importMatch(m);
    useMatchStore.getState().importMatch(m);
    expect(useMatchStore.getState().matches).toHaveLength(1);
    expect(find('g1').syncMeta?.state).toBe('synced');
  });
});
