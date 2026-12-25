'use client';
import { useState } from 'react';
import Image from 'next/image';

export const NO_PHOTO = '/studio/coming-soon.jpg';
/** A place's photo filling its box. `src` may be several: one that will not load gives way to the next, and with none left the
 *  "Photos coming soon" picture shows. `plain`: a photo that stays on another website's address, loaded from there as it is.
 *  `note`: whose photo it is, said only while that photo shows. */
export function Photo({ src, alt, sizes, priority, plain, note, className = 'object-cover' }: { src: string | readonly string[] | null | undefined; alt: string; sizes: string; priority?: boolean; plain?: boolean; note?: string | null; className?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  const shown = (typeof src === 'string' ? [src] : src ?? []).find((u) => u && !failed.includes(u)) ?? NO_PHOTO, bad = () => setFailed((x) => (x.includes(shown) ? x : [...x, shown]));
  // an image that failed before the page was interactive fires no error event: look at it once
  const look = (el: HTMLImageElement | null) => { if (el?.complete && !el.naturalWidth && shown !== NO_PHOTO) bad(); };
  // eslint-disable-next-line @next/next/no-img-element -- already sized by its own website, and never copied to ours
  const img = plain && shown !== NO_PHOTO ? <img key={shown} ref={look} src={shown} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" referrerPolicy="strict-origin-when-cross-origin" className={`absolute inset-0 w-full h-full ${className}`} onError={bad} />
    : <Image key={shown} ref={look} src={shown} alt={shown === NO_PHOTO ? `${alt}: photos coming soon` : alt} fill sizes={sizes} priority={priority} className={className} onError={bad} />;
  return <>{img}{note && shown !== NO_PHOTO && <span data-note className="absolute bottom-0 right-0 max-w-full truncate bg-[#0A0A0A]/80 text-white text-xs px-2 py-1">{note}</span>}</>;
}
