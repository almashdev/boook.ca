# 0288: owner terms by steps, or a flat amount a month (REQ-150)

- **Two more ways.** `agreement_send` takes `plan`: empty for a percent as before, `tiers` with steps by the number of live places ("1: 30, 3: 25, 6: 20"), or `flat` with an amount a month for each live place and an optional percent. Own terms need a reason and start on the first of a month, this month or later. They are in the text the owner signs and count after the signature.
- **Statements count right.** Each stay takes the terms in force in the month it ends (`owner_agreement_on`, `agreement_pct`). `app.listing_live` keeps which days a place was live, so the step and the flat amount follow the places that were live in that month. Flat amounts stand in `owner_statement.monthly`, one line a place, and are part of `fee_cents`, so the year summary, the company month and the books add up as before (ledger keys `monthly:<id>` and `monthly_void:<id>`).
- **Old ones never change.** A statement that was sent keeps its lines and its totals; the guard covers `monthly` too. A month before the start keeps the terms it had.

Patched functions: `owner_fee_pct`, `owner_fee_at`, `d_agreement_send`, `statement_build`, `owner_statement_guard`, `statement_view`, `owner_year`, `company_month`, `d_statement_send`, `ledger_extra_due`, `ledger_extra_post`, `owner_home`, `s_owner`, `owner_property`.

Safe with the image before it: `monthly` has a default of no lines, and the percent of an agreement keeps its meaning.

- **A stay paid in parts waits.** `stay_waits` keeps it off the statement and out of payouts while the guest owes a part. After the last part it is on its own month, or on the next statement made.
- Test: `db/tests/99_zzzzzzz_carry_jan2_4.sql`
