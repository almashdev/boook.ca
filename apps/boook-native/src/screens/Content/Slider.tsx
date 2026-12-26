import { useState } from 'react';
import { Text, View, type GestureResponderEvent } from 'react-native';
import { useStaysOpen } from '../../nav/stays-open';
import { useTheme } from '../../ui';
import { radius, space, type } from '../../theme';
import { clampNum } from './calc';

// A drag track for the calculator's sliders (the site's range inputs). Tap or drag sets the value; screen readers adjust by step.
export function Slider({ label, value, min, max, step = 1, onChange, hint }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; hint: [string, string] }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  useStaysOpen();
  const set = (e: GestureResponderEvent) => {
    if (!w) return;
    const raw = min + (Math.min(Math.max(e.nativeEvent.locationX, 0), w) / w) * (max - min);
    onChange(clampNum(Math.round(raw / step) * step, min, max));
  };
  const share = (clampNum(value, min, max) - min) / (max - min);
  return (
    <View style={{ gap: space.xs }}>
      <View
        accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(clampNum(value + (e.nativeEvent.actionName === 'increment' ? step : -step), min, max))}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={set} onResponderMove={set}
        style={{ height: 44, justifyContent: 'center' }}
      >
        <View style={{ height: 6, borderRadius: 3, backgroundColor: c.line }}>
          <View style={{ height: 6, borderRadius: 3, width: `${share * 100}%`, backgroundColor: c.accent }} />
        </View>
        <View style={{ position: 'absolute', left: Math.max(0, share * w - 11), width: 22, height: 22, borderRadius: radius.outer, backgroundColor: c.accent, borderWidth: 3, borderColor: c.card }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: type.small, color: c.text2 }}>{hint[0]}</Text><Text style={{ fontSize: type.small, color: c.text2 }}>{hint[1]}</Text>
      </View>
    </View>
  );
}
