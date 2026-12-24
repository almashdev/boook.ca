import 'server-only';
import { fetchFleet, type FleetCar } from '@almash/kit/fleet-source';
import { cached } from './page-cache';

/** The CarmaCars fleet, read at most every 30 seconds by this process. A slow answer (over 6 seconds) or an empty one never
 *  holds up or empties a page: the last good list is shown for up to a day. */
const quick: typeof fetch = (u, i) => fetch(u, { ...i, signal: AbortSignal.timeout(6000) });
export const fleet = (): Promise<FleetCar[]> => cached('fleet', async () => {
  const cars = await fetchFleet('boook', { fetcher: quick });
  if (!cars.length) throw new Error('the car feed gave no cars');
  return cars;
}).catch(() => []);
