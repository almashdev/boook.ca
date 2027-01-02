// The owner and the partner: a property, its photos and their edits, the bank account, the agreement, a statement.
export default ({ flow, eq, sql, w }) => {
  const mail = 'olga.newowner@example.test'; let id, me;
  flow('a visitor asks to list a property', async (open) => {
    const v = await open('visitor', '/list-your-property');
    await v.type('Full name', 'Olga Newowner'); await v.type('Email', mail); await v.type('Phone (optional)', '+14165550181'); await v.type('Tell us about the property', 'A two bedroom condo by the lake.');
    await v.tap('Apply to list my property'); await v.sees(/thank|received|soon/i); await v.shot('owner-1-applied');
  });
  flow('a visitor asks to be a partner', async (open) => {
    const v = await open('visitor', '/partners');
    await v.type('Full name', 'Pia Newpartner'); await v.type('Email', 'pia.newpartner@example.test'); await v.type('What you do (agent, cleaner, concierge, host)', 'Agent'); await v.shot('partner-0-form');
    await v.tap('Apply to be a partner'); await v.sees('Thank you, we have your application.'); await v.shot('partner-0-applied');
    eq('application', sql("select count(*) from app.lead where email = 'pia.newpartner@example.test'"), 1);
  });
  flow('a visitor chats', async (open) => {
    const v = await open('visitor', '/book');
    await v.tap('Chat'); await v.sees('Chat with BOOOK'); await v.sees('Is there parking?'); await v.shot('chat-0-open');
    await v.tap('Is there parking?'); await v.tap('Allow and send'); await v.sees('Places with parking list it under Amenities'); await v.shot('chat-1-answered');
    await v.tap('Talk to a person'); await v.sees('A team member will join soon.');
    await v.type('Your message', 'Is the lake warm enough to swim in June'); await v.tap('Send'); await v.sees('Is the lake warm enough');
    await v.type('Your email, in case we get cut off', 'vera.chat@example.test'); await v.tap('Save'); await v.sees('My email is vera.chat@example.test'); await v.shot('chat-2-waiting');
    eq('chat in the Inbox', sql("select status || ' ' || (select count(*) from app.chat_message m where m.thread_id = t.id and m.author = 'guest') from app.chat_thread t where email = 'vera.chat@example.test'"), 'waiting 4');
  });
  flow('owner adds a property', async (open) => {
    me = w.store('owner');
    const o = await open('owner', '/owner/properties/new', me);
    await o.tap('Start this property'); await o.type('Street address, with the unit number', `${Date.now() % 9000} Example Street Unit 4`);
    await o.tap('Loft'); await o.shot('owner-2-new'); await o.tap('Start this property'); await o.sees('Before it goes live');
    id = sql('select id from app.listing where owner_id is not null order by created_at desc limit 1');
    await o.type('Title', 'Bright loft near the park'); await o.type('Description (what guests read, 80 characters or more)', 'A bright loft with tall windows, a full kitchen, a quiet desk and a park at the end of the street.');
    for (const [k, v] of [['Bedrooms', 1], ['Beds', 1], ['Bathrooms', 1], ['Sleeps', 2], ['Nightly price you suggest ($)', 180], ['Lowest nightly price ($)', 300], ['Highest nightly price ($)', 200]]) await o.type(k, v);
    await o.tap('Save details'); await o.shot('owner-3-price-order');
    await o.type('Lowest nightly price ($)', 150); await o.type('Highest nightly price ($)', 260); await o.tap('Save details'); await o.sees('Saved.');
    eq('title', sql(`select title from app.listing where id = '${id}'`), 'Bright loft near the park');
  });
  flow('owner adds photos and edits one', async (open) => {
    const o = await open('owner', `/owner/properties/${id}`, me); const edit = () => sql(`select coalesce(edit_key, '') from app.listing_photo where listing_id = '${id}' order by sort limit 1`);
    for (let i = 0; i < 3; i++) await o.after('Add photos', 'Choose photos');
    await o.page.waitForTimeout(3000); await o.shot('owner-4-photos');
    eq('photos', sql(`select count(*) from app.listing_photo where listing_id = '${id}'`), 6);
    await o.tap('Edit');
    for (const x of ['Turn right', 'Crop, keep centre', 'Brighten']) { const was = edit(); await o.tap(x); await o.sees('Saved.'); if (edit() === was) throw new Error(`${x} changed nothing`); }
    await o.shot('owner-5-edited'); await o.tap('Undo edit'); eq('edit', edit(), ''); await o.shot('owner-6-undone');
    await o.tap('Make cover'); await o.last('Remove'); await o.yes('Remove'); await o.sees('Removed.');
    eq('photos', sql(`select count(*) from app.listing_photo where listing_id = '${id}'`), 5);
  });
  flow('owner sends the property for review', async (open) => {
    const o = await open('owner', `/owner/properties/${id}`, me);
    await o.tap('Send for review'); await o.shot('owner-7-review'); eq('review', sql(`select review from app.listing where id = '${id}'`), 'submitted');
  });
  flow('operations edits a photo and publishes the property', async (open) => {
    const s = await open('operations', `/staff/owners/listing/${id}`); await s.shot('staff-7-listing');
    await s.tap(/^Edit photo: Photo 1/); await s.tap('Turn left'); await s.last('Edit photo'); await s.sees('Done.'); await s.shot('staff-8-photo-edited');
    await s.tap(/^Undo edit: Photo 1/); await s.tap('Publish it'); await s.last('Publish it'); await s.shot('staff-9-published');
  });
  flow('owner signs the agreement', async (open) => {
    const token = sql(`select token from app.party_agreement where status = 'sent' and owner_id is not null order by sent_at desc limit 1`); if (!token) { console.log('      (already signed in this database)'); return; }
    const o = await open('owner', `/owner/agreements/${token}`, me);
    await o.tap('Sign the agreement'); await o.shot('owner-8-sign-missing');
    await o.tick(/I have read this agreement/); await o.type('Your full name', 'Olga Owner'); await o.sign(); await o.tap('Sign the agreement'); await o.sees(/Signed\. Your copy/); await o.shot('owner-9-signed');
    eq('agreement', sql(`select status from app.party_agreement where token = '${token}'`), 'signed');
  });
  flow('owner saves the bank account and reads a statement', async (open) => {
    const o = await open('owner', '/owner/payouts', me);
    await o.tap(/bank account$/); await o.type('Name on the account', 'Olga Owner'); await o.type('Institution number (3 digits)', '001'); await o.type('Transit number (5 digits)', '00012'); await o.type('Account number (7 to 12 digits)', '1234567');
    await o.tap(/bank account$/); await o.sees(/ending 4567/); await o.shot('owner-10-bank');
    await o.go('/owner/statements'); await o.shot('owner-11-statements'); await o.go(`/owner/statements/${w.id.statement}`); await o.sees(/Statement for/); await o.shot('owner-12-statement');
  });
  flow('partner signs and shares the link', async (open) => {
    const p = await open('partner'); await p.shot('partner-1');
    await p.sees('Your link'); if (sql(`select count(*) from app.party_agreement where status = 'sent' and partner_id is not null`) === '0') return;
    await p.tap('Sign the agreement'); await p.tick(/I have read this agreement/); await p.type('Your full name', 'Paula Partner'); await p.tap('Sign the agreement'); await p.sees(/Signed/); await p.shot('partner-2-signed');
  });
};
