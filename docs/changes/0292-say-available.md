# 0292: "available", not "free" (REQ-150)

- A night, a day, a slot, a place or a lead that nobody has taken is "available", on the site, in the app, in emails, in the guides and in every text the database writes. "Free" beside a price reads as no cost. It stays where something costs nothing: posting a listing, asking for dates, parking, cancelling before anything is charged. A button that gives nights back says "Open these nights".
- The functions keep what they do: only words inside them change. Field names (`free`, `next_free`) stay, so an app from before keeps working.
- The management agreement says it in a new version (`mgmt-2027-01`), used for agreements sent from now on. Sent and signed ones keep their text.
- It cannot come back: `tests/lint/say-available.test.mjs` reads the sources and `db/tests/99_zzzzzz_say_available.sql` the functions, settings, scripts and agreements.
- The briefs of the AI agents are not changed here: they are for the agents, not for people.

- Test: `db/tests/99_zzzzzz_say_available.sql`, `tests/lint/say-available.test.mjs`
