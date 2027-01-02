'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Banknote, Bell, CalendarDays, ChevronDown, ClipboardCheck, ClipboardList, Clock, FileText, House, Inbox, Menu, Search, Sparkles, TriangleAlert, Users, X, type LucideIcon } from 'lucide-react';
import { MuteButton } from '@almash/kit/fx';
import { SignOut } from '@/features/uploads/parts';
import { openAssistant } from '@/features/assistant/Assistant';
import { Chips } from './Chips';
import { currentLink, familyOf, type NavGroup, type NavLink } from './nav';

const ICON: Record<string, LucideIcon> = { '/staff': House, '/staff/now': Clock, '/staff/requests': ClipboardList, '/staff/inbox': Inbox, '/staff/calendar': CalendarDays, '/staff/leads': Users, '/staff/issues': TriangleAlert, '/staff/turnovers': Sparkles,
  '/staff/checkins': ClipboardCheck, '/staff/money': Banknote, '/staff/statements': FileText, '/staff/documents': FileText, '/staff/payouts': Banknote, '/staff/alerts': Bell, '/staff/pay': Banknote };
// What's new lives in the header row (its pop-up opens by itself once); on a phone the header hides the word and the menu opens it.
const openNews = () => document.querySelector<HTMLButtonElement>('.pn__tool[data-testid="whats-new-link"]')?.click();

/** On a page that shares its menu link with others: a row of buttons to each of them. */
export function FamilyNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname() ?? '', family = familyOf(groups, path);
  return family.length ? <Chips label="Pages here" items={family.map((x) => ({ href: x.href, label: x.label, on: x.href === path }))} /> : null;
}

