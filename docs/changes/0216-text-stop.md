# 0216 A text STOP also stops marketing email (almash REQ-132)

Done when: someone who texts STOP on the shared line gets no marketing email of Boook either.

- From the shared kit (`comms`, sql `text-stop`, almash `docs/changes/kit-0.95.0.md`): the hub posts the whole list of numbers on STOP to `POST /internal/v1/comms/stops`. START ends it. Email about a booking, a payment or the account still goes.
- `app.text_stop_phones` finds every number held for an address: customers, enquiries, forms left alone, partners, consents, requests to a business, and invited businesses (their own address, an address we sent their page link to or wrote to, a claim).
- Marketing email here is the holiday greeting, "finish your request", the invitation and the email about a visitor's request. All go through the outbox, whose guard asks `app.email_may_send`.
- A business on STOP is also not invited, and a visitor's request about it opens a To do to call instead.
- The birthday credit email was filed as an account email. It now follows the marketing rule: none after an unsubscribe or a text STOP. The credit stays in the account.
- The holiday greetings wait until the hub has sent the list, and wait again when it was silent for a day. They stay switched off.
- After the release: `select app.text_stops_known()` is true within ten minutes.
- Tests: `db/tests/15_rewards.sql`, `db/tests/58_supply.sql`, `tests/smoke/run.ts`.
- Rollback: put the previous site version back; the tables and functions may stay.
