# Change record: guests request here, businesses never get the guest (0227, REQ-140, 2026-12-26)

Before, a business page linked to the business's own website or showed its phone, and after a yes the business saw the guest's name, email and phone.

- No page, app screen, email, feed or search data gives a business's website, phone, email or street. Text a business wrote is masked.
- A request needs a phone number and what the kind needs: start time and driver age for boats and jet skis, pick-up time and area for a chauffeur. Arrival time, hours, occasion and pets are asked too.
- A business reads the dates and needs, never the guest, also after a yes. Sales gets a To do to send the guest the price and how to pay.
- A request started and not sent, and a page read for 90 seconds by someone already known, are leads. A joined business hears of them at most once a day (job supply-interest). A business that has not joined gets nothing.
- Business claim terms version 2 says the business never gets a guest's details and our team arranges each booking and payment.
- Setting supply_show_names switches business names off; look_seconds sets the length of a long look.

Known limits: photos that stand on a business's own website still load from its address; page addresses keep the name even with names off; masking cannot catch every way of writing a contact in free text. Payment for these bookings is not taken on the site: our team arranges it.

Tests: `db/tests/74_supplier_leads.sql`.
