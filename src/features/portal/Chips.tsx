'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

export type Chip = { href: string; label: string; on: boolean };
/** Filters or topics: one row that slides sideways on a phone (the chosen one in view), wrapped lines on a computer. */
export function Chips({ items, label, onPick }: { items: Chip[]; label: string; onPick?: () => void }) {
  const row = useRef<HTMLElement>(null);
  const at = items.find((x) => x.on)?.href;
  useEffect(() => { const r = row.current, x = r?.querySelector<HTMLElement>('[aria-current]'); if (r && x) r.scrollLeft = x.offsetLeft - r.offsetLeft - 48; }, [at]);
  return (<nav ref={row} aria-label={label} className="-mx-4 px-4 md:mx-0 md:px-0 mb-4 flex gap-2 overflow-x-auto md:flex-wrap overscroll-x-contain [scrollbar-width:none]">{items.map((x) => (
    <Link key={x.href} href={x.href} onClick={onPick} aria-current={x.on ? 'page' : undefined} className={`shrink-0 inline-flex items-center min-h-10 px-3 text-sm border first-letter:uppercase ${x.on ? 'bg-[var(--black)] text-[var(--white)] border-[var(--black)]' : 'bg-[var(--bg)] border-[var(--grey-300)]'}`}><span className="first-letter:uppercase">{x.label}</span></Link>))}</nav>);
}
