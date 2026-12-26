'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { usePhotoGate } from '@almash/kit/leads/gate';
import { Photo } from './Photo';

// A place's photos: swipe on a phone, arrows and arrow keys everywhere, press a photo to see it large. The strip is plain
// scroll snapping, so it works before the script does; only the first photo loads at once.
// After the free photos the kit's phone box asks for a number once (REQ-123): on an arrow, a small photo, a large one or a swipe.
// Every photo stays in the page, for search engines and for people without scripts. One that is gone (a business took it off its
// website) leaves the row; the "Photos coming soon" picture shows only when none is left.
export function Gallery({ images, alt, from }: { images: string[]; alt: string; /** the photos stand on this website: shown from there, named and linked */ from?: { name: string; url: string } | null }) {
  const [gone, setGone] = useState<string[]>([]), kept = [...new Set(images)].filter((u) => !gone.includes(u));
  const all = kept.length ? kept : [''], many = all.length > 1;
  const [at, setAt] = useState(0), [big, setBig] = useState(false);
  const strip = useRef<HTMLDivElement>(null), full = useRef<HTMLDivElement>(null), dlg = useRef<HTMLDialogElement>(null);
  const { show: pass, locked, box } = usePhotoGate(all.length), free = useRef(false), asking = useRef(false);
  const go = (el: HTMLDivElement | null, i: number, smooth = true) => { if (el) el.scrollTo({ left: el.clientWidth * i, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); };
  const ask = (i: number, then: () => void) => { if (free.current) return then(); if (asking.current) return;
    asking.current = true; pass(i, () => { asking.current = false; if (locked(i)) free.current = true; then(); }, () => { asking.current = false; }); };
  const to = (i: number) => ask(i, () => go(big ? full.current : strip.current, i));
  const step = (n: number) => to(Math.min(all.length - 1, Math.max(0, at + n)));
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => { const el = e.currentTarget, i = el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : at;
    if (i !== at && !free.current && locked(i)) { go(el, at, false); ask(i, () => go(el, i)); } else setAt(i); };
  // the photo in view stays in view when one before it goes, and the last one gives way to the one before it
  const drop = (src: string) => { const i = all.indexOf(src); if (i < 0) return;
    const next = i < at || at === all.length - 1 ? Math.max(0, at - 1) : at;
    setGone((x) => (x.includes(src) ? x : [...x, src])); if (next !== at) { setAt(next); requestAnimationFrame(() => go(big ? full.current : strip.current, next, false)); } };
  const show = () => { dlg.current?.showModal(); setBig(true); };
  const open = () => ask(at, show);
  useEffect(() => { if (big) go(full.current, at, false); }, [big]);   // eslint-disable-line react-hooks/exhaustive-deps -- only when it opens
  const keys = (e: React.KeyboardEvent) => { if (many && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } };
  const nav = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white text-[#0A0A0A] shadow-md inline-flex items-center justify-center disabled:opacity-40';
  const arrows = many && <>
    <button type="button" className={`${nav} left-3`} aria-label="Photo before" disabled={at === 0} title={at === 0 ? 'This is the first photo.' : undefined} onClick={() => step(-1)}><ChevronLeft className="w-5 h-5" aria-hidden="true" /></button>
    <button type="button" className={`${nav} right-3`} aria-label="Next photo" disabled={at === all.length - 1} title={at === all.length - 1 ? 'This is the last photo.' : undefined} onClick={() => step(1)}><ChevronRight className="w-5 h-5" aria-hidden="true" /></button></>;
  const count = many && <p className="absolute bottom-3 right-3 bg-[#0A0A0A] text-white text-xs px-2 py-1" aria-live="polite">{at + 1} of {all.length}</p>;
  return (<>
    <section aria-label="Photos" className="mb-6" onKeyDown={keys} data-testid="gallery">
      <div className="relative">
        <div ref={strip} onScroll={big ? undefined : onScroll} className="bk-strip aspect-[4/3] md:aspect-video bg-[#F5F3F0]" tabIndex={many ? 0 : undefined}>
          {all.map((src, i) => <button key={src} type="button" tabIndex={i === at ? 0 : -1} onClick={open} aria-label={`See photo ${i + 1} large`} className="relative shrink-0 w-full h-full"><Photo src={src} alt={many ? `${alt}, photo ${i + 1}` : alt} plain={!!from} priority={i === 0} onGone={() => drop(src)} sizes="(max-width: 1024px) 100vw, 60vw" /></button>)}
        </div>{arrows}{count}
      </div>
      {many && <ul aria-label="Choose a photo" className="flex gap-2 overflow-x-auto mt-2 pb-1">{all.map((src, i) => <li key={src} className="shrink-0"><button type="button" onClick={() => to(i)} aria-label={`Photo ${i + 1}`} aria-current={i === at ? 'true' : undefined} className={`relative block w-20 h-15 border-2 ${i === at ? 'border-[#C9A84C]' : 'border-transparent'}`}><Photo src={src} plain={!!from} alt="" sizes="80px" onGone={() => drop(src)} /></button></li>)}</ul>}
      {from && <p className="mt-2 text-sm text-gray-600">Photos: {from.name}</p>}
      <dialog ref={dlg} aria-label={`Photos of ${alt}`} onClose={() => { setBig(false); go(strip.current, at, false); }} className="bk-menu bg-[#0A0A0A] text-white">
        <div className="flex justify-end p-2"><button type="button" onClick={() => dlg.current?.close()} aria-label="Close the photos" className="w-11 h-11 inline-flex items-center justify-center"><X className="w-6 h-6" aria-hidden="true" /></button></div>
        <div className="relative flex-1 min-h-0">{big && <div ref={full} onScroll={onScroll} className="bk-strip h-full">{all.map((src, i) => <div key={src} className="relative shrink-0 w-full h-full"><Photo src={src} alt={`${alt}, photo ${i + 1}`} plain={!!from} sizes="100vw" className="object-contain" /></div>)}</div>}{arrows}{count}</div>
      </dialog>
    </section>
    {box}</>
  );
}
