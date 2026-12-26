# 0216: invitations climb to 200 a day (REQ-105, REQ-119)

The owner, Dec 26 2026: "10 a day isn't enough". Sending is off and this does not switch it on.

- **25, 50, 100, 200.** The limit goes from 10 to 200. The first day on which invitations go out has 25, and each next one doubles, up to the limit. Days without any do not count. Ajar takes the same steps.
- **The stop.** Complaints stop them when they pass 1 in 1,000 of all sent, the rate Amazon asks to stay under. Below 1,000 sent that is still the first one. More than 3 in 100 bounced stops them as before.
- **On again.** After an Admin switches them on again, only newer bounces and complaints count (`supply_invites_stopped_at`). Before, the same complaint stopped them again within 10 minutes for 30 days.
- **Between 9 and 5,** at most 5 every 10 minutes, so 200 go out over the day and a stop can act in between. Before, a day's invitations were made at midnight and waited for the morning.
- **On its day or not at all.** An invitation that did not leave (email down, or a stop) is taken back the next day and the business may be invited later. Before, it left days after its turn, and the ones in the queue still left after a stop.
- **Booking emails first.** `app.outbox_due` gives 50 emails a run, oldest first. Fifty invitations that waited for 9 a.m. would have held back every email about a stay. Marketing now comes last.
- **The site's own limit** of emails a day goes from 200 to 500, so 200 invitations leave room for the rest.

- **Fewer have to wait.** Only a business that Ajar lists too waits for its turn. Each morning a server job (`almash job ajar invites-compare`) gives both sites the hashes of the domains, no names and no addresses. A domain Ajar wrote to in the last 30 days waits, and one added since the last comparison waits for the next. Without a comparison everybody takes turns, as before. The shared functions are kit `invite-who` 0.97.0; `app.invite_domains()` is ours.

Not changed: unsubscribe, who may be written to (0202), the reports first, and 30 days between Ajar and Boook.

Tests: `db/tests/58_supply.sql`, `db/tests/05_staff.sql`. Rollback: the older site works on this schema.
