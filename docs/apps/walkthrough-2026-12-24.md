# App walkthrough, December 24, 2026

Every screen of the BOOOK phone app was opened as each kind of person who may see it, with a local test server and test data. This was the first time anyone saw the app's screens.

How it was done: the app's own code, drawn in a browser at phone and tablet sizes (`apps/boook-native/scripts/preview`). The camera, Face ID, push alerts, secure storage and the share sheet are stand-ins there. **The app has not run on a real phone or a simulator yet.** The first test build is the place to check those five, and the real photos.

## Results

The second round, after migrations 0098 to 0108. Every size opened the same 354 screens (a screen counts once for each kind of person). Contact sheets of every new screen and a sample of the rest were looked at.

| Check | Command | Result |
|---|---|---|
| iPhone 393 x 852, light and dark | `npm run preview:walk`, `--dark` | 354 and 354 opened, 0 with a fault |
| iPhone with larger text (1.3) | `--text 1.3` | 354 opened, 0 with a fault |
| iPhone Duo closed 466 x 678, light and dark | `--size duo` | 354 and 354, 0 with a fault |
| iPhone Duo open 669 x 951, light and dark | `--size duoopen` | 354 and 354; 1 false alarm of the check itself, fixed there |
| iPhone Duo open on its side 951 x 669, light and dark | `--size duoland` | 354 and 354; 5 with one faint gold heading, fixed |
| iPad 1024 x 1366, light and dark | `--size ipad` | 354 and 354; the same 5, fixed |
| What stands behind buttons: 32 sheets, menus and filled lists | `npm run preview:scenes` | 0 with a fault at iPhone, iPad and the three Duo sizes, and with larger text; dark at iPhone and Duo open |
| Visitor screens once more after the heading fix | `--who visitor --size iphone,duo,duoopen` | 157 opened, 0 with a fault |
| Real work, start to end | `npm run preview:flows` | 28 of 28 |
| Every button against each role's rights | `npm run preview:roles` | 385 pages, 918 buttons, 0 with a fault |

The colour check was added part way: the full light runs at iPhone, Duo closed and Duo open ran before it. The visitor screens ran again there with it; the other people's screens had it in light at iPad and Duo on its side, and in dark at every size.

### The first round, earlier the same day

| Check | Command | Result |
|---|---|---|
| Every screen, iPhone 393 x 852, light | `npm run preview:walk` | 313 opened, 1 with a fault (long quiz answers ran off the side for the crew; fixed and opened again) |
| Every screen, iPad 1024 x 1366, dark | `--size ipad --dark` | 313 opened, 1 with a fault (a file name with a date in it, not a fault) |
| Guest, owner and Admin, phone on its side and open foldable | `--size fold,landscape` | 192 opened, 0 with a fault |
| Visitor, partner, investor and crew, Android, dark | `--size android --os android --dark` | 70 opened, the same quiz fault, fixed |
| Real work, start to end | `npm run preview:flows` | 28 of 28 done |
| Every button on every staff page, against what the database allows each role | `npm run preview:roles` | 365 pages, 1,591 buttons, 0 with a fault |
| The code bundles for iPhone and Android | `npx expo export` | both bundle (3.6 MB each) |

A screen fails when it throws, stays empty or loading, shows "undefined", "NaN", "null", "[object Object]" or a raw date, runs off the side, or has a button under 44 points.

The 28 pieces of work: a guest asks for a stay, follows the request, signs, pays, sends the photo ID, sees the way in, arrives, reports a problem, writes to us, leaves and reviews; Sales sends the offer, takes a lead and writes a note; Guest support approves the ID, answers the message and the problem, and makes a request for a caller; the crew does a turnover with photos and a check-in visit; an owner asks to list, adds a property, adds and edits photos, sends it for review, signs, saves the bank account and reads a statement; Operations edits a photo and publishes; a partner signs and shares the link; Admin edits a listing, changes a setting and finds a page by name; and a guest, a staff member and an investor sign in.

## Found on every screen, and fixed

