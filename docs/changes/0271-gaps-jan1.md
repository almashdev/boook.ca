# 0271: more nights approve themselves, and words that are true (REQ-150)

- **More nights.** `account_ask` says yes at once when `stay_ask_auto` allows it: every night is free and no other request or offer wants one, every outside calendar reads, nobody said no and nothing was taken back before on this stay, no charge waits for a decision and nothing is owed. The price is the same `extension_quote` as before. The guest gets the amount and the pay button; nothing is charged by itself. Accepting checks the nights and the calendars again. Settings: `stay_asks.auto` and `stay_asks.pay_hours` (24).
- **Not paid, not kept.** Nights the site said yes to that are not paid within `pay_hours`, or before the check-out time when that is sooner (never less than two hours), come off by themselves and the guest is told. Part paid, or the guest is in them: Finance gets a To do. The owner is told of them, and paid for them, only when they are paid (`unpaid_nights_cents` in `stay_split`). By hand: three nights at $100 and two added count $300 until the $238.00 arrives, then $500. Money that comes after they came off puts them back when they are free; if not, one To do for Finance and a message to the guest.
- **A stay that staff move** closes what was asked about the other place.
- **A calendar that cannot be read.** After `feed_fail_tries` (3) failed tries in a row, `calendar_unread` is true: instant booking of that place becomes a request until it reads again. Staff are told once for each time it breaks. Offers and stays already made stay as they are.
- **Late check-out fee.** The email says the fee is proposed, until when to answer, and names the deposit hold only when one is held. One email and one To do. A fee that still waits is not proposed again, and a stay that cannot be handled no longer stops the job for the others.
- **Times beside dates.** `offer_view`, `quote_public`, `account_stay`, `capture` and `d_booking_status` also give the check-in and check-out times.
- **Account safety.** `customer_device` keeps a hash of each device a person signed in on. `account_device` runs after every sign-in (link, claimed page, site and app) and sends `security_new_sign_in` for a new one, never for the first. `account_end_others` signs out and forgets every other device. A changed sign-in email ends the links and sessions, and is told to both addresses with the new one masked. A saved payout account is told with its last four digits.
- **A chat belongs to who wrote it.** `chat_thread.customer_id` is set when a signed-in guest writes, and that chat opens only for them. Signed out, or another guest on the same device: an empty chat.
- **Preview of an offer.** `d_offer_preview` runs the real send and takes every change back, so the price and the refusals are the same.
- **Failed jobs** stay on the problem list until their next good run, and are forgotten when they leave the plan (kit 0.123.0).

Safe with the image before it: new columns may be empty or have a default, and the chat functions keep the arguments it sends.

- Test: `db/tests/99_zzzzz_gaps_jan1.sql`
