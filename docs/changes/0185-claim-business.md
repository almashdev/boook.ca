# 0185: a business claims its page (REQ-112)

- **Claim this business** on every page without an owner, on the website and in the app, opens `/claim?b=`. The rules are in the kit (`claim`); this migration is its SQL template with BOOOK's hooks.
- Proof: a one-time link to the address the business itself wrote on its own website, or to an address at the same domain. Anything else waits for a person, who calls the number on that website or reads a document. Free mail, internet provider and hosting domains never count as the same domain, and an address at a website inside another one (a path) does not either. The answer to the visitor is always the same.
- The link opens two saved steps: details, then the terms. BOOOK accounts have no password, so there is no such step. Nobody is signed in before the last one. Requests that waited are then under Your listings.
- Visitors write on websites too. An address at a mail provider counts only when it is the only address on the pages that were read, and it stands in the business's own data for machines, or as a link or in the foot of a page with no sign of comments, reviews or a guest book. Otherwise a person checks. The reader (version 4) reads every website once more to know this, so until then such an address waits for a person.
- A page on somebody else's host proves only what stands on it or below it.
- The map import keeps the whole website address. Before, one with a question mark or a long path was cut to its front page, which made it look like a whole domain. Rows cut before cannot be recognised in the database. The next import reads the same map release once more, puts the whole address back, and because that is another address, a person checks the claims of those businesses. Until that import has run they still look like a whole domain.
- Each person who asks for a page gets a key of their own, and a document replaces only one sent with the same key. Staff see all of them, ten at most for a claim.
- A link nobody opened gets no second email, because a stranger may have typed the address: it becomes a task for a person on day 2.
- A claim whose link was opened gets a reminder on day 2, 5 and 10, at most one email a day, then a To do. It stops on a claim, on "I did not ask for this" and when the business is removed.
- Staff see each claim and its proof under Local businesses. An Admin undoes a wrong claim: the page is free again, the sessions end and what was entered is removed.
- The link in an invitation or an earlier email keeps working and opens the same steps. Removing the page and its photos by link works as before.
- Only the website a business came in with proves anything (`supply_business.site_first`). When the map later names another website, no link goes out by itself and no invitation is sent: a person checks, by a number from another source. Whoever changed the website also controls what it shows, so an old phone number or address on it is no second sign.
- History before this release was not written down. A business keeps the automatic link when the map release it was read from last was already out when it came in; the others go to a person. The migration prints both numbers. To count again: `select site_first, count(*) from app.supply_business where status = 'listed' and website is not null group by 1;`
- After an undo every later claim of that page goes to a person. After a person refuses or ends a claim, the same address waits for a person for 30 days.
- A website address that hides another host (a name before an @, a backslash) proves nothing and is refused at the import.
- The email greets by name only after the inbox is proven. A link is checked again when it is opened.
- A deleted account gives the page back as it was, and the claim can still be undone.
- There is no code by phone: the shared line sends texts signed by a person, and most published numbers are landlines.

Migration: db/migrations/0185_claim_business.sql (0186 publishes the guides). Test: db/tests/99_supply_claim.sql, src/server/mobile/listings-doc.test.ts, tests/smoke/run.ts. Schema marker 0186. Rollback: the older site keeps working on this schema, except that its own claim button asks for a new link.

## For businesses
- Claim this business: a link by email, two short steps, and your requests are there.

## For staff
- Local businesses has a new part, Claims: who asks for a page, and the proof.
