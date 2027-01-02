import { useContext, useRef, type RefObject } from 'react';
import { NavigationContext, NavigationRouteContext, useScrollToTop } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@almash/kit/native-app/theme';
import { topOf } from './top-of';

type Go = (y: number, animated: boolean) => void;
const Listen = ({ on }: { on: RefObject<{ scrollToTop: () => void }> }) => { useScrollToTop(on); return null; };
/** Pressing the tab that is open takes its page back to the top. `first` is where the page first stood, as the iPhone reported it.
 *  On an iPhone the page runs on under the system's bar, so its top is above zero: the large title comes back too. */
export function ToTop({ go, first, under }: { go: Go; first: RefObject<number | null>; under: boolean }) {
  const nav = useContext(NavigationContext), route = useContext(NavigationRouteContext), { top } = useSafeAreaInsets(), { reduce } = useTheme();
  const on = useRef({ scrollToTop: () => {} });
  on.current = { scrollToTop: () => go(topOf(first.current, top, under), !reduce) };
  return nav && route ? <Listen on={on} /> : null;
}
