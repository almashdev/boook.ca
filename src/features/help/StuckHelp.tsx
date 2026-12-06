'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { helpFor } from './routes';
import { StuckDetector, pageName, stuckOptions, type StuckTrigger } from './stuck';

// "Stuck?" help in every portal (ported from carmacars web/src/features/help/StuckHelp.tsx): when someone works on a page
// without getting anywhere (stuck.ts), a small prompt offers the guide section of that page (routes.ts). The guide opens
// in a side panel (a bottom sheet on a phone) over the page, which stays as it was: its scroll and every typed value are
// kept, and "Back to what I was doing" closes the panel and returns to the field they were in. Never on signing or
// payment steps. "Not now" quiets it on that page for a day. Settings, stuck_help: on or off, the minutes and the errors.
const SNOOZE_MS = 24 * 3600_000;
const SETTINGS_KEY = 'bk-stuck-settings';
type Settings = { on?: boolean; idle_minutes?: number; errors?: number };
type Section = { slug: string; title: string; blurb: string | null; html: string };

const store = {
  get(k: string, s?: Storage): string | null { try { return (s ?? localStorage).getItem(k); } catch { return null; } },
  set(k: string, v: string, s?: Storage) { try { (s ?? localStorage).setItem(k, v); } catch { /* storage blocked: the prompt still works for this page */ } }
};
const tabOf = () => { const q = new URLSearchParams(window.location.search); return q.get('tab') ?? q.get('view') ?? null; };
const btn = 'btn btn--ghost rounded-none! px-3 py-2 text-sm font-medium';

