import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { DrawerContentScrollView, useDrawerStatus } from '@react-navigation/drawer';
import React, { useCallback, type ReactNode } from 'react';
import {
  Alert,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import DeviceInfo from 'react-native-device-info';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ads, isAdFree, useAdsStore } from '../ads';
import { checkInAppUpdate } from '../config/checkInAppUpdate';
import { maybeRequestInAppReview } from '../config/requestInAppReview';
import { shareApp } from '../config/shareApp';
import { STATS_MODE_AVAILABLE } from '../config/statsMode';
import { PNGs } from '../assets/images/pngs';
import { useMatchStore } from '../store/useMatchStore';
import { useUserStore } from '../store/useUserStore';
import { useAppRuntime } from './AppRuntimeContext';
import { colors } from '../theme/colors';
import { fontSize, hp, wp } from '../utils';
import {
  CloseIcon,
  CricketBatBallIcon,
  CricketScorebookIcon,
  QrScanIcon,
  RefreshIcon,
  SettingsSlidersIcon,
  ShareIcon,
  ShieldIcon,
  showToast,
  TrashIcon,
} from '../components/ui';
import { FeatherIcon } from '../components/ui/FeatherIcon';

/**
 * A full-screen ad or form pauses the app. Started while the drawer is still
 * sliding shut, it froze the drawer's last frame on screen (seen on a Galaxy
 * M14): wait for the close animation to finish first.
 */
const DRAWER_CLOSE_MS = 400;
const afterDrawerClosed = (run: () => void) => setTimeout(run, DRAWER_CLOSE_MS);

const ICON = wp(5.6);

type DrawerRowProps = {
  label: string;
  hint?: string;
  icon: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  danger?: boolean;
};

