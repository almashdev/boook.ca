# 0180: the registry import is safer before its first run (REQ-124)

Found by a second review of 0178, before any row came in.

- A business whose registration was renewed under a new number keeps its page. Before, it was hidden for good.
- A lodge that also runs a cruise is one page with both kinds, not two pages on one website.
- A page from the map that leaves the registry loses the registry's facts, goes back to what it was, and its own website is read again.
- A read that would hide more than one in ten pages (and more than 50) is refused, and the server job then changes nothing at all.

Migration: db/migrations/0180_supply_registry_safe.sql. Test: db/tests/73_supply_registry.sql. Schema marker 0180. Rollback: the older site keeps working on this schema.
