import React from 'react';
import { Share } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { Ads, useAdsStore } from '../src/ads';
import { CustomDrawerContent } from '../src/navigation/CustomDrawerContent';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { getVersion: () => '9.8.7' },
}));
jest.mock('react-native-in-app-review', () => ({
  __esModule: true,
  default: { isAvailable: () => false },
}));
jest.mock('@react-navigation/drawer', () => ({
  DrawerContentScrollView: ({ children }: { children: React.ReactNode }) => children,
  useDrawerStatus: () => 'open',
}));
jest.mock('../src/navigation/AppRuntimeContext', () => ({
  useAppRuntime: () => ({ mode: 'quick', selectMode: jest.fn() }),
}));

const navigation = { closeDrawer: jest.fn(), navigate: jest.fn() };
let renderer: ReturnType<typeof ReactTestRenderer.create>;

async function open() {
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(
      <CustomDrawerContent {...({ navigation } as any)} />,
    );
  });
}
const row = (label: string) =>
  renderer.root.findAll(
    n => n.props.accessibilityLabel === label && n.props.onPress != null,
    { deep: false },
  )[0];

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(async () => {
  await ReactTestRenderer.act(() => renderer.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('shows the version and hides the mode row while Stats Mode is not ready', async () => {
  await open();
  expect(JSON.stringify(renderer.toJSON())).toContain('9.8.7');
  expect(row('Return to app mode selection')).toBeUndefined();
});

it('opens live watching and the legal pages', async () => {
  await open();
  row('Watch a live match by scanning a code').props.onPress();
  row('Open terms and conditions').props.onPress();
  row('Open privacy policy').props.onPress();
  expect(navigation.navigate.mock.calls.map(c => c[1].screen)).toEqual([
    'ScanToWatch',
    'Terms',
    'Privacy',
  ]);
});

it('shares the store link after the drawer closes, without a return ad', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const leave = jest.spyOn(Ads, 'expectLeave');
  await open();
  row('Share this app with friends').props.onPress();
  expect(navigation.closeDrawer).toHaveBeenCalled();
  expect(share).not.toHaveBeenCalled();
  jest.advanceTimersByTime(400);
  expect(leave).toHaveBeenCalled();
  expect(JSON.stringify(share.mock.calls[0])).toContain('id=com.zestarc.boxcricketscore');
});

it('shows Remove ads only when a video can be offered', async () => {
  const label = `Watch a short video to remove ads for ${useAdsStore.getState().config.removeAdsMinutes} minutes`;
  const available = jest.spyOn(Ads, 'removeAdsAvailable').mockReturnValue(false);
  useAdsStore.setState({ ready: true });
  await open();
  expect(row(label)).toBeUndefined();
  await ReactTestRenderer.act(() => renderer.unmount());
  available.mockReturnValue(true);
  await open();
  expect(row(label)).toBeDefined();
});
