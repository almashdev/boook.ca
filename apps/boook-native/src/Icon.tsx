import { Circle, Line, Path, Polyline, Rect, Svg } from 'react-native-svg';
import { ICONS, type IconName, type Shape } from './icon-paths';

const TAGS = { path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline } as const;
/** One of the site's icons. Always beside words, so screen readers skip it. */
export function Icon({ name, size = 22, color, weight = 2 }: { name: IconName; size?: number; color: string; weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {(ICONS[name] as Shape[]).map(([t, a], i) => { const T = TAGS[t as keyof typeof TAGS]; return <T key={i} {...(a as object)} />; })}
    </Svg>
  );
}
