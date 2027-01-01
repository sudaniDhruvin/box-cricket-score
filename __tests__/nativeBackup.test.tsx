import React from 'react';
import { View } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { BannerAd, NativeAd, NativeAdView } from 'react-native-google-mobile-ads';
import { Ads, useAdsStore } from '../src/ads';
import { AD_CONFIG_FALLBACK, nativeBackupOn, nativeBackupUnit, readAdConfig } from '../src/ads/adConfig';
import { OnboardingNativeAd } from '../src/components/OnboardingNativeAd';

const { act } = ReactTestRenderer;
type Renderer = ReturnType<typeof ReactTestRenderer.create>;

const fakeAd = () =>
  ({ headline: 'Ad', body: '', callToAction: 'Open', icon: null, addAdEventListener: jest.fn(), destroy: jest.fn() }) as unknown as NativeAd;

// The mocked module gives both the same stand-in, so tell them apart by props.
const banners = (r: Renderer) => r.root.findAllByType(BannerAd).filter(n => n.props.unitId != null);
const natives = (r: Renderer) => r.root.findAllByType(NativeAdView).filter(n => n.props.nativeAd != null);

let renderer: Renderer;
const request = jest.spyOn(NativeAd, 'createForAdRequest');
const mayRequest = jest.spyOn(Ads, 'mayRequest');

async function open() {
  await act(async () => {
    renderer = ReactTestRenderer.create(<OnboardingNativeAd />);
  });
}
/** The slot learns its width only from layout, which tests have to send. */
async function layout() {
  await act(async () => {
    renderer.root
      .findAllByType(View)
      .filter(n => n.props.onLayout)
      .forEach(n => n.props.onLayout({ nativeEvent: { layout: { width: 320.6 } } }));
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mayRequest.mockReturnValue(true);
  useAdsStore.setState({ ready: true, launchSettled: true, off: false, adFreeUntil: 0, config: AD_CONFIG_FALLBACK });
});
afterEach(async () => {
  await act(async () => renderer.unmount());
  jest.useRealTimers();
});

it('shows a banner on onboarding when there is no native ad', async () => {
  request.mockRejectedValueOnce(new Error('[googleMobileAds/no-fill] x'));
  await open();
  await layout();
  expect(banners(renderer)).toHaveLength(1);
  expect(banners(renderer)[0].props).toMatchObject({ size: 'INLINE_ADAPTIVE_BANNER', width: 320 });
});

it('shows the banner when native is waiting after an earlier no-fill, without a native request', async () => {
  request.mockClear();
  mayRequest.mockImplementation(format => format !== 'native');
  await open();
  await layout();
  expect(request).not.toHaveBeenCalled();
  expect(banners(renderer)).toHaveLength(1);
});

it('shows no banner when the console turned the backup off', async () => {
  useAdsStore.setState({ config: readAdConfig({ nativeBackupScreens: '' }) });
  request.mockRejectedValueOnce(new Error('[googleMobileAds/no-fill] x'));
  await open();
  await layout();
  expect(banners(renderer)).toHaveLength(0);
});

it('turns to the banner when native is slow, and keeps the late ad for the next slot', async () => {
  let fill!: (ad: NativeAd) => void;
  request.mockClear();
  request.mockReturnValueOnce(new Promise(resolve => { fill = resolve; }));
  await open();
  await layout();
  expect(banners(renderer)).toHaveLength(0);
  await act(async () => { jest.advanceTimersByTime(AD_CONFIG_FALLBACK.nativeWaitMs); });
  await layout();
  expect(banners(renderer)).toHaveLength(1);

  await act(async () => fill(fakeAd()));
  expect(natives(renderer)).toHaveLength(0);
  expect(banners(renderer)).toHaveLength(1);

  await act(async () => renderer.unmount());
  await open();
  expect(natives(renderer)).toHaveLength(1);
  expect(request).toHaveBeenCalledTimes(1);
});

it('reads the backup settings', () => {
  const c = readAdConfig({});
  expect(nativeBackupOn(c, 'onboarding')).toBe(true);
  expect(nativeBackupOn(c, 'match_detail')).toBe(true);
  expect(nativeBackupOn(c, 'home_list')).toBe(false);
  expect(nativeBackupOn({ ...c, isBanner: false }, 'onboarding')).toBe(false);
  expect(nativeBackupUnit(c)).toBe(c.bannerIds[c.bannerIds.length - 1]);
  expect(nativeBackupUnit(readAdConfig({ nativeBackupId: 'ca-app-pub-1/9' }))).toBe('ca-app-pub-1/9');
});
