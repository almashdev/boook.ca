import type { FleetCar } from '@almash/kit/fleet-source';
import { slugify } from './seo-grid/engine.ts';
import { BOAT_TYPES, CAR_CLASSES, CAR_MODELS, TYPES } from './seo-grid/defs.ts';

// Which real things stand beside a grid page: our car partner's cars on a car page, and the kind of listing whose asking
// prices an owner reads on a /host page. Only exact matches: a car with no such class, fuel or name is left out. Pure.

/** The cars of /cars/<type>/... (its class or its fuel) or /car-models/<model>/... (its make and model). */
export function carsFor(path: string, cars: readonly FleetCar[], size = 6): FleetCar[] {
  const [root, slug] = path.split('/').slice(1);
  const model = root === 'car-models' ? CAR_MODELS.find((m) => m.slug === slug) : undefined;
  const type = root === 'cars' ? CAR_CLASSES.find((c) => c.slug === slug) : undefined;
  const is = model ? (c: FleetCar) => [model.slug, slugify(model.name)].includes(slugify(`${c.make} ${c.model}`))
    : type ? (c: FleetCar) => [c.class, c.fuel].some((v) => slugify(v ?? '') === type.slug) : null;
  return is ? cars.filter(is).slice(0, size) : [];
}

/** What a /host earnings or pricing page is about, as a kind of listing with prices; null for every other page and for cars. */
export function hostKind(path: string): 'stay' | 'boat' | 'jet_ski' | null {
  const [root, asset, angle] = path.split('/').slice(1);
  if (root !== 'host' || (angle !== 'earnings' && angle !== 'pricing')) return null;
  if (asset === 'jet-ski') return 'jet_ski';
  return TYPES.some((t) => t.slug === asset) ? 'stay' : BOAT_TYPES.some((t) => t.slug === asset) ? 'boat' : null;
}
