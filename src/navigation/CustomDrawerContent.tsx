import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { DrawerContentScrollView } from '@react-navigation/drawer';
import React, { useCallback, useRef, type ReactNode } from 'react';
import {
  Alert,
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ads, isAdFree, useAdsStore } from '../ads';
import { checkInAppUpdate } from '../config/checkInAppUpdate';
import { maybeRequestInAppReview } from '../config/requestInAppReview';
import { PNGs } from '../assets/images/pngs';
import { useMatchStore } from '../store/useMatchStore';
import { useUserStore } from '../store/useUserStore';
import { useAppRuntime } from './AppRuntimeContext';
import { colors } from '../theme/colors';
import { fontSize, hp, wp } from '../utils';
import {
  ChevronRightIcon,
  CloseIcon,
  CricketScorebookIcon,
  QrScanIcon,
  RefreshIcon,
  ShieldIcon,
  showToast,
  TrashIcon,
} from '../components/ui';

const SPRING = { friction: 5, tension: 380 } as const;

/**
 * A full-screen ad or form pauses the app. Started while the drawer is still
 * sliding shut, it froze the drawer's last frame on screen (seen on a Galaxy
 * M14): wait for the close animation to finish first.
 */
const DRAWER_CLOSE_MS = 400;
const afterDrawerClosed = (run: () => void) => setTimeout(run, DRAWER_CLOSE_MS);

type InteractiveRowProps = {
  label: string;
  hint?: string;
  icon: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
};

