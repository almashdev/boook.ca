import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { Pressy, useTheme } from '../../ui';
import { HIT, motion, radius, space, type } from '../../theme';

// The page's main call to action, pinned to the bottom once the reader has scrolled past the top: slides up in 240 ms
// (no movement under reduced motion). The label and link are the page's own first solid button.
export function StickyCta({ cta, shown, go }: { cta: { label: string; href: string }; shown: boolean; go: (h: string) => void }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(shown ? 1 : 0); return; }
    Animated.timing(v, { toValue: shown ? 1 : 0, duration: motion.t3, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start();
  }, [shown, reduce, v]);
  return (
    <Animated.View pointerEvents={shown ? 'auto' : 'none'} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.l, backgroundColor: 'rgba(10,10,10,0.94)', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }}>
      <Pressy label={cta.label} role="link" onPress={() => go(cta.href)}>
        <View style={{ minHeight: HIT + 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#C9A84C', borderRadius: radius.inner }}>
          <Text style={{ fontSize: type.body, fontWeight: '700', color: '#0A0A0A' }}>{cta.label}</Text>
        </View>
      </Pressy>
    </Animated.View>
  );
}
