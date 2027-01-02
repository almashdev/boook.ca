# 0290: an Admin looks at an account, or at the portal as another role, and can change nothing (REQ-150)

- **Who and what.** Only an Admin, signed in with the second step. The page Accounts (`/staff/accounts`) finds guests, owners, local businesses and partners, and opens one as that person sees it. The same page opens the staff portal as Sales, Guest support, Operations, Finance or Crew. Buttons also stand on a stay, on an owner and on the partners list.
- **The database refuses every change.** A look has a token of its own (`account_view`, kept as a hash). The three functions every account call goes through (`account_who`, `partner_by_key`, `payout_who`) know it, and make the transaction read only: Postgres then refuses any write in it, whatever function runs, and nothing can turn that off again. The website and the app's API use the same functions. A look as a role goes through `door_view`, which reads only and answers as that role.
- **Refused before it gets there too.** The bar on the page stops a form, the proxy answers 403 to every request that is not a read (`src/lib/look.ts`), and the app's API refuses every route but a read.
- **The Admin stays the Admin.** The look has its own cookie (`__Host-boook_view`). The staff and guest sign-ins are not read, changed or ended by it. While a person is looked at, the Admin's own portal works in another tab. The link of a partner's page that is made for a look opens only for that Admin.
- **It ends by itself** after `view_as_minutes` (15, from 1 to 60), when the Admin closes it, starts another, signs out, or is no longer an Admin.
- **Hidden in a look.** Door code and way in, wifi password, ID pictures, the last digits of a payout account, the drawn signature, and the links that sign, pay or cancel.
- **Logged.** `account_view` keeps who looked at what, from when until when; the audit log and the activity list have a line for each.
- A function that changes something asks who the account is before the change, not inside it. Three did it inside (`push_forget`, `notices_read`, `account_contact_set`); a test keeps the order.

- Test: `db/tests/99_zzzzzz_view_as.sql`, `src/lib/look.test.ts`, `src/server/mobile/dispatch.test.ts`
