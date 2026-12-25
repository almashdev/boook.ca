// Staff at work: a lead, a check-in visit, a stay by phone, a repair, and Admin's listing and settings.
export default ({ flow, eq, sql, w }) => {
  flow('sales takes a lead, moves it on and writes a note', async (open) => {
    const s = await open('sales', '/staff/leads'); await s.shot('lead-1-list');
    await s.go(`/staff/leads/${w.id.lead}`); await s.tap(/^(Take or assign|Change owner)$/); await s.sees(/: done\./);
    await s.tap('contacted'); await s.type('Next step', 'Send two lofts'); await s.last('Save'); await s.sees('Save: done.');
    await s.type('Add a note (calls, what was agreed)', 'Called, wants two bedrooms.'); await s.tap('Save note'); await s.sees('Called, wants two bedrooms.'); await s.shot('lead-2-worked');
    eq('lead', sql(`select status from app.lead where id = '${w.id.lead}'`), 'contacted');
  });
  flow('guest support makes a request for a caller', async (open) => {
    const s = await open('guest_support', '/staff/requests/new'); await s.shot('phone-1-form');
  });
  flow('crew does a check-in visit', async (open) => {
    const s = await open('crew', `/staff/checkins/${w.id.visit}`); await s.shot('visit-1');
  });
  flow('Admin edits a listing', async (open) => {
    const s = await open('admin', `/admin/listings/${w.id.listing}`);
    await s.type('Cleaning fee (dollars)', 65); await s.shot('admin-1-listing'); await s.tap('Save listing'); await s.sees('Saved.');
    eq('fee', sql(`select cleaning_fee_cents from app.listing where id = '${w.id.listing}'`), 6500);
    await s.type('Cleaning fee (dollars)', 50); await s.tap('Save listing'); await s.sees('Saved.');
  });
  flow('Admin finds a setting and changes it', async (open) => {
    const s = await open('admin', '/admin/settings'); await s.shot('admin-2-settings');
    await s.tap('Search'); await s.type('Search', 'offer stays open');
    await s.type(/^An offer stays open/, 'two days'); await s.shot('admin-3-setting-wrong'); await s.type(/^An offer stays open/, '72'); await s.tap('Save'); await s.sees('Saved.');
    eq('setting', sql(`select value from app.setting where key = 'offer_valid_hours'`), 72); await s.type(/^An offer stays open/, '48'); await s.tap('Save'); await s.sees('Saved.');
  });
  flow('Admin finds a page by name', async (open) => {
    const s = await open('admin'); await s.shot('admin-4-first'); await s.tap(/^Menu/); await s.shot('admin-5-menu');
    await s.type(/find/i, 'tax'); await s.shot('admin-6-found'); await s.tap(/^Tax/); await s.shot('admin-7-taxes');
  });
};
