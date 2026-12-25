// Signing in: a guest by the emailed link, staff through the site and back, an investor by email.
export default ({ flow, sql, w }) => {
  const mailed = (to, path) => sql(`select substring(body_text from 'https?://[^/]+(/${path}/[^ \\n]+)') from app.notification_outbox where to_address = '${to}' and body_text like '%/${path}/%' order by created_at desc limit 1`);
  flow('guest signs in with the emailed link', async (open) => {
    const g = await open('visitor', '/account/sign-in');
    await g.tap('Email me a sign-in link'); await g.sees('Type the email address you used for your stay.');
    await g.type('Email', 'gina@example.test'); await g.tap('Email me a sign-in link'); await g.sees(/a sign-in link is on its way/);
    const link = mailed('gina@example.test', 'account-link'); if (!link) throw new Error('no email with a link');
    await g.go(link); await g.shot('signin-1-guest'); await g.go('/account'); await g.sees('BK-10001'); await g.shot('signin-2-stays');
    await g.go(link); await g.shot('signin-3-used-link');
  });
  flow('staff signs in through the site and comes back with a code', async (open) => {
    const s = await open('visitor', '/staff'); await s.shot('signin-4-staff'); await s.tap('Sign in as staff');
    const opened = await s.page.evaluate(() => (window.__opened ?? []).at(-1)); if (!opened) throw new Error('nothing opened');
    const u = new URL(opened), headers = { cookie: w.hold.cookies.sales, origin: w.hold.base, 'content-type': 'application/x-www-form-urlencoded' };
    const r = await fetch(`${w.hold.base}/staff/app-handoff`, { method: 'POST', redirect: 'manual', headers, body: `c=${u.searchParams.get('c')}&state=${u.searchParams.get('state')}` });
    const back = r.headers.get('location'); if (!back?.startsWith('boook://staff-signin?')) throw new Error(`the site answered ${r.status} ${back}`);
    await s.link(back); await s.sees('Today'); await s.shot('signin-5-staff-in');
  });
  flow('investor signs in with the emailed link', async (open) => {
    w.store('investor'); // makes sure the investor exists
    const s = await open('visitor', '/investor'); await s.type('Email address', 'ivy.investor@example.test'); await s.tap('Email me a sign-in link'); await s.shot('signin-6-investor');
    const link = mailed('ivy.investor@example.test', 'investor/in'); if (!link) throw new Error('no email with a link');
    await s.go(link); await s.sees('Latest documents'); await s.shot('signin-7-investor-in');
  });
};
