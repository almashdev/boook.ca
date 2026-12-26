# 0209: invitations start slowly, and never close to one from Ajar (REQ-105, REQ-119)

Sending is off and this does not switch it on.

- **10 a day.** The setting goes from 200 to 10. When an Admin raises it after a look at the bounces, the number grows by 10 a week up to it. Before, it started at 25 and doubled every 5 days.
- **Reports first.** Nothing is sent before Amazon's bounce and complaint reports reach the site (setting `mail_events_at`, written by the site itself).
- **The report address was open.** `/api/webhooks/ses` took genuine notices of any Amazon topic when no topic was set, so a stranger with an Amazon account could have stopped our emails to an address. Without a topic it now answers 503. It takes `SES_TOPIC_ARN`, or `SES_SNS_TOPIC_ARN`, the name the server shares with every business.
- **The stop at the first complaint** looks at the address we wrote to, also when the website shows another one by now.
- **Boook and Ajar take turns.** `app.invite_turn` gives each email domain its own 120 days: 30 for Ajar, a pause of 30, 30 for Boook, a pause of 30. Both sites work it out from the address, so neither learns who is on the other's list. On any day about a quarter of the list has its turn.

In the app: the widget says "Check-in 4 p.m." instead of "Check-in from 4:00 p.m.", which was cut on the smallest size.

Migration `0210` brings the guide text.