/** The portal's header and menu. `tools` are the header buttons (What's new, Report a bug, Guide me), drawn once. */
export function PortalNav({ home, role, groups, you, bar, search, waits, tools }: { home: string; role: string; groups: NavGroup[]; you: NavLink[]; bar: NavLink[]; search: boolean; /** people who wait for an answer in the Inbox */ waits: number; tools: ReactNode }) {
  const path = usePathname() ?? home;
  const root = useRef<HTMLElement>(null);
  const [q, setQ] = useState('');
  const all = groups.flatMap((g) => g.links);
  const every = all.flatMap((x) => [x, ...(x.more ?? [])]);
  const cur = currentLink([...every, ...you], path);
  const at = all.find((x) => x.more?.some((m) => m.href === cur))?.href ?? cur;   // a page behind another marks that one
  const mark = (href: string) => (at !== href ? undefined : cur === href ? 'page' as const : 'true' as const);
  const flat = all.length <= 7;
  const shut = () => root.current?.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open'));

  useEffect(() => { shut(); }, [path]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const open = () => el.querySelector<HTMLDetailsElement>('details[open]');
    // one open at a time
    const toggle = (e: Event) => { const d = e.target as HTMLDetailsElement; d.querySelector('summary[aria-expanded]')?.setAttribute('aria-expanded', String(d.open)); if (d.open) el.querySelectorAll('details[open]').forEach((x) => { if (x !== d) x.removeAttribute('open'); }); };
    const key = (e: KeyboardEvent) => { const d = open(); if (e.key === 'Escape' && d) { d.open = false; d.querySelector('summary')?.focus(); } };
    const down = (e: Event) => { if (open() && !(e.target instanceof Element && e.target.closest('.pn details[open]'))) shut(); };
    el.addEventListener('toggle', toggle, true);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', down);
    return () => { el.removeEventListener('toggle', toggle, true); document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down); };
  }, []);

  const n = (href: string) => (href === '/staff/inbox' && waits > 0 ? <span className="pn__n">{waits > 99 ? '99+' : waits}<span className="sr-only"> waiting</span></span> : null);
  const item = (x: NavLink) => <li key={x.href}><Link href={x.href} onClick={shut} aria-current={mark(x.href)} className="pn__link">{x.label}{n(x.href)}</Link></li>;
  const word = q.trim().toLowerCase();
  const hit = (x: NavLink) => x.label.toLowerCase().includes(word);
  const sheet = [...(flat ? [{ label: 'Pages', links: all }] : groups), { label: 'You', links: you }].map((g) => ({ ...g, links: !word ? g.links : g.links.flatMap((x) => [x, ...(x.more ?? [])]).filter((x) => g.label.toLowerCase().includes(word) || hit(x)) })).filter((g) => g.links.length);

  return (<>
    <header ref={root} className="pn">
      <div className="mx-auto max-w-7xl px-4 pn__row">
        <Link href={home} className="pn__brand" aria-label={`BOOOK, ${role}, first page`}>BOO<span className="text-[var(--accent)]">O</span>K<span className="pn__role">{role}</span></Link>
        {search && <form action="/staff/search" role="search" className="pn__wide pn__find w-72"><input type="search" name="q" minLength={2} maxLength={80} enterKeyHint="search" aria-label="Find a stay, guest, place, owner or lead" placeholder="Stay, guest, place or lead" /></form>}
        {search && <Link href="/staff/search" className="pn__tool pn__tool--icon pn__narrow" aria-label="Search"><Search aria-hidden="true" /></Link>}
        {tools}
        <details className="pn__you pn__wide">
          <summary className="pn__tool">You <ChevronDown aria-hidden="true" /></summary>
          <div className="pn__drop"><ul>{you.map(item)}</ul><SignOut queue="staff" className="pn__link" /></div>
        </details>
        <details className="pn__menu pn__narrow group" data-testid="portal-menu">
          <summary role="button" aria-expanded="false" className="pn__tool"><Menu className="group-open:hidden" aria-hidden="true" /><X className="hidden group-open:block" aria-hidden="true" /><span className="sr-only">Menu</span></summary>
          <nav aria-label="Menu" className="pn__sheet">
            {search && <form action="/staff/search" role="search" className="pn__find mb-4"><input type="search" name="q" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} autoComplete="off" enterKeyHint="search" aria-label="Find a page, or search stays, guests, places and leads" placeholder="Find a page, stay, guest or lead" /></form>}
            {sheet.map((g) => <section key={g.label} className="mb-4"><h2 className="pn__h">{g.label}</h2><ul className="pn__cols">{g.links.map(item)}</ul></section>)}
            {word && <p className="text-sm text-white/80 mb-4 px-3" role="status">{sheet.length ? '' : 'No page has that name. '}Press Search on the keyboard to look through stays, guests, places and leads.</p>}
            <div className="pn__cols border-t border-white/20 pt-2"><button type="button" data-testid="whats-new-link" className="pn__link" onClick={() => { shut(); openNews(); }}>What&apos;s new</button>{search && <button type="button" data-testid="assistant-menu" className="pn__link" onClick={() => { shut(); openAssistant(); }}>Ask the guide</button>}<span className="flex items-center px-1 text-[.9375rem] text-white/85"><MuteButton className="pn__tool" />Sound</span><SignOut queue="staff" className="pn__link" /></div>
          </nav>
        </details>
      </div>
      <nav aria-label="Portal" className="pn__wide mx-auto max-w-7xl px-4 pn__groups">
        {(flat ? all.map((x) => ({ label: x.label, links: [x] })) : groups).map((g) => g.links.length === 1
          ? <Link key={g.label} href={g.links[0]!.href} aria-current={mark(g.links[0]!.href)} className="pn__single">{g.links[0]!.label}{n(g.links[0]!.href)}</Link>
          : <details key={g.label} className={`pn__group${g.links.some((x) => x.href === at) ? ' is-on' : ''}`}><summary>{g.label}{g.links.map((x) => <Fragment key={x.href}>{n(x.href)}</Fragment>)}<ChevronDown aria-hidden="true" /></summary><ul className="pn__drop">{g.links.map(item)}</ul></details>)}
      </nav>
    </header>
    <nav aria-label="Most used pages" className="pn__bar pn__narrow">{bar.map((x) => { const I = ICON[x.href] ?? FileText; return <Link key={x.href} href={x.href} aria-current={at === x.href ? 'page' : undefined}><I aria-hidden="true" /><span>{x.label}{n(x.href)}</span></Link>; })}</nav>
  </>);
}
