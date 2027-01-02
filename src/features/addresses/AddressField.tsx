'use client';
import { useEffect, useId, useRef, useState } from 'react';

type Item = { label: string; city_id: string | null };
/** A street address with suggestions from our own table (/api/address). Typing it in full always works. A chosen one also sets the
 *  form's City when that is a city we have. */
export function AddressField({ name, label, value = '', className, ...rest }: { name: string; /** read out for the field: the list stands inside its label */ label: string; value?: string; className: string; required?: boolean; minLength?: number; maxLength?: number; autoComplete?: string }) {
  const [v, setV] = useState(value), [items, setItems] = useState<Item[]>([]), [at, setAt] = useState(-1), [said, setSaid] = useState('');
  const seq = useRef(0), typed = useRef(false), box = useRef<HTMLInputElement>(null), id = useId();
  useEffect(() => {
    const q = v.trim(), n = ++seq.current, ask = typed.current && /^\d+\S*\s+\S/.test(q);
    const t = setTimeout(async () => {
      const got = ask ? await fetch(`/api/address?q=${encodeURIComponent(q)}`).then((r) => r.json() as Promise<{ items?: Item[] }>).catch(() => null) : null;
      if (n === seq.current) { setItems(got?.items ?? []); setAt(-1); }
    }, ask ? 250 : 0);
    return () => clearTimeout(t);
  }, [v]);
  const pick = (it: Item) => {
    seq.current++; typed.current = false; setItems([]); setV(it.label); setSaid('Address filled in. Add the unit number if there is one.');
    const city = box.current?.form?.elements.namedItem('city_id');
    if (it.city_id && city instanceof HTMLSelectElement && [...city.options].some((o) => o.value === it.city_id)) city.value = it.city_id;
    box.current?.focus();
  };
  return (<span className="relative block">
    <input {...rest} ref={box} name={name} aria-label={label} value={v} className={className} role="combobox" aria-expanded={items.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
      onChange={(e) => { typed.current = true; setSaid(''); setV(e.target.value); }} onBlur={() => setTimeout(() => setItems([]), 150)}
      onKeyDown={(e) => {
        if (!items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(items.length - 1, i + 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
        else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(items[at]!); }
        else if (e.key === 'Escape') setItems([]);
      }} />
    <span id={`${id}-list`} role="listbox" aria-label="Addresses" hidden={!items.length} className="absolute z-20 left-0 right-0 top-full bg-white border border-gray-300 shadow-lg">
      {items.map((it, i) => <span key={it.label} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); pick(it); }}
        className={`block px-3 py-3 text-sm font-normal cursor-pointer break-words ${i === at ? 'bg-gray-100' : ''}`}>{it.label}</span>)}</span>
    <span aria-live="polite" className="block text-xs font-normal text-gray-600 mt-1">{said}</span>
  </span>);
}
