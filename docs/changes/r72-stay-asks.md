# 0145: ask to stay longer, the house guide, and the owner's month

- A guest with a confirmed or current stay asks for more nights, an earlier check-in or a later check-out. The nights are checked and priced by `app.price_quote` (no second cleaning fee). Guest support or Operations approve or decline; the guest accepts; the price is added to the signed offer and paid on the same pay page. Nothing is charged by itself. An unpaid change can be taken back.
- House guide per property (`house_guide`): wifi, parking, heating, garbage day, appliances, shut-offs, nearby. The owner and staff write it. The guest reads it only while `app.checkin_details` is open; the property's code opens it only for that guest, signed in.
- Owner: a month calendar, own nights with a reason and limits (`owner_own_stay`), performance from real nights, a year summary of sent statements.
- Data checks have words for the owner and the guest, apart from the words staff read.
- Settings: `stay_asks`, `owner_own_stay`. Alert rule: `stay_ask`. Email: `stay_ask_answer`.
- Backward compatible: new tables, new nullable columns, patched functions.
- Test: db/tests/60_stay_asks.sql, db/tests/61_house_guide_owner.sql. Schema marker 0145.

## For staff
- "The guest asks for..." is answered on the stay page under Changes the guest asked for.
- Never put the wifi password in a message or a listing text. It belongs in the house guide.
