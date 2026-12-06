'use client';
import { ShareButton as KitShareButton } from '@almash/kit/native/ShareButton';

// Share a page through the phone's share sheet, in the store app only: the kit's one button (REQ-078).
export function ShareButton({ title, path, className = 'px-4 py-2 border border-[#0A0A0A] text-sm font-medium' }: { title: string; path: string; className?: string }) {
  return <KitShareButton title={title} path={path} text={`${title} on BOOOK`} className={className} />;
}
