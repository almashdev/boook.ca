'use client';
import { useEffect, useRef, type ReactNode } from 'react';

// A section that opens on a tap. A link to its id (or to anything inside it) opens it first, in every browser.
export function Fold({ id, title, hint, open, guide, children }: { id: string; title: string; hint?: string; open?: boolean; guide?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const show = () => {
      const el = ref.current, to = location.hash.slice(1), hit = el && to ? document.getElementById(to) : null;
      if (el && hit && (hit === el || el.contains(hit))) { el.open = true; hit.scrollIntoView(); }
    };
    show(); addEventListener('hashchange', show);
    return () => removeEventListener('hashchange', show);
  }, []);
  return (
    <details id={id} ref={ref} open={open} data-guide={guide} className="group bg-white border border-gray-200 mb-3 scroll-mt-28">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center justify-between gap-3 p-4 min-h-14">
        <span><h2 className="text-lg font-bold inline">{title}</h2>{hint && <span className="block text-sm text-gray-600">{hint}</span>}</span>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" className="shrink-0 transition-transform duration-150 ease-in-out group-open:rotate-180"><path d="M4 7l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
      </summary>
      <div className="px-4 pb-5">{children}</div>
    </details>
  );
}
