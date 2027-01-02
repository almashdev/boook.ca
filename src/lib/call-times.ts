import { calendarDay, dayClock } from './clock.ts';
import { isoDay } from '@almash/kit/time';

// The page where an owner or a partner picks a time for a call (0283): one copy of its words and its days for the
// website's page and the phone app's screen. Pure code. Every time is Toronto time.
export const CALL_TOKEN = /^[a-f0-9]{64}$/;
export interface CallPage { name: string; booked_at: string | null; over: boolean; cancelled: boolean; minutes: number; phone: string | null; open: boolean; /** rises each time it is booked or moved: the calendar file's version */ seq: number | null; about: 'owner' | 'partner'; slots: string[] }
export interface CallDay { day: string; label: string; times: Array<{ at: string; label: string }> }
export interface CallView { title: string; line: string; note: string | null; booked: boolean; ask_phone: boolean; days: CallDay[] }
/** "10:30 a.m." in Toronto. */
export const callTime = (iso: string): string => dayClock(iso).split(', ').pop() ?? '';
/** "Mon, Jan 4, 2027 at 10:30 a.m." in Toronto. */
export const callWhen = (iso: string): string => `${calendarDay(isoDay(new Date(iso)))} at ${callTime(iso)}`;

export function callDays(slots: readonly string[]): CallDay[] {
  const days: CallDay[] = [];
  for (const at of slots) {
    const day = isoDay(new Date(at));
    if (days.at(-1)?.day !== day) days.push({ day, label: calendarDay(day).replace(/, \d{4}$/, ''), times: [] });
    days.at(-1)!.times.push({ at, label: callTime(at) });
  }
  return days;
}
export function callView(p: CallPage): CallView {
  const days = callDays(p.slots), booked = p.booked_at !== null && !p.over, talk = p.about === 'partner' ? 'about the partner programme and how you earn' : 'about your property, the fee and the next steps';
  const [title, line] = booked ? ['Your call is booked', `We call you on ${callWhen(p.booked_at!)}, Toronto time${p.phone ? `, at the number that ends in ${p.phone}` : ''}. It takes about ${p.minutes} minutes.`]
    : !p.open ? ['Calls cannot be booked here now', 'Reply to our email and a person on our team answers you.']
    : p.over ? ['The time of your call has passed', 'Did we miss each other? Pick another time.']
    : p.cancelled ? ['Your call is cancelled', 'Pick another time when it suits you.']
    : ['Pick a time for your call', `A person on our team calls you ${talk}. It takes about ${p.minutes} minutes.`];
  return { title, line, note: p.open && !days.length ? 'No other time is open now. Reply to our email and we find a time with you.' : null, booked, ask_phone: p.open && !p.phone, days };
}
