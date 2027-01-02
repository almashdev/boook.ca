import { FleetCars } from '@almash/kit/fleet-source';
import '@almash/kit/fleet-source/fleet-source.css';
import Link from 'next/link';
import { carsFor } from '@/lib/grid-facts';
import { BOOOK } from '@/lib/seo-grid/defs';
import { placeOf } from '@/lib/seo-grid/places';
import { fleet } from '@/server/fleet';

/** The partner's cars that are what a car page is about, with their day price (the held feed, server/fleet.ts). Only on a
 * page with no place or a place we serve: these cars are in Toronto and the GTA. */
export async function CarsNow({ path }: { path: string }) {
  const place = placeOf(path);
  if (place && !BOOOK.serve(place).served) return null;
  const cars = carsFor(path, await fleet());
  if (!cars.length) return null;
  return (<div className="mb-12">
    <h2 className="text-2xl font-semibold text-[#0A0A0A] mb-4">Cars you can book in Toronto and the GTA</h2>
    <FleetCars cars={cars} />
    <p className="mt-4"><Link href="/cars-for-rent" className="underline font-medium">All cars for rent</Link></p>
  </div>);
}
