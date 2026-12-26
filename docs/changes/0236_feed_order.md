# Everything to book keeps one order with ajar.rent (0236, platform REQ-129, 2026-12-26)

Boook and ajar.rent each sorted their list in a way of their own. Both now call one rule from the kit (`sql/feed-order.sql.tmpl`, kit 0.106.0).

- "Our order" is now "Nearest first". Each further listing of one business counts as 4 km farther, no price as 10 km farther, a real photo as 10 km nearer. An example photo does not count.
- Inside a step of 25 km the kinds take turns, six of a kind in a step. One town full of stays does not hide the boats, jet skis and drivers around it.
- Near what: Toronto. In another province or a chosen town: the town there with the most places.
- The other choices have the same words on both sites: Price: low to high, Price: high to low, Newest first.
- Newest first goes by the day, as on ajar.rent: what came in on one day keeps the normal order, so a night's import is not one block.

Guide: none, the list explains itself. What's new: none, staff screens are the same.

Speed: the same as before with 16,000 places in a local database.

Test: `db/tests/69_browse.sql`, `src/lib/browse.test.ts`.
