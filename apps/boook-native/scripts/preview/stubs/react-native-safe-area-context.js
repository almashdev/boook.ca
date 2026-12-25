// Safe areas of the phone the preview plays (iPhone with a Dynamic Island, a home indicator), so content under them is seen.
import React from 'react';
import { View, useWindowDimensions, StyleSheet } from 'react-native-web';
const q = window.__preview ?? {};
const Ctx = React.createContext(null);
export const SafeAreaInsetsContext = Ctx, SafeAreaFrameContext = React.createContext(null), SafeAreaContext = Ctx;
const insetsFor = (w, h) => (q.os === 'android' ? { top: 28, bottom: 24, left: 0, right: 0 } : Math.min(w, h) >= 700 ? { top: 24, bottom: 20, left: 0, right: 0 } : w > h ? { top: 0, bottom: 21, left: 59, right: 59 } : { top: 59, bottom: 34, left: 0, right: 0 });
export const initialWindowMetrics = null;
export function SafeAreaProvider({ children }) {
  const { width, height } = useWindowDimensions(); const v = React.useMemo(() => insetsFor(width, height), [width, height]); const f = React.useMemo(() => ({ x: 0, y: 0, width, height }), [width, height]);
  return React.createElement(SafeAreaFrameContext.Provider, { value: f }, React.createElement(Ctx.Provider, { value: v }, React.createElement(View, { style: { flex: 1 } }, children)));
}
export const useSafeAreaInsets = () => React.useContext(Ctx) ?? { top: 0, bottom: 0, left: 0, right: 0 };
export const useSafeAreaFrame = () => React.useContext(SafeAreaFrameContext);
export const SafeAreaConsumer = Ctx.Consumer;
export function SafeAreaView({ style, edges = ['top', 'bottom', 'left', 'right'], children, ...p }) {
  const i = useSafeAreaInsets(), s = StyleSheet.flatten(style) ?? {}, pad = {};
  for (const e of edges) { const k = `padding${e[0].toUpperCase()}${e.slice(1)}`; pad[k] = i[e] + (s[k] ?? s.padding ?? 0); }
  return React.createElement(View, { ...p, style: [style, pad] }, children);
}
export const SafeAreaInsetsProvider = SafeAreaProvider;
