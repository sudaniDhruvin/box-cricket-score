jest.mock('../src/ads', () => ({ AdBanner: () => null }));

import { bannerBottomPadding } from '../src/components/StickyBottomBannerAd';

describe('bannerBottomPadding', () => {
  it.each([0, 24, 34])('puts the banner at the very bottom with a %d dp gesture inset', inset => {
    expect(bannerBottomPadding(inset)).toBe(0);
  });

  it('keeps the banner above the system navigation buttons', () => {
    expect(bannerBottomPadding(48)).toBe(48);
  });
});