| Found | Now |
|---|---|
| Every iPad, open tablet window and phone on its side crashed at start (the side tab bar was set in a way its library refuses) | Opens; the tabs stand on the left |
| Text ran under the clock and the home bar | Safe areas on every screen |
| Most links into the app opened a "missing page" | Every site address in `parity.json` opens its screen |
| Android's back button and the iPhone's back swipe did nothing | Both go back one screen |
| A crash left a white screen | A plain message with "Try again"; the fault is reported to the site |
| No word about a lost connection, and requests waited for ever | An offline bar, time limits, and the last loaded data stays |
| The Face ID lock came back at the wrong time and lost typed text | Locks after the set time; the text stays |
| Pressing an alert opened nothing; signing out kept the phone's alert address | Opens its screen; removed at sign-out |
| Every form sent from the app failed | Forms arrive |
| Search was only behind a hidden pull | A Search button, and the pull still works |
| Sheets with long forms could not scroll, and the keyboard covered fields | Both fixed |
| Dates were typed by hand, and shown as 2027-01-03 | A calendar; shown as Jan 3, 2027 |
| A screen kept old data after you came back to it | It reloads |
| The Staff tab was shown to everyone | Each person has their own tabs: guest, owner, investor, partner, each staff role and Admin |
| Tablets had one stretched column | Two columns, and content that stops at a readable width |

## Found in the second round, and fixed

This round looked at the pages added with migrations 0098 to 0107, at the iPhone Duo and at larger text.

