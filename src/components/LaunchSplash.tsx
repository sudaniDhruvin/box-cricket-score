import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The native splash's artwork, drawn by the app, with a count from 1 to
 * 100% under it while the launch interstitial loads. Same image as
 * `splash_fullscreen_bg` (Android stretches it to fill the window, so does
 * this), so the moment the native splash hands over is invisible.
 */
const ARTWORK = require('../assets/images/pngs/launch-splash.jpg');

/** The bar's last stretch, once the ad is in or the wait is over. */
const FINISH_MS = 160;
/** Nothing waits on the finish for longer than this, even if frames have stopped. */
const FINISH_CAP_MS = 500;

export type LaunchCount = {
  progress: Animated.Value;
  /** Runs towards 90% over `ms`, fast at first: nobody knows how far an ad request has got. */
  start: (ms: number) => void;
  /** Runs to 100% and resolves (quickly, whatever happens). */
  finish: () => Promise<void>;
};

export function useLaunchCount(): LaunchCount {
  const progress = useRef(new Animated.Value(0)).current;
  const start = useCallback(
    (ms: number) => {
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 0.9,
        duration: ms,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    },
    [progress],
  );
  const finish = useCallback(
    () =>
      new Promise<void>(resolve => {
        const cap = setTimeout(resolve, FINISH_CAP_MS);
        progress.stopAnimation();
        Animated.timing(progress, {
          toValue: 1,
          duration: FINISH_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }).start(() => {
          clearTimeout(cap);
          resolve();
        });
      }),
    [progress],
  );
  return useMemo(() => ({ progress, start, finish }), [progress, start, finish]);
}

type Props = {
  count: LaunchCount;
  /** Show the bar (only while a launch ad may really follow). */
  loading: boolean;
  /** The artwork is on screen: the native splash can go. */
  onShown: () => void;
};

export function LaunchSplash({ count, loading, onShown }: Props) {
  const insets = useSafeAreaInsets();
  // 1 to 100, never a bare 0.
  const [percent, setPercent] = useState(1);
  useEffect(() => {
    const id = count.progress.addListener(({ value }) =>
      setPercent(Math.min(100, Math.max(1, Math.round(value * 100)))),
    );
    return () => count.progress.removeListener(id);
  }, [count.progress]);

  const width = count.progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root} pointerEvents="auto" accessibilityLabel="Loading">
      <StatusBar barStyle="light-content" />
      <Image
        source={ARTWORK}
        style={styles.artwork}
        resizeMode="stretch"
        fadeDuration={0}
        onLoadEnd={onShown}
      />
      {loading ? (
        <View style={[styles.loader, { bottom: insets.bottom + 48 }]}>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { width }]} />
          </View>
          <Text style={styles.percent}>{percent}%</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#033578',
    zIndex: 1000,
    elevation: 1000,
  },
  artwork: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  loader: {
    position: 'absolute',
    left: 56,
    right: 56,
    alignItems: 'center',
  },
  track: {
    alignSelf: 'stretch',
    height: 6,
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  fill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
  },
  percent: {
    marginTop: 10,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
