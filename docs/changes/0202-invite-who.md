# 0202: who an email to a business without an account may go to (platform REQ-105, REQ-119)

The check of our invitation, and of the email about a visitor's request, against Canada's anti-spam law (CASL), the privacy law (PIPEDA) and Quebec's language law. The same rules as Ajar 0200. Nothing is sent: our mailing address in settings is empty, and no email leaves without it.

`app.supply_mail_block` gives the reason a business may not be written to, or nothing. New since 0185:

- The reader is sure that the business wrote the address on its website itself. A page where visitors write proves nothing. (0185 kept this for claims only.)
- The address is at the business's own website, and it is a shared mailbox: info@, stay@, the name of the website. An address that may be one person's is held, because the privacy law forbids collecting people's addresses with a program.
- The page was read in the last 60 days. It was 180.
- Not in Quebec, until there is a full email in French. The one French line in the invitation is gone with it.
- The proof is kept for each email in `app.supply_mail_proof`: the address, the page, the day it was read. It stays when the link is used and when the page is claimed.

As before: no note against email, not bounced, unsubscribed or removed, one invitation for one address, our mailing address in the email, a link that takes the page off, a small number a day, and a stop at the first complaint.

The invitation no longer says that a page "is ready". It says that the business is listed, that nothing is open in its name, and that it can claim the page for free.

A business that is held loses nothing: a request for it opens a To do for Sales, who call the number on its website.

The migration prints how many are ready and why the others are held, counts only. This is a check of the published law and guidance, not a lawyer's opinion.

Migration: `db/migrations/0202_invite_who.sql`. Test: `db/tests/58_supply.sql`. Rollback: the older site works on this schema.
