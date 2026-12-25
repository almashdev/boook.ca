'use server';
import { alertSeen } from '../alert-seen';
import { currentStaff } from '../session';

/** The signed-in person looked at these alerts, or at this page: their own alerts about it are read on every device (0190). */
export async function seeAlerts(ids: string[], path: string): Promise<number> {
  const s = await currentStaff();
  return s?.aal === 'aal2' ? alertSeen(s.id, ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 200), String(path).slice(0, 400)) : 0;
}
