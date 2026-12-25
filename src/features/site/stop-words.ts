// The words of the stop links in the emails, one copy for the website's page and the phone app's screen.
export const STOP_ASK = {
  offers: ['Stop BOOOK offers?', 'You get no more offers by email. Emails about a stay you have requested still reach you.', 'Unsubscribe'],
  dates: ['Stop your date alerts?', 'You get no more emails about open dates, for every place you asked about.', 'Stop the alerts']
} as const;
export const STOP_DONE = {
  yes: ['You are unsubscribed', 'BOOOK will send you no more offers. Emails about a stay you have requested still reach you.', ''],
  dates: ['Your date alerts are stopped', 'We will send you no more emails about open dates. You can ask again on any place at any time.', ''],
  no: ['This link has expired', 'Use the unsubscribe link in the latest BOOOK email, or write to us and we remove you by hand.', '']
} as const;
