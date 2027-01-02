# 0289: an owner's papers with a check and an end day, and addresses from our own table (REQ-150)

- **An owner's papers.** `app.owner_document` holds proof of ownership, insurance and licences: a photo or a PDF, for one place or all. A new one gives Operations a To do and an alert that open its row. Operations or an Admin approve it with the day it ends, or send it back with a reason; only that press writes to the owner (`owner_document_returned`). Insurance always needs an end day.
- **Before one ends.** `owner_docs_ending` runs in the rounds and opens a To do `owner_doc_expiry_days` (30) before an approved file ends, until a newer one is approved. It writes to nobody outside the team.
- **Private.** The files are served only to the owner who sent them and to Operations and Admin, never cached. Each opening by staff, and each file an owner takes back, is in the audit log. Deleting an account deletes them from the store too.
- **Addresses.** `app.ca_address` is our own table, filled from Statistics Canada's Open Database of Addresses (Open Government Licence, Canada) with `scripts/addresses/load.mjs`, run on the server with the database owner's connection. `address_search` gives six suggestions at most while an owner adds a place or an Admin edits one, on the site and in the app. Nothing is asked of an outside service. Until the table is filled, people type the address as before. The import stops at `address_db_cap_mb` (4000).

Patched functions: `s_file`, `upload_known`, `account_delete`, `carry_rounds`, `s_owner`, `door`.

Safe with the image before it: two new tables and extra keys only.

- Test: `db/tests/99_zzzzzzz_carry_jan2_4.sql`, `src/server/mobile/account/handlers.test.ts`, `src/features/addresses/oda.test.ts`
