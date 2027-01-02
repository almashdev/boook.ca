// The guest's whole stay, with the staff steps between: request, offer, signature, payment, ID, arrival, a problem, a message, leaving, turnover, review.
// the day of the stay is the Toronto day, as the database counts it
const today = "(now() at time zone 'America/Toronto')::date";
export default ({ flow, eq, day, ctx, sql, w }) => {
  const mail = 'nora.newguest@example.test', one = (q) => sql(q.replaceAll('$b', ctx.booking));
  flow('guest asks for a stay', async (open) => {
    const v = await open('visitor', `/book/${w.id.slug}`);
    const from = 60 + 4 * Number(sql('select count(*) from app.booking')); // free dates on every run
    await v.day('', day(from)); await v.day('', day(from + 3));
    await v.tap(/^Continue$/);
    await v.type('Full Name *', 'Nora Newguest'); await v.type('Email *', mail); await v.type('Phone', '+14165550177'); await v.type('Message (optional)', 'We land at 2 p.m.');
    await v.shot('guest-1-request');
    await v.tap(/^(Send stay request|Request to book)$/); await v.sees('See my request'); await v.shot('guest-2-sent');
    [ctx.booking, ctx.number, ctx.token] = sql(`select b.id, b.number, b.token from app.booking b join app.customer c on c.id = b.customer_id where c.email = '${mail}' order by placed_at desc limit 1`).split('|');
    if (!ctx.booking) throw new Error('no request in the database');
  });
  flow('guest follows the request by its private link', async (open) => {
    const g = await open('visitor', `/my-request/${ctx.token}`);
    await g.sees('We are checking the calendar'); await g.shot('guest-3-follow');
  });
  flow('sales sends the offer', async (open) => {
    sql(`update app.lead set called_at = now() where booking_id = '${ctx.booking}'`);   // Sales call before the first offer (0282)
    const s = await open('sales', `/staff/requests/${ctx.booking}`);
    await s.type('Discount (dollars)', '25'); await s.type('Discount reason', 'Welcome'); await s.type('Message to the guest (optional)', 'We kept these dates for you.');
    await s.shot('staff-1-offer'); await s.last('Send the offer'); await s.sees(/offered/i); await s.shot('staff-2-offer-sent');
    eq('status', one(`select status from app.booking where id = '$b'`), 'offered'); ctx.offer = one(`select token from app.offer where booking_id = '$b' order by sent_at desc limit 1`);
  });
  flow('guest signs the offer and pays', async (open) => {
    const g = await open('visitor', `/offer/${ctx.offer}`);
    await g.sees('We kept these dates for you.');
    await g.tap(/^Sign and pay/); await g.sees(/agree/i); await g.shot('guest-4-offer-missing');
    await g.tick(/I have read and agree/); await g.sign(); await g.shot('guest-5-offer-signed');
    await g.tap(/^Sign and pay/); await g.sees('Test payment page'); await g.shot('guest-6-pay');
    await g.tap('Card refused (test)'); await g.sees('Nothing was charged.');
    await g.tap('Pay (test)'); await g.sees('Signed and paid. Thank you.'); await g.shot('guest-7-paid');
    eq('status', one(`select status from app.booking where id = '$b'`), 'confirmed');
  });
  flow('guest sends the photo ID and a second contact', async (open) => {
    // the same guest, signed in: the app keeps the session token, the site keeps its hash
    ctx.guest = w.signIn(mail); sql(`update app.setting set value = 'true' where key = 'guest_id_required'`); one(`update app.booking set check_in = ${today}, check_out = ${today} + 2 where id = '$b'`);
    const g = await open('guest', `/account/stays/${ctx.number}`, ctx.guest);
    await g.sees('Your photo ID'); await g.shot('guest-8-stay');
    await g.tap('Send my ID'); await g.sees('Add a photo of the front of your ID.');
    await g.after('Your photo ID', 'Take a photo'); await g.after('Your photo ID', 'Take a photo'); await g.shot('guest-9-id'); await g.tap('Send my ID'); await g.sees(/We have your ID/);
    await g.type('Name', 'Sam Second'); await g.type('Phone', '+14165550178'); await g.last('Save'); await g.sees('Saved.');
    eq('ID', one(`select status from app.guest_id where booking_id = '$b' order by 1 limit 1`), 'submitted');
  });
  flow('guest support approves the ID', async (open) => {
    const s = await open('guest_support', '/staff/verify');
    await s.sees(/Nora/); await s.shot('staff-3-verify'); await s.tap(/Nora|BK-/); await s.sees('Guest ID'); await s.shot('staff-3b-id'); await s.tap('The ID matches: approve'); await s.shot('staff-4-verified');
    eq('ID', one(`select status from app.guest_id where booking_id = '$b' order by 1 limit 1`), 'approved');
  });
  flow('guest sees the way in, arrives, reports a problem with photos and writes to us', async (open) => {
    const g = await open('guest', `/account/stays/${ctx.number}`, ctx.guest);
    await g.sees('77 Hidden Mews Unit 9'); await g.sees('7788#'); await g.shot('guest-10-way-in');
    await g.tap('I have arrived'); await g.sees(/We know you arrived safely|Leaving/);
    await g.tap('Send the report'); await g.shot('guest-11-problem-missing');
    await g.tap('Wifi'); await g.type('What is wrong', 'The wifi drops every few minutes.'); await g.after('Photos (up to 6, optional)', 'Choose photos'); await g.tap('Send the report'); await g.sees(/We have your report/);
    await g.type('Your message', 'Is there an iron in the place?'); await g.last('Send'); await g.sees('Sent. We answer shortly.');
    await g.after('Photos on arrival', 'Take a photo'); await g.sees(/You added 1\./); await g.shot('guest-12-during');
    eq('problem', one(`select count(*) from app.stay_issue where booking_id = '$b'`), 1);
  });
  flow('guest support answers the message and the problem', async (open) => {
    const s = await open('guest_support', '/staff/inbox');
    await s.tap(/Nora/); await s.sees('Is there an iron in the place?'); await s.shot('staff-5-thread');
    await s.type(/reply|answer|message/i, 'Yes, in the hall closet.'); await s.tap(/^(Send|Reply|Answer)/); await s.sees('Yes, in the hall closet.');
    await s.go('/staff/issues'); await s.tap(/Wifi/); await s.sees('The wifi drops every few minutes.'); await s.shot('staff-6-issue');
  });
  flow('guest leaves', async (open) => {
    const g = await open('guest', `/account/stays/${ctx.number}`, ctx.guest);
    await g.sees('Yes, in the hall closet.');
    await g.type('Anything we should know (optional)', 'Keys are on the table.'); await g.tap('I have left'); await g.shot('guest-13-left');
    eq('left', one(`select checked_out_at is not null or status in ('checked_out','completed') from app.booking where id = '$b'`), 't');
  });
  flow('crew does the turnover with photos', async (open) => {
    one(`update app.booking set check_in = ${today} - 2, check_out = ${today} where id = '$b'`);
    const id = one(`select id from app.turnover where booking_id = '$b'`);
    const s = await open('crew', '/staff/turnovers'); await s.shot('crew-1-list');
    await s.go(`/staff/turnovers/${id}`); await s.sees('Address'); await s.tap('Start the turnover'); await s.sees(/Checklist/); await s.shot('crew-2-started');
    await s.tap(/^Problem: /); await s.type('What you found (the guest reads it)', 'One towel is missing.'); await s.last('Problem'); await s.sees(/Problem: One towel is missing/);
    for (let i = 0; i < 12; i++) { const more = s.page.getByRole('button', { name: /^Done: / }).filter({ visible: true }); if (!(await more.count())) break; await s.tap(/^Done: /); }
    await s.tap('The place is ready'); await s.shot('crew-3-needs-photos');
    await s.tap('Choose photos'); await s.tap('Choose photos'); await s.page.waitForTimeout(3000); await s.shot('crew-4-photos');
    await s.type('What needs fixing (a dripping tap, a broken blind, a light out)', 'The kitchen tap drips'); await s.tap('Send to Operations');
    await s.tap('The place is ready'); await s.shot('crew-5-done'); eq('turnover', sql(`select status from app.turnover where id = '${id}'`), 'done');
  });
  flow('guest reviews the stay', async (open) => {
    one(`update app.booking set status = 'completed', check_in = ${today} - 3, check_out = ${today} - 1 where id = '$b'`);
    const g = await open('guest', `/account/stays/${ctx.number}`, ctx.guest);
    await g.sees('Your review'); await g.tap('Post my review'); await g.tap('5 of 5'); await g.type('A few words (optional)', 'Quiet, clean and close to everything.'); await g.shot('guest-14-review');
    await g.tap('Post my review'); await g.sees(/You gave 5 of 5 stars/); await g.shot('guest-15-reviewed');
    eq('review', one(`select rating from app.review where booking_id = '$b'`), 5);
  });
};
