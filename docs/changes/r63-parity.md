# Change record: parity pass 1 (REQ-068, 2026-12-05)

| Migration | What | Source |
|---|---|---|
| 0063 tasks and deposits desks | `app.s_deposits` and the door read `staff_read:deposits`: held deposit holds with check-out, crew turnover and open charges, page `/staff/deposits` (Admin, Finance, Operations, Guest support; release stays on the stay page). `app.s_tasks` and the door read `staff_read:tasks`: every open task with its role, owner and priority, plus tasks closed in the last 7 days. Closing and snoozing reuse `todo_close` and `todo_snooze`. Listed for the hub (`hub_door_allow`). Page `/staff/tasks` and a Tasks menu item for every staff role | reference platform staff To do desk, re-written for stays |

No migration for the other rows of this pass: the guest profile page reuses `account_fix` (name and phone); the public pages `/how-it-works`, `/cancellation-policy`, `/guides` and `/link-expired` read the existing public settings.
