import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

// Only the choice of what to open is under test, so the screens and navigators are stand-ins.
jest.mock('@react-navigation/native', () => ({
  NavigationContainer: ({ children }: { children: unknown }) => children,
  createNavigationContainerRef: () => ({ getCurrentRoute: () => undefined }),
}));
jest.mock('@react-navigation/native-stack', () => ({ createNativeStackNavigator: () => ({ Navigator: () => null, Screen: () => null }) }));
jest.mock('@react-navigation/bottom-tabs', () => ({ createBottomTabNavigator: () => ({ Navigator: () => null, Screen: () => null }) }));
jest.mock('@react-navigation/drawer', () => ({ createDrawerNavigator: () => ({ Navigator: () => null, Screen: () => null }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../src/ads', () => ({ Ads: { setRoute: jest.fn() } }));
jest.mock('../src/components/ui', () => ({ PrimaryButton: () => null, ToastHost: () => null }));
jest.mock('../src/components/ui/FeatherIcon', () => ({ FeatherTabIcon: () => null }));
jest.mock('../src/navigation/CustomDrawerContent', () => ({ CustomDrawerContent: () => null }));
jest.mock('../src/screens/HomeScreen', () => ({ HomeScreen: () => null }));
jest.mock('../src/screens/LiveSpectatorScreen', () => ({ LiveSpectatorScreen: () => null }));
jest.mock('../src/screens/MatchDetailScreen', () => ({ MatchDetailScreen: () => null }));
jest.mock('../src/screens/NewMatchScreen', () => ({ NewMatchScreen: () => null }));
jest.mock('../src/screens/OnboardingScreen', () => ({ OnboardingScreen: () => null }));
jest.mock('../src/screens/LegalInfoScreen', () => ({ PrivacyScreen: () => null, TermsScreen: () => null }));
jest.mock('../src/screens/ScanToWatchScreen', () => ({ ScanToWatchScreen: () => null }));
jest.mock('../src/screens/AccountScreen', () => ({ AccountScreen: () => null }));
jest.mock('../src/screens/CommunityScreen', () => ({ CommunityScreen: () => null }));
jest.mock('../src/screens/GoogleSignInScreen', () => ({ GoogleSignInScreen: () => null }));
jest.mock('../src/screens/CompleteProfileScreen', () => ({ CompleteProfileScreen: () => null }));
jest.mock('../src/screens/StatsDashboardScreen', () => ({ StatsDashboardScreen: () => null }));
jest.mock('../src/api/client', () => ({ getMyProfile: jest.fn(), isLoginRejected: jest.fn() }));
jest.mock('../src/api/session', () => ({ getAccessToken: () => 'signed-in', clearAccessToken: jest.fn() }));
jest.mock('../src/api/autoSync', () => ({ startAutoSync: jest.fn() }));
jest.mock('../src/notifications/push', () => ({ syncPushRegistration: jest.fn() }));

import { getMyProfile } from '../src/api/client';
import { clearAccessToken } from '../src/api/session';
import RootNavigator from '../src/navigation';
import { ModeSelectionScreen } from '../src/screens/ModeSelectionScreen';
import { useMatchStore } from '../src/store/useMatchStore';
import { useUserStore } from '../src/store/useUserStore';
import { createLiveMatch } from '../src/utils/createLiveMatch';

it('shows the picker to a signed-in person who had chosen Stats Mode, and keeps their matches', async () => {
  useUserStore.setState({ appMode: 'stats', hasCompletedOnboarding: true });
  useMatchStore.setState({
    matches: [createLiveMatch({ id: 'm1', teamAName: 'A', teamBName: 'B', oversPerSide: 5, wicketsPerSide: 4 })],
  });
  const matches = useMatchStore.getState().matches;

  let renderer!: ReturnType<typeof ReactTestRenderer.create>;
  await ReactTestRenderer.act(() => {
    renderer = ReactTestRenderer.create(<RootNavigator />);
  });

  expect(renderer.root.findAllByType(ModeSelectionScreen)).toHaveLength(1);
  expect(getMyProfile).not.toHaveBeenCalled();
  expect(clearAccessToken).not.toHaveBeenCalled();
  expect(useMatchStore.getState().matches).toBe(matches);

  // Quick Mode still opens from there, with the same matches.
  await ReactTestRenderer.act(() => {
    renderer.root.findByType(ModeSelectionScreen).props.onSelect('quick');
  });
  expect(renderer.root.findAllByType(ModeSelectionScreen)).toHaveLength(0);
  expect(useMatchStore.getState().matches).toBe(matches);
  await ReactTestRenderer.act(() => renderer.unmount());
});
