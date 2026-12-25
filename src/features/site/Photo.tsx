'use client';
import { useState } from 'react';
import Image from 'next/image';

export const NO_PHOTO = '/studio/coming-soon.jpg';
/** A place's photo filling its box. A missing photo, or one that will not load, shows the "Photos coming soon" picture. */
export function Photo({ src, alt, sizes, priority, className = 'object-cover' }: { src: string | null | undefined; alt: string; sizes: string; priority?: boolean; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown = src && failed !== src ? src : NO_PHOTO;
  // an image that failed before the page was interactive fires no error event: look at it once
  return <Image key={shown} ref={(el) => { if (el?.complete && !el.naturalWidth && shown !== NO_PHOTO) setFailed(shown); }} src={shown} alt={shown === NO_PHOTO ? `${alt}: photos coming soon` : alt} fill sizes={sizes} priority={priority} className={className} onError={() => setFailed(shown)} />;
}
