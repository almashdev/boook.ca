# 0286: staff summaries, meetings and calendar invites

An end of day and a weekly email by role beside the morning one, a Meetings page, and calendar invites by email for a confirmed stay, a check-in visit and a meeting (REQ-150). All are off; each person can switch their own off on **My day**.

- Settings: `staff_digest_evening` (off; 18:00), `staff_digest_weekly` (off; Monday 08:00), `calendar_invites` (off).
- `app.calendar_invite` holds what each person's calendar shows. The minute job compares it with the event: a first invite (REQUEST), a change (next SEQUENCE, same UID) or a cancellation (CANCEL). With the switch off no new invite goes out, and a change or a cancellation of a sent one still does.
- One address gets one entry for an event: somebody on the team who is also the guest gets the guest's.
- The address and the door code are never in an invite.
- `notification_outbox.attachments` carries the file. The email also links to it (`/api/invite/<token>`) for a mail app that does not show it.
- Patched: `app.door`, `app.staff_day`, `app.s_my_day`, `app.d_my_day_email`, `app.outbox_due`, `app.account_delete`.
- Test: `db/tests/99_zzzzzzzz_summaries_invites.sql`, `src/lib/invites.test.ts`
