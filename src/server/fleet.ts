import 'server-only';
import { fetchFleet, FLEET_BASE, type FleetCar } from '@almash/kit/fleet-source';
import { fleetDrift } from '@/features/site/fleet-drift';
import { env } from './env';
import { cached } from './page-cache';

/** The CarmaCars fleet as their public feed gives it now. A slow answer counts as none after 6 seconds. CAR_FEED_BASE is for tests only. */
const read = (): Promise<FleetCar[]> => fetchFleet('boook', { base: env('CAR_FEED_BASE'), fetcher: (u) => fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(6000) }) });
/** The fleet the pages show, read again after 30 seconds, so a new car, a new price or a car that is gone needs no hand work
 *  (REQ-121). A read that fails or is empty never empties a page: the last good list is shown for up to a day. */
export const fleet = (): Promise<FleetCar[]> => cached('fleet', async () => {
  const cars = [...new Map((await read()).map((c) => [c.id, c])).values()];   // one card a car
  if (!cars.length) throw new Error('the car feed gave no cars');
  // a car without its own photo carries a path of carmacars.ca: without the site's address the picture was looked for here
  return cars.map((c) => ({ ...c, photo: c.photo && new URL(c.photo, FLEET_BASE).href }));
}).catch(() => []);
/** Every 5 minutes: the feed answers and the pages show what it says. Three failures in a row raise the site health alert. */
export async function watchFleet(): Promise<void> {
  const now = await read();
  if (!now.length) throw new Error('the car feed gave no cars');
  const off = fleetDrift(await fleet(), now);
  if (off) throw new Error(`the car list differs from its feed: ${off}`);
}
