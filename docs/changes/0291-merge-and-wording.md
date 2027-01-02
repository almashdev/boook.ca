# 0291: one record a person, the sign-in email, and the wording of the guest agreement (REQ-150)

- **Joining two records.** On Accounts an Admin compares two records and joins them (`customer_merge`). Every table that points at the guest moves, found from the database itself, so a table that is added later moves too; then the ones that keep the person in words (the inbox, choices, accepted terms, documents to sign). What both have once, such as a saved place, stays as the kept record has it. The other record closes, empty, and its devices are signed out. One audit line, one email to both addresses (`account_merged`). Two property owners are never joined: each has statements and payouts.
- **The other address still works** when it was proven: `customer_alias` leads its sign-in link, its requests and its emails to the kept record. The link goes to the address that was typed. An address that becomes somebody's own leaves the list, and a deleted account takes its addresses with it.
- **No guest can join records.** When a guest proves an address that already has a record, nothing is joined: an Admin gets a To do with the two side by side.
- **Another sign-in email.** On the profile, on the site and in the app. One link goes to the address now and one to the new one, for a day; both open a page with a button, because mail programs open links by themselves. Only after both does the email change, and the rule of 0276 then signs every device out and tells both addresses. The page never says that the new address is known.
- **The agreement wording.** On Agreement wording an Admin changes the text and publishes a new version (`agreement_publish`). Every fact that is filled in must stay, and an unknown one is refused. A published version never changes. A signed agreement keeps its own text, as before; an offer now keeps the version it was sent with (`offer.agreement_version`), so a guest signs the words they read. The setting `agreement_version` is changed only here.

Safe with the image before it: new columns may be empty or have a default. `agreement_text` has one argument more and is called only inside the database.

- Test: `db/tests/99_zzzzzz_merge_wording.sql`
