# 0088: Data checks (REQ-029, REQ-030, REQ-035)

From the kit (kit 0.42.0, `sql/data-checks.sql.tmpl`, `@almash/kit/data-checks`). A record with something wrong shows a pop-up that names it and the fix. A blocking issue cannot be put off; a warning takes Remind me later (setting `data_check_later_hours`, 24) or It is correct with the reason, which holds until the value changes.

**Checks.** Owner: no signed management agreement (blocking), a live property and no payout account (blocking), a payout account in a name that is not the owner's or the company's, phone missing or not Canadian or US, full name missing, a property address with a postal code outside Ontario. Guest with a stay coming or in progress: phone, full name, the stay signed by someone other than the account holder.

**Where.** The pop-up is on the owner's page, the stay request page and on every page of the owner's own account (Remind me later only). `/staff/data-checks` lists every open issue for Admin, Sales, Guest support, Operations and Finance, with the answers and a button that emails the person what to fix (`owner_fix_details`, `guest_fix_details`, account notices, once a day at most). The phone app shows the same page and the same card on the owner and stay screens. Crew do not see it.

**Door.** `staff_read:data_checks`, `staff_do:data_check_answer`, `staff_do:data_check_remind`; `app.owner_data_check_later(session, p)` for the owner. `app.s_owner`, `app.s_request` and `app.owner_home` carry `data_checks`.

**Notifications.** Two new emails in the catalogue and in `docs/notifications/registry.md`, plus the missing row for `payment_reminder`. CI runs `npm run check:registry` (kit `almash-check-notification-registry`): a catalogue email with no registry row fails the build. `db/tests/56_notification_matrix.sql` reads `emails/catalogue.json` and fails when an email has no recipient the database knows or no channel the outbox sends.

Tests: `db/tests/55_data_checks.sql` (every check for a test owner and guest, answers, reminder, owner pop-up, roles), `db/tests/56_notification_matrix.sql`. Schema marker 0088.
