-- Boook's own starting data: the brand on the shared phone line, its call helper scripts, the first city and the
-- property types. Script answers read policy values from settings tokens ({{check_in_time}}), never typed numbers.
-- Greetings never name the business (the line is shared).
insert into app.brand (id, name, hours_line) values ('boook', 'Boook', null);

insert into app.city (id, name, region) values ('toronto', 'Toronto', 'Ontario');

insert into app.property_type (id, label, plural, sort) values
  ('condo', 'Condo', 'Condos', 10), ('house', 'House', 'Houses', 20), ('loft', 'Loft', 'Lofts', 30), ('townhouse', 'Townhouse', 'Townhouses', 40),
  ('studio', 'Studio', 'Studios', 50), ('penthouse', 'Penthouse', 'Penthouses', 60), ('basement-apartment', 'Basement apartment', 'Basement apartments', 70),
  ('cottage', 'Cottage', 'Cottages', 80), ('cabin', 'Cabin', 'Cabins', 90), ('chalet', 'Chalet', 'Chalets', 100), ('villa', 'Villa', 'Villas', 110), ('suite', 'Suite', 'Suites', 120);

insert into app.call_script (brand_id, kind, code, title, body) values
  ('boook', 'situation', 'availability_price', 'Availability and price', '{"steps":["Greet with your own name.","Ask which place, which dates and how many guests.","Open Calendar and check the nights are free.","Give the nightly price from the listing and say the total is confirmed in writing.","Offer to take the stay request now: name, email, dates, guests.","Say when they will hear back: {{reply_promise}}."]}'),
  ('boook', 'situation', 'request_follow_up', 'Stay request follow-up', '{"steps":["Ask for the name or the request number (BK and five digits).","Open the request and read its status.","If it needs information, ask for it now and add a note.","If it is waiting on us, say who has it and when they will hear back.","Add a note of the call on the request."]}'),
  ('boook', 'situation', 'check_in_help', 'Check-in help', '{"steps":["Ask for the name on the stay and confirm the dates.","Check-in is from {{check_in_time}} unless the request says otherwise.","Never read an address or an access code to a caller who is not the guest on the stay.","If the guest cannot get in, pass the call to Operations now and stay on the line.","Add a note of what happened."]}'),
  ('boook', 'situation', 'during_stay_issue', 'Issue during the stay', '{"steps":["Ask what happened and whether anyone is in danger. For danger, tell them to call 911 first.","Ask for the name on the stay.","Write down the issue in the guest''s words as a note.","Pass to Operations for anything in the next 24 hours.","Tell the guest who will call back and when."]}'),
  ('boook', 'situation', 'check_out_deposit', 'Check-out and deposit', '{"steps":["Check-out is by {{check_out_time}} unless the request says otherwise.","Deposit rule: {{deposit_rule}}","If they ask about a charge, take the details as a note and pass to Finance.","Do not promise a refund amount on the call."]}'),
  ('boook', 'situation', 'owner_enquiry', 'Owner enquiry', '{"steps":["Ask what they own: a property, a vehicle, or both, and where.","Ask how many listings they have: the management fee depends on the number.","Read the fee for their number from Settings, fee tiers.","Take name, email and phone and make a lead with the role set.","Say when they will hear back: {{reply_promise}}."]}'),
  ('boook', 'faq', 'check_in_times', 'What are the check-in and check-out times?', '{"a":"Check-in is from {{check_in_time}} and check-out is by {{check_out_time}}, unless your confirmation says otherwise.","keywords":["check in","check out","time","arrive","leave"]}'),
  ('boook', 'faq', 'deposit', 'Is there a damage deposit?', '{"a":"{{deposit_rule}}","keywords":["deposit","hold","damage"]}'),
  ('boook', 'faq', 'cancellation', 'What is the cancellation rule?', '{"a":"{{cancellation_rule}}","keywords":["cancel","refund","change dates"]}'),
  ('boook', 'faq', 'how_to_book', 'How do I book?', '{"a":"Pick a place, choose your dates and send a stay request. We check the calendar and reply by email. {{reply_promise}}.","keywords":["book","reserve","request"]}');

update app.schema_marker set version = 14, applied_at = now();
