import React, { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AdBanner } from '../ads';

/**
 * The banner shown in a native ad's place when no native ad came (see
 * `nativeBackupScreens`). It is as wide as its slot, and takes no space until
 * a banner is in.
 */
export function NativeBackupBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  return (
    <View
      style={[styles.slot, visible && style]}
      onLayout={e => setWidth(Math.floor(e.nativeEvent.layout.width))}
    >
      {width > 0 ? <AdBanner backupWidth={width} onVisibilityChange={setVisible} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { width: '100%' },
});
