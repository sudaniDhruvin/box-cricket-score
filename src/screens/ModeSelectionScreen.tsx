import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PNGs } from '../assets/images/pngs';
import type { AppMode } from '../navigation/AppRuntimeContext';
import { colors } from '../theme/colors';
import { fontSize, hp, wp } from '../utils';

type Props = { onSelect: (mode: AppMode) => void };

export function ModeSelectionScreen({ onSelect }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.root, { paddingTop: insets.top + hp(2), paddingBottom: insets.bottom + hp(2) }]}>
      <View style={styles.brand}>
        <Image source={PNGs.LOGO} style={styles.logo} resizeMode="contain" />
        <Text style={styles.eyebrow}>CRICK SHOTS</Text>
        <Text style={styles.title}>Choose your mode</Text>
        <Text style={styles.subtitle}>Choose how you want to use the app. You can switch modes from the menu at any time.</Text>
      </View>

      <View style={styles.options}>
        <Pressable
          style={({ pressed }) => [styles.card, styles.quickCard, pressed && styles.pressed]}
          onPress={() => onSelect('quick')}
          accessibilityRole="button"
          accessibilityLabel="Open Quick Mode. Score matches on this phone with no account."
        >
          <Text style={styles.cardKicker}>NO ACCOUNT NEEDED</Text>
          <Text style={styles.cardTitle}>Quick Mode</Text>
          <Text style={styles.cardBody}>Score a match on this phone. No account needed.</Text>
          <View style={styles.cardFooter}>
            <Text style={styles.cardAction}>Continue offline</Text>
            <Text style={styles.arrow}>›</Text>
          </View>
        </Pressable>

        {/* Stats Mode is not ready yet, so its card is shown but cannot be opened. */}
        <Pressable
          style={[styles.card, styles.statsCard]}
          disabled
          accessibilityRole="button"
          accessibilityState={{ disabled: true }}
          accessibilityLabel="Stats Mode, coming soon. Profile, score history, statistics, and groups are not available yet."
        >
          <View style={styles.statsHeader}>
            <Text style={[styles.cardKicker, styles.statsText]}>GOOGLE ACCOUNT</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>COMING SOON</Text>
            </View>
          </View>
          <Text style={[styles.cardTitle, styles.statsText]}>Stats Mode</Text>
          <Text style={styles.cardBody}>Your profile, score history, statistics, and groups.</Text>
          <View style={styles.cardFooter}>
            <Text style={[styles.cardAction, styles.statsText]}>We're still working on this. Not available yet.</Text>
          </View>
        </Pressable>
      </View>
      <Text style={styles.footer}>Your offline matches stay on this device in either mode.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: wp(6), backgroundColor: colors.background, justifyContent: 'space-between' },
  brand: { alignItems: 'center', marginTop: hp(2) },
  logo: { width: wp(22), height: wp(22), marginBottom: hp(1) },
  eyebrow: { color: colors.primary, fontSize: fontSize(11), fontWeight: '900', letterSpacing: 1.7 },
  title: { marginTop: hp(1), color: colors.text, fontSize: fontSize(29), fontWeight: '900', textAlign: 'center' },
  subtitle: { marginTop: hp(0.8), color: colors.textMuted, fontSize: fontSize(14), lineHeight: fontSize(21), textAlign: 'center' },
  options: { gap: hp(1.8), marginVertical: hp(3) },
  card: { minHeight: hp(23), padding: wp(5), borderRadius: wp(4), borderWidth: 1, justifyContent: 'space-between' },
  quickCard: { backgroundColor: colors.surfaceMuted, borderColor: colors.primarySoft },
  statsCard: { backgroundColor: colors.surfaceMuted, borderColor: colors.border, borderStyle: 'dashed' },
  statsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statsText: { color: colors.textMuted },
  badge: { paddingHorizontal: wp(2.5), paddingVertical: hp(0.5), borderRadius: wp(4), backgroundColor: colors.primary },
  badgeText: { color: colors.background, fontSize: fontSize(10), fontWeight: '900', letterSpacing: 0.8 },
  cardKicker: { color: colors.primary, fontSize: fontSize(10), fontWeight: '900', letterSpacing: 1.1 },
  cardTitle: { marginTop: hp(0.7), color: colors.text, fontSize: fontSize(23), fontWeight: '900' },
  cardBody: { marginTop: hp(0.6), color: colors.textMuted, fontSize: fontSize(14), lineHeight: fontSize(20) },
  cardFooter: { marginTop: hp(1.5), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardAction: { color: colors.primary, fontSize: fontSize(14), fontWeight: '800' },
  arrow: { color: colors.primary, fontSize: fontSize(27), lineHeight: fontSize(28), fontWeight: '700' },
  footer: { paddingHorizontal: wp(2), color: colors.textMuted, fontSize: fontSize(12), lineHeight: fontSize(18), textAlign: 'center' },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
});
