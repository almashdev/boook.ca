// Admin settings as ordinary controls. A setting's stored value is JSON (app.setting); this file says which control each
// one gets, in plain words, and reads the form back into the same JSON shape. A setting it has no line for still gets a
// control worked out from its value, so a new one is never a box of code. Pure: the site's page, its action and the app's
// API all use it, and it is unit tested against every setting the migrations create.
import { amountText } from '@almash/kit/native-app/typing';

type Opt = readonly [string, string];
type Node = { empty?: boolean } & (
  | { t: 'switch' } | { t: 'text'; long?: boolean; as?: 'url' | 'email' } | { t: 'time' }
  | { t: 'number'; scale?: number; unit?: string; min?: number; max?: number; dec?: boolean }
  | { t: 'lines' } | { t: 'numbers' } | { t: 'checks'; options: readonly Opt[]; num?: boolean } | { t: 'select'; options: readonly Opt[] }
  | { t: 'group'; fields: Record<string, readonly [string, Node]> } | { t: 'rows'; one: string; fields: Record<string, readonly [string, Node]> });
type Line = { topic: string; label: string; help?: string; node?: Node };
export type SettingRow = { key: string; value: unknown; label: string; is_public: boolean; updated_at?: string };
/** What a save answers beside its button. */
export type SettingAnswer = { ok?: string; error?: string } | null;
/** One control. `name` is its form name; `row` is set for a cell of a list of rows. */
export type Control = { name: string; label: string; kind: 'switch' | 'text' | 'long' | 'time' | 'number' | 'money' | 'lines' | 'checks' | 'select'; value: string | boolean | string[]; unit?: string; min?: number; max?: number; dec?: boolean; empty?: boolean; options?: Array<{ value: string; label: string }>; group?: string; row?: number };
export type SettingForm = { key: string; topic: string; label: string; help: string; shown: boolean; locked: boolean; controls: Control[] };

const num = (unit?: string, min = 0, max = 100_000, more: Partial<Extract<Node, { t: 'number' }>> = {}): Node => ({ t: 'number', unit, min, max, ...more });
const money = (max = 100_000): Node => ({ t: 'number', unit: '$', scale: 100, dec: true, min: 0, max });
const pct = (max = 100): Node => num('%', 0, max, { dec: true });
const bps: Node = { t: 'number', unit: '%', scale: 100, dec: true, min: 0, max: 100 };
const on: Node = { t: 'switch' }, text: Node = { t: 'text' }, long: Node = { t: 'text', long: true }, time: Node = { t: 'time' }, url: Node = { t: 'text', as: 'url', empty: true };
const same = (...v: string[]): Opt[] => v.map((x) => [x, x[0]!.toUpperCase() + x.slice(1).replace(/_/g, ' ')] as const);
const hour = num('hour, 0 to 23', 0, 23);
const S = 'Stays and guests', M = 'Prices, deposits and fees', O = 'Owners and payouts', P = 'Partners and links', R = 'Rewards, games and tips', C = 'Leads, chat and phone', N = 'Emails, texts and alerts', T = 'Turnovers and repairs', W = 'Staff pay and targets', A = 'Accounting', G = 'Site and search';
export const TOPICS = [S, M, O, T, C, N, R, P, W, A, G, 'Other'] as const;
const s = (topic: string, label: string, node?: Node, help?: string): Line => ({ topic, label, node, help });

