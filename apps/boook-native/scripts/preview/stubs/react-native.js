// React Native for the preview: react-native-web, reporting the phone the preview plays, with the parts a browser lacks.
export * from 'react-native-web';
import * as W from 'react-native-web';
const q = window.__preview ?? {};
export const Platform = { ...W.Platform, OS: q.os ?? 'ios', Version: '18.1', select: (o) => (o[q.os ?? 'ios'] ?? o.native ?? o.default) };
// a browser has no native alert: the preview shows it on the page, so a script can press its buttons
export const Alert = { alert(title, body, buttons = [{ text: 'OK' }]) {
  const el = document.createElement('div'); el.id = 'alert'; el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:99;font:16px sans-serif';
  const box = document.createElement('div'); box.style.cssText = 'background:#fff;color:#111;padding:20px;border-radius:14px;max-width:280px;display:grid;gap:10px';
  const h = document.createElement('b'); h.textContent = title; const p = document.createElement('div'); p.textContent = body ?? ''; box.append(h, p);
  for (const b of buttons) { const x = document.createElement('button'); x.textContent = b.text; x.style.minHeight = '44px'; x.onclick = () => { el.remove(); b.onPress?.(); }; box.append(x); }
  el.append(box); document.body.append(el);
} };
export const Linking = { openURL: async (u) => { (window.__opened ??= []).push(u); }, canOpenURL: async () => true, getInitialURL: async () => q.url ?? null, openSettings: async () => {}, addEventListener: (_k, f) => { const h = (e) => f({ url: e.detail }); window.addEventListener('app-url', h); return { remove: () => window.removeEventListener('app-url', h) }; } };
export const Share = { share: async (c) => { (window.__shared ??= []).push(c); return { action: 'sharedAction' }; } };
export const TurboModuleRegistry = { get: () => null, getEnforcing: () => ({}) };
export const ToastAndroid = { show() {}, SHORT: 0, LONG: 1 };
export const ActionSheetIOS = { showActionSheetWithOptions() {} };

// pictures behind the bearer session (staff files): a browser <img> sends no headers, so fetch and hand over the bytes
import React from 'react';
export const Image = Object.assign(React.forwardRef(function Image(p, ref) {
  const sent = p.source?.headers, h = sent && Object.keys(sent).some((k) => /^authorization$/i.test(k)) ? sent : null, uri = p.source?.uri; // the Referer of a public photo is not asked for here
  const [got, set] = React.useState(null);
  React.useEffect(() => { if (!h || !uri) return; let live = true; fetch(uri, { headers: h }).then(async (r) => { if (!r.ok) { console.error(`picture ${r.status} ${uri}`); return; } const b = URL.createObjectURL(await r.blob()); if (live) set(b); }); return () => { live = false; }; }, [uri]);
  return React.createElement(W.Image, { ...p, ref, source: h ? (got ? { uri: got } : undefined) : sent ? { uri } : p.source });
}), { getSize: W.Image.getSize, prefetch: W.Image.prefetch });
// React Native's FormData takes { uri, name, type }; a browser wants the bytes
const append = FormData.prototype.append;
FormData.prototype.append = function (k, v, n) {
  if (v && typeof v === 'object' && typeof v.uri === 'string') { const [head, b64] = v.uri.split(','); const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); return append.call(this, k, new File([bytes], v.name, { type: v.type ?? /data:([^;]+)/.exec(head)?.[1] })); }
  return n === undefined ? append.call(this, k, v) : append.call(this, k, v, n);
};

// larger text (the phone's own setting): the preview multiplies every size, as the phone does
const K = Number(q.text) || 1, Inside = React.createContext(false);
const grown = (p, inside) => { const f = W.StyleSheet.flatten(p.style) ?? {}, m = p.allowFontScaling === false ? 1 : Math.min(K, p.maxFontSizeMultiplier || K); return { ...(f.fontSize || !inside ? { fontSize: (f.fontSize ?? 14) * m } : {}), ...(f.lineHeight ? { lineHeight: f.lineHeight * m } : {}) }; };
export const Text = K === 1 ? W.Text : React.forwardRef(function Text(p, ref) { const inside = React.useContext(Inside); return React.createElement(Inside.Provider, { value: true }, React.createElement(W.Text, { ...p, ref, style: [p.style, grown(p, inside)] })); });
export const TextInput = K === 1 ? W.TextInput : React.forwardRef(function TextInput(p, ref) { return React.createElement(W.TextInput, { ...p, ref, style: [p.style, grown(p, false)] }); });
