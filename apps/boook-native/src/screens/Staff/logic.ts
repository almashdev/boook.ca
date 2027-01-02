import type { Act, Block, Field, Item, Val } from '../../../../../src/server/mobile/staff/doc.ts';

// Screen logic with no React Native import, so node --test runs it.
export type Values = Record<string, Val>;
export const initialValues = (fields: Field[]): Values => Object.fromEntries(fields.flatMap((f) => [...(f.to && f.until ? [[f.to, f.until] as [string, Val]] : []), [f.name, f.value ?? (f.kind === 'switch' ? false : f.kind === 'checks' ? [] : f.kind === 'select' && f.required && f.options?.[0] ? '' : '')] as [string, Val]]));

/** What a button's success says. */
export const saidOf = (label: string): string => (/^Save\b/.test(label) ? 'Saved.' : 'Done.');

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The words to show under a field that is wrong, or null. The server and the database check everything again. */
export function fieldError(f: Field, v: Val | undefined): string | null {
  const empty = v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
  if (f.required && f.kind !== 'switch' && empty) return `${f.label.replace(/\s*\(.*$/, '')}: this is needed.`;
  if (empty || typeof v !== 'string') return null;
  if ((f.kind === 'date' || f.kind === 'range') && !DAY.test(v)) return 'Use the date as year-month-day, for example 2026-02-01.';
  if (f.kind === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(v)) return 'That email address does not look right.';
  if (f.kind === 'number') { const n = Number(v); if (!Number.isFinite(n)) return 'Type a number.'; if (f.min !== undefined && n < f.min) return `Use ${f.min} or more.`; if (f.max !== undefined && n > f.max) return `Use ${f.max} or less.`; }
  if (f.kind !== 'number') { if (f.min !== undefined && v.length < f.min) return `Write at least ${f.min} characters.`; if (f.max !== undefined && v.length > f.max) return `Write at most ${f.max} characters.`; }
  return null;
}
/** Two days: a stay needs its check-out day, and no chosen day may be taken. */
export function rangeError(f: Field, v: Values): string | null {
  const from = String(v[f.name] ?? ''), to = String(v[f.to ?? ''] ?? ''), taken = f.taken?.[String((f.by && v[f.by]) ?? '')] ?? [];
  if (from && !to && !f.days) return 'Press your check-out day too.';
  // [a, b): b is free. A range of whole days includes its last day.
  return from && taken.some(([a, b]) => from < b && (f.days ? a <= (to || from) : a < to)) ? 'Some of these days are taken. Pick other days.' : null;
}
/** Cards that follow each other share the width of a tablet; every other block keeps the full width. */
export function rowsFor(blocks: Block[]): Block[][] {
  const out: Block[][] = [];
  for (const b of blocks) { const last = out.at(-1); if (b.t === 'card' && last?.[0]?.t === 'card' && last.length < 4) last.push(b); else out.push([b]); }
  return out;
}
export const firstError = (fields: Field[], values: Values): string | null => { for (const f of fields) { const e = fieldError(f, values[f.name]) ?? (f.kind === 'range' ? rangeError(f, values) : null); if (e) return e; } return null; };
/** What the button sends: its fixed values, then what was typed. */
export const bodyFor = (act: Act, values: Values): { do: string; p: Record<string, Val> } => ({ do: act.do, p: { ...(act.p ?? {}), ...values } });
/** A `go:/path` button opens another screen with the typed values in the address, like a GET form on the site. */
export function goTarget(act: Act, values: Values): string | null {
  if (!act.do.startsWith('go:')) return null;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...(act.p ?? {}), ...values })) if (v !== '' && v !== false && !Array.isArray(v)) q.set(k, String(v));
  const s = q.toString();
  return `${act.do.slice(3)}${s ? `?${s}` : ''}`;
}
export type UploadKind = 'turnover' | 'checkin' | 'listing' | 'supply' | 'claim' | 'expense';
export const isUpload = (act: Act): UploadKind | null => (act.do === 'upload:supply' ? 'supply' : act.do === 'upload:claim' ? 'claim' : act.do === 'upload:expense' ? 'expense' : act.do === 'upload:turnover' ? 'turnover' : act.do === 'upload:checkin' ? 'checkin' : act.do === 'upload:listing' ? 'listing' : null);
export const matches = (i: Item, q: string): boolean => { const t = q.trim().toLowerCase(); return !t || [i.title, i.sub, i.meta, ...(i.badges ?? []).map((b) => b.t)].some((x) => (x ?? '').toLowerCase().includes(t)); };
/** The code and state in the link the site opens after sign-in, if it is for this sign-in. */
export function callback(url: string, state: string): { code: string } | null {
  const m = /^boook:\/\/staff-signin\?(.*)$/.exec(url);
  if (!m) return null;
  const p = new URLSearchParams(m[1]);
  const code = p.get('code') ?? '';
  return p.get('state') === state && /^[a-f0-9]{64}$/.test(code) ? { code } : null;
}
export const CELL: Record<string, string> = { '': 'available', stay: 'open request', confirmed: 'confirmed stay', block: 'block', clash: 'clash' };
export const isStepUp = (r: { ok: false; error: string } & { step_up?: boolean }): boolean => r.step_up === true;
