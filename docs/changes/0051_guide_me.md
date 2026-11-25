# 0051 Guide me

- What: the kit's `sql/guide-me.sql.tmpl` as it is (staff table `app.staff`, Admin `s.owner or s.role = 'admin'`); guests are person kind `guest`.
- Screens: Guide me in the staff header (`features/portal/ui.tsx`, every role) and on the guest's account page; `/api/guide-me` (staff, or `?as=guest`), as the Almash site has it.
- Step files: `src/features/guide-me/flows/*.json`, checked by `src/features/guide-me/flows.test.ts` (kit `checkFlows`); coverage in `docs/guide-me-coverage.md`.
- Tests: `db/tests/42_guide_me.sql` (the kit's test, browser roles checked by their grants).
