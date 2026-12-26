/** What a job did, from its answer: "sent 3, failed 1", or null when it had nothing to do. Counts only, never a name or an
 *  address. A job that ran for weeks without doing anything then shows on Site health (REQ-135). */
const NOT_WORK = /^(due|waiting|minute|schema)/;
export function didOf(r: unknown): string | null {
  if (typeof r === 'number') return r > 0 ? String(r) : null;
  if (Array.isArray(r)) return r.length ? String(r.length) : null;
  if (r === null || typeof r !== 'object') return null;
  const parts = Object.entries(r).flatMap(([k, v]) => (!NOT_WORK.test(k) && typeof v === 'number' && v > 0 ? [`${k.replace(/_/g, ' ')} ${v}`] : v === true && k === 'changed' ? ['changed'] : []));
  return parts.length ? parts.join(', ').slice(0, 200) : null;
}
