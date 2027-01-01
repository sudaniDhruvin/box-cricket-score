import { NATIVE_TTL_MS, NativePool } from '../src/ads/nativePool';

const UNIT = 'unit';
type FakeAd = { destroy: jest.Mock };
const newAd = (): FakeAd => ({ destroy: jest.fn() });
const settle = () => new Promise<void>(resolve => setImmediate(() => resolve()));

function setup() {
  const requests: Array<{ fill: (ad: FakeAd) => void; fail: () => void }> = [];
  const state = { now: 1_000_000, may: true };
  const report = jest.fn((error?: unknown) => {
    if (error != null) state.may = false; // AdPacing starts its wait
  });
  const pool = new NativePool<FakeAd>({
    load: () =>
      new Promise((resolve, reject) => {
        requests.push({ fill: resolve, fail: () => reject(new Error('no-fill')) });
      }),
    mayRequest: () => state.may,
    report,
    now: () => state.now,
  });
  return { pool, requests, state, report };
}

it('spends one request when several slots ask and AdMob has no ad', async () => {
  const { pool, requests, report } = setup();
  const none = [jest.fn(), jest.fn(), jest.fn()];
  none.forEach(n => pool.take(UNIT, jest.fn(), n));
  expect(requests).toHaveLength(1);
  requests[0].fail();
  await settle();
  expect(requests).toHaveLength(1);
  expect(report).toHaveBeenCalledTimes(1);
  none.forEach(n => expect(n).toHaveBeenCalledTimes(1));
});

it('fills waiting slots one after another, each with its own ad', async () => {
  const { pool, requests } = setup();
  const [a, b] = [newAd(), newAd()];
  const [first, second] = [jest.fn(), jest.fn()];
  pool.take(UNIT, first, jest.fn());
  pool.take(UNIT, second, jest.fn());
  requests[0].fill(a);
  await settle();
  expect(first).toHaveBeenCalledWith(a);
  expect(second).not.toHaveBeenCalled();
  requests[1].fill(b);
  await settle();
  expect(second).toHaveBeenCalledWith(b);
});

it('keeps an ad that arrives after its slot has gone for the next slot', async () => {
  const { pool, requests } = setup();
  const ad = newAd();
  const gone = jest.fn();
  pool.take(UNIT, gone, jest.fn())();
  requests[0].fill(ad);
  await settle();
  expect(gone).not.toHaveBeenCalled();
  const next = jest.fn();
  pool.take(UNIT, next, jest.fn());
  expect(next).toHaveBeenCalledWith(ad);
  expect(requests).toHaveLength(1);
});

it('reuses an unseen ad, but never a seen or an old one', async () => {
  const { pool, requests, state } = setup();
  const ad = newAd();
  pool.take(UNIT, jest.fn(), jest.fn());
  requests[0].fill(ad);
  await settle();
  pool.giveBack(ad, UNIT, false);
  expect(ad.destroy).not.toHaveBeenCalled();
  const next = jest.fn();
  pool.take(UNIT, next, jest.fn());
  expect(next).toHaveBeenCalledWith(ad);

  pool.giveBack(ad, UNIT, false);
  state.now += NATIVE_TTL_MS;
  pool.take(UNIT, jest.fn(), jest.fn());
  expect(ad.destroy).toHaveBeenCalledTimes(1);
  expect(requests).toHaveLength(2);

  const seen = newAd();
  pool.giveBack(seen, UNIT, true);
  expect(seen.destroy).toHaveBeenCalledTimes(1);
});
