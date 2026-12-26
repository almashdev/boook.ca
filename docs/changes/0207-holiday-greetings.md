# 0207 A greeting on every holiday, with a small code and points (almash REQ-132)

The owner, Dec 25 2026: "Send an email blast on every holiday that says Merry Christmas or Happy New Year, stuff like that, and offers them a small discount, as well as points on their profile." Then: "Implement that across all businesses and for all holidays."

Done when: on the day of each holiday every customer who agreed to our emails gets one greeting in our own look, with a code that works in an offer and points in the account, and an Admin can change or stop it.

- From the shared kit (`greetings`, almash `docs/changes/kit-0.85.0.md`): 25 holidays to the end of 2036, one email a person, on the day only. Remembrance Day and the National Day for Truth and Reconciliation have the words only.
- The code (`app.holiday_code`) goes in the same box of an offer as a prize or rewards code. 5% of the nights, at most $50, 14 days, once a person. It is refused together with a typed discount or a birthday or holiday saving of a tier. It comes out of our share, like rewards codes. The price of a longer stay is a price, not a discount: the code comes off it. A request sent on time keeps the code for 7 days after its last day.
- One stay holds the code at a time: while an open or signed offer of it carries the code. An offer that ended, was withdrawn or was replaced without the code gives it back, and so does a declined request or a stay cancelled with nothing paid.
- A listing with instant booking makes its offer at once, before anybody reads the message. With a live holiday code in the message the request goes to staff instead, with a note that says so.
- A greeting still in the outbox after its day (the day's email limit, a stopped server) is never sent. The job checks this every minute, also outside the hours and without an address.
- The points (100) are a new kind, `gift`, in `app.reward_ledger`. They count toward no tier and keep no older points alive, and they end after the same months. People who are not guests get no points.
- Nobody is greeted who works here, unsubscribed, switched off "Rewards and news" emails, owes money, answers a charge or a claim, or has an open problem with a stay.
- The same setting also lets the emails to local businesses go out: the invitations and the email about a visitor's request (0120, 0130, 0202). Their own switch, `supply_invites_on`, is on since 0130. Switch it off first if only the greetings may go.
- Nothing is opened or sent without the setting `supply_mail_address` (our mailing address) and `LINK_SIGNING_KEY`. Greetings use at most three quarters of `ses_daily_cap` with everything else sent that day; who is not reached that day is skipped.
- Admin: **Rewards**, **Holiday greetings**. Off as it ships: a STOP text stays in the staff hub and does not reach this site yet. A later migration turns it on.
- Tests: `db/tests/15_rewards.sql`, `src/lib/greetings.test.ts`.
- Rollback: put the previous site version back; the tables and functions may stay. To stop it at once, switch it off on the page.
- Migration `0208` brings the guide text.
