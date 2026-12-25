// The app's entry on a Simulator only: .github/workflows/simulator-look.yml copies this file over index.ts before it builds,
// so it is never in a build for a phone. It asks the demo stack on the same Mac (scripts/sim/demo.mjs) who should be signed
// in, keeps that made-up person's sign-in, and then starts the real app. Errors go to the demo stack too, never to the site.
import { useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { startErrorReports } from '@almash/kit/native-app/problem';

const DEMO = 'http://127.0.0.1:3271';
const KEYS = ['boook.token', 'boook.staff.token', 'boook.investor', 'boook.partner', 'boook.side', 'boook.biometric'];
const opts = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
startErrorReports({ url: `${DEMO}/api/track`, version: 'demo' });

async function signIn() {
  const person = (await (await fetch(`${DEMO}/__person`)).json()) as { store: Record<string, string> };
  for (const k of KEYS) { const v = person.store[k]; if (v) await SecureStore.setItemAsync(k, v, opts); else await SecureStore.deleteItemAsync(k, opts); }
  await fetch(`${DEMO}/__signed-in`);
}
function Demo() {
  const [App, setApp] = useState<ComponentType | null>(null);
  // the app reads who is signed in when it starts, so it is loaded only after that is written
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  useEffect(() => { signIn().catch(() => {}).finally(() => { const real = (require('./App') as { default: ComponentType }).default; setApp(() => real); }); }, []);
  return App ? <App /> : null;
}
registerRootComponent(Demo);
