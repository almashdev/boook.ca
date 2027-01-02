# 0279 hub_reads: two more staff pages in the hub (platform REQ-038)

- The hub can list Check-ins and Data checks. Each read runs through the door as the person who asks, so their role decides as on the page here.
- The list of check-ins no longer carries the notes, photos and checklist of a visit. They stay on the visit's own page. The list never showed them.
- The shared phone number is not typed here: this site reads it from almash.ca (`src/server/line.ts`).
- Tests: `db/tests/23_hub_bridge.sql`, `db/tests/43_checkins_owner_stages.sql`.

Migration: 0279_hub_reads
Guide: none, no step changed
