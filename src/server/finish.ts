// What the finish form of a check-in visit or a turnover sends to the database: one reading for the button and for the queue.
const UUID = /^[0-9a-f-]{36}$/;
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
export const checkinFinish = (f: FormData): Record<string, unknown> => ({ op: 'complete', id: s(f, 'id'), checklist: Object.fromEntries(f.getAll('item').map(String).map((i) => [i, f.get(`ok:${i}`) === 'yes'])), damage_found: f.get('damage') === 'on', notes: s(f, 'notes') });
export const turnoverFinish = (f: FormData): Record<string, unknown> => ({ id: s(f, 'id'), damage: f.get('damage') === 'on', notes: s(f, 'notes') });
export function finishOf(f: FormData): { name: string; p: Record<string, unknown>; back: string } | null {
  const id = s(f, 'id');
  if (!UUID.test(id)) return null;
  if (f.get('what') === 'checkin') return { name: 'checkin', p: checkinFinish(f), back: `/staff/checkins/${id}` };
  return f.get('what') === 'turnover' ? { name: 'turnover_done', p: turnoverFinish(f), back: `/staff/turnovers/${id}` } : null;
}
