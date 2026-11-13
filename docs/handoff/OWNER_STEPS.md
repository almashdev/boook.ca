# Owner steps for Boook

Only what needs the owner's own account, payment or decision. Everything else is done in the repo. Nothing here needs the laptop on until deploy day.

## Now (security)

1. **Lock the old admin.** In the old hosting project's environment settings, change `ADMIN_SECRET`, `NEXT_PUBLIC_ADMIN_KEY` and `NEXT_PUBLIC_ADMIN_PASSWORD` to new random values and redeploy, or take the old site down. The old values were readable by anyone in the site's JavaScript. The new code has no admin key at all: Admin is behind the Almash hub sign-in with two-step sign-in.
2. Treat every inquiry sent through the old site as lost (they were written to a file the host discards). Any that reached you by WhatsApp or email are the only copies.

## Before the first deploy

3. **Domain on Cloudflare** (DNS and proxy only). If `boook.ca` is not there yet, change the nameservers at the registrar to the two Cloudflare names.
4. **Confirm the phone number.** The old site's WhatsApp number differs by one digit from the Almash shared line on record. The number is now a setting (`phone_e164`) and is empty, so the Call, Text and WhatsApp buttons are hidden. Type the right number in Admin, Settings and they appear everywhere.
5. **Confirm the desk address.** The site used both `info@` and `hello@`. Default now: `hello@boook.ca` everywhere (setting `contact_email`), with `info@` forwarding to it.
6. **Resend account** (fallback email), if Boook has none: sign up; the rest is done for you.

## On deploy day (browser needed once)

7. **Search Console.** Sign in to Google once so the Domain property can be added, then click Allow on the connect screen. The tables and the Admin, SEO panel are ready; the daily sync is the first item of the next release.
8. **Google Business Profile.** Claim or create the Boook profile; Google's verification is yours.

## Decisions with a default (change in Admin, Settings)

| Setting | Default now | Why you may want to change it |
|---|---|---|
| `reply_promise` | "We reply within 2 hours" | Kept from the old site. It is a promise in every confirmation email. |
| `check_in_time`, `check_out_time` | 16:00 and 11:00 | Placeholders until you confirm the house standard. |
| `deposit_rule`, `cancellation_rule` | empty | The call scripts and FAQ say "ask the team lead" until these are written. |
| `game_enabled` and the prize table | on; 5%, 10% and 15% off a first stay, code valid 7 days | The prize wheel collects emails. Staff apply the code by hand when they answer a request (offers and payment arrive in R2). Change or switch off if the discounts do not suit. |
| `samples_visible` | on | The 56 sample listings from the old site show with a "Sample listing" label until real ones are loaded. Switch off to hide them all. |
| `fee_tiers`, `calculator` | The old site's numbers | Shown on the owners page and the income calculator. |

## Flagged, not verified

- **Experience claims** kept from the old site: "7+ years property rental", "9+ years maintenance", "5+ years vehicle rental", "GTA + USA markets" (home page marquee and contact page). Confirm or tell us to remove them. No new claims were added.
- **Testimonials** were removed: the three quotes had no source. Reviews return when there are real, sourced ones.
- **Terms and Privacy** texts are the old site's ("Last updated: January 2025"). They need a legal read before stays are paid on the site.
- **Real listings.** None are loaded. Add them in Admin, Listings (real photos only). Place pages appear by themselves when a property type has 3 real listings in a city or neighbourhood.
- **Careers feed.** The page reads Boook's open roles from the hub at `HUB_PUBLIC_URL/api/public/roles?biz=boook` and Apply opens `almash.ca/careers/apply`. Until the hub publishes that feed the page points to the central careers page.
