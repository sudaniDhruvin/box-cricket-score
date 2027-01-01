const NativeComponent = () => null;
const MobileAds = () => ({
  initialize: () => Promise.resolve([]),
  setRequestConfiguration: () => Promise.resolve(),
});

/** Full-screen ad stub: never loads, so nothing is ever shown in tests. */
const fullScreen = () => ({
  createForAdRequest: () => ({
    load: () => {},
    show: () => Promise.resolve(),
    addAdEventListener: () => () => {},
    removeAllListeners: () => {},
  }),
});

module.exports = {
  __esModule: true,
  default: MobileAds,
  AdEventType: { LOADED: 'loaded', ERROR: 'error', OPENED: 'opened', CLOSED: 'closed', CLICKED: 'clicked' },
  RewardedAdEventType: { LOADED: 'rewarded_loaded', EARNED_REWARD: 'rewarded_earned_reward' },
  NativeAdEventType: { IMPRESSION: 'impression', CLICKED: 'clicked' },
  AdsConsent: {
    gatherConsent: () => Promise.resolve({ canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }),
    getConsentInfo: () => Promise.resolve({ canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }),
    showPrivacyOptionsForm: () => Promise.resolve({}),
  },
  AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED', NOT_REQUIRED: 'NOT_REQUIRED', UNKNOWN: 'UNKNOWN' },
  AppOpenAd: fullScreen(),
  InterstitialAd: fullScreen(),
  RewardedAd: fullScreen(),
  BannerAd: NativeComponent,
  BannerAdSize: { BANNER: 'BANNER', LARGE_BANNER: 'LARGE_BANNER', ANCHORED_ADAPTIVE_BANNER: 'ANCHORED_ADAPTIVE_BANNER', INLINE_ADAPTIVE_BANNER: 'INLINE_ADAPTIVE_BANNER' },
  NativeAd: { createForAdRequest: () => Promise.reject(new Error('Ads disabled in Jest')) },
  NativeAdView: NativeComponent,
  NativeAsset: NativeComponent,
  NativeAssetType: { ICON: 'ICON', HEADLINE: 'HEADLINE', BODY: 'BODY', CALL_TO_ACTION: 'CALL_TO_ACTION' },
  NativeMediaView: NativeComponent,
  TestIds: {
    BANNER: 'test-banner',
    ADAPTIVE_BANNER: 'test-adaptive-banner',
    NATIVE: 'test-native',
    INTERSTITIAL: 'test-interstitial',
    APP_OPEN: 'test-app-open',
    REWARDED: 'test-rewarded',
  },
};
