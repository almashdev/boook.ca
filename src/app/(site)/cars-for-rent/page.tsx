import { fetchFleet, FLEET_BASE, FleetCars } from '@almash/kit/fleet-source';
import '@almash/kit/fleet-source/fleet-source.css';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';

// REQ-104 (CarmaCars REQ-1193): every car comes from CarmaCars.ca; booking happens there, credited to us by the ref tag.
export const metadata = meta({ title: 'Cars for Rent in Toronto and the GTA', path: '/cars-for-rent',
  description: 'Rent a car for your stay in Toronto and the GTA. Every car is booked through CarmaCars.ca, with the price, photos and pickup shown before you ask.' });
export const revalidate = 300;

export default async function CarsForRent() {
  // a car without its own photo carries a path of carmacars.ca: without the site's address the picture was looked for here
  const cars = (await fetchFleet('boook')).map((c) => ({ ...c, photo: c.photo && new URL(c.photo, FLEET_BASE).href }));
  return (
    <ContentPage path="/cars-for-rent" title="Cars for rent in Toronto and the GTA" lead="All car rentals in the Greater Toronto Area are booked through CarmaCars.ca. Pick a car here and finish the booking there.">
      {cars.length ? <FleetCars cars={cars} heading="Cars you can book now" /> : <p>The car list is loading. Please check again in a minute, or see all cars on CarmaCars.ca.</p>}
    </ContentPage>
  );
}
