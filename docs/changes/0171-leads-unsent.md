# 0171: leads from forms that were not sent, and the phone box (REQ-123)

- Uses the shared kit part `leads`. A name, email or phone typed into a public form and not sent becomes one lead after `leads_unsent.minutes`. Sending the form closes it.
- The phone box on the photos of a place, after the free photos, with Skip for now (setting `phone_box`). A number makes a lead.
- One email in all asks the person to finish (`finish_request`). Never to a person who unsubscribed.
- Staff take a lead, give it back and save what happened. A lead taken and left alone goes back to the list. A next try becomes a reminder.
- Admins, Sales and Guest support, on the website and in the BOOOK app.
- Settings: `leads_unsent` (private) and `phone_box` (public). What was typed is deleted after `keep_days`.
- Test: db/tests/70_leads_unsent.sql and the smoke run. Schema marker 0171.

## For staff
- **Leads** also shows people who started a form and did not send it, and numbers left on the photos.
- **Take the next free lead**, then save **What happened** after each call.
