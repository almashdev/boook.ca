# 0187: a number goes away once the thing is opened (almash REQ-112)

- Before: "Unread alerts" on Today counted until somebody pressed Mark all read, also after the page of the alert was opened, and a chat a colleague had opened kept its alert for everyone else.
- **Chat.** One person opens a conversation and its alerts are read for the whole team, until the guest writes again. The Inbox keeps "waiting" until somebody answers.
- **Every other alert** is read for its person when they open it or the page it points at, on the website or in the app, so the number is the same on every device.
- The Alerts page lists every unread alert, however old. A To do counts until it is done, as before.
- SQL: the kit's `alert-seen` template, `s_thread`, `alert_raise` (a second message inside the hour makes the opened alert count again), `s_alerts`. Needs the kit version with `@almash/kit/alerts/seen`.
- Test: `db/tests/99_zz_alert_seen.sql`.

## For staff
- Open an alert or its page and it stops counting, on your phone and on your computer.
- A chat a colleague has opened no longer counts for you. It stays **waiting** until somebody answers.
