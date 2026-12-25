'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Photo } from './Photo';

// A place's photos: swipe on a phone, arrows and arrow keys everywhere, press a photo to see it large. The strip is plain
// scroll snapping, so it works before the script does; only the first photo loads at once.
// `onOpen` is the one place to step in before the large photos open: it gets the photo's number and `show`, which opens them.
export function Gallery({ images, alt, from, onOpen }: { images: string[]; alt: string; /** the photos stand on this website: shown from there, named and linked */ from?: { name: string; url: string } | null; onOpen?: (photo: number, show: () => void) => void }) {
  const all = images.length ? images : [''], many = all.length > 1;
  const [at, setAt] = useState(0), [big, setBig] = useState(false);
  const strip = useRef<HTMLDivElement>(null), full = useRef<HTMLDivElement>(null), dlg = useRef<HTMLDialogElement>(null);
  const go = (el: HTMLDivElement | null, i: number, smooth = true) => { if (el) el.scrollTo({ left: el.clientWidth * i, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' }); };
  const step = (n: number) => go(big ? full.current : strip.current, Math.min(all.length - 1, Math.max(0, at + n)));
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => { const el = e.currentTarget; if (el.clientWidth) setAt(Math.round(el.scrollLeft / el.clientWidth)); };
  const show = () => { dlg.current?.showModal(); setBig(true); };
  const open = () => (onOpen ? onOpen(at, show) : show());
  useEffect(() => { if (big) go(full.current, at, false); }, [big]);   // eslint-disable-line react-hooks/exhaustive-deps -- only when it opens
  const keys = (e: React.KeyboardEvent) => { if (many && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); } };
  const nav = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white text-[#0A0A0A] shadow-md inline-flex items-center justify-center disabled:opacity-40';
  const arrows = many && <>
    <button type="button" className={`${nav} left-3`} aria-label="Photo before" disabled={at === 0} title={at === 0 ? 'This is the first photo.' : undefined} onClick={() => step(-1)}><ChevronLeft className="w-5 h-5" aria-hidden="true" /></button>
    <button type="button" className={`${nav} right-3`} aria-label="Next photo" disabled={at === all.length - 1} title={at === all.length - 1 ? 'This is the last photo.' : undefined} onClick={() => step(1)}><ChevronRight className="w-5 h-5" aria-hidden="true" /></button></>;
  const count = many && <p className="absolute bottom-3 right-3 bg-[#0A0A0A] text-white text-xs px-2 py-1" aria-live="polite">{at + 1} of {all.length}</p>;
  return (
    <section aria-label="Photos" className="mb-6" onKeyDown={keys} data-testid="gallery">
      <div className="relative">
        <div ref={strip} onScroll={big ? undefined : onScroll} className="bk-strip aspect-[4/3] md:aspect-video bg-[#F5F3F0]" tabIndex={many ? 0 : undefined}>
          {all.map((src, i) => <button key={src + i} type="button" tabIndex={i === at ? 0 : -1} onClick={open} aria-label={`See photo ${i + 1} large`} className="relative shrink-0 w-full h-full"><Photo src={src} alt={many ? `${alt}, photo ${i + 1}` : alt} plain={!!from} priority={i === 0} sizes="(max-width: 1024px) 100vw, 60vw" /></button>)}
        </div>{arrows}{count}
      </div>
      {many && <ul aria-label="Choose a photo" className="flex gap-2 overflow-x-auto mt-2 pb-1">{all.map((src, i) => <li key={src + i} className="shrink-0"><button type="button" onClick={() => go(strip.current, i)} aria-label={`Photo ${i + 1}`} aria-current={i === at ? 'true' : undefined} className={`relative block w-20 h-15 border-2 ${i === at ? 'border-[#C9A84C]' : 'border-transparent'}`}><Photo src={src} plain={!!from} alt="" sizes="80px" /></button></li>)}</ul>}
      {from && <p className="mt-2 text-sm text-gray-600">Photos: <a href={from.url} rel="nofollow noopener" className="underline">{from.name}</a></p>}
      <dialog ref={dlg} aria-label={`Photos of ${alt}`} onClose={() => { setBig(false); go(strip.current, at, false); }} className="bk-menu bg-[#0A0A0A] text-white">
        <div className="flex justify-end p-2"><button type="button" onClick={() => dlg.current?.close()} aria-label="Close the photos" className="w-11 h-11 inline-flex items-center justify-center"><X className="w-6 h-6" aria-hidden="true" /></button></div>
        <div className="relative flex-1 min-h-0">{big && <div ref={full} onScroll={onScroll} className="bk-strip h-full">{all.map((src, i) => <div key={src + i} className="relative shrink-0 w-full h-full"><Photo src={src} alt={`${alt}, photo ${i + 1}`} plain={!!from} sizes="100vw" className="object-contain" /></div>)}</div>}{arrows}{count}</div>
      </dialog>
    </section>
  );
}
