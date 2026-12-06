'use client';
import { AppUnlockCard as KitAppUnlockCard } from '@almash/kit/native/AppUnlockCard';
import { UNLOCK_KEY } from './unlock';

// Face ID or fingerprint unlock on the account page, in the store app only: the kit's one card (REQ-078) in BOOOK's style.
export function AppUnlockCard({ className = 'mt-6 bg-white border border-gray-200 p-4' }: { className?: string }) {
  return <KitAppUnlockCard appName="BOOOK" androidTitle="Unlock Boook" unlockKey={UNLOCK_KEY} titleBlock
    classes={{ section: `${className} app-only`, title: 'font-medium mb-2', label: 'flex items-start gap-3 text-sm', input: 'switch mt-1', text: 'text-gray-600', msg: 'text-sm text-gray-600 mt-2' }} />;
}
