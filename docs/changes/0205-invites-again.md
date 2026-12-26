# 0205: invitations written before 0202 never leave (platform REQ-105, REQ-119)

A check of the live queue after 0202 found invitations written on Dec 25 under the old rules, held back and never sent. They still say that a page "is ready", and `invites-go` would have released them. They are now marked as suppressed. Each business goes back to the list and is written to again only if the rules of 0202 allow it.

Correction to the record of 0202: our mailing address is not known to be empty on the live site. What holds the invitations is the switch `supply_invites_on`, which is off since Dec 25.

`app.supply_invite_counts()` says how many businesses can be written to and why each other one is held. Counts only: the server job `invites-check` prints it.

Migration: `db/migrations/0205_invites_again.sql`. Tests: `db/tests/58_supply.sql`, `db/upgrade/after.sql`. Rollback: the older site works on this schema.
