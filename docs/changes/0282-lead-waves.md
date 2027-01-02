# 0282: two waves of Sales, and a call before the first email (REQ-150)

- **Waves** (setting `lead_waves`, off). A new lead is open to one part of Sales first, and to the rest after a few minutes (10). The first wave is who has a salary or hourly pay, or who is on commission alone; with nobody in it every lead is open to all at once. Admins and Guest support never wait. `lead_wave`, `lead_opens_at`.
- The rule stands in the database: the trigger `lead_wave_guard` refuses an early owner on every way to take a lead, and only an Admin may give it to somebody early. The second wave sees the lead with no email and no phone number. `lead_waves_tell` (minute tick) tells them once when it opens.
- **Call first** (setting `call_first`, on). Sales cannot send the first email or offer to a person who left a phone number before a call is saved on the lead. A call nobody answered counts, a text does not. It does not hold for a person who wrote to us, for Guest support, for Admins or for the agents. `lead.called_at`, filled from `last_contact_at` for older leads, so nobody in the middle of a talk is stopped.
- Patched: `lead_take`, `alert_raise`, `tick_minutely`, `lead_email_send`, `d_offer_send`, `lead_outcome`, `s_leads`, `s_lead`, `s_stay`, `s_owners`.
- Undo: switch both settings off. Safe with the image before it: only functions, one column and two settings are added.
