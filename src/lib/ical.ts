// iCalendar out and in (RFC 5545), only what listing sites use: all-day busy ranges. Out: confirmed stays and manual
// blocks with no names. In: every VEVENT with a start and an end date; the end is exclusive, like a check-out day.
export interface IcalEvent { uid: string; from: string; to: string; summary: string }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const ymd = (d: string) => d.slice(0, 10).replace(/-/g, '');
const fold = (line: string) => (line.length <= 73 ? line : line.match(/.{1,73}/g)!.join('\r\n '));

export function buildIcal(name: string, events: readonly IcalEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BOOOK//Stay calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', fold(`X-WR-CALNAME:${esc(name)}`)];
  for (const e of events) out.push('BEGIN:VEVENT', fold(`UID:${esc(e.uid)}`), `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(e.from)}`, `DTEND;VALUE=DATE:${ymd(e.to)}`, fold(`SUMMARY:${esc(e.summary)}`), 'TRANSP:OPAQUE', 'END:VEVENT');
  out.push('END:VCALENDAR');
  return out.join('\r\n') + '\r\n';
}

const iso = (v: string): string | null => { const m = /^(\d{4})(\d{2})(\d{2})/.exec(v.trim()); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Reads a feed. Throws when the text is not a calendar, so a broken feed is a failure and never "no bookings". */
export function parseIcal(text: string, max = 2000): IcalEvent[] {
  if (!/BEGIN:VCALENDAR/i.test(text) || !/END:VCALENDAR/i.test(text)) throw new Error('not a calendar');
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events: IcalEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^BEGIN:VEVENT$/i.test(line)) { cur = {}; continue; }
    if (/^END:VEVENT$/i.test(line)) {
      if (cur) {
        const from = iso(cur.DTSTART ?? '');
        let to = iso(cur.DTEND ?? '');
        if (from && !to) to = nextDay(from);
        // a timed event that ends after midnight on its last day still keeps that night busy
        if (from && to && to <= from) to = nextDay(from);
        if (from && to && cur.STATUS?.toUpperCase() !== 'CANCELLED') events.push({ uid: (cur.UID || `${from}-${to}`).slice(0, 300), from, to, summary: (cur.SUMMARY ?? 'Reserved').replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').slice(0, 120) });
        if (events.length >= max) break;
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 1) continue;
    const key = line.slice(0, i).split(';')[0]!.toUpperCase();
    if (['UID', 'DTSTART', 'DTEND', 'SUMMARY', 'STATUS'].includes(key) && !(key in cur)) cur[key] = line.slice(i + 1);
  }
  return events;
}
