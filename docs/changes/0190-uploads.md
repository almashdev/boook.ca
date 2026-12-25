# 0190: many photos at once, sent behind the person (REQ-112)

- `app.upload_receipt` with `upload_claim`, `upload_done` and `upload_release` (from the kit): a file or a save sent twice with one key is stored once and gets the first answer. A key belongs to one account.
- Files that arrive before their save (a photo ID, photos of a problem, evidence of a charge) wait on their receipt. `app.upload_taken` gives them only to the account that sent them, `app.account_file_ok` asks whether that account may send files for the stay before anything is stored, and `app.uploads_sweep` deletes what no save used: an ID after a day, the rest after eight days, and all of an account that is deleted.
- `app.account_issue_photos`: a report of a problem goes out at once, and its photos join it when they arrive (6 a report, own report only).
- `picked` on `app.listing_photo` and `app.supply_photo`: photos stand in the order they were picked, whatever arrives first, and the first one is the cover. A cover or a move chosen by hand ends that.
- The rules that a visit or a turnover needs its photos are unchanged: the finish waits on the phone until they are in, and the database still refuses it without them.

Backward compatible: the site before this one, and app builds that send all photos in one form, work on this schema.

`0191_learn_content` loads the words of the guides that changed with it.

Test: db/tests/75_uploads.sql, tests/smoke/run.ts (uploads), scripts/check-uploads.mjs. Schema marker 0191.
