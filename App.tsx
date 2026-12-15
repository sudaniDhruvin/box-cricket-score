import { useKeepAwake } from '@sayem314/react-native-keep-awake';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StatusBar, StyleSheet } from 'react-native';
import BootSplash from 'react-native-bootsplash';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { checkInAppUpdate } from './src/config/checkInAppUpdate';
import { Ads } from './src/ads';
import { LaunchSplash, useLaunchCount } from './src/components/LaunchSplash';
import { OfflineReminder } from './src/components/OfflineReminder';
import { startPushListeners } from './src/notifications/push';
import RootNavigator from './src/navigation';

/**
 * Opening the app, like Foldr.
 *
 * **A fresh start.** When an interstitial may follow, the splash stays up
 * with a count to 100% while it loads (at most launchInterWaitMs), the ad
 * shows over the splash, and the app appears when the ad is closed. With no
 * ad in time the count ends and the app opens; with none possible (ads off,
 * removed, AdMob had none last time) the app opens at once, with no bar:
 * nobody waits for nothing.
 *
 * **Coming back.** When the person leaves the app (Home, another app, the
 * screen off) and a return ad is possible, the splash goes over the app right
 * then, so the return opens on it, and the same count and interstitial
 * follow. Not when the app itself sent them away (photo picker, permission,
 * Google sign-in, review, update, an ad), and never on scoring / spectating
 * screens: see Ads.returnAdPossible.
 */
const App = () => {
  useKeepAwake();

  const [splash, setSplash] = useState<'launch' | 'return' | null>(() =>
    Ads.launchAdPossible() ? 'launch' : null,
  );
  const count = useLaunchCount();
  /** A start or a return is being handled: no new cover meanwhile. */
  const busy = useRef(true);
  /** When the person left with the splash put over the app for their return. */
  const leftAt = useRef<number | null>(null);

  const nativeSplashHidden = useRef(false);
  const hideNativeSplash = useCallback((fade: boolean) => {
    if (nativeSplashHidden.current) {
      return;
    }
    nativeSplashHidden.current = true;
    BootSplash.hide({ fade }).catch(err => {
      console.error('error hiding splash screen', err);
    });
  }, []);

  const uncover = useCallback(() => {
    setSplash(null);
    Ads.setSplashUp(false);
    busy.current = false;
  }, []);

  /** The count and the interstitial over the splash; resolves when it is all over. */
  const runAd = useCallback(
    async (kind: 'launch' | 'return') => {
      count.start(Ads.launchWaitMs);
      try {
        await Ads.showLaunchInterstitial(count.finish, kind);
      } catch (e: unknown) {
        console.error(`${kind} ad failed`, e);
      }
      // No ad after all: the count still ends at 100 before the app opens.
      await count.finish();
    },
    [count],
  );

  // Fresh start.
  useEffect(() => {
    let cancelled = false;
    // The app's own splash normally takes over as soon as it is drawn.
    const fallback = setTimeout(() => hideNativeSplash(false), 1500);
    (async () => {
      if (splash === 'launch') {
        await runAd('launch');
      } else {
        hideNativeSplash(true);
      }
      if (cancelled) {
        return;
      }
      hideNativeSplash(false);
      uncover();
      checkInAppUpdate();
    })();
    return () => {
      cancelled = true;
      clearTimeout(fallback);
    };
    // Runs once, for this start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving and coming back.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') {
        if (busy.current || leftAt.current != null || !Ads.returnAdPossible()) {
          return;
        }
        // Cover now, so the return opens on the splash and not on a flash
        // of the last screen.
        leftAt.current = Date.now();
        count.progress.setValue(0);
        Ads.setSplashUp(true);
        setSplash('return');
        return;
      }
      if (next !== 'active' || leftAt.current == null || busy.current) {
        return;
      }
      const awayMs = Date.now() - leftAt.current;
      leftAt.current = null;
      busy.current = true;
      (async () => {
        if (Ads.returnAdDue(awayMs)) {
          await runAd('return');
        }
        uncover();
      })();
    });
    return () => sub.remove();
  }, [count, runAd, uncover]);

  useEffect(() => startPushListeners(), []);

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <RootNavigator />
        <OfflineReminder />
        {splash ? (
          <LaunchSplash
            count={count}
            loading
            onShown={() => hideNativeSplash(false)}
          />
        ) : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

export default App;

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
});
