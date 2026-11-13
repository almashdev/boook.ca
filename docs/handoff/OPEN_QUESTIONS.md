# Boook open questions

Only decisions that block building. Each has a default; work proceeds on the default until the owner answers. Answers go into settings, never into code constants.

| # | Question | Blocks | Default if no answer |
|---|---|---|---|
| 1 | Business model: Boook manages other owners' properties, lists its own, or both? And keep vehicles, boats, clubs and events? | R1 data model, R4 | Both. Every listing has an owner record (Boook itself or an owner); management fee from the existing tier table (settings); the owner portal arrives in R4. Keep everything the existing site sells (EXISTING.md): properties first-class, vehicles, boats, clubs and lounges, events and tickets as experience categories, vehicle owner management and concierge partners in R4. A category with no real listings is hidden. |
| 2 | Launch cities and stay types? | R1 SEO pages | Only the cities where the existing repo has properties; short stays and monthly stays both on. City pages appear only where real properties exist. |
| 3 | Taxes per city? | R2 | HST on, plus each launch city's municipal accommodation tax as a per-city setting filled from the city's published rate (source link kept beside it). |
| 4 | Which properties are also on Airbnb or VRBO? | R2 | Assume any may be: two-way iCal sync on for every property with a feed; no channel manager API until R5. |
| 5 | Damage deposit and guest ID rules? | R2, R3 | Refundable card hold per property (setting), placed before check-in, released after the crew's check-out photos are reviewed; guest ID required for every stay before access details are released. |
| 6 | Which developer account publishes the iOS and Android apps? | R2a | Almash Corp's Apple Developer Program and Google Play Console organisation accounts. Apple shows the legal entity as seller; Google Play shows "Boook". |
| 7 | Which phone and email are right? | R1 | The shared Almash line from the hub (the existing site's WhatsApp number differs by one digit, EXISTING.md note 7) and one desk address for public contact (hello@ and info@ are both used today; default hello@ with info@ forwarding). |
