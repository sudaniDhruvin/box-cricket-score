import { AdSlot } from '../src/ads/adSlot';

type Listener = (payload?: unknown) => void;

function setup() {
  const listeners = new Map<string, Listener>();
  const ad = {
    load: jest.fn(),
    removeAllListeners: jest.fn(),
    addAdEventListener: (type: string, listener: Listener) => {
      listeners.set(type, listener);
      return () => {};
    },
  };
  const state = { may: true };
  const report = jest.fn();
  const slot = new AdSlot({ create: () => ad, ttlMs: 1000, mayRequest: () => state.may, report });
  return { slot, ad, state, report, emit: (type: string, payload?: unknown) => listeners.get(type)!(payload) };
}

it('loads once for several callers and is shown once', async () => {
  const { slot, ad, emit, report } = setup();
  const both = [slot.load('u'), slot.load('u')];
  expect(ad.load).toHaveBeenCalledTimes(1);
  emit('loaded');
  expect(await Promise.all(both)).toEqual([true, true]);
  expect(report).toHaveBeenCalledWith();
  expect(slot.take()).toBe(ad);
  expect(slot.take()).toBeNull();
});

it('reports a no-fill, and asks nothing while it must wait', async () => {
  const { slot, ad, state, emit, report } = setup();
  const loading = slot.load('u');
  const error = new Error('no-fill');
  emit('error', error);
  expect(await loading).toBe(false);
  expect(report).toHaveBeenCalledWith(error);
  state.may = false;
  expect(await slot.load('u')).toBe(false);
  expect(ad.load).toHaveBeenCalledTimes(1);
});

it('does not hand over an ad that is too old', async () => {
  const { slot, emit } = setup();
  const now = jest.spyOn(Date, 'now').mockReturnValue(10_000);
  const loading = slot.load('u');
  emit('loaded');
  await loading;
  expect(slot.ready).toBe(true);
  now.mockReturnValue(11_000);
  expect(slot.ready).toBe(false);
  expect(slot.take()).toBeNull();
  now.mockRestore();
});
