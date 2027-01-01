import {
  AD_CONFIG_FALLBACK,
  interstitialOn,
  nativeOn,
  parseAdConfig,
  readAdConfig,
} from '../src/ads/adConfig';

describe('ad config', () => {
  it('reads the legacy six-flag JSON and keeps defaults for the rest', () => {
    const c = parseAdConfig(
      JSON.stringify({ isAds: true, isHomeBanner: false, isBanner: true, isOpenApp: false, isInter: true, isNative: true }),
    )!;
    expect(c.isHomeBanner).toBe(false);
    // The old key is for 2.1.0's interstitial; it does not turn the App Open ad off.
    expect(c.isAppOpen).toBe(true);
    expect(c.appOpenId).toBe(AD_CONFIG_FALLBACK.appOpenId);
    expect(c.interstitialPerDay).toBe(AD_CONFIG_FALLBACK.interstitialPerDay);
    expect(c.bannerIds).toEqual(AD_CONFIG_FALLBACK.bannerIds);
  });

  it('resets only the bad fields', () => {
    const c = readAdConfig({
      isAds: 'yes',
      interstitialPerDay: 999,
      launchInterWaitMs: 10,
      bannerIds: 'ca-app-pub-1/2, junk',
      nativeId: 'not-an-id',
      rewardedId: '',
      bannerSize: 'huge',
    });
    expect(c.isAds).toBe(true);
    expect(c.interstitialPerDay).toBe(30);
    expect(c.launchInterWaitMs).toBe(1000);
    expect(c.bannerIds).toEqual(['ca-app-pub-1/2']);
    expect(c.nativeId).toBe(AD_CONFIG_FALLBACK.nativeId);
    expect(c.rewardedId).toBe('');
    expect(c.bannerSize).toBe('adaptive');
  });

  it('returns null for non-JSON or non-objects', () => {
    expect(parseAdConfig('')).toBeNull();
    expect(parseAdConfig('{oops')).toBeNull();
    expect(parseAdConfig('[1]')).toBeNull();
  });

  it('honours placement lists and the master switch', () => {
    const c = readAdConfig({ nativeScreens: 'home_list', interPlacements: 'innings_break' });
    expect(nativeOn(c, 'home_list')).toBe(true);
    expect(nativeOn(c, 'onboarding')).toBe(false);
    expect(interstitialOn(c, 'innings_break')).toBe(true);
    expect(interstitialOn(c, 'new_match')).toBe(false);
    expect(nativeOn({ ...c, isAds: false }, 'home_list')).toBe(false);
  });

  it('places interstitials at breaks only, and every native spot, by default', () => {
    const c = readAdConfig({});
    expect(interstitialOn(c, 'new_match')).toBe(false);
    expect(interstitialOn(c, 'innings_break')).toBe(true);
    expect(interstitialOn(c, 'match_end')).toBe(true);
    expect(interstitialOn(c, 'repeat_match')).toBe(true);
    for (const spot of ['match_over', 'stats', 'feed'] as const) {
      expect(nativeOn(c, spot)).toBe(true);
    }
    expect(c.launchInterMinAwaySec).toBe(30);
    expect(c.adFreeMatchEnabled).toBe(true);
  });

  it('keeps the feed native spacing within bounds', () => {
    expect(readAdConfig({ feedNativeEvery: 1 }).feedNativeEvery).toBe(2);
    expect(readAdConfig({ feedNativeEvery: 'x' }).feedNativeEvery).toBe(5);
  });
});
