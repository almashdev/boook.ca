# Boook setup

Everything outside the code. "Owner must click" lists only what needs the owner's own account, signature, payment, identity or password; everything else Claude does through APIs or, when no API exists, in the owner's browser (Claude says at once when the laptop or browser must be on). Each open step also shows in Admin > Today as an owner step (inventory row Owner-steps annotation) until done. Never paste a secret into chat, a commit or a doc: secrets go into the server env file (`almash secret set boook NAME`) and the GitHub environment `production`.

Domain in this file: `boook.ca` (see OPEN_QUESTIONS if not settled).

## Already done once for all Almash businesses (check, do not redo)

These belong to the hub phases (spec section 13). Claude checks each and only asks if one is missing.

- GitHub organisation `almashdev` with the Claude GitHub app approved; repository `almashdev/boook` exists (the existing brand repo, moved or created there).
- The Almash server is up, `boook` is in `infra/businesses.conf`, Cloudflare API token stored, backup keys saved.
- AWS account with SES production access; the hub's Quo API key; the uptime monitor.

## Owner must click

| # | Step | When | Exact thing to click or type |
|---|---|---|---|
| 0 | Lock the old admin (security, now) | Before anything else | In the old hosting project's environment settings, change `ADMIN_SECRET`, `NEXT_PUBLIC_ADMIN_KEY` and `NEXT_PUBLIC_ADMIN_PASSWORD` to new random values and redeploy, or let Claude do it by API if a token is available. The old values are readable by anyone in the site's JavaScript (EXISTING.md note 1). Claude then takes `/admin` offline until the ported Admin portal ships in R1. |
| 1 | Domain on Cloudflare | Before R1 deploy | If `boook.ca` is not yet on Cloudflare: at the registrar, change the nameservers to the two Cloudflare names Claude gives (registrar login is the owner's). Nothing to do if it is already on Cloudflare. |
| 2 | Search Console owner | R1 deploy day | Sign in to Google once in the browser Claude opens; Claude adds the Domain property `boook.ca` (verified by a DNS TXT record Claude creates) and then the owner clicks Allow on the Admin > SEO "Connect Search Console" screen. Bing Webmaster Tools: click "Import from Google Search Console". |
| 3 | Resend fallback | R1 | If the brand has no Resend account: sign up (owner email, terms). Claude adds the domain, DNS records and the API key. |
| 4 | Stripe account | Before R2 | Create the Boook Stripe account (legal entity, bank account, owner ID check, terms). Then sign in once in the browser Claude opens so Claude can create the restricted key and the webhook. |
| 5 | Tax registrations | Before R2 | Confirm HST and each launch city's accommodation tax registration numbers by typing them into Admin > Settings > Taxes (Claude fills the rates from the city's published page and shows the source). |
| 6 | Listing site calendar links | R2 | If properties are already on Airbnb or VRBO: sign in once in the browser so Claude can copy each listing's calendar export link and paste Boook's export link back. |
| 7 | Google Business Profile | R1 | Claim or create the Boook profile (owner's Google account). Google verifies by video or postcard; that step is the owner's. Claude fills categories, hours, links and photos. |
| 8 | Short-term rental licences | Before taking stays in a city | Where a city requires a licence, the owner applies (identity and payment are his). Claude prepares the forms in R5. |
| A1 | D-U-N-S number for Almash Corp | Before R2a, once for every Almash app | On Apple's D-U-N-S lookup page, search the company's legal name and mailing address; if not found submit the form (free, up to 5 to 14 business days). Skip if already done for another Almash app. |
| A2 | Apple Developer Program (organisation) | Before R2a, once for every Almash app | Enrol as an Organization with the company Apple Account (two-factor on), D-U-N-S number, legal name, website; pay US$99 a year. Then, signed in, let Claude open the browser to create the `ca.boook.app` identifier (Associated Domains, Push), the APNs key and the App Store Connect API key (Admin). Download each `.p8` once into the password manager; Claude moves it into GitHub secrets. |
| A3 | Google Play Console (organisation) | Before R2a, once for every Almash app | Sign up as an organisation with the company Google account, D-U-N-S number, developer name `Boook` for this app's listing, photo ID check; pay US$25 once. Then sign in once in the browser Claude opens so it can create the `Boook` app, the upload service account and copy the signing certificate fingerprints. |
| A4 | Firebase project | Before R2a | Sign in with the company Google account in the browser Claude opens; Claude creates the `Boook` project (Analytics off), the Android and Apple apps and the service account key. One click to accept Firebase terms if Google asks. |
| A5 | Store review | R2a | Approve the store listing text and screenshots Claude prepared (one Approve in Admin > Settings > Apps), then click Submit for review in App Store Connect and Send for review in Play Console if Claude cannot (browser). |

## Claude does

| Step | How |
|---|---|
| Database and app slot | `almash db create boook`; env file from `.env.example`; `HUB_*`, `SSO_AUDIENCE=boook`, `SESSION_SECRET` set; internal API key pair made with `almash secret new` and registered at the hub. |
| DNS records | Through the Cloudflare API: proxied A records for `@` and `www` to the server, `api.boook.ca` for the slim Supabase set, SSL Full (strict), visitor location headers on, one rate limit rule on sign-in paths. |
| Turnstile | Widget for `boook.ca` through the Cloudflare API; keys into the env file. |
| SES | Domain identity `boook.ca` with DKIM and custom MAIL FROM `mail.boook.ca` (records by Cloudflare API), configuration set `boook`, IAM user allowed to send only from `boook.ca`, SNS topic for bounces and complaints to `https://boook.ca/api/webhooks/ses`, daily cap setting. |
| Email aliases | Cloudflare Email Routing for the desks (hello@, bookings@ or projects@, billing@, privacy@) forwarding to the owner's inbox set in settings (never written in the repo). |
| Shared phone line | Register this business at the hub (`app.brand` row, its scripts tab), confirm `customers/lookup?phone=` is reachable from the hub, add `HUB_COMMS` signing keys. No Quo key lives here. |
| Analytics | First-party beacon only (no Google Analytics, no pixels by default). Cloudflare Web Analytics may be switched on in the dashboard by API for edge totals. |
| Search | Sitemap submitted, IndexNow key file at `/<key>.txt`, URL Inspection of key pages after deploy. |
| Stripe | Restricted key (only the permissions the code uses), webhook endpoint `https://boook.ca/api/webhooks/stripe` with its signing secret, test mode first, Stripe Tax off (taxes are computed in the database). |
| Google OAuth client | One Google Cloud OAuth client for Search Console (and Google sign-in from its release), redirect URIs `https://boook.ca/api/google/search-console/callback` and `https://api.boook.ca/auth/v1/callback`. If Google requires the owner's account to accept terms, that is one click in the browser. |
| CI | `.github/workflows/ci.yml` from the kit; GitHub environment `production` with the deploy secrets. |
| Google Business Profile | After the owner's verification: categories, description, links to city pages, review sync (R3) by the GBP API. |
| iCal | Per-property export URLs with tokens; import feeds checked every tick. |
| Meta app (R3) | Messenger and Instagram webhooks for the Boook pages. |
| Apps (R2a) | Android upload keystore generated on the server (`almash secret new`), its password and base64 file into GitHub secrets, a copy for the owner's password manager; GitHub variables `APP_APPLE_TEAM_ID`, `APP_ANDROID_CERT_SHA256` and secrets for the App Store Connect API key, Play service account and Firebase files; `FCM_SERVICE_ACCOUNT` into the server env; App Store Connect and Play app records `Boook` (bundle `ca.boook.app`, en-CA); listings, privacy labels, data safety, screenshots and the reviewer demo account on `example.test`; first `apps.yml` builds to TestFlight and Internal testing; `/.well-known` app-link files checked live. |
