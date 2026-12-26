# 0209: find, filter and sort every staff list (platform REQ-112)

- Every table and every plain list of the portal with 8 rows or more has a box to find a row and the order; a table also has filters for columns such as Status. The order is kept per person (`app.list_sort`), the filters on the device. Shared part: kit 0.92.0 `list`, wired in `Table` and `Rows` of `src/features/portal/ui.tsx`, so an Admin and every staff role have it.
- Leads keeps its own status and order links and Accounting is a report: neither gets the tools. Stay requests keeps its status links, with find and order beside them.
- Calm pages: 43 long texts are shorter, and the density check in the lint keeps it so. The stay page is let through: its cards show only at their own stage of the stay.
- The jobs of every N minutes no longer all start in the same minute. A browser crash now says which part of the site failed, and a rejected promise that is no error says what it was.

Migration: `db/migrations/0209_list_sorts.sql`. Tests: `db/tests/77_list_sorts.sql`, `scripts/check-lists.mjs` in the smoke run. Rollback: the older site works on this schema.
