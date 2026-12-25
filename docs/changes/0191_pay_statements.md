# 0191: pay statements (REQ-1309, REQ-112)

- `app.s_my_pay` gives the person's name, and per statement the tips and the payment reference.
- The "pay sent" email (`staff_note`) lists the lines and the total.
- That one email also reaches a person who has left. Nothing else changes for them: they have no sign-in.

Not done: reading statements after leaving needs a sign-in change (staff sign in only through the hub, and ended access ends it).

Each function is patched from its live text, so what later migrations changed stays. Backward compatible: the site before this one ignores the added fields. Test: db/tests/14_staff_money.sql, src/features/staff/pay-statement.test.ts, tests/smoke/run.ts.