const PROVINCES: Opt[] = [['ON', 'Ontario'], ['QC', 'Quebec'], ['BC', 'British Columbia'], ['AB', 'Alberta'], ['MB', 'Manitoba'], ['SK', 'Saskatchewan'], ['NS', 'Nova Scotia'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'], ['PE', 'Prince Edward Island'], ['YT', 'Yukon'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut']];
export const SETTINGS: Record<string, Line> = {
  check_in_time: s(S, 'Check-in from', time, 'Used by a listing that sets no time of its own.'), check_out_time: s(S, 'Check-out by', time, 'Used by a listing that sets no time of its own.'),
  address_reveal_hours: s(S, 'Address opens before check-in', num('hours', 0, 720), 'A paid, signed guest sees the exact address and the access code from then on.'),
  checkin_soon_hours: s(S, 'Check-in reminder', num('hours before check-in', 1, 240)), self_check_in: s(S, 'Guests mark their own check-in and check-out', on, 'On their stay page.'),
  guest_id_required: s(S, 'Guests must send a photo ID', on, 'Staff approve it before the address and access code open.'), guest_id_keep_days: s(S, 'An approved ID counts for the next stays of the same guest', num('days', 0, 1095), '0 asks for it at every stay.'), id_fixes: s(S, 'What we ask a guest to fix on their ID', { t: 'rows', one: 'Fix', fields: { code: ['Code (keep as it is)', text], label: ['Reason staff pick', text], say: ['What the guest reads', long] } }), guest_id_reminder_days: s(S, 'Remind a guest who has not sent an ID', num('days before check-in', 0, 60)), guest_id_purge_days: s(S, 'Delete guest ID photos', num('days after check-out', 1, 730), 'Kept longer while a charge is open.'),
  offer_valid_hours: s(S, 'An offer stays open', num('hours', 1, 720)), offer_lead_days: s(S, 'Close a request after its offer ends', num('days', 0, 90), 'It is kept as a lead.'), pay_reminder_hours: s(S, 'Remind a guest who signed and has not paid', num('hours after signing', 0, 240), '0 sends no reminder.'), request_waiting_hours: s(S, 'Alert staff about an unanswered request', num('hours', 0, 240)),
  stay_again_days: s(S, 'Ask a guest to stay again', num('days after check-out', 0, 60), 'Only people who agreed to our emails, and only while Holiday greetings are on. 0 never asks.'),
  feed_fail_tries: s(S, 'An outside calendar counts as unread after', num('failed tries in a row', 1, 50), 'Instant bookings of that place then wait as requests until it reads again.'),
  offer_reminder_hours: s(S, 'Remind a guest before an offer ends', num('hours before it ends', 0, 240), 'Sent once. 0 sends no reminder.'), stay_asks: s(S, 'Guests ask to change a stay', { t: 'group', fields: { on: ['Guests may ask to stay longer, check in earlier or check out later', on], auto: ['Say yes to more nights at once when they are available', on], max_extra_nights: ['Most nights one ask can add', num('nights', 1, 365)], approve_hours: ['A yes stays open for', num('hours', 1, 336)], pay_hours: ['Nights the site said yes to come off when they are not paid within', num('hours', 1, 168)] } }),
  review_request_days: s(S, 'Ask for a review', num('days after check-out', 0, 60)), review_reminder_days: s(S, 'Remind once about the review', num('days after the first ask', 0, 60), '0 sends no reminder.'), review_low_rating: s(S, 'A low review alerts Guest support at', num('stars or fewer', 1, 5)), google_review_url: s(S, 'Google review link', url, 'Shown to guests who rated 4 or 5 stars. Empty hides it.'),
  sign_link_days: s(N, 'A link to sign a document works', num('days', 1, 90), 'A reminder starts it again.'), sign_reminders: s(N, 'Reminders to sign', { t: 'group', fields: { on: ['Email who has not signed yet', on], every_days: ['Days between two emails', num('days', 1, 30)], times: ['Reminders, then a To do', num('emails', 0, 8)] } }, 'For documents and for management agreements. After the last one a To do says who to call.'), sign_daily_emails: s(N, 'Emails to people who sign, for each staff member', num('a day', 1, 1000), 'An Admin has no limit.'),
  agreement_version: s(S, 'Rental agreement version', text, 'The version guests sign from now on. A new one is published on the page Agreement wording.'), view_as_minutes: s(C, 'An Admin\'s look at an account ends after', num('minutes', 1, 60), 'Read only, and kept in the log.'), cancellation_rule: s(S, 'Cancellation rule, in one sentence', { ...long, empty: true } as Node, 'Used by the call scripts and quick answers.'), deposit_rule: s(S, 'Damage deposit rule, in one sentence', { ...long, empty: true } as Node, 'Used by the call scripts and quick answers.'),
  cancellation_tiers: s(M, 'Refund when a guest cancels', { t: 'rows', one: 'Step', fields: { days_before: ['Days before check-in, at least', num('days', 0, 365)], refund_pct: ['Refund', pct()] } }, 'Read from the top: the first line that fits is used.'),
  deposit_default_cents: s(M, 'Damage deposit hold', money(20_000), 'For a listing that sets none.'), deposit_hold_hours: s(M, 'Place the deposit hold', num('hours before check-in', 0, 720)), deposit_hold_days: s(M, 'Keep the deposit hold at most', num('days after check-out', 0, 90), 'It is let go sooner when the place is fine.'), deposit_reauth_days: s(M, 'Renew a deposit hold every', num('days', 1, 30), 'So it does not lapse at the card provider.'),
  deposit_hold_tries: s(M, 'Try a refused deposit hold again', num('times', 0, 20), 'Every three hours, then every 30 minutes from an hour before check-in. The guest gets one email, not one per try. After that staff take over.'), deposit_words: s(M, 'Words that keep a deposit from going back by itself', long, 'Next to the usual damage words. Put | between two words. A person then reads the message before the hold is let go.'), balance_reminders: s(M, 'Open balance on a stay', { t: 'group', fields: { on: ['Remind the guest', on], hours: ['Hours after it opens, one a line', { t: 'numbers' }], todo_hours: ['Give staff a To do after', num('hours', 1, 720)] } }),
  pay_plan_min_nights: s(M, 'A stay may be paid in parts from', num('nights', 7, 365), 'Staff split the price on the stay.'), pay_plan_reminders: s(M, 'Reminders for a stay paid in parts', { t: 'group', fields: { on: ['Email the guest before a part is due, and once when it is late', on], days_before: ['Before the day', num('days', 0, 14)] } }, 'Payments shows who would get one. Staff get a To do for a late part either way.'),
  invoice_reminders: s(M, 'Reminders for late invoices', { t: 'group', fields: { on: ['Email one reminder', on], days_after: ['After the due day', num('days', 1, 60)] } }, 'Invoices shows how many people would get one. Staff get a To do either way.'), gift_cards: s(M, 'Gift cards', { t: 'group', fields: { on: ['Sell gift cards on the site and in the app', on], min_cents: ['Smallest amount', money(2_500)], max_cents: ['Largest amount', money(100_000)] } }, 'Paid by e-Transfer. A card starts to work when Finance records the money. Cards already sold keep working while this is off.'),
  pricing_rules_on: s(M, 'Pricing rules', on, 'Off: every price comes from the listing alone.'),
  damage_capture_limit_cents: s(M, 'Largest charge Finance takes from a deposit alone', money(), 'Above it an Admin decides.'), offer_discount_max_pct: s(M, 'Largest discount Sales and Support give alone', pct(), 'In percent of the nights. Above it an Admin sends the offer.'), refund_finance_limit_cents: s(M, 'Largest refund Finance sends alone', money(), 'Above it a second Admin approves.'), claim_reply_days: s(M, 'Days to answer a damage claim', num('days', 1, 90)), charge_answer_days: s(M, 'Days to answer a charge', num('days', 0, 60), 'Then Finance decides.'),
  late_checkout_fee_cents: s(M, 'Late check-out fee', money(5_000), '$0 turns the fee off.'), late_checkout_fee_minutes: s(M, 'Add the late fee', num('minutes after check-out time', 0, 1440)), late_checkout_grace_minutes: s(M, 'Tell a guest still in the house', num('minutes after check-out time', 0, 1440)),
  lead_time_rules: s(M, 'Price change for stays that start soon', { t: 'rows', one: 'Rule', fields: { within_days: ['Starts within', num('days', 0, 365)], pct: ['Price change', num('%', -90, 200, { dec: true })] } }, 'A minus lowers the price: -10 takes 10% off. The first line that fits is used.'),
  weekend_days: s(M, 'Weekend nights', { t: 'checks', num: true, options: [['0', 'Sunday'], ['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday']] }, 'Nights charged at the weekend price.'),
  payments_enabled: s(M, 'Guests pay on the site', on, 'Off: staff confirm stays that are paid another way.'), etransfer_email: s(M, 'e-Transfer email', { t: 'text', as: 'email', empty: true }, 'Shown on an offer while card payments are off.'),
  fee_notice_days: s(O, 'Notice before a management fee changes', num('days', 1, 180), 'The day the form suggests.'),
  fee_tiers: s(O, 'Management fee by number of listings', { t: 'rows', one: 'Step', fields: { from: ['From', num('listings', 1, 1000)], to: ['To (empty: and up)', { ...num('listings', 1, 1000), empty: true } as Node], pct: ['Fee', pct()] } }), owner_fee_pct: s(O, 'One management fee for every owner', { ...pct(), empty: true } as Node, 'Empty: the steps by number of listings are used.'),
  owner_cleaning_fee_to: s(O, 'Who keeps the cleaning fee', { t: 'select', options: [['boook', 'BOOOK (it pays the crew)'], ['owner', 'The owner']] }), owner_damage_to_owner: s(O, 'Pass damage charges on to the owner', on, 'What is taken from the deposit for damage goes to the owner in full.'), owner_expense_limit_cents: s(O, 'Buy for a property without asking', money(), 'The largest single repair or supply. Above it the owner is asked first.'),
  owner_doc_expiry_days: s(O, 'Ask for a new owner file before the old one ends', num('days', 0, 365), 'A To do for the team: ownership papers, insurance and licences with an end day.'),
  owner_statement_day: s(O, 'Draft the owner statements on', num('day of the month', 1, 28)), owner_payout_days: s(O, 'Pay owners within', num('days of the statement', 1, 60), 'The agreement says the same number.'), owner_payout_hold_days: s(O, 'Wait before a payout is sent', num('days after Finance approves', 0, 30)), owner_short_notice_days: s(O, 'Short notice for an owner', num('days before check-in, or fewer', 0, 30), 'They get a text as well as the email.'),
  owner_own_stay: s(O, 'Owner\'s own nights', { t: 'group', fields: { on: ['Owners may keep nights for themselves', on], max_nights: ['Most nights at a time', num('nights', 1, 365)], max_per_year: ['Most nights in a calendar year (empty: no limit)', { ...num('nights', 1, 366), empty: true } as Node] } }),
  listing_min_photos: s(O, 'Photos a property needs', num('photos', 0, 50), 'Before it can go to review and go live.'),
  turnover_min_photos: s(T, 'Photos a turnover needs', num('photos', 0, 30), 'Before the crew can mark it done.'), turnover_checklist: s(T, 'Turnover checklist', { t: 'lines' }, 'For a listing that sets none. One line each.'),
  turnover_checks: s(T, 'Checklist lines that propose a charge', { t: 'rows', one: 'Line', fields: { item: ['Checklist line', text], charge: ['Charge when it is a No', { t: 'select', options: [['keys', 'Keys not returned'], ['smoking', 'Smoking'], ['party', 'Party or event'], ['cleaning', 'Extra cleaning'], ['damage', 'Damage'], ['guests', 'Unauthorised guests'], ['late_check_out', 'Overstay'], ['other', 'Something else']] }] } }), maintenance_ahead_days: s(T, 'Give Operations a maintenance To do', num('days before it is due', 0, 90)),
  turnover_buffer_nights: s(T, 'Nights kept for cleaning between two stays', num('nights', 0, 7), 'No guest can take them. 0 keeps none: the next guest arrives on the day the last one leaves. An Admin can let one stay use them, with a reason. Outside calendars are not told about these nights.'),
  turnover_default_minutes: s(T, 'Time planned for a turnover', num('minutes', 15, 1440), 'Used until a turnover of that place has been timed.'), crew_day_minutes: s(T, 'Work one crew member can do in a day', num('minutes', 60, 1440), 'The crew plan warns above it.'),
  photo_standard: s(T, 'Listing photo look', { t: 'group', fields: { on: ['Bring photos to one size and look', on], width: ['Width', num('pixels', 600, 4000)], height: ['Height', num('pixels', 400, 4000)], quality: ['Picture quality', num('of 100', 40, 100)], cover: ['Pick the cover by itself until a person chooses one', on] } }, 'Colour and light are levelled and the location data is removed.'), drive_import: s(T, 'Photo import from Drive', { t: 'group', fields: { on: ['Import is on', on], max_photos: ['Most photos in one import', num('photos', 1, 200)] } }),
  untaken_alert_minutes: s(C, 'Alert again while nobody took a request or a lead', num('minutes', 0, 720), '08:00 to 21:00. The wait doubles each time, four times at most. 0 sends one alert only.'),
  hot_lead_score: s(C, 'A lead is hot from', num('heat, of 100', 0, 100), 'It raises an alert, also when the person is on the site again. 0 never does.'),
  lead_waves: s(C, 'New leads go to one part of Sales first', { t: 'group', fields: { on: ['Use two waves', on], first: ['First wave', { t: 'select', options: [['salary', 'Sales staff on a salary or hourly pay'], ['commission', 'Sales staff on commission only']] }], minutes: ['It opens to the others after', num('minutes', 1, 240)] } }, 'Who is in it comes from the pay set for each person. With nobody in the first wave, every lead is open to everybody at once.'),
  call_first: s(C, 'Sales call before the first email', on, 'When the person left a phone number. A call nobody answered counts. Guest support and Admins may always write.'),
  call_booking: s(C, 'Owners and partners pick a time for a call', { t: 'group', fields: { on: ['Booked calls are on', on], minutes: ['A call takes', num('minutes', 10, 120)], notice_hours: ['First time that can be booked', num('hours from now', 0, 168)], days_ahead: ['Last day that can be booked', num('days from now', 1, 60)], at_once: ['Calls at the same time', num('calls', 1, 20)], remind_hours: ['Reminder email', num('hours before the call', 0, 72)] } }, 'They get a link after their form, and staff can send it from a lead. 0 hours sends no reminder.'),
  call_hours: s(C, 'Weekly hours for booked calls', { t: 'rows', one: 'Line', fields: { day: ['Day', { t: 'select', options: [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['0', 'Sunday']] }], from: ['From', time], until: ['Until', time] } }, 'Toronto time. Empty both times to take a line away.'),
  whatsapp_on: s(C, 'WhatsApp buttons', on, 'On only when the shared number is on WhatsApp. Off: people see Call and Text.'),
  phone_step_texts: s(C, 'Follow up by text with people who left only a phone number', on, 'Four tries over a week. Off: each try is a To do to call. On: a try is a text while the shared line can send it.'),
  partner_leads: s(P, 'Partners hand in property owners', { t: 'group', fields: { on: ['The form is on their partner page', on], per_day: ['Most from one partner', num('a day', 1, 200)] } }, 'Only a partner who signed the agreement. The fee is recorded, and Finance sends it by hand.'),
  lead_text_daily: s(C, 'Text people who left only a phone number', num('texts a day at most', 0, 200), 'One text that we have their number, while texts are on. 0 sends none.'),
  lead_hold_minutes: s(C, 'Hold a lead for the person who opened it', num('minutes', 0, 1440)), lead_unassigned_minutes: s(C, 'Alert about a lead with no owner', num('minutes', 1, 1440)), abandoned_request_minutes: s(C, 'Tell Sales about dates picked and not sent', num('minutes after the visitor stops', 0, 1440), 'Sales get a To do. The visitor is not emailed. 0 turns it off.'), chat_on: s(C, 'Chat box on the site', on), chat_idle_close_hours: s(C, 'Close a quiet chat after', num('hours', 1, 720)), chat_email_gap_minutes: s(C, 'One email per chat at most every', num('minutes', 0, 1440)),
  chat_again_minutes: s(C, 'Tell the team again about an unanswered chat every', num('minutes', 0, 1440), '08:00 to 22:00, until somebody answers. 0 turns it off.'), chat_holding_minutes: s(C, 'Tell the person we still have their message after', num('minutes', 0, 1440), 'Once for each message. 0 turns it off.'),
  leads_unsent: s(C, 'Forms typed and not sent', { t: 'group', fields: { on: ['Keep the contact a person typed and make it a lead', on], minutes: ['It is a lead when nothing was sent for', num('minutes', 5, 1440)], email_on: ['Send one email to finish the form', on], email_minutes: ['Send it after', num('minutes', 15, 2880)], look_seconds: ['A person we can reach who stays on one listing this long is a lead', num('seconds', 20, 900)],
    follow_minutes: ['Open a To do when nobody made contact in', num('minutes', 5, 10_080)], claim_minutes: ['A lead somebody took is available again without contact after', num('minutes, 0 is never', 0, 1440)], keep_days: ['Delete what was typed after', num('days', 7, 730)] } }, 'One email in all to a person, never to someone who unsubscribed.'),
  phone_box: s(C, 'Ask for a mobile number on the photos', { t: 'group', fields: { photos: ['Ask before the other photos', on], free: ['Photos anyone sees', num('photos', 1, 30)], skip: ['Offer Skip for now', on] } }, 'A place with only the free photos never asks. Signed-in people are never asked.'),
  assistant: s(C, 'Staff assistant', { t: 'group', fields: { on: ['The assistant is on', on], per_day: ['Questions one person may ask', num('a day', 1, 1000)] } }), phone_e164: s(C, 'Shared phone line', { ...text, empty: true } as Node, 'The line is shared by every Almash business and is set at the hub.'), text_signer: s(C, 'Texts are signed', text), reply_promise: s(C, 'Reply promise', text, 'Shown on the contact page, forms, chat and emails. Name a time only when the team keeps it every day.'),
  stuck_help: s(C, 'Help offered to a person who is stuck', { t: 'group', fields: { on: ['Offer the guide', on], idle_minutes: ['Busy on a page with nothing saved', num('minutes', 1, 60)], errors: ['Form errors before it is offered', num('errors', 1, 20)] } }),
  staff_notify_roles: s(N, 'Emailed about a new request or enquiry', { t: 'checks', options: same('admin', 'guest_support', 'sales', 'operations', 'finance') }), notify_digest_hour: s(N, 'Daily and weekly summaries go out at', hour, 'Toronto time.'), staff_digest: s(N, 'Daily summary email for staff', { t: 'group', fields: { on: ['Send it', on], hour: ['Goes out at', hour] } }, 'Toronto time. Each person can switch theirs off.'), staff_digest_evening: s(N, 'End of day email for staff', { t: 'group', fields: { on: ['Send it', on], hour: ['Goes out at', hour] } }, 'Toronto time. Each person can switch theirs off.'),
  staff_digest_weekly: s(N, 'Weekly email for staff', { t: 'group', fields: { on: ['Send it', on], weekday: ['Day, 1 is Monday', num('1 to 7', 1, 7)], hour: ['Goes out at', hour] } }, 'Toronto time. Each person can switch theirs off.'),
  calendar_invites: s(N, 'Calendar invites by email', { t: 'group', fields: { on: ['Send them', on] } }, 'For a confirmed stay, a check-in visit and a staff meeting. Off: no new invite goes out. A change or a cancellation of one already sent still does.'),
  marketing_sends: s(N, 'Email campaigns', { t: 'group', fields: { on: ['Campaigns are on', on], daily: ['Most emails', num('a day', 1, 5000)], gap_days: ['Between two marketing emails to one person', num('days', 1, 90)], quiet_days: ['A guest counts as quiet', num('days after the last stay', 30, 730)] } }, 'Each one is approved by an Admin on the Email campaigns page. Only people who said yes get them.'),
  new_places_digest: s(N, 'Weekly email about new places', { t: 'group', fields: { on: ['Send it', on], weekday: ['Day, 1 is Monday', num('1 to 7', 1, 7)], hour: ['Goes out from', num('hour, 9 to 17', 9, 17)] } }, 'To past guests and subscribers who said yes, and only when a new place is live and complete.'),
  push_night: s(N, 'Phone alerts that can wait stay silent', { t: 'group', fields: { from: ['From', hour], until: ['Until', hour] } }, 'Toronto time. Bookings, money and answers to a message always come at once. The same hour twice turns it off.'), marketing_quiet: s(N, 'Hold marketing emails at night', { t: 'group', fields: { from: ['From', hour], until: ['Until', hour] } }),
  notice_texts: s(N, 'Texts for urgent notices', { t: 'group', fields: { enabled: ['Texts are on', on], per_day: ['Most to one person', num('a day', 0, 20)] } }), ses_daily_cap: s(N, 'Emails a day, main provider', num('emails', 0, 1_000_000)), resend_daily_cap: s(N, 'Emails a day, second provider', num('emails', 0, 1_000_000)), data_check_later_hours: s(N, 'Remind me later closes a data check for', num('hours', 1, 720)),
  rewards: s(R, 'BOOOK Rewards', { t: 'group', fields: { on: ['Rewards are on', on], points_per_dollar: ['Points for each dollar of nights', num('points', 0, 100, { dec: true })], cents_per_100_points: ['Value of 100 points', money(100)], min_redeem: ['Smallest redeem', num('points', 1, 1_000_000)], code_days: ['A code is valid', num('days', 1, 730)], expire_months: ['Points last', num('months', 1, 120)], expire_notice_days: ['Tell the guest before points end', num('days', 0, 120)], black_credit_cents: ['Black tier credit each year', money(10_000)], holidays: ['Holidays, month and day (12-25), one a line', { t: 'lines' }] } }),
  birthday_credit: s(R, 'Birthday credit', { t: 'group', fields: { on: ['Send a birthday credit', on], cents: ['Credit', money(1_000)], days: ['Valid', num('days', 1, 365)] } }), tips: s(R, 'Tips for the cleaner', { t: 'group', fields: { on: ['Guests may leave a tip', on], choices: ['Buttons, in percent, one a line', { t: 'numbers' }], max_cents: ['Largest tip', money(10_000)], days: ['May be left', num('days after check-out', 1, 90)], sales_pct: ['Salesperson\'s share', pct()] } }),
  game_enabled: s(R, 'Prize game on the site', on), game_trigger_seconds: s(R, 'Offer the game after', num('seconds on the site', 0, 600)), game_code_days: s(R, 'A prize code is valid', num('days', 1, 365)), game_kinds: s(R, 'Games shown in turn', { t: 'checks', options: same('wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'jar') }),
  referral_cookie_days: s(P, 'Remember a referral link', num('days', 1, 365)), partner_guest_pct: s(P, 'Partner\'s share of a referred guest\'s nights', pct()), partner_owner_bounty_cents: s(P, 'Partner\'s reward for a new owner', money(), 'Earned when the owner\'s first property goes live.'),
  partner_boats_url: s(P, 'Boats link', url, 'A full https address. Empty: our own services page.'), partner_cars_url: s(P, 'Cars link', url, 'A full https address. Empty: our own services page.'), partner_chauffeur_url: s(P, 'Chauffeur link', url, 'A full https address. Empty: our own services page.'),
  supply_on: s(P, 'Local businesses on the site', on, 'Stays, boats and chauffeurs of other businesses.'), supply_answer_hours: s(P, 'A business answers a request within', num('hours', 1, 240), 'Then we ask a similar one nearby.'), supply_ask_max: s(P, 'Ask at most', num('businesses for one request', 1, 20)),
  supply_site_photos: s(P, 'Show the photos of a business\'s own website', on, 'Read from its website and shown from ours, with a credit, until it adds its own.'), supply_invites_on: s(P, 'Email businesses an invitation to claim their page', on, 'Off sends nothing. On, they wait until Amazon tells this site about bounces and complaints.'), supply_invite_daily: s(P, 'Most invitations a day', num('emails', 0, 1000), '25 on the first day, then 50, 100 and 200, up to this. They stop themselves when too many bounce or are marked as spam.'), supply_reader: s(P, 'Website reader number', num('', 1, 1000), 'One higher reads every business website again, once.'), supply_mail_from: s(P, 'Invitations are sent from', text, 'Its own subdomain, so a problem there does not hurt booking emails.'),
  supply_invites_stopped_at: s(N, 'Invitations last stopped themselves', { ...text, empty: true } as Node, 'The site writes this itself. After you switch them on again, older bounces and complaints no longer count.'),
  mail_events_at: s(N, 'Amazon\'s bounce and complaint reports last arrived', { ...text, empty: true } as Node, 'The site writes this itself. Empty: they have never arrived, and no invitation goes out.'),
  supply_invite_regions: s(P, 'Provinces that get invitations', { t: 'checks', options: PROVINCES }), supply_mail_address: s(P, 'Our mailing address in marketing emails', { ...text, empty: true } as Node, 'The law needs one. No invitation and no holiday greeting goes out without it.'),
  supply_request_mail_on: s(P, 'Email a business when a visitor asks it for dates', on, 'A business with no account, at an address shown on its own website. The visitor\'s contact details are never sent.'), supply_request_mail_daily: s(P, 'Most request emails a day', num('emails', 1, 1000), 'For all businesses together. Over it, staff get a To do to call.'),
  supply_show_names: s(P, 'Show the names of local businesses', on, 'Off: guests see the kind of place and the town until the business answers.'),
  supply_claim_on: s(P, 'Owners can claim their business page', on, 'Off: the page asks them to write to us.'), supply_claim_remind_days: s(P, 'Remind about an unfinished claim', text, 'Days after the first email, with a comma between them. After the last one staff get a To do.'), supply_claim_end_days: s(P, 'An unfinished claim ends after', num('days', 7, 90)),
  supply_claim_link_days: s(P, 'A claim link works for', num('days', 1, 14)), supply_claim_team_link_days: s(P, 'A claim link works for, after staff checked the business', num('days', 1, 30)),
  commission_rules: s(W, 'Sales commission', { t: 'group', fields: { sales_low_bps: ['Share of a stay\'s nights, first step', bps], mid_nights: ['Second step from', num('nights in the month', 1, 10_000)], sales_mid_bps: ['Share at the second step', bps], high_nights: ['Top step from', num('nights in the month', 1, 10_000)], sales_high_bps: ['Share at the top step', bps] } }),
  kpi_targets: s(W, 'Weekly targets', { t: 'group', fields: { first_reply_minutes: ['Answer a chat within', num('minutes', 1, 1440)], rate_pct: ['Chats answered in time', pct()], sales_offers_week: ['Sales: offers', num('a week')], support_requests_week: ['Guest support: requests answered', num('a week')], support_conversations_week: ['Guest support: conversations', num('a week')], ops_on_time_pct: ['Operations: turnovers on time', pct()], ops_maintenance_week: ['Operations: maintenance jobs', num('a week')], crew_turnovers_week: ['Crew: turnovers', num('a week')], finance_review_hours: ['Finance: review within', num('hours', 1, 720)], finance_statement_day: ['Finance: statements out by', num('day of the month', 1, 28)] } }),
  payroll_currency: s(W, 'Payroll currency', { t: 'select', options: [['USD', 'US dollars (USD)'], ['CAD', 'Canadian dollars (CAD)']] }, 'Unless a person has their own.'), payroll_period_days: s(W, 'Pay period', num('days', 1, 31)),
  ledger_on: s(A, 'Post every money event to the books', on), ledger_statement_on: s(A, 'Send Finance the monthly statement', on, 'On the 1st.'), ledger_card_fee_bps: s(A, 'Card fee booked on each payment', bps), ledger_card_fee_cents: s(A, 'Fixed card fee on each payment', money(100)), company_statement_day: s(A, 'Draft the company statement on', num('day of the month', 1, 28)),
  slow_page_seconds: s(G, 'A staff page is slow from', num('seconds', 1, 60), 'Each morning one To do for Admin names the slowest pages of the day before.'), slow_page_openings: s(G, 'A slow page counts from', num('openings a day', 1, 1000)),
  brand_name: s(G, 'Brand name', text), contact_email: s(G, 'Public email', { t: 'text', as: 'email' }), site_origin: s(G, 'Site address used in texts', { t: 'text', as: 'url' }), samples_visible: s(G, 'Show sample listings', on, 'Labelled as samples, until real ones are loaded.'),
  categories: s(G, 'Marketplace categories, in order', { t: 'rows', one: 'Category', fields: { id: ['Code (keep as it is)', text], label: ['Name', text] } }),
  calculator: s(G, 'Income calculator', { t: 'group', fields: { property: ['Property', { t: 'group', fields: { rate: ['Nightly price at the start', num('$')], rate_min: ['Lowest price', num('$')], rate_max: ['Highest price', num('$')], occupancy: ['Occupancy at the start', pct()], occupancy_min: ['Lowest occupancy', pct()], occupancy_max: ['Highest occupancy', pct()], average_stay: ['Average stay', num('nights', 0.5, 365, { dec: true })], cleaning_fee: ['Cleaning fee', num('$')] } }], vehicle: ['Vehicle', { t: 'group', fields: { rate: ['Daily price at the start', num('$')], rate_min: ['Lowest price', num('$')], rate_max: ['Highest price', num('$')], days: ['Days rented at the start', num('days a month', 0, 31)], days_max: ['Most days', num('days a month', 1, 31)], insurance: ['Insurance', num('$ a month')] } }] } }),
  address_db_cap_mb: s(G, 'The address list stops growing when the database reaches', num('MB', 500, 100_000), 'The list of Canadian addresses is open data kept in our own database.'),
  search_scope: s(G, 'Pages open to search', { t: 'select', options: [['core', 'Launch pages'], ['full', 'Every page']] }), gsc_sync_on: s(G, 'Read Search Console once a day', on), gsc_inspect_max: s(G, 'Pages inspected in Search Console', num('a day', 0, 2000)),
  social: s(G, 'Social plan', { t: 'group', fields: { on: ['Write next month\'s plan', on], channels: ['Channels', { t: 'checks', options: [['instagram', 'Instagram'], ['tiktok', 'TikTok'], ['facebook', 'Facebook'], ['x', 'X'], ['linkedin', 'LinkedIn']] }], per_channel: ['Posts for each channel', num('a month', 1, 60)] } }), app_attest: s(G, 'Check that the app is genuine', { t: 'select', options: [['auto', 'On the live site only'], ['on', 'Always'], ['off', 'Never']] })
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const plain = (k: string) => { const w = k.replace(/_(cents|bps)$/, '').replace(/_/g, ' '); return w[0]!.toUpperCase() + w.slice(1); };
/** The control for a value nobody described: worked out from what it holds. */
function infer(key: string, v: unknown): Node {
  if (typeof v === 'boolean') return on;
  if (typeof v === 'number') return /(^|_)cents(_|$)/.test(key) ? money(1_000_000) : /_bps$/.test(key) ? bps : { t: 'number', min: -1_000_000, max: 1_000_000, dec: true };
  if (Array.isArray(v)) {
    if (v.length && v.every(isObj)) return { t: 'rows', one: 'Line', fields: Object.fromEntries(Object.entries(v[0] as object).map(([k, x]) => [k, [plain(k), infer(k, x)] as const])) };
    return v.length && v.every((x) => typeof x === 'number') ? { t: 'numbers' } : { t: 'lines' };
  }
  if (isObj(v)) return { t: 'group', fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, [plain(k), infer(k, x)] as const])) };
  if (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return time;
  return { t: 'text', empty: v === null || v === '', long: typeof v === 'string' && v.length > 80 };
}
/** The described node, plus any key the stored object has that the description does not name. */
function nodeOf(row: SettingRow): Node {
  const node = SETTINGS[row.key]?.node ?? infer(row.key, row.value);
  if (node.t !== 'group' || !isObj(row.value)) return node;
  const extra = Object.entries(row.value).filter(([k]) => !(k in node.fields));
  return extra.length ? { ...node, fields: { ...node.fields, ...Object.fromEntries(extra.map(([k, x]) => [k, [plain(k), infer(k, x)] as const])) } } : node;
}
const SPARE = 2;
function controls(node: Node, v: unknown, name: string, label: string, group?: string, row?: number): Control[] {
  const at = { name, label, ...(group ? { group } : {}), ...(row !== undefined ? { row } : {}), ...(node.empty ? { empty: true } : {}) };
  switch (node.t) {
    case 'switch': return [{ ...at, kind: 'switch', value: v === true }];
    case 'text': return [{ ...at, kind: node.long ? 'long' : 'text', value: v == null ? '' : String(v) }];
    case 'time': return [{ ...at, kind: 'time', value: v == null ? '' : String(v) }];
    case 'number': { const { unit, min, max, dec } = node;
      return [{ ...at, kind: unit === '$' ? 'money' : 'number', value: typeof v === 'number' ? (node.scale && unit === '$' ? (v / node.scale).toFixed(2) : String(v / (node.scale ?? 1))) : '', unit, min, max, ...(dec ? { dec } : {}) }]; }
    case 'lines': case 'numbers': return [{ ...at, kind: 'lines', value: Array.isArray(v) ? v.join('\n') : '' }];
    case 'select': return [{ ...at, kind: 'select', value: v == null ? '' : String(v), options: withOwn(node.options, v == null ? [] : [v]) }];
    case 'checks': return [{ ...at, kind: 'checks', value: Array.isArray(v) ? v.map(String) : [], options: withOwn(node.options, Array.isArray(v) ? v : []) }];
    case 'group': return Object.entries(node.fields).flatMap(([k, [l, n]]) => controls(n, isObj(v) ? v[k] : undefined, `${name}.${k}`, l, n.t === 'group' ? l : group));
    case 'rows': { const list = Array.isArray(v) ? v : [];
      return Array.from({ length: list.length + SPARE }, (_, i) => Object.entries(node.fields).flatMap(([k, [l, n]]) => controls(n, isObj(list[i]) ? (list[i] as Record<string, unknown>)[k] : undefined, `${name}.${i}.${k}`, l, i < list.length ? `${node.one} ${i + 1}` : `Add a ${node.one.toLowerCase()}`, i))).flat(); }
  }
}
/** A stored choice this list does not name is kept as a choice, so saving never loses it. */
const withOwn = (o: readonly Opt[], v: unknown[]) => [...o.map(([value, label]) => ({ value, label })), ...v.map(String).filter((x) => !o.some(([y]) => y === x)).map((x) => ({ value: x, label: x }))];

/** The form of one setting: its topic, plain label, help and controls. */
export function settingForm(row: SettingRow): SettingForm {
  const d = SETTINGS[row.key], label = d?.label ?? row.label;
  return { key: row.key, topic: d?.topic ?? 'Other', label, help: d?.help ?? '', shown: row.is_public, locked: row.key === 'phone_e164' || row.key === 'agreement_version', controls: controls(nodeOf(row), row.value, 'v', label) };
}

export type Sent = (name: string) => string | string[] | boolean | null | undefined;
class Wrong extends Error {}
const one = (x: ReturnType<Sent>): string => (Array.isArray(x) ? String(x[0] ?? '') : x == null || typeof x === 'boolean' ? '' : String(x)).trim();
const lines = (x: ReturnType<Sent>): string[] => one(x).split(/\r?\n/).map((y) => y.trim()).filter(Boolean);
function toNumber(raw: string, label: string, n: Extract<Node, { t: 'number' }>): number {
  const x = Number(amountText(raw.replace('%', '')));
  if (!raw || !Number.isFinite(x)) throw new Wrong(`${label}: write a number.`);
  if (!n.dec && !Number.isInteger(x)) throw new Wrong(`${label}: write a whole number.`);
  const say = (y: number) => `${n.unit === '$' ? '$' : ''}${y.toLocaleString('en-CA')}`;
  if (n.min !== undefined && x < n.min) throw new Wrong(`${label}: ${say(n.min)} or more.`);
  if (n.max !== undefined && x > n.max) throw new Wrong(`${label}: ${say(n.max)} or less.`);
  return n.scale ? Math.round(x * n.scale) : x;
}
function read(node: Node, name: string, label: string, sent: Sent, was: unknown): unknown {
  const raw = sent(name);
  switch (node.t) {
    case 'switch': return raw === true || one(raw) === 'on' || one(raw) === 'true';
    case 'number': { const x = one(raw); if (!x && node.empty) return null; return toNumber(x, label, node); }
    case 'time': { const x = one(raw); if (!x && node.empty) return null; const m = /^([01]?\d|2[0-3]):([0-5]\d)/.exec(x); if (!m) throw new Wrong(`${label}: choose a time.`); return `${m[1]!.padStart(2, '0')}:${m[2]}`; }
    case 'text': { const x = one(raw);
      if (!x) { if (node.empty) return was === null ? null : ''; throw new Wrong(`${label}: write something.`); }
      if (node.as === 'url' && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(x)) throw new Wrong(`${label}: write a full address that starts with https://.`);
      if (node.as === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) throw new Wrong(`${label}: write a full email address.`);
      return x; }
    case 'lines': return lines(raw);
    case 'numbers': return lines(raw).map((x) => toNumber(x, label, { t: 'number', dec: true }));
    case 'select': { const x = one(raw); if (!withOwn(node.options, was == null ? [] : [was]).some((o) => o.value === x)) throw new Wrong(`${label}: choose one.`); return x; }
    case 'checks': { const got = Array.isArray(raw) ? raw.map(String) : one(raw) ? [one(raw)] : [], may = withOwn(node.options, Array.isArray(was) ? was : []).map((o) => o.value);
      const kept = may.filter((x) => got.includes(x)); return node.num ? kept.map(Number) : kept; }
    case 'group': { const base = isObj(was) ? was : {};
      return { ...base, ...Object.fromEntries(Object.entries(node.fields).map(([k, [l, n]]) => [k, read(n, `${name}.${k}`, l, sent, base[k])])) }; }
    case 'rows': { const list = Array.isArray(was) ? was : [], out: unknown[] = [];
      for (let i = 0; i < list.length + SPARE; i++) {
        const cells = Object.entries(node.fields);
        // a line whose typed boxes are all empty is taken away (or was never filled)
        if (cells.every(([k, [, n]]) => n.t === 'select' || n.t === 'switch' || !one(sent(`${name}.${i}.${k}`)))) continue;
        const base = isObj(list[i]) ? (list[i] as Record<string, unknown>) : {};
        out.push({ ...base, ...Object.fromEntries(cells.map(([k, [l, n]]) => [k, read(n, `${name}.${i}.${k}`, `${node.one} ${i + 1}, ${l.toLowerCase()}`, sent, base[k])])) });
      }
      return out; }
  }
}
/** What was sent, as the JSON the setting stores, or the one thing to fix in plain words. */
export function readSetting(row: SettingRow, sent: Sent): { value: unknown } | { error: string } {
  const label = SETTINGS[row.key]?.label ?? row.label;
  try { return { value: read(nodeOf(row), 'v', label, sent, row.value) }; } catch (e) { if (e instanceof Wrong) return { error: e.message.startsWith(label) ? e.message : `${label}. ${e.message}` }; throw e; }
}
