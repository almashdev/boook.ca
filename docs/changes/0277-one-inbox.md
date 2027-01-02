# 0277: one inbox, emails set aside, slow pages (REQ-150)

The shared part is the kit (`sql/inbox.sql.tmpl`, `sql/mail-aside.sql.tmpl`, `sql/slow-pages.sql.tmpl`, kit 0.123.0). The inbox is a view over what is already kept: chats, emails to our desks, and leads.

- **A conversation** belongs to `customer:<id>` or to nobody yet. No address is ever in a key. Sure by itself: a chat of a signed-in guest (`chat_thread.customer_id`, 0273), an email the mail server vouches for, a request whose form made the guest, and a request whose stay was made by staff, signed or paid. Everything else is suggested, and staff say yes or no.
- **Waits**: a chat question, an email, a stay request that is still `requested`, a form nobody reached. An answer, an offer a person sent or "No answer needed" ends it. What a guest does (signs, pays) is never our answer. Unfinished forms, numbers left for the photos and prizes come in only after somebody was in touch.
- **Who**: Admin, Guest support and Operations all, Sales their own and free leads. Operations answers in the chat only. Finance, the crew and the agents do not open it. Emails set aside are for Admin and Guest support. Sign-in codes and bank emails among them exist for an Admin only, in the list, in a conversation and in a search: they are conversations of their own (`mailx:private-...`). Who may not answer every waiting part of a conversation cannot say that it needs no answer (`_inbox_may`).
- **Doors**: `staff_read:inbox` with `what` (without it the hub still reads its list of chats), `staff_read:inbox_count`, `staff_do:inbox`, `staff_read:mail_aside`, `staff_do:mail_customer`. Mail comes in by `app.inbox_mail_in`.
- **Answer in a chat**: `inbox_act` runs `d_chat_reply` and says when the visitor left, so the server emails the answer, once. `chat_message.mail_key` names that email: when it was never queued, failed or was stopped, the answer says so. Above the box stands a note when the visitor left no email or their address does not work (`_inbox_warned`). The copy is queued under `chat_reply:<chat>:...`, so an answer to it by email comes back to the chat.
- **How long**: the rule of 0250 stands: a copy of an email goes half a year after it came in (an automatic one after thirty days), also out of a conversation. The chat and the lead keep their own words.
- **Two people on one chat**: a chat stays with the guest who signed in, also when our answer went to an address they typed and somebody else answered.
- **A second answer within the half hour** is not emailed again, and says so under it.
- **A large inbox** (more than 2,000 conversations) is kept in `inbox_row`, and the minute job reads again only what changed, so the list stays fast. What came in since then shows at once. A change on another page shows within a minute. A smaller inbox is built for each look and keeps nothing.
- **Leads**: Take it, Give back and No answer needed do the same to the lead (`_inbox_lead_do`): a lead a colleague holds is refused, and a lead that needs no answer leaves Unanswered, the agents, the reminders and Take the next lead. It is then contacted with no contact day, so no email asks whether they still need help. The stay that was asked for keeps waiting on its own page.
- **The first run** sends nothing and opens no To do for what is old.
- **Closing words.** "Thanks" and the like wait for nobody (`message_is_closing`).
- **A removed account** takes its emails and its marks in the inbox away (`inbox_forget`).
- **Slow pages**: the route and the milliseconds of each staff page for seven days. One To do for Admin with the three slowest of the day before. Settings `slow_page_seconds` (4) and `slow_page_openings` (5).

The button "Close the chat" is gone. "No answer needed" does its work, and an answered chat closes after a day with the same copy by email. So does a chat that ended in "thanks" (`_chat_over`), which waited two weeks before. The first time those close with no email.

Not here: calls and texts that come in. They reach the Almash hub, which owns the phone line.

Safe with the image before it: every new function and table is an addition, and the old chat doors stay.

- Test: `db/tests/99_zzzzzz_inbox.sql`, `src/server/mobile/staff/staff.test.ts`
