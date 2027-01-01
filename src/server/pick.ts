import 'server-only';
import type { Kind } from '@almash/kit/by-category';
import { rpc } from '@/lib/db/repo';
import { NEAR_TORONTO, pickedHref, type PickAsk } from '@/lib/pick';
import { fleet } from './fleet';
import { cached } from './page-cache';

// Book by kind (platform REQ-148). A car is picked where every car is booked: the fleet has the same choice by type.
const CARS = 'https://carmacars.ca/cars';
/** The kinds of the database: what /pick can pick from. */
export const pickKinds = (): Promise<Kind[]> => cached('pick-kinds', () => rpc<Kind[]>('kinds'), { database: true });
/** Every kind as a tile, cars first. */
export async function kindTiles(): Promise<Kind[]> {
  const [kinds, cars] = await Promise.all([pickKinds(), fleet()]);
  const low = cars.length ? Math.min(...cars.map((c) => c.daily_cad)) : null;
  return [{ code: 'car', label: 'Car', line: 'Booked on CarmaCars.ca', open: true, from_cents: low === null ? null : Math.round(low * 100), per: 'a day', href: CARS }, ...kinds];
}
/** Where the pick is, or null when nothing of the kind fits. */
export async function pickFor(a: PickAsk): Promise<string | null> {
  const r = await rpc<{ slug: string; item: string } | null>('kind_pick', { p: { ...a, where: a.where || NEAR_TORONTO } });
  return r && pickedHref(r.slug, r.item, a);
}
