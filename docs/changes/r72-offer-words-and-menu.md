# 0160: the five things we offer, a promise we can keep, and a shorter Admin menu

- Agents' rules (`app.agent_setting`, `app.agent_tool`): cars, boats, jet skis, chauffeurs and small stays in Canada. Club tables, event tickets and the USA are gone.
- `categories` loses clubs and events. `partner_tickets_url` is removed. `app.referral_click` refuses `tickets` and `app.s_referrals` no longer counts them. Old addresses (`/tickets`, `/go/tickets`) still redirect.
- `reply_promise`: "We reply as soon as we can, every day". A text an Admin saved in Settings is kept, whatever it says.
- Backward compatible: the previous image runs on this schema; its Tickets column on QR referrals is empty.
- Test: db/tests/65_offer_words.sql. Schema marker 0160.

## For staff
- The menu has at most 7 groups of at most 7 links. Pages that belong together share one link and a row of buttons at the top of the page, for example Payroll and Commissions.
- My day is under You.
