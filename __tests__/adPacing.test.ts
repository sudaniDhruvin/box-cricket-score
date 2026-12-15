import {
  AdPacing,
  classifyAdError,
  growWait,
  type PacingStore,
} from '../src/ads/adPacing';

function memoryStore(): PacingStore {
  const m = new Map<string, string>();
  return { getString: k => m.get(k), set: (k, v) => void m.set(k, v) };
}

const MIN = 60_000;

describe('growWait', () => {
  it('doubles per miss up to the max', () => {
    expect(growWait(10, 1, 100)).toBe(10);
    expect(growWait(10, 2, 100)).toBe(20);
    expect(growWait(10, 4, 100)).toBe(80);
    expect(growWait(10, 9, 100)).toBe(100);
    expect(growWait(0, 3, 100)).toBe(0);
  });
});

describe('classifyAdError', () => {
  it('sorts library errors', () => {
    expect(classifyAdError({ code: 'googleMobileAds/error-code-network-error' })).toBe('network');
    expect(classifyAdError(new Error('[googleMobileAds/network-error] x'))).toBe('network');
    expect(classifyAdError(new Error('[googleMobileAds/no-fill] x'))).toBe('no_fill');
    expect(classifyAdError(undefined)).toBe('no_fill');
  });
});

describe('AdPacing', () => {
  it('backs off after a no-fill, persists, and clears on fill', () => {
    let now = 1_000_000;
    const store = memoryStore();
    const pacing = new AdPacing(store, () => now);
    pacing.noFillWaitMs = 10 * MIN;
    pacing.noFillWaitMaxMs = 60 * MIN;

    expect(pacing.mayRequest('banner')).toBe(true);
    pacing.missed('banner', 'no_fill');
    expect(pacing.waitFor('banner')).toBe(10 * MIN);
    expect(pacing.mayRequest('native')).toBe(true);

    // A restart (new instance, same store) keeps the wait.
    const again = new AdPacing(store, () => now);
    again.noFillWaitMaxMs = 60 * MIN;
    expect(again.mayRequest('banner')).toBe(false);

    now += 10 * MIN;
    expect(pacing.mayRequest('banner')).toBe(true);
    pacing.missed('banner', 'no_fill');
    expect(pacing.waitFor('banner')).toBe(20 * MIN);

    pacing.filled('banner');
    expect(pacing.mayRequest('banner')).toBe(true);
    expect(pacing.misses('banner')).toBe(0);
  });

  it('network misses wait briefly and are not persisted', () => {
    const now = 5_000_000;
    const store = memoryStore();
    const pacing = new AdPacing(store, () => now);
    pacing.missed('interstitial', 'network');
    expect(pacing.waitFor('interstitial')).toBe(30_000);
    expect(new AdPacing(store, () => now).mayRequest('interstitial')).toBe(true);
  });

  it('caps a wait when the clock was set back', () => {
    let now = 10 * 3_600_000;
    const pacing = new AdPacing(memoryStore(), () => now);
    pacing.noFillWaitMs = 10 * MIN;
    pacing.noFillWaitMaxMs = 60 * MIN;
    pacing.missed('native', 'no_fill');
    now -= 5 * 3_600_000;
    expect(pacing.waitFor('native')).toBe(60 * MIN);
  });

  it('keeps the full-screen gap and daily interstitial count', () => {
    let now = new Date(2026, 11, 15, 10, 0).getTime();
    const pacing = new AdPacing(memoryStore(), () => now);
    expect(pacing.fullScreenGapOver(180_000)).toBe(true);
    pacing.interstitialShown();
    pacing.interstitialShown();
    expect(pacing.interstitialsToday()).toBe(2);
    expect(pacing.fullScreenGapOver(180_000)).toBe(false);
    now += 180_000;
    expect(pacing.fullScreenGapOver(180_000)).toBe(true);
    now = new Date(2026, 11, 16, 9, 0).getTime();
    expect(pacing.interstitialsToday()).toBe(0);
  });
});