function InteractiveRow({
  label,
  hint,
  icon,
  onPress,
  accessibilityLabel,
}: InteractiveRowProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const runSpring = (to: number) => {
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      ...SPRING,
    }).start();
  };

  return (
    <Pressable
      onPressIn={() => runSpring(0.97)}
      onPressOut={() => runSpring(1)}
      onPress={onPress}
      style={({ pressed }) =>
        Platform.OS === 'ios' && pressed ? { opacity: 0.88 } : undefined
      }
      android_ripple={
        Platform.OS === 'android'
          ? { color: colors.primarySoft, foreground: true, borderless: false }
          : undefined
      }
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View
        style={[styles.interactiveRow, { transform: [{ scale }] }]}
        pointerEvents="box-none"
      >
        <View style={styles.iconBadge} accessibilityElementsHidden>
          {icon}
        </View>
        <View style={styles.rowTextCol}>
          <Text style={styles.rowLabel}>{label}</Text>
          {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
        </View>
        <View style={styles.chevronPill} accessibilityElementsHidden>
          <ChevronRightIcon size={wp(4)} color={colors.primary} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

type DangerActionProps = {
  onPress: () => void;
};

function InteractiveDangerAction({ onPress }: DangerActionProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const runSpring = (to: number) => {
    Animated.spring(scale, {
      toValue: to,
      useNativeDriver: true,
      ...SPRING,
    }).start();
  };

  return (
    <Pressable
      onPressIn={() => runSpring(0.98)}
      onPressOut={() => runSpring(1)}
      onPress={onPress}
      style={({ pressed }) =>
        Platform.OS === 'ios' && pressed ? { opacity: 0.9 } : undefined
      }
      android_ripple={{
        color: colors.primarySoft,
        foreground: true,
        borderless: false,
      }}
      accessibilityRole="button"
      accessibilityLabel="Clear all data. Shows a confirmation first."
    >
      <Animated.View
        style={[styles.dangerBtnInner, { transform: [{ scale }] }]}
      >
        <View style={styles.dangerIconRing}>
          <TrashIcon size={wp(5)} color={colors.primary} />
        </View>
        <View style={styles.dangerTextCol}>
          <Text style={styles.dangerTitle}>Clear all data</Text>
          <Text style={styles.dangerSub}>
            Remove matches & local profile (cannot be undone)
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

export function CustomDrawerContent(props: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const { navigation } = props;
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
        {
          paddingTop: Math.max(insets.top, hp(2)),
          paddingBottom: insets.bottom + hp(2),
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.brandBlock}>
        <View>
          <View style={styles.bannerWrap}>
            <Image
              source={PNGs.AppBanner}
              style={styles.banner}
              resizeMode="cover"
              accessibilityLabel="Box Cricket Score banner"
              accessibilityRole="image"
            />
            <Pressable
              style={styles.closeIconWrap}
              onPress={() => navigation.closeDrawer()}
              accessibilityRole="button"
              accessibilityLabel="Close menu"
            >
              <CloseIcon size={wp(4.5)} color={colors.primary} />
            </Pressable>
          </View>
          <View style={styles.logoBadge}>
            <Image
              source={PNGs.LOGO}
              style={styles.logo}
              resizeMode="cover"
              accessibilityLabel="Crick Shots app logo"
              accessibilityRole="image"
            />
          </View>
        </View>
        <Text style={styles.brandKicker}>CRICK SHOTS</Text>
        <Text style={styles.brandSub}>
          Watch a game, read about the app, or clear saved scores.
        </Text>
      </View>

      <Text style={styles.sectionHeading}>Legal & privacy</Text>
      <View style={styles.legalCard}>
        <InteractiveRow
          label="Terms & conditions"
          hint="How you may use the app"
          icon={<CricketScorebookIcon size={wp(5)} color={colors.primary} />}
          onPress={goTerms}
          accessibilityLabel="Open terms and conditions"
        />
        <View style={styles.hairline} />
        <InteractiveRow
          label="Privacy policy"
          hint="How your information is used"
          icon={<ShieldIcon size={wp(5)} color={colors.primary} />}
          onPress={goPrivacy}
          accessibilityLabel="Open privacy policy"
        />
      </View>

      <Text style={styles.sectionHeading}>Live match</Text>
      <View style={styles.legalCard}>
        <InteractiveRow
          label="Watch live"
          hint="Scan the scorer's code on the same Wi-Fi"
          icon={<QrScanIcon size={wp(5)} color={colors.primary} />}
          onPress={goWatchLive}
          accessibilityLabel="Watch a live match by scanning a code"
        />
      </View>

      {mode === 'stats' ? <Text style={styles.sectionHeading}>Stats mode</Text> : null}
      <View style={styles.legalCard}>
        <InteractiveRow
          label="Change app mode"
          hint="Choose offline scoring or stats and groups"
          icon={<CricketScorebookIcon size={wp(5)} color={colors.primary} />}
          onPress={() => { navigation.closeDrawer(); selectMode(null); }}
          accessibilityLabel="Return to app mode selection"
        />
        <View style={styles.hairline} />
        <InteractiveRow
          label="Check for updates"
          hint="See if a newer version is available"
          icon={<RefreshIcon size={wp(5)} color={colors.primary} />}
          onPress={onCheckForUpdates}
          accessibilityLabel="Check for app updates"
        />
        <View style={styles.hairline} />
        <InteractiveRow
          label="Rate this app"
          hint="Share feedback on the app store"
          icon={
            <Image
              source={PNGs.TrophyIcon}
              style={{ width: wp(5), height: wp(5), tintColor: colors.primary }}
            />
          }
          onPress={onRateApp}
          accessibilityLabel="Rate this app"
        />
        {showRemoveAds ? (
          <>
            <View style={styles.hairline} />
            <InteractiveRow
              label={adFree ? 'Ads removed' : `Remove ads for ${removeAdsMinutes} min`}
              hint={
                adFree
                  ? 'Thanks for supporting the app'
                  : 'Watch one short video, then score ad-free'
              }
              icon={<ShieldIcon size={wp(5)} color={colors.primary} />}
              onPress={onRemoveAds}
              accessibilityLabel={
                adFree
                  ? 'Ads are removed for now'
                  : `Watch a short video to remove ads for ${removeAdsMinutes} minutes`
              }
            />
          </>
        ) : null}
        {privacyOptionsRequired ? (
          <>
            <View style={styles.hairline} />
            <InteractiveRow
              label="Ad privacy options"
              hint="Change your ad consent choices"
              icon={<ShieldIcon size={wp(5)} color={colors.primary} />}
              onPress={onAdPrivacy}
              accessibilityLabel="Change ad privacy and consent choices"
            />
          </>
        ) : null}
      </View>

      <Text style={styles.sectionHeading}>Data on this device</Text>
      <View style={styles.dangerBlock}>
        <InteractiveDangerAction onPress={onClearAllData} />
      </View>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: wp(5),
  },
  brandBlock: {
    marginBottom: hp(2),
  },
  bannerWrap: {
    marginHorizontal: -wp(5),
    marginBottom: hp(1.6),
    overflow: 'hidden',
  },
  banner: {
    width: '100%',
    height: hp(17)
  },
  closeIconWrap: {
    position: 'absolute',
    top: wp(2.5),
    right: wp(3),
    width: wp(8),
    height: wp(8),
    borderRadius: wp(4),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  logoBadge: {
    width: wp(24),
    height: wp(24),
    borderRadius: 100,
    borderWidth: 4,
    borderColor: colors.background,
    overflow: 'hidden',
    backgroundColor: 'red',
    marginTop: hp(-6.5),
    alignSelf: 'center',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  brandKicker: {
    fontSize: fontSize(11),
    fontWeight: '700',
    letterSpacing: 1.2,
    color: colors.primary,
    marginBottom: hp(0.4),
  },
  brandSub: {
    marginTop: hp(0.6),
    fontSize: fontSize(13),
    lineHeight: fontSize(19),
    color: colors.textMuted,
    maxWidth: '100%',
  },
  sectionHeading: {
    fontSize: fontSize(12),
    fontWeight: '800',
    color: colors.textMuted,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: hp(0.8),
  },
  legalCard: {
    borderRadius: wp(2.5),
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: hp(2.2),
    backgroundColor: colors.background,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.07,
        shadowRadius: 10,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
  interactiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(6.2),
    paddingVertical: hp(0.4),
    paddingLeft: wp(2.5),
    paddingRight: wp(2),
    backgroundColor: colors.background,
  },
  iconBadge: {
    width: wp(10),
    height: wp(10),
    borderRadius: wp(2.2),
    backgroundColor: colors.primaryFaint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp(2.5),
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    fontSize: fontSize(16),
    fontWeight: '700',
    color: colors.text,
  },
  rowHint: {
    marginTop: hp(0.2),
    fontSize: fontSize(12),
    lineHeight: fontSize(17),
    color: colors.loserMuted,
  },
  chevronPill: {
    width: wp(8),
    height: wp(8),
    borderRadius: wp(4),
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    marginLeft: wp(15),
    backgroundColor: colors.border,
  },
  dangerBlock: {
    marginBottom: hp(0.5),
  },
  dangerBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: hp(7.2),
    paddingVertical: hp(1.2),
    paddingHorizontal: wp(3.5),
    borderRadius: wp(2.5),
    borderWidth: 1.5,
    borderColor: colors.primarySoft,
    backgroundColor: colors.primaryFaint,
  },
  dangerIconRing: {
    width: wp(10.5),
    height: wp(10.5),
    borderRadius: wp(5.25),
    borderWidth: 2,
    borderColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: wp(2.5),
  },
  dangerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  dangerTitle: {
    fontSize: fontSize(16),
    fontWeight: '800',
    color: colors.primary,
  },
  dangerSub: {
    marginTop: hp(0.35),
    fontSize: fontSize(12),
    lineHeight: fontSize(17),
    color: colors.textMuted,
  },
});
