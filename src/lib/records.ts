// The search of stays, payments and guests (0106) and its CSV files. Pure.

export const RECORD_KINDS = ['stays', 'payments', 'guests'] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export type Row = Record<string, string | number | null>;
export interface Records { total: number; rows: Row[]; may_export?: boolean }
export interface Found { ask: { q: string; status: string; from: string; to: string; page: string }; data: Records | null; error: string | null }
export const isKind = (v: unknown): v is RecordKind => (RECORD_KINDS as readonly unknown[]).includes(v);
/** Which lists a role may search: the same roles app.records checks. */
export const kindsFor = (role: string): RecordKind[] => (role === 'admin' ? ['stays', 'payments', 'guests'] : role === 'finance' ? ['stays', 'payments'] : role === 'sales' || role === 'guest_support' ? ['stays', 'guests'] : role === 'operations' ? ['stays'] : []);
export const STATUSES: Record<RecordKind, string[]> = { stays: ['requested', 'needs_info', 'offered', 'accepted', 'confirmed', 'checked_in', 'checked_out', 'completed', 'declined', 'cancelled'], payments: ['succeeded', 'failed', 'held', 'released', 'captured', 'expired'], guests: [] };

type Col = [head: string, value: (r: Row) => unknown];
const money = (k: string): ((r: Row) => unknown) => (r) => (typeof r[k] === 'number' ? (r[k] / 100).toFixed(2) : '');
const get = (k: string): ((r: Row) => unknown) => (r) => r[k];
const word = (k: string): ((r: Row) => unknown) => (r) => String(r[k] ?? '').replace(/_/g, ' ');
const day = (k: string): ((r: Row) => unknown) => (r) => (r[k] ? new Date(String(r[k])).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }) : '');
export const COLUMNS: Record<RecordKind, Col[]> = {
  stays: [['Stay', get('number')], ['Place', get('place')], ['Guest', get('guest')], ['Check-in', get('check_in')], ['Check-out', get('check_out')], ['Nights', get('nights')], ['Guests', get('guests')], ['Status', word('status')], ['Total', money('total_cents')], ['Received', money('received_cents')], ['From', word('source')], ['Asked', day('asked_at')]],
  payments: [['Date', day('at')], ['Stay', get('number')], ['Place', get('place')], ['Guest', get('guest')], ['Type', word('kind')], ['Method', word('method')], ['Amount', money('amount_cents')], ['Status', word('status')]],
  guests: [['Name', get('name')], ['Email', get('email')], ['Phone', get('phone')], ['Stays', get('stays')], ['Last check-out', get('last_out')], ['Paid', money('spent_cents')], ['Since', day('since')]]
};
