import Constants from 'expo-constants';
import { errorWords } from './report-words';

// A fault in the app goes to Site health (the same list as faults in a visitor's browser). No name, no token, no typed words.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
let sent = 0;
export function reportError(e: unknown, where: string): void {
  if (__DEV__) console.error(e);
  if (sent++ >= 5) return;
  fetch(`${extra.apiBase ?? 'https://boook.ca/api/m/v1'}/client-error`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-boook-build': String(extra.build ?? 1) }, body: JSON.stringify({ where, message: errorWords(e) }) }).catch(() => {});
}

/** An error outside drawing (a button, a timer) would close a store build. It is reported and the app goes on. */
export function keepRunning(): void {
  const g = globalThis as { ErrorUtils?: { setGlobalHandler: (f: (e: unknown, fatal?: boolean) => void) => void } };
  if (!__DEV__) g.ErrorUtils?.setGlobalHandler((e) => reportError(e, 'app'));
}
