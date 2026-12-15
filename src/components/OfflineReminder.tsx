import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { Ads, useAdsStore } from '../ads';
import { colors } from '../theme/colors';
import { fontSize, hp } from '../utils';
import { AppSheet, PrimaryButton } from './ui';

/** A drop shorter than this (a Wi-Fi hand-over, a tunnel) is not worth a popup. */
const OFFLINE_GRACE_MS = 1500;

/** How long the popup stays up before the small "Continue offline" link appears. */
const SKIP_AFTER_MS = 10_000;

const ignoreClose = () => undefined;

/** Offline only when sure: no network, or a network without internet. Unknown is not offline. */
const isOffline = (s: NetInfoState) =>
  s.isConnected === false || s.isInternetReachable === false;

async function openNetworkSettings() {
  // The person goes to Settings on purpose: coming back is not "opening the app".
  Ads.expectLeave();
  if (Platform.OS === 'android') {
    try {
      await Linking.sendIntent('android.settings.WIRELESS_SETTINGS');
      return;
    } catch {
      // Some phones have no such screen: the app's own settings page instead.
    }
  }
  await Linking.openSettings().catch(() => undefined);
}

/**
 * Asks the person to turn on mobile data or Wi-Fi when the phone has no
 * internet. Its one button opens Settings. Scoring keeps working offline, so
 * after 10 seconds a small "Continue offline" link appears under the button.
 * That link is the only way to close it: not a tap outside, not Back. Once
 * dismissed it stays away until the connection has come back and dropped
 * again. It never shows over the splash, and it goes away by itself when
 * internet is back.
 */
export function OfflineReminder() {
  const splashGone = useAdsStore(s => s.launchSettled);
  const [offline, setOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      if (!isOffline(state)) {
        setOffline(false);
        // Back online: the next drop may remind again.
        setDismissed(false);
        return;
      }
      timer.current = setTimeout(() => {
        timer.current = null;
        setOffline(true);
      }, OFFLINE_GRACE_MS);
    });
    return () => {
      unsubscribe();
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  const visible = offline && !dismissed && splashGone;
  const dismiss = () => setDismissed(true);

  // The skip link, 10 s after the popup comes up; hidden again when it goes.
  const [canSkip, setCanSkip] = useState(false);
  const skipOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) {
      setCanSkip(false);
      skipOpacity.setValue(0);
      return;
    }
    const t = setTimeout(() => {
      setCanSkip(true);
      Animated.timing(skipOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }, SKIP_AFTER_MS);
    return () => clearTimeout(t);
  }, [visible, skipOpacity]);

  return (
    <AppSheet
      visible={visible}
      title="No internet connection"
      // A tap outside the sheet or the back button never closes it: only the
      // "Continue offline" link does, or internet coming back.
      onClose={ignoreClose}
    >
      <Text style={styles.body}>
        Please turn on mobile data or Wi-Fi. You can keep scoring offline, but
        live sharing, backup and your stats need internet.
      </Text>
      <PrimaryButton
        label="Open settings"
        // Stays up: back from Settings still offline, the reminder is still there.
        onPress={openNetworkSettings}
        style={styles.first}
      />
      <Animated.View style={[styles.skipRow, { opacity: skipOpacity }]}>
        {canSkip ? (
          <Pressable
            onPress={dismiss}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Continue offline"
          >
            <Text style={styles.skip}>Continue offline</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </AppSheet>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textMuted, fontSize: fontSize(14), lineHeight: fontSize(21) },
  first: { marginTop: hp(0.4) },
  // Keeps its height before the link shows, so the sheet does not jump.
  skipRow: { minHeight: hp(3), alignItems: 'center', justifyContent: 'center' },
  skip: {
    color: colors.textMuted,
    fontSize: fontSize(13),
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
