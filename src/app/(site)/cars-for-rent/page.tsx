import { FleetCars } from '@almash/kit/fleet-source';
import '@almash/kit/fleet-source/fleet-source.css';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';
import { fleet } from '@/server/fleet';

// REQ-104 (CarmaCars REQ-1193): every car comes from CarmaCars.ca; booking happens there, credited to us by the ref tag.
export const metadata = meta({ title: 'Cars for Rent in Toronto and the GTA', path: '/cars-for-rent',
  description: 'Rent a car for your stay in Toronto and the GTA. Every car is booked through CarmaCars.ca, with the price, photos and pickup shown before you ask.' });
export const dynamic = 'force-dynamic';   // the cars are read live (server/fleet.ts)

export default async function CarsForRent() {
  const cars = await fleet();
  return (
    <ContentPage path="/cars-for-rent" title="Cars for rent in Toronto and the GTA" lead="All car rentals in the Greater Toronto Area are booked through CarmaCars.ca. Pick a car here and finish the booking there.">
      {cars.length ? <FleetCars cars={cars} heading="Cars you can book now" /> : <p>The car list is loading. Please check again in a minute, or see all cars on CarmaCars.ca.</p>}
    </ContentPage>
  );
}
