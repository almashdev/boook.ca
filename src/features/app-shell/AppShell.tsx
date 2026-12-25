'use client';
import './app-shell.css';
import KitAppShell from '@almash/kit/native/AppShell';
import { signOut } from '@/server/actions/guest';
import { forget } from '@/features/uploads/queue';
import { registerAppPush, sendAppToken } from './push';
import { appPathOf } from '@/lib/native/shell';
import { UNLOCK_KEY } from './unlock';

// The store app's layer over the site: the kit's one app shell (@almash/kit/native/AppShell, REQ-078) with this brand's
// name, mark, buttons and actions. Loaded only inside the app (AppShellMount).
export default function AppShell() {
  return <KitAppShell appName="BOOOK" androidTitle="Unlock Boook" unlockKey={UNLOCK_KEY} appPathOf={appPathOf}
    mark={<>BOO<b>O</b>K</>}
    onPushToken={(token) => void sendAppToken(token)}
    onStart={() => void registerAppPush()} signOut={async () => { await forget('account'); await signOut(); }}
    buttons={{ open: { className: 'as-btn as-btn--sm' }, close: { className: 'as-btn as-btn--sm as-btn--quiet' }, unlock: { className: 'as-btn' } }} />;
}
