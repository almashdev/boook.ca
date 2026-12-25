# 0178: more stays, from Quebec's public tourism registry (REQ-124)

- **Source.** Six files of SIT Québec on Données Québec, new every week, licence CC BY 4.0. The credit line names it wherever the facts show. The server job reads them after the map import (`supply-ca`) and in the weekly run (`supply-refresh`).
- **Closed ones.** A stay is in the registry only while its registration is valid. One that leaves the registry is hidden, not deleted. A file that comes in short or with other columns changes nothing.
- **What comes in.** Rented homes with their own website, small inns, hotels of at most 50 rooms, hostels and outfitters, and boat cruises. A paddle place comes in when its own website proves that it rents. Left out: chains, somebody's own main home, a home with only a page on a booking site.
- **Never kept.** The street, the exact place, the email, and the phone of a private home. No invitation uses a registry address: an email goes only to one that the business publishes on its own website, as before.
- **No doubles.** A registry row joins the page we already have (same name nearby, or same web address). It also proves a page that the map was not sure of. A claimed, hidden or removed page is not touched.
- **Facts.** Bedrooms, largest group, season, number of rooms, pets, on the water. What their own website says goes over them.

Migration: db/migrations/0178_supply_registry.sql. Test: db/tests/73_supply_registry.sql, kit `supply.test.ts`. Schema marker 0178. Rollback: the older site keeps working on this schema.

## For guests
- More cottages, inns and small hotels in Quebec under **Stays**.
