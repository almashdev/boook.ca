# Check-in details wait for the address, texts end with a whole sentence, the chat does not repeat itself (almash REQ-150, 0279)

- **Check-in details** never go out while the property has no street address. They wait, and one To do asks an Admin for it ("Add the address for stay ..."). The minute after it is saved the email goes out and the To do closes. Before, the guest got the email with no address in it.
- **Urgent texts** have at most 300 letters, in whole sentences, with the whole link. Before, a long one was cut after 320 letters, and the link at its end with it. A text whose first sentence and link do not fit is not sent; the email and the update in the account are.
- **The site chat** does not give the same ready answer twice in a row. Asked again, the website's AI, an agent or a person answers. Needs the kit tag that has `chat/same.ts`.
- **Late follow-ups**: the To do "follow-ups to leads are late" comes from the site's own minute tick when the agents have been silent for 15 minutes. Before, only the agents' round counted them.

Looked at and fine already: the urgent texts name no time that still has to be agreed.

- Test: `db/tests/09_r2_stays.sql`, `db/tests/12_r4_owners.sql`, `db/tests/58_zzz_follow_ups.sql`, `src/features/site/chat-answers.test.ts`

Migration: 0279_whole_messages
Guide: none, no screen changes

## For Admins
- Check-in details wait until the property has an address, and a To do asks you for it
