# 0180: a business claims its page (REQ-112)

- **Claim this business** on every page without an owner, on the website and in the app, opens `/claim?b=`. The rules are in the kit (`claim`); this migration is its SQL template with BOOOK's hooks.
- Proof: a one-time link to the address the business shows on its own website, or to an address at the same domain. Anything else waits for a person, who calls the number on that website or reads a document. Free mail domains never count as the same domain. The answer to the visitor is always the same.
- The link opens two saved steps: details, then the terms. BOOOK accounts have no password, so there is no such step. Nobody is signed in before the last one. Requests that waited are then under Your listings.
- An unfinished claim gets a reminder on day 2, 5 and 10, at most one email a day, then a To do. It stops on a claim, on "I did not ask for this" and when the business is removed.
- Staff see each claim and its proof under Local businesses. An Admin undoes a wrong claim: the page is free again, the sessions end and what was entered is removed.
- The link in an invitation or an earlier email keeps working and opens the same steps. Removing the page and its photos by link works as before.
- No invitation goes to a business whose website address changed in the last 30 days.
- There is no code by phone: the shared line sends texts signed by a person, and most published numbers are landlines.

Migration: db/migrations/0180_claim_business.sql (0181 publishes the guides). Test: db/tests/99_supply_claim.sql, src/server/mobile/listings-doc.test.ts, tests/smoke/run.ts. Schema marker 0181. Rollback: the older site keeps working on this schema, except that its own claim button asks for a new link.

## For businesses
- Claim this business: a link by email, two short steps, and your requests are there.

## For staff
- Local businesses has a new part, Claims: who asks for a page, and the proof.