| Found | Now |
|---|---|
| The staff **website** on a phone: the Menu button stood off the right side at 360 for five of the six roles, and partly at 393 | The role word goes on narrow phones; Menu is on the screen from 320 up |
| Dark mode, app home: the gold word BOOOK stood on a gold panel and could not be read | The panel is black in light and dark |
| Dark mode: six bold lines were black on black (the ask on a stay, site health, investor files, terms, rewards members, the sign's list) | They take the theme's colour |
| Dark mode: a guest's nights and the owner's own nights had the same colour on the owner's calendar | Black with a light edge, and gold; the staff calendar too |
| "We said yes to your change. Accept it below": the button was five sections down | It stands right under those words |
| A link to the house guide or to the owner's figures opened the page with that part closed, far down | It opens that part, at the top |
| Five new staff pages were not in `parity.json`, so their links on Android opened the website | All are in it, and a test fails when one is missing |
| The code on the sign inside a place opened a missing page | Opens the guest's stays |
| After 7 p.m. in Toronto the staff calendar and every date field, on the site and in the app, started tomorrow | They use the Toronto day |
| Small gold headings on the light pages (2.1 to 1) | Dark gold |
| Month arrows of the calendar were 41 points; "To do" broke over two lines; number tiles stood ragged; two buttons touched on Careers; "-$0.00" on a statement | Fixed |
| Saved places told signed-in people to sign in | Says the list is kept on their account |

The preview now also fails when words stand on words, inside an open sheet, and when words are too close in colour to what is behind them.

## Screen by screen

Four screens had no example in the test data in the first round; their rows say what was done instead. In the second round every screen below was also opened at the three iPhone Duo sizes.

### Everyone, and guests before they sign in

| Screen | Opened as | Sizes | Found and fixed |
|---|---|---|---|
| the app from its icon | Visitor, Guest, Owner, Partner, Investor, Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Two tab bars stood on top of each other; tab labels were cut; the app crashed on every iPad and in landscape. One bar per person now, on the left on wide screens. |
| `/` | Visitor | iPhone, iPad, Android | Stray one word lines, tiles off to one side, dead chips. Fixed. |
| `/about` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/boats` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/boats/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/book` | Visitor | iPhone, iPad, Android | The city list was hundreds of small buttons. Now a sheet with a find box; two columns on a tablet. |
| `/book/[slug]` | Visitor | iPhone, iPad, Android | The stay request failed with "not found". Fixed; dates come from a calendar. |
| `/cancellation-policy` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/car-models` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/car-models/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/careers` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/cars` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/cars-for-rent` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/cars/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/chauffeur` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/chauffeur/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/compare` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/compare/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/contact` | Visitor | iPhone, iPad, Android | Sending failed with "not found". Fixed. |
| `/faq` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/for` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/for/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/guide` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/guides` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/host` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/host/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/how-it-works` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/in` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/in/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/link-expired` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/list-your-property` | Visitor | iPhone, iPad, Android | Sending failed with "not found". Fixed. |
| `/manage` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/manage/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/notes` | Visitor | iPhone, iPad, Android | Empty page with no words. Now says so. |
| `/notes/[slug]` | see right | see right | Not opened: no note is published in the test data. |
| `/owners` | Visitor | iPhone, iPad, Android | The first tile was read as the opening text. Fixed. |
| `/owners/guide` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/partners` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/partners/guide` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/privacy` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/q/[slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/rentals` | Visitor | iPhone, iPad, Android | Two buttons were glued together. Fixed. |
| `/rentals/[type]/[place]` | Visitor | iPhone, iPad, Android | Rows of text glued together. Fixed. |
| `/rentals/[type]/monthly/[place]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/rewards` | Visitor | iPhone, iPad, Android | Side padding was doubled. Fixed. |
| `/saved` | Visitor, Guest | iPhone, iPad, iPhone Duo | Words for signed-in people. Fixed. |
| `/services` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/stays` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/stays/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/terms` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/tickets` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/tickets/[...slug]` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/unsubscribe` | Visitor | iPhone, iPad, Android | Nothing beyond the points for every screen |

### Guests

| Screen | Opened as | Sizes | Found and fixed |
|---|---|---|---|
| `/account` | Guest | iPhone, iPad, landscape, foldable | Said "Sign in" to a signed in guest; the photo ID notice had no button. Fixed. |
| `/account/house/[id]` | Guest | iPhone, iPad, iPhone Duo | A missing page. Now the guest's stays. |
| `/account/notifications` | Guest | iPhone, iPad, landscape, foldable | Gold text on gold in dark. Fixed. |
| `/account/profile` | Guest | iPhone, iPad, landscape, foldable | Export used functions the phone no longer has. Fixed. |
| `/account/rewards` | Guest | iPhone, iPad, landscape, foldable | Points could not be cleared; birthday shown as "05-24". Fixed. |
| `/account/sign-in` | Guest | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/account/stays/[number]` | Guest | iPhone, iPad, landscape, foldable | Tax and dates raw; sheets did not scroll. Fixed. |
| `/account/stays/[number]/guide` | Guest | iPhone, iPad, iPhone Duo | The guide was closed and far down. Now open at the top. |
| `/account/updates` | Guest | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/my-request/[token]` | Guest | iPhone, iPad, landscape, foldable | Raw dates. Fixed. |
| `/offer/[token]` | Guest | iPhone, iPad, landscape, foldable | Errors from signing and paying showed far from the button; after paying the old offer came back. Fixed. Tax read "13.0#%". Cleaned. |
| `/pay/card/[id]` | see right | see right | Not opened: it needs the card company's test account. |
| `/pay/test/[id]` | see right | see right | Opened and used in the real work above (paying for the stay). |

### Owners, investors and partners

| Screen | Opened as | Sizes | Found and fixed |
|---|---|---|---|
| `/investor` | Investor | iPhone, iPad, Android | Buttons did nothing. Fixed. |
| `/investor/documents` | Investor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/investor/sign-in` | Investor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/investor/updates` | Investor | iPhone, iPad, Android | Nothing beyond the points for every screen |
| `/owner` | Owner | iPhone, iPad, landscape, foldable | The same task was listed twice; onboarding failed. Fixed. |
| `/owner/agreements/[token]` | see right | see right | Opened and signed in the real work above, in an earlier run on this data. The legal text is shown letter for letter. |
| `/owner/documents` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/not-yet` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/payouts` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/performance` | Owner | iPhone, iPad, iPhone Duo | The figures were closed. Now open at the top. |
| `/owner/profile` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/properties/[id]` | Owner | iPhone, iPad, landscape, foldable | Removing a photo asked nothing; errors showed at the top. Fixed; photo editor added. |
| `/owner/properties/[id]/guide` | Owner | iPhone, iPad, iPhone Duo | The guide was closed and far down. Now open at the top. |
| `/owner/properties/[id]/sign` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/properties/new` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/statements` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/statements/[id]` | Owner | iPhone, iPad, landscape, foldable | Raw rows. Now reads as the site does, with a file to save or send. |
| `/owner/stays` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/owner/updates` | Owner | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/partners/portal/[id]/[key]` | Partner | iPhone, iPad, Android | Agree was not a tick; errors far from the button. Fixed. |

### Staff

| Screen | Opened as | Sizes | Found and fixed |
|---|---|---|---|
| `/staff` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | To-dos and alerts linked to pages the role cannot open. Fixed. |
| `/staff/academy` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/academy/[slug]` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Long quiz answers ran off the side. Fixed. |
| `/staff/accounting` | Finance, Admin | iPhone, iPad, landscape, foldable | Accounts had no amounts; the tax return view failed. Fixed. |
| `/staff/activity` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/alerts` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/approvals` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/bug` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/bug-reports` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | A report by someone else gave "Something went wrong". Fixed. |
| `/staff/calendar` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | A legend and a long form for every place, and unreadable days in dark. One legend, one button now. |
| `/staff/checkins` | Guest support, Operations, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Crew was locked out. Fixed (0098). |
| `/staff/checkins/[id]` | Guest support, Operations, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/commissions` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/company` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/crew-plan` | Guest support, Operations, Crew, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/data-checks` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/daily` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/deposits` | Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/expenses` | Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/guide` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/house/[id]` | Guest support, Operations, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/inbox` | Sales, Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/inbox/[id]` | Sales, Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/issues` | Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/issues/[id]` | Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/leads` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/leads/[id]` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Subtitle ". ."; Sales saw a note button they may not press. Fixed. |
| `/staff/maintenance` | Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Crew could not report a repair. Fixed. |
| `/staff/money` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/now` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/owners` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | An application started with a stray full stop. Fixed. |
| `/staff/owners/[id]` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/owners/listing/[id]` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Eleven buttons per photo, no picture beside them. Now one "Edit photo" sheet. |
| `/staff/owners/onboarding` | Sales, Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Finance saw it in the menu but may not open it. Fixed. |
| `/staff/partners` | Sales, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/pay` | Sales, Guest support, Operations, Finance, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Raw rows. Fixed. Crew was locked out. Fixed (0098). |
| `/staff/payouts` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/payroll` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/phone` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/pricing` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/records` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/referrals` | Sales, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/requests` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/requests/[id]` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Operations and Guest support could not add a claim. Fixed. |
| `/staff/requests/new` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/reviews` | Sales, Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Score buttons under 44 points. Fixed. |
| `/staff/search` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/social` | Sales, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/statements` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/statements/[id]` | Finance, Admin | iPhone, iPad, landscape, foldable | Raw rows. Fixed. |
| `/staff/supplies` | Guest support, Operations, Crew, Admin | iPhone, iPad, iPhone Duo | Nothing beyond the points for every screen |
| `/staff/tasks` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/tips` | Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/turnovers` | Guest support, Operations, Crew, Admin | iPhone, iPad, landscape, foldable, Android | Nothing beyond the points for every screen |
| `/staff/turnovers/[id]` | Guest support, Operations, Crew, Admin | iPhone, iPad, landscape, foldable, Android | "Problem" was offered on lines the site refuses, and showed as done. Fixed. |
| `/staff/unanswered` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/verify` | Guest support, Operations, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/staff/visitors` | Sales, Guest support, Operations, Finance, Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |

### Admin

| Screen | Opened as | Sizes | Found and fixed |
|---|---|---|---|
| `/admin` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/academy` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/deck` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/email` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/health` | Admin | iPhone, iPad, landscape, foldable | Doubled full stops, technical words. Fixed. |
| `/admin/investors` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/kpis` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/lens` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/listings` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/listings/[id]` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/logs` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/payouts` | Admin | iPhone, iPad, landscape, foldable | Headings sat beside cards on a tablet. Fixed. |
| `/admin/reply-channels` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/rewards` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/self-healing` | Admin | iPhone, iPad, landscape, foldable | Headings sat beside cards on a tablet. Fixed. |
| `/admin/seo` | Admin | iPhone, iPad, landscape, foldable | The Cities heading sat beside a card on a tablet. Fixed. |
| `/admin/settings` | Admin | iPhone, iPad, landscape, foldable | Search results hid below the email rules; a form went back to old values after saving. Fixed. |
| `/admin/staff` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/taxes` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/admin/terms` | Admin | iPhone, iPad, landscape, foldable | Nothing beyond the points for every screen |
| `/break-glass` | Admin | iPhone, iPad, landscape, foldable | The sign-in it gave was refused by the app. Fixed. |

## Still open

- **The database counts days by the world clock.** About 80 functions use `current_date`, and the test database runs on UTC. From 7 p.m. in Toronto (8 p.m. in summer) the staff page said "Check-in is -1 days away" on the day of check-in. The cancellation rule uses the same count, so an evening cancellation can fall one day short of a refund step. Check the time zone of the live database first; the fix belongs in a migration.

## Fixed in the database since

Crew can open Check-ins and My pay, tax lines read "HST 13%", and an owner agreement without price limits says so in words (migrations 0098, 0099 and 0104).

## Left out on purpose

- The website's prize games: they would change the age rating in both stores. Added on December 25 (REQ-120): the new answers are in `store-listing.md`.

## Run it again

`apps/boook-native/scripts/preview/README.md` says how. The full walk takes about nine minutes a size and needs the test database, so it is an npm script and not part of CI. CI does bundle the app for both phones on every change, which takes under a minute.
