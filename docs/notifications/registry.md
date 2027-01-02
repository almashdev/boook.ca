# Boook: notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: public site, guest account, owner portal, partners, staff, admin, investor, native app
- Push: FCM (src/server/push.ts), for guests and owners. Staff, partners and investors have none
- Widget, Lock Screen and Dynamic Island card: db/migrations/0174_glance.sql, src/features/mobile/glance-view.ts
- What each event shows on a phone and the page a tap opens: map.json, checked by `npm run check:notifications`
- SMS: text_outbox through the hub gateway (src/integrations/hub-text; app.notice_add)
- In-app: account notifications page; no rule table

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `document_to_sign` | signer | transactional | Staff send a document to be signed: each signer gets a private link | yes |
| `document_reminder` | signer | transactional | Staff remind a signer (once a day at most) | yes |
| `document_signed` | signer | transactional | Everyone has signed and the signed PDF is ready | yes |
| `document_withdrawn` | signer | transactional | Staff withdraw a document that somebody had signed: sent to the people who signed | yes |
| `staff_document_signed` | staff | staff | Everyone has signed and the signed PDF is ready: sent to the staff member who made it | yes |
| `supply_invite` | business | marketing | Invitation to claim the free page of a business found in open map data (off until an Admin turns it on; one per address, daily cap, own sending address) | yes |
| `supply_interest` | business | transactional | Someone started a request and did not send it, or looked for a while, at a claimed listing: at most one a day, never who | yes |
| `supply_ask_open` | business | marketing | A visitor asks a business with no account yet for dates (only when emails to businesses are on) | yes |
| `supply_ask` | business | transactional | A visitor asks a business with an account for dates | yes |
| `supply_booked` | business | transactional | The business said yes to a request | yes |
| `supply_claim_link` | business | transactional | The business asks for the link to claim its page or take it off, or staff send it; only to an address that proves the business, or after a person checked | yes |
| `supply_claim_reminder` | business | transactional | An unfinished claim of a page, day 2, 5 and 10 (settings); stops when it is claimed, stopped, unsubscribed or removed | yes |
| `supply_claim_refused` | business | transactional | Staff could not confirm a claim of a page | yes |
| `supply_claim_told` | business | transactional | To the address on the website when another address claimed the page | yes |
| `supply_listing_decided` | business | transactional | Staff publish a posted listing or say what to change | yes |
| `supply_request_received` | customer | transactional | A visitor asks a local business for dates | yes |
| `supply_request_by_team` | customer | transactional | A visitor asks for a business that we cannot reach by email: our team contacts it | yes |
| `supply_request_accepted` | customer | transactional | A business said yes to the visitor's request | yes |
| `supply_request_none` | customer | transactional | No business could take the visitor's dates | yes |
| `stay_request_received` | guest | transactional | A stay request is sent on a listing page | yes |
| `stay_request_needs_info` | guest | transactional | Staff ask the guest for more information | yes |
| `stay_request_confirmed` | guest | transactional | Staff confirm the dates | yes |
| `stay_request_declined` | guest | transactional | Staff decline the request | yes |
| `stay_request_cancelled` | guest | transactional | A request or stay is cancelled | yes |
| `enquiry_received` | customer | transactional | The contact form, a concierge partner form or a request on a sample listing is sent | yes |
| `prize_code` | customer | transactional | A prize is claimed in the game | yes |
| `staff_stay_request_new` | staff | staff | A stay request arrives | yes |
| `staff_calendar_conflict` | staff | staff | A stay request overlaps a block or another stay | yes |
| `staff_enquiry_new` | staff | staff | An enquiry or prize claim arrives | yes |
| `admin_digest` | staff | staff | From 07:00, when staff emails were held for an Admin the day before (the Admin's daily summary) | yes |
| `staff_daily` | staff | staff | Once a day from the set hour (staff_digest, 07:00 Toronto time): the person's own day by role; each person may switch it off | yes |
| `stay_offer_sent` | guest | transactional | Staff send an offer, or instant book makes one | yes |
| `stay_offer_reminder` | guest | transactional | Once, when an open offer ends within the set hours (offer_reminder_hours, 12) | yes |
| `stay_agreement_signed` | guest | transactional | The guest signs the stay agreement | yes |
| `stay_confirmed` | guest | transactional | The stay is signed and paid | yes |
| `payment_receipt` | guest | transactional | A payment is received | yes |
| `payment_failed` | guest | transactional | A card payment fails | yes |
| `check_in_details` | guest | transactional | The check-in window opens for a signed, paid stay | yes |
| `check_in_soon` | guest | transactional | The day before check-in | yes |
| `check_out_due` | guest | transactional | The morning of check-out | yes |
| `stay_cancelled_by_us` | guest | transactional | Staff cancel a stay for our own reasons | yes |
| `stay_cancelled_paid` | guest | transactional | A stay with money on it is cancelled at the guest's request | yes |
| `refund_issued` | guest | transactional | Finance sends a refund | yes |
| `deposit_declined` | guest | transactional | The card refuses the damage deposit hold: once a stay, not once a try | yes |
| `deposit_released` | guest | transactional | Finance releases the damage deposit hold | yes |
| `account_sign_in` | guest | transactional | A guest asks for a sign-in link | yes |
| `staff_note` | staff | staff | Calendar feed failing, payment failed, card dispute, guest asked to cancel | yes |
| `deposit_charge` | guest | transactional | Finance takes a charge after the stay from the damage deposit hold | yes |
| `late_check_out_notice` | guest | transactional | The check-out time and the grace minutes have passed and the stay is not checked out | yes |
| `late_check_out_fee` | guest | transactional | A late check-out fee is proposed: the amount, the day to answer by, and the deposit hold only when one stands | yes |
| `guest_id_needed` | guest | transactional | Check-in is near and the guest has not sent their photo ID | yes |
| `guest_id_refused` | guest | transactional | Staff cannot accept the guest's photo ID, and once more a day later when no new one came | yes |
| `stay_price_changed` | guest | transactional | Staff change the price or the dates of a signed stay, unless they save it without an email | yes |
| `stay_moved` | guest | transactional | Staff move a stay to another place (an owner took theirs offline, or a problem at the place) | yes |
| `owner_application_received` | customer | transactional | Someone applies on the list your property page | yes |
| `partner_application_received` | customer | transactional | Someone applies on the referral partners page | yes |
| `call_link` | customer | transactional | Staff send an owner or a partner the link to pick a time for a call (only while booked calls are on) | yes (src/server/calls.ts) |
| `call_booked` | customer | transactional | An owner or a partner picks or moves the time of a call | yes (tick job call-mails) |
| `call_reminder` | customer | transactional | A few hours before a booked call | yes (tick job call-mails) |
| `call_cancelled` | customer | transactional | A booked call is cancelled by the person or by staff | yes (tick job call-mails) |
| `owner_welcome` | owner | transactional | Sales approve an owner: the owner account is made, with a first sign-in link | yes |
| `owner_agreement_ready` | owner | transactional | Staff send the management agreement to sign | yes |
| `owner_property_step` | owner | transactional | It is the owner's turn at a step of the property's onboarding | yes |
| `owner_property_nudge` | owner | transactional | A step waits on the owner: after 2, 5 and 10 days by itself, or when Sales press Send a nudge (once a day at most) | yes |
| `checkin_visit_due` | guest | transactional | A long stay's monthly check-in is five days away: pick a time | yes |
| `checkin_visit_followup` | guest | transactional | The check-in is due and no time was picked (once) | yes |
| `checkin_visit_booked` | guest | transactional | A time is booked for the monthly check-in | yes |
| `owner_agreement_signed` | owner | transactional | The owner signs the management agreement | yes |
| `owner_property_submitted` | owner | transactional | The owner sends a property for review | yes |
| `owner_property_changes` | owner | transactional | Operations ask for changes before a property goes live | yes |
| `owner_document_returned` | owner | transactional | Operations or an Admin send back an ownership, insurance or licence file with what is missing | yes |
| `owner_property_live` | owner | transactional | Operations publish the property | yes |
| `owner_stay_new` | owner | transactional | A stay at the owner's property is confirmed (texted too when it starts within the short notice days) | yes |
| `owner_stay_changed` | owner | transactional | A stay at the owner's property is cancelled or moved away | yes |
| `owner_stay_completed` | owner | transactional | The guests check out: the stay and the owner's share | yes |
| `owner_weekly_summary` | owner | transactional | Monday morning, for owners with a live property | yes |
| `owner_statement_ready` | owner | transactional | Finance sends the monthly statement | yes |
| `owner_expense_added` | owner | transactional | An expense is charged to the owner | yes |
| `owner_payout_sent` | owner | transactional | A payout is sent, through the payout account or by bank transfer | yes |
| `owner_payout_setup` | owner | transactional | Money is due and the owner has no payout account yet (once) | yes |
| `owner_payout_failed` | owner | transactional | A payout failed after its tries (urgent: texted too) | yes |
| `owner_offline_decided` | owner | transactional | An Admin answers the owner's request to take a property offline | yes |
| `partner_welcome` | partner | transactional | Sales add a referral partner: the partner page link and the referral link | yes |
| `partner_commission_earned` | partner | transactional | A referred guest finishes a stay, or a referred owner's first property goes live | yes |
| `partner_commission_approved` | partner | transactional | Finance approves a commission | yes |
| `partner_payout_sent` | partner | transactional | A partner payout is sent | yes |
| `partner_payout_setup` | partner | transactional | Money is due and the partner has no payout account yet (once) | yes |
| `partner_payout_failed` | partner | transactional | A partner payout failed (urgent: texted too) | yes |
| `stay_checked_in` | guest | transactional | The guest presses I have arrived on their stay page | yes |
| `stay_checked_out` | guest | transactional | The guest presses I have left, or staff check the stay out | yes |
| `stay_ask_answer` | guest | transactional | Staff answer a guest who asked to stay longer, come in earlier or leave later | yes |
| `stay_issue_received` | guest | transactional | The guest reports a problem during the stay | yes |
| `stay_issue_update` | guest | transactional | Staff answer a reported problem or mark it fixed (the first answer to an urgent one is texted too) | yes |
| `damage_claim` | guest | transactional | Finance sends a damage claim beyond the deposit hold | yes |
| `damage_claim_settled` | guest | transactional | Finance marks a damage claim paid, withdrawn or closed | yes |
| `review_request` | guest | transactional | The day after check-out, and one reminder a few days later | yes |
| `review_replied` | guest | transactional | Staff reply to the guest's review | yes |
| `chat_reply` | guest | transactional | Staff reply in the guest's stay messages (at most one email per gap) | yes |
| `owner_issue_reported` | owner | transactional | A guest reports a problem with the place (access, appliance, water, heating, damage, safety) | yes |
| `owner_maintenance` | owner | transactional | A repair is added at the owner's property, and when it is done | yes |
| `owner_review` | owner | transactional | A guest reviews the owner's property | yes |
| `chat_reply_visitor` | customer | transactional | Staff reply in the site chat to a visitor who left an email and is not on the page | yes |
| `lead_reply` | customer | transactional | Our answer to a person who sent a form and is not a guest yet, written by the Sales agent (REQ-050) | yes |
| `chat_transcript` | customer | transactional | A site chat closes and the visitor left an email | yes |
| `rewards_earned` | guest | transactional | Points arrive: a completed stay, the birthday, or points an Admin added | yes |
| `rewards_tier_up` | guest | transactional | The guest reaches a higher BOOOK Rewards tier | yes |
| `rewards_code` | guest | transactional | The guest turns points into a code, or a Black member's yearly credit is made | yes |
| `rewards_expiring` | guest | transactional | Points end in a month (12 months after the last stay or code) | yes |
| `stay_charge_proposed` | guest | transactional | A charge after the stay is proposed (smoking, damage, extra cleaning, keys, overstay, extra guests, a party), with the evidence and the days | yes |
| `stay_charge_decided` | guest | transactional | Finance takes a charge (from the deposit hold first) or drops it | yes |
| `tip_invite` | guest | transactional | The turnover after the stay is done: the guest may thank the cleaner (once a stay) | yes |
| `tip_receipt` | guest | transactional | A tip is paid | yes |
| `birthday_credit` | guest | transactional | On the guest's birthday: a stay credit code (once a year, the birthday on file a month ahead) | yes |
| `text_failed` | guest | transactional | A text to the guest failed for good: the email went instead (once a week at most) | yes |
| `push_stopped` | guest | transactional | The guest's phone stopped taking alerts: turn them on again | yes |
| `notice_digest` | guest | transactional | The daily or weekly summary for people who chose one (locked notices still come at once) | yes |
| `payment_reminder` | guest | transactional | A signed stay is still unpaid after the reminder hours | yes |
| `balance_overdue` | guest | transactional | A stay still has money left to pay after the reminder hours: a part payment, a change or added nights | yes |
| `owner_fix_details` | owner | transactional | Staff send the owner the details to fix on their account (data checks, once a day at most) | yes (db/migrations/0088_data_checks.sql) |
| `guest_fix_details` | guest | transactional | Staff send the guest the details to fix before their stay (data checks, once a day at most) | yes (db/migrations/0088_data_checks.sql) |
| `finish_request` | customer | marketing | A form typed and not sent for an hour: one email in all to a person, with one-click unsubscribe; never to someone who unsubscribed | yes |
| `holiday_greeting` | customer | marketing | The day of a holiday, once a person: the greeting with a small code and points, with one-click unsubscribe; nothing without our mailing address, to a person who switched off "Rewards and news", or who owes money or has an open problem; owners, partners and businesses with a page get the words alone | yes (db/migrations/0200_holiday_greetings.sql, tick job greetings) |
| `dates_open` | customer | transactional | Nights a visitor asked to be told about are available again: one email, one-click stop; a signed-in guest also gets the update in the account ("Rewards and news" choice) | yes (db/migrations/0142_saved_places_dates_open.sql, tick job dates-open) |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |
| `stay_offer_ended` | guest | transactional | An offer ended with no answer: ask for a new one or pick other dates | yes |
| `security_new_sign_in` | guest | transactional | A device we have not seen before signs in to the account (never for the first device) | yes |
| `account_email_old` | guest | transactional | A guest asks for another sign-in email: a link to the address they have now | yes |
| `account_email_new` | guest | transactional | The same ask: a link to the new address; both are pressed before anything changes | yes |
| `account_merged` | guest | transactional | An Admin joined two records of one guest; goes to both addresses | yes |
| `security_email_changed` | guest | transactional | The sign-in email of an account changed; goes to the new address and the one before it | yes |
| `security_payout_changed` | owner | transactional | The bank account for an owner's payouts was saved | yes |
| `stay_offer_withdrawn` | guest | transactional | Staff took an offer back | yes |
| `guest_id_approved` | guest | transactional | Staff approved the photo ID | yes |
| `payment_etransfer_declined` | guest | transactional | Finance could not take the e-Transfer: the reason and how to send it again (urgent: texted too) | yes |
| `payment_corrected` | guest | transactional | A payment written on the stay by mistake was taken off | yes |
| `stay_payment_link` | guest | transactional | Staff send the link to pay what is open | yes |
| `owner_terms_fee` | owner | transactional | The management fee changes, or a planned change is taken back | yes |
| `owner_terms_change` | owner | transactional | An Admin published a terms update for owners, with the day it starts | yes |
| `partner_terms_change` | partner | transactional | An Admin published a terms update for partners, with the day it starts | yes |
| `stay_again` | customer | marketing | A week after check-out, to a person who agreed to our emails, once a stay and once in 60 days; nothing while Greetings is off or our mailing address is empty | yes |
| `staff_evening` | staff | staff | At the end of the day from the set hour (staff_digest_evening, 18:00 Toronto time), by role: what was done, what is left and what comes tomorrow; off until an Admin turns it on, and each person may switch theirs off | yes |
| `staff_weekly` | staff | staff | Once a week (staff_digest_weekly, Monday 08:00), by role: the last 7 days and the next 7; off until an Admin turns it on, and each person may switch theirs off | yes |
| `staff_calendar_invite` | staff | staff | A check-in visit is booked (Operations) or a staff meeting is made, changed or cancelled: the calendar file is attached; off until an Admin turns invites on | yes |
| `calendar_invite` | guest | transactional | A stay is confirmed or a check-in visit is booked, and again when it changes or is cancelled: the calendar file is attached; off until an Admin turns invites on | yes |
| `campaign_email` | customer | marketing | A campaign, newsletter or win-back email that an Admin approved after the preview and the count: only people who said yes, a daily limit, days between two; off until an Admin turns campaigns on | yes |
| `new_places` | customer | marketing | Once a week, when a new place is live and complete: to past guests and subscribers who said yes; off until an Admin turns it on | yes |
| `lead_follow_up` | customer | marketing | Sales or Guest support pick a lead who went quiet: asked once if they still need help; nothing while our mailing address is empty | yes |
| `stay_payment_plan` | guest | transactional | Staff split the price of a signed stay into parts, or change the parts or their days | yes (db/migrations/0279_pay_in_parts.sql) |
| `stay_payment_due` | guest | transactional | A part of a long stay is due in a few days; only while the setting Reminders for a stay paid in parts is on | yes (db/migrations/0279_pay_in_parts.sql) |
| `stay_payment_late` | guest | transactional | A part of a long stay was not paid on its day, once; only while the same setting is on | yes (db/migrations/0279_pay_in_parts.sql) |
| `invoice_sent` | customer | transactional | Finance sends an invoice to a person or company, or somebody orders a gift card: what it is for and how to pay, and what comes from a held deposit | yes (db/migrations/0280_invoices_gift_cards.sql) |
| `invoice_receipt` | customer | transactional | Finance records money on an invoice or a gift card order, or takes it from a held deposit | yes (db/migrations/0280_invoices_gift_cards.sql) |
| `invoice_overdue` | customer | transactional | An invoice is not paid after its due day, once; only while the setting Reminders for late invoices is on | yes (db/migrations/0280_invoices_gift_cards.sql) |
| `invoice_refund` | customer | transactional | Finance writes down money that went back on an invoice or a gift card | yes (db/migrations/0280_invoices_gift_cards.sql) |
| `gift_card` | customer | transactional | A gift card is paid: its code, to the person it is for or to the buyer, on the day the buyer picked | yes (db/migrations/0280_invoices_gift_cards.sql) |

## Gaps against the CarmaCars standard

- n/a: account_security_notice and password reset: guests have no password, they sign in by emailed link (src/server/guest.ts:7).
- `balance_overdue`: reminders on the hours in the setting `balance_reminders`, then one staff To do; stops when paid or cancelled (db/migrations/0144_card_money.sql).
- `stay_ask` (staff alert): a guest asks to change their stay (db/migrations/0145_stay_asks.sql).
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: No brand has the CarmaCars staff alert rule table (who, tier, topic, enabled) or per-role routing; staff mail goes to a generic staff list.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Done (Dec 20): `npx almash-check-notification-registry` (kit 0.42.0) fails the build when a catalogue email has no row here (REQ-030), and `db/tests/56_notification_matrix.sql` fails when a catalogued email has no recipient or channel (REQ-035).