export function StuckHelp({ role }: { role?: string | null }) {
  const pathname = usePathname();
  const [settings, setSettings] = useState<Settings | null>(() => {
    if (typeof window === 'undefined') return null;
    try { const c = store.get(SETTINGS_KEY, sessionStorage); return c ? (JSON.parse(c) as Settings) : null; } catch { return null; }
  });
  const [shownAt, setShown] = useState<{ trigger: StuckTrigger; name: string; path: string } | null>(null);
  const [panel, setPanel] = useState<{ loading: boolean; section: Section | null } | null>(null);
  const back = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const help = pathname ? helpFor(pathname, role) : null;
  const helpRef = useRef(help);
  useEffect(() => { helpRef.current = help; });
  const shown = shownAt && shownAt.path === pathname ? shownAt : null;

  const log = useCallback((action: string, trigger?: StuckTrigger) => {
    const h = helpRef.current;
    if (!h) return;
    void fetch('/api/help', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ portal: h.portal, route: h.pattern, tab: tabOf(), trigger: trigger ?? null, action }) }).catch(() => undefined);
  }, []);

  // the settings, once a session
  useEffect(() => {
    if (settings || !help) return;
    let live = true;
    void fetch('/api/help', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j: { settings?: Settings } | null) => {
      if (!live) return;
      const s = j?.settings ?? { on: false };
      setSettings(s);
      store.set(SETTINGS_KEY, JSON.stringify(s), sessionStorage);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [settings, help]);

  // the detector: one per page, fed by the page's events
  useEffect(() => {
    if (!settings || !help) return;
    const override = Number(store.get('bk-stuck-idle-ms') ?? '') || null;
    // automated browsers (the end-to-end tests) see it only when a test asks for it with its short timing
    if (navigator.webdriver && !override) return;
    const o = stuckOptions(settings, override);
    if (!o.on) return;
    if (Number(store.get(`bk-stuck-snooze:${help.pattern}`) ?? '0') > Date.now()) return;
    const d = new StuckDetector(o, Date.now());
    let lastStep = window.location.search + window.location.hash;
    const mine = (t: EventTarget | null) => t instanceof Element && !!t.closest('[data-stuck-ui]');
    const act = (e: Event) => { if (!mine(e.target)) d.activity(Date.now()); };
    const err = (e: Event) => { if (!mine(e.target)) d.error(Date.now()); };
    const seen = new WeakSet<Node>();
    const mo = new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) {
        if (!(n instanceof Element) || mine(n)) continue;
        for (const a of [n, ...n.querySelectorAll('[role="alert"], [role="status"]')]) {
          if (seen.has(a) || !(a.textContent ?? '').trim()) continue;
          if (a.matches('[role="alert"]')) { seen.add(a); d.error(Date.now()); }
          else if (a.matches('[role="status"]')) { seen.add(a); d.progress(Date.now()); }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('pointerdown', act, true);
    document.addEventListener('keydown', act, true);
    document.addEventListener('input', act, true);
    document.addEventListener('invalid', err, true);
    const tick = window.setInterval(() => {
      const step = window.location.search + window.location.hash;
      if (step !== lastStep) {
        lastStep = step;
        if (/[?&]ok=/.test(step)) d.progress(Date.now()); else if (!/[?&]error=/.test(step)) d.step(step, Date.now());
      }
      const t = d.check(Date.now());
      if (t) { setShown({ trigger: t, name: pageName(document.title), path: pathname ?? '' }); log('shown', t); }
    }, Math.min(1000, Math.max(250, o.idleMs / 4)));
    return () => {
      mo.disconnect();
      document.removeEventListener('pointerdown', act, true);
      document.removeEventListener('keydown', act, true);
      document.removeEventListener('input', act, true);
      document.removeEventListener('invalid', err, true);
      window.clearInterval(tick);
    };
    // a new page or new settings start over
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, settings, help?.pattern]);

  const openGuide = () => {
    if (!help) return;
    back.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShown(null);
    setPanel({ loading: true, section: null });
    log('guide');
    void fetch(`/api/help?portal=${help.portal}&slug=${encodeURIComponent(help.guide)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null)).then((j: { section?: Section | null } | null) => setPanel({ loading: false, section: j?.section ?? null }))
      .catch(() => setPanel({ loading: false, section: null }));
  };
  const close = useCallback(() => {
    setPanel(null);
    log('back');
    const el = back.current;
    if (el && document.contains(el)) el.focus({ preventScroll: true });
  }, [log]);
  useEffect(() => {
    if (!panel) return;
    closeBtn.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [panel, close]);

  if (!help) return null;
  return (<>
    {shown && !panel && (
      <section role="region" aria-label="Help with this page" data-stuck-ui data-testid="stuck-prompt"
        className="fixed z-50 bottom-4 left-4 right-4 sm:left-auto sm:w-96 bg-[var(--black)] text-[var(--white)] p-4 shadow-lg">
        <p className="font-semibold mb-2">Need a hand with {shown.name}?</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btn} bg-[var(--accent)] text-[var(--black)]`} onClick={openGuide} data-testid="stuck-guide">Open the guide section</button>
          <button type="button" className={`${btn} underline`} data-testid="stuck-snooze"
            onClick={() => { store.set(`bk-stuck-snooze:${help.pattern}`, String(Date.now() + SNOOZE_MS)); log('snooze'); setShown(null); }}>Not now</button>
        </div>
      </section>)}
    {panel && (
      <aside role="dialog" aria-modal="false" aria-labelledby="stk-title" data-stuck-ui data-testid="stuck-panel"
        className="fixed z-50 bg-[var(--bg)] text-[var(--text)] border-l border-[var(--line)] shadow-xl inset-x-0 bottom-0 max-h-[70vh] sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[28rem] sm:max-h-none flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-[var(--line)]">
          <button type="button" ref={closeBtn} className={`${btn} bg-[var(--black)] text-[var(--white)]`} onClick={close} data-testid="stuck-back">Back to what I was doing</button>
          <a className="text-sm underline" href={help.guideHref} target="_blank" rel="noopener">Open the whole guide</a>
        </div>
        <div className="overflow-y-auto p-4 text-sm leading-relaxed [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:my-2 [&_li]:my-1" tabIndex={0} role="region" aria-label="The guide section">
          {panel.loading ? <p role="status">Opening the guide...</p> : panel.section ? (<>
            <h2 className="text-xl font-semibold" id="stk-title">{panel.section.title}</h2>
            {panel.section.blurb && <p className="text-[var(--text-2)]">{panel.section.blurb}</p>}
            <div dangerouslySetInnerHTML={{ __html: panel.section.html }} />
          </>) : (<>
            <h2 className="text-xl font-semibold" id="stk-title">The guide</h2>
            <p>This section is not published yet. <a className="underline" href={help.guideHref} target="_blank" rel="noopener">Open the whole guide</a>.</p>
          </>)}
        </div>
      </aside>)}
  </>);
}
