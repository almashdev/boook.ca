# 0305: a daily job that lost its minute still runs that day (REQ-112)

Jan 2 2027: the daily signature check and the clean-up of old visits had last run 34 hours ago. The minute of one fell
just after a release, the minute of the other behind a slow round. Each then waited for the next day.

- Kit 0.139.0: the next round runs a daily job whose minute passed since the last round, once, up to three hours later.
- `app.heal_last_tick()` says when the last round was, so this also works across a release. Only the server may call it.
- Nothing changes for staff, guests or owners.
