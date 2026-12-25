# 0181: self-healing clears old limits again (REQ-116)

- `app.heal_run_action`, action `purge_expired`, named a column that `app.rate_limit_hits` does not have, so the step failed each time. No page showed it. A count now goes when its own window is over, so a limit that still counts is never lifted.
- Same fix as kit 0.70.3 (the package installs no SQL by itself).

Migration: db/migrations/0181_heal_limits.sql. Test: db/tests/99_self_heal_known_fix.sql. Rollback: the older site keeps working on this schema.
