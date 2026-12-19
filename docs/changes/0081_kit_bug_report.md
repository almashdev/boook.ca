# 0081: Report a bug from the kit (REQ-055)

From the kit (kit 0.38.1, `sql/bug-report.sql.tmpl`). The staff header gets the kit's Report a bug pop-up (a picture of the page, what happened, how bad, the last browser errors, up to six pictures) next to What's new, in place of the footer link, so it fits a 360 px phone. The kit table replaces `app.bug_report`: old reports are copied (open is new, closed is won't fix; one with no reporter is not copied) and the old table is kept as `app.bug_report_old` (no drop). Rollback safety: the door cases `staff_do:bug_report` and `admin_do:bug_close` stay for the old image and older phone-app builds and now work on the kit table. They and the old table go in a later release.

New door cases: `staff_read:bug_reports` (own reports, every report for an Admin; crew allowed), `staff_do:bug_report_send` (the upload route `/api/bug-report`, pictures in the private file store under `bug-reports/<id>/`; crew allowed), `admin_do:bug_report_set` (triage). The crew list also gains `release_seen` and `release_seen_mark`, so every role sees What's new. Every report opens one Admin To do (urgent when it blocks work); fixed or won't fix closes it. Admin > Site health lists the newest reports from the kit table.

Web: `/staff/bug-reports` (list, one report, Admin triage). Phone app: the same page as a server-driven screen (list and one report); the short `/staff/bug` form stays for the app until the old door case goes. The kit's hub inbox functions are not made: the hub inbox is not wired here. Test: `db/tests/53_kit_bug_report.sql`; the smoke run checks What's new and Report a bug at 360 and 1440 for every staff role (kit `portal-widgets-width`).

0082 is the staff guide text for Report a bug (`npm run learn:migration`).