function DrawerRow({ label, hint, icon, onPress, accessibilityLabel, danger }: DrawerRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <View style={styles.rowIcon}>{icon}</View>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Rows that belong together, with a thin line above. Entries that are false are left out. */
function RowGroup({ rows }: { rows: (DrawerRowProps | false)[] }) {
  return (
    <View style={styles.group}>
      {rows.map(row => (row ? <DrawerRow key={row.accessibilityLabel} {...row} /> : null))}
    </View>
  );
}

export function CustomDrawerContent(props: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const { navigation } = props;
  const drawerOpen = useDrawerStatus() === 'open';
  const clearAllMatches = useMatchStore(s => s.clearAllMatches);
  const resetReviewPromptState = useUserStore(s => s.resetReviewPromptState);
  const { mode, selectMode } = useAppRuntime();
  // Re-render when ads become ready, the config changes or the ad-free time starts/ends.
  const adsReady = useAdsStore(s => s.ready);
  const adFreeUntil = useAdsStore(s => s.adFreeUntil);
  const adFreeMatch = useAdsStore(s => s.adFreeMatch);
  const adFree = useAdsStore(isAdFree);
  const removeAdsMinutes = useAdsStore(s => s.config.removeAdsMinutes);
  const privacyOptionsRequired = useAdsStore(s => s.privacyOptionsRequired);
  const showRemoveAds = adsReady && Ads.removeAdsAvailable();

  const onRemoveAds = useCallback(() => {
    if (adFree && adFreeMatch) {
      showToast('No ads until your match ends');
      return;
    }
    if (adFree) {
      const until = new Date(adFreeUntil);
      showToast(
        `No ads until ${until.getHours()}:${String(until.getMinutes()).padStart(2, '0')}`,
      );
      return;
    }
    navigation.closeDrawer();
    showToast('Loading a short video…');
    afterDrawerClosed(() => {
      Ads.removeAdsForAWhile().then(outcome => {
        if (outcome === 'rewarded') {
          showToast(`Thanks! No ads for ${removeAdsMinutes} minutes`);
        } else if (outcome === 'unavailable') {
          showToast('No video available right now. Try again later.', 'error');
        }
      });
    });
  }, [adFree, adFreeMatch, adFreeUntil, navigation, removeAdsMinutes]);

  const onAdPrivacy = useCallback(() => {
    navigation.closeDrawer();
    afterDrawerClosed(() => void Ads.showPrivacyOptions());
  }, [navigation]);

  const goTerms = useCallback(() => {
    navigation.closeDrawer();
    navigation.navigate('Main', { screen: 'Terms' });
  }, [navigation]);

  const goPrivacy = useCallback(() => {
    navigation.closeDrawer();
    navigation.navigate('Main', { screen: 'Privacy' });
  }, [navigation]);

  const goWatchLive = useCallback(() => {
    navigation.closeDrawer();
    navigation.navigate('Main', { screen: 'ScanToWatch' });
  }, [navigation]);

  const onCheckForUpdates = useCallback(() => {
    navigation.closeDrawer();
    checkInAppUpdate({ notifyWhenUpToDate: true });
  }, [navigation]);

  const onRateApp = useCallback(() => {
    navigation.closeDrawer();
    maybeRequestInAppReview({ manual: true });
  }, [navigation]);

  const onShareApp = useCallback(() => {
    navigation.closeDrawer();
    afterDrawerClosed(() => void shareApp());
  }, [navigation]);

  const onChangeMode = useCallback(() => {
    navigation.closeDrawer();
    selectMode(null);
  }, [navigation, selectMode]);

  const onClearAllData = useCallback(() => {
    Alert.alert(
      'Clear all data?',
      'This removes every saved match and the profile from this phone. This cannot be undone. Matches backed up to your account are not deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            clearAllMatches();
            resetReviewPromptState();
            navigation.closeDrawer();
            navigation.navigate('Main', { screen: 'Home' });
          },
        },
      ],
    );
  }, [clearAllMatches, navigation, resetReviewPromptState]);

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingBottom: insets.bottom + hp(2) },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* The blue header runs up behind the clock and icons, so they turn white. */}
      {drawerOpen ? <StatusBar barStyle="light-content" /> : null}
      <View style={[styles.header, { paddingTop: insets.top + hp(1.6) }]}>
        <Image source={PNGs.LOGO} style={styles.logo} resizeMode="cover" accessible={false} />
        <Text style={styles.appName} accessibilityRole="header">
          Crick Shots
        </Text>
        <Pressable
          style={styles.closeButton}
          onPress={() => navigation.closeDrawer()}
          hitSlop={wp(2)}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        >
          <CloseIcon size={wp(4.5)} color={colors.background} />
        </Pressable>
      </View>

      <RowGroup
        rows={[
          {
            label: 'Watch live',
            icon: <QrScanIcon size={ICON} color={colors.primary} />,
            onPress: goWatchLive,
            accessibilityLabel: 'Watch a live match by scanning a code',
          },
          showRemoveAds && {
            label: adFree ? 'Ads removed' : `Remove ads for ${removeAdsMinutes} min`,
            hint: adFree ? undefined : 'Watch one short video',
            icon: <FeatherIcon name="play-circle" size={ICON} color={colors.primary} />,
            onPress: onRemoveAds,
            accessibilityLabel: adFree
              ? 'Ads are removed for now'
              : `Watch a short video to remove ads for ${removeAdsMinutes} minutes`,
          },
        ]}
      />

      <RowGroup
        rows={[
          // Nothing to change to while Stats Mode is not ready.
          (STATS_MODE_AVAILABLE || mode === 'stats') && {
            label: 'Change app mode',
            icon: <CricketBatBallIcon size={ICON} color={colors.primary} />,
            onPress: onChangeMode,
            accessibilityLabel: 'Return to app mode selection',
          },
          {
            label: 'Rate this app',
            icon: <FeatherIcon name="star" size={ICON} color={colors.primary} />,
            onPress: onRateApp,
            accessibilityLabel: 'Rate this app',
          },
          {
            label: 'Share app',
            icon: <ShareIcon size={ICON} color={colors.primary} />,
            onPress: onShareApp,
            accessibilityLabel: 'Share this app with friends',
          },
          {
            label: 'Check for updates',
            icon: <RefreshIcon size={ICON} color={colors.primary} />,
            onPress: onCheckForUpdates,
            accessibilityLabel: 'Check for app updates',
          },
        ]}
      />

      <RowGroup
        rows={[
          {
            label: 'Terms & conditions',
            icon: <CricketScorebookIcon size={ICON} color={colors.primary} />,
            onPress: goTerms,
            accessibilityLabel: 'Open terms and conditions',
          },
          {
            label: 'Privacy policy',
            icon: <ShieldIcon size={ICON} color={colors.primary} />,
            onPress: goPrivacy,
            accessibilityLabel: 'Open privacy policy',
          },
          privacyOptionsRequired && {
            label: 'Ad privacy options',
            icon: <SettingsSlidersIcon size={ICON} color={colors.primary} />,
            onPress: onAdPrivacy,
            accessibilityLabel: 'Change ad privacy and consent choices',
          },
        ]}
      />

      <RowGroup
        rows={[
          {
            label: 'Clear all data',
            icon: <TrashIcon size={ICON} color={colors.danger} />,
            onPress: onClearAllData,
            accessibilityLabel: 'Clear all data. Shows a confirmation first.',
            danger: true,
          },
        ]}
      />

      <Text style={styles.version}>Version {DeviceInfo.getVersion()}</Text>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingTop: 0,
    // The drawer's own default side padding would inset the lines and presses.
    paddingStart: 0,
    paddingEnd: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: wp(5),
    paddingRight: wp(3),
    paddingBottom: hp(2),
    backgroundColor: colors.primary,
  },
  logo: {
    width: wp(11),
    height: wp(11),
    borderRadius: wp(5.5),
    marginRight: wp(3),
  },
  appName: {
    flex: 1,
    fontSize: fontSize(19),
    fontWeight: '700',
    color: colors.background,
  },
  closeButton: {
    width: wp(11),
    height: wp(11),
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    paddingVertical: hp(1),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(6.4),
    paddingVertical: hp(0.8),
    paddingHorizontal: wp(5),
  },
  rowPressed: {
    backgroundColor: colors.primaryFaint,
  },
  rowIcon: {
    width: wp(11),
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: fontSize(16),
    fontWeight: '500',
    color: colors.text,
  },
  rowLabelDanger: {
    color: colors.danger,
  },
  rowHint: {
    marginTop: hp(0.2),
    fontSize: fontSize(12),
    color: colors.textMuted,
  },
  version: {
    marginTop: 'auto',
    paddingTop: hp(2),
    paddingHorizontal: wp(5),
    fontSize: fontSize(12),
    color: colors.textMuted,
  },
});
