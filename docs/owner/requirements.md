# Owner requirements (Boook): standing rules

Each item: ID (REQ-###), Status, Proof, Test, Asked, Owner (his words, or recorded wording), Rule, Done when. Add every new owner instruction here before work starts; commit messages name the REQ ids. Rules for every Almash business are also in almashdev/almash docs/owner/requirements.md. REQ ids added Dec 4, 2026 (the first 2 items existed without ids).

### REQ-001 Port the CarmaCars Nov 28 hotfixes
- Status: done on the rebuilt app (re-done Nov 28 on this code; open: the design kit guard waits for CarmaCars)
- Proof: see the checklist below, each item with its file and line
- Test: src/lib/portal-hotfixes.test.ts, src/lib/sitemap-guard.test.ts (npm run test:unit, 89 pass); database suite 935 assertions pass
- Asked: Nov 28 14:01
- Owner: "Apply every single one of these changes to the Almash builds as well, and make sure you haven't left any changes hanging."
- Source: carmacars/carmacars, commits on origin/r50-hotfix2 since 2026-11-28T00:00 Toronto and branch origin/hotfix-design (REQ-139 to REQ-164 in its docs/owner/requirements.md). The CarmaCars repo is read-only here. Owner, Nov 28 18:52: "For the Almash builds, just copy the relevant code. Don't build from scratch." So copy each item's CarmaCars code (and its tests) and adapt only what must differ here: names, branding, the business's words and data. No CarmaCars name or car wording stays in anything a user sees.
- Checklist (each: CarmaCars commit, what, why):
  - [~] 411ae7e7 settings cache: STRUCK. app.setting() reads the table directly (db/migrations/0006_settings.sql:15); no cached settings row, no program_settings columns.
  - [x] 411ae7e7 mask SQL values in logs. Proof: scripts/mask-sql-errors.sed, scripts/db-reset.sh:5 and scripts/test-db.sh:5 (psql wrapped so its errors pass through the mask). Test: src/lib/portal-hotfixes.test.ts 'sql errors in deploy and CI logs'; the database suite ran through the masked scripts (935 assertions, 0 failed).
  - [~] ddfd7354 raise_task: STRUCK. No raise_task function in db/migrations (grep); the open-row indexes (offer_one_open, offline_request_one_open) already stop duplicates, no To do race.
  - [x] ddfd7354 live refresh on an error panel. Proof: src/features/portal/LiveRefresh.tsx:20 (no refresh while [data-testid="error-panel"] is shown), src/app/error.tsx:10 (the panel carries it). Test: GAP (a client effect).
  - [~] ddfd7354 deploy SES line: STRUCK. Deploy is the Almash server's forced command (.github/workflows/ci.yml); its script lives in the platform repo. Goes to the platform repo list.
  - [x] ee7f4cfc sitemap fails with a reason. Proof: src/lib/sitemap-guard.ts, src/app/sitemap.xml/route.ts:4,10 (503, Retry-After, x-boook-reason, logged). Test: src/lib/sitemap-guard.test.ts. One sitemap route, no hub queries to trim.
  - [x] b7ac4b3f phone tiles 3 a row. Proof: src/app/staff/page.tsx (kit TodayHero, three tiles a row on a phone). Test: src/lib/portal-hotfixes.test.ts 'Today tiles'. Account menu part STRUCK: the staff bar has a visible Sign out (src/features/portal/ui.tsx:35), no hidden account panel.
  - [~] 14892176 top bar direct buttons: STRUCK. The staff bar has no Alerts or Account icons hiding pages; every page is an always-visible link in a wrapping nav row (src/features/portal/ui.tsx:37-40).
  - [ ] 2ed6b22f design kit guard: OPEN, waiting. Only on CarmaCars origin/hotfix-design (git branch -r --contains, Nov 28), not on r50-hotfix2; port when it merges.
  - [x] 7d669f9e and 088cdae2 usage notices and Cloudflare wording: no usage banners or digests here. Wording check: no Cloudflare Email or Resend-limit text in src, emails, scripts, infra or .github (only src/content/deck-updates.json:89 'no Cloudflare Workers'; the comment at src/lib/native/shell.ts:5 now says 'the server'). Test: GAP (YAGNI).
  - [x] 34c6e64d pg_temp last. Proof: db/tests/22_definer_search_path.sql:4 (every definer function in app and public, names failures). Test: that assertion, passing in the full database run (935 assertions, 0 failed).
  - [~] 86471cf3 academy quiz: STRUCK. src/app/staff/academy and src/app/admin/academy have no per-question no-AI note and no 'tries left' text (grep).
  - [x] 40f1160f process: hotfixes, no new release number. Proof: CLAUDE.md:21 (rule 11). Test: not testable, a written rule.
- Not applicable here: insurer rentals, referral credits, partner e-sign, car or field-shift items, WhatsApp group names, ads facts, CarmaCars-only branding.
- Done when: every box above is ticked with a Proof (file and line) and a Test, or struck out with a one-line reason, the change is on the default branch, and CarmaCars items that were still pending (kit guard, usage notices) are re-checked against CarmaCars once they ship.


### REQ-002 One infrastructure like CarmaCars; OpenClaw removed (platform REQ-019, REQ-020)
- Status: in progress
- Asked: Nov 28 19:33, 19:39
- Owner: "I won't be using vercel. I'm switching to the same infra as carmacars. Cloudflare and ovh and amazon ses and resend and quo and whatever else I'm forgetting. No supabase or vercel" / "Openclaw is no longer being used." / "Get everything live and get me to the final clicks for everything"
- Rule: this app runs on the Almash OVH server through the platform's deploy-brand workflow (almashdev/almash docs/server/GO-LIVE.md). The Nov 28 port checklist above applies to this code (the rebuilt app), not the old site that was on main.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 to Nov 14
- Owner (Dec 4 audit): "Don’t use vercel anymore. Switch to the same set up as carmacars." / "Idk vercel, we’re using the same infrastructure as carmacars remember" / "Ur gonna need to do that as well as do all the switches from vercel to cloudflare" / "I was sharing one backend for all of my websites previously ... I own all those businesses with no other business partners, so they can kind of have some commingling."
- Added Rule (Dec 4 audit): Infrastructure: OVH server, Cloudflare DNS, SES, Quo; no Vercel. All brands deploy to the Almash OVH server (one server, a database per business), with DNS on Cloudflare, email on Amazon SES and phones on Quo. No Vercel projects or deploys; every domain's DNS moves from Vercel to Cloudflare, done by Claude in the Almash Chrome.
- Done when: the app answers from the Almash server through Cloudflare, and the port checklist is done on this code.

## Added Dec 4, 2026 (handoff to the Claude Code project)
- Added Done when (Dec 4 audit): no repo has a Vercel deploy hook; every domain's records point at the OVH server in Cloudflare.

### REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code
- Status: in progress
- Proof: docs/almash-port (ledger); the Nov 28 port is the item above
- Test: GAP
- Asked: Nov 20 10:52, Nov 26, Nov 28 18:52
- Owner: "all of this gets done across ALL businesses" / "For the Almash builds, just copy the relevant code. Don't build from scratch."
- Rule: Every CarmaCars upgrade and fix (releases and hotfixes) is ported to Boook by copying the CarmaCars code and its tests, changing only names, branding, words and data. Only the parts that fit Boook (see the brand port map, platform repo almashdev/almash REQ-002). No CarmaCars name, data or car wording reaches a user here. The porting work is done, not only written up.
- Asked (added, recorded Dec 4 from the chat audit): Nov 12 and Nov 13
- Owner (Dec 4 audit): "I want you to use what you built with Karma Cars to make everything better and to implement all the cool features that we've done with Karma Cars that are relevant to each business, and not just copy Karma Cars" / "Signals, leads. Just the building and layout of different pages. Usability. Speed. Security. The structure with the server and stuff. And way more." / "Yes, using the code from carmacars is 100% okay." / "It should include all of the processes from start to finish that we have implemented with karmacars.ca, such as the emails, SEO, Search Console, server, sign-ins, notifications, reviews, portals ... the self-healing stuff, the lead stuff, the games. The phone number stuff for salespeople. The integration with the phone software."
- Added Rule (Dec 4 audit): Port CarmaCars features into every build, adapted, by copying code. Each build gets every relevant CarmaCars feature, copied from the CarmaCars code and adapted to the business (not a car rental clone). "Games" means public prize games for leads, not staff games. Keep a feature catalog per business.
- Done when: the latest CarmaCars release and every hotfix since have a ledger line in docs/almash-port, each built here with its tests or struck with a one-line reason.
- Added Done when (Dec 4 audit): each repo has a catalog with each CarmaCars feature marked ported or not relevant, and the ported ones pass tests.

### REQ-004 SEO pages built from the CarmaCars SEO spec as the template
- Status: not started
- Proof: docs/handoff/SEO_PAGES.md (plan before Nov 30; to be redone against the template)
- Test: GAP
- Asked: Nov 30 (after the usage reset); earlier: "billions" of pages for every Almash site
- Owner: (recorded wording, Nov 30) give every Almash business its own SEO page multipliers and per-page information, as thorough as the CarmaCars spec, using it as the base template; figure out the relevant multipliers and info for each business
- Rule: Boook gets programmatic SEO pages with its own multipliers (stay type x property type x place (Ontario cities and neighbourhoods) x length of stay) and per-page data sections as deep as the CarmaCars vehicle page spec: every service and synonym, every place in the enabled regions, real cited data only, charts and icons, a human-written paragraph on why each section matters, every offering of the business on every page, the design kit look. Bloat pages outside the market are not built. The exact number of pages to submit is reported before submission. SEO, AEO and GEO (FAQ blocks, llms.txt, schema) on every page.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13, Nov 15 and Nov 30
- Owner (Dec 4 audit): "Make sure the SEO is really good across all of the Almash websites, even the almash one itself." / "Make a fuck ton of seo pages for each Almash page, like billions" / "make sure every single seo page and every notification is setup for all of the other pages" / "make sure every single Almash build has a relevant multiplier for the SEO pages for all sorts of different features and information built in for each build. ... Use what I gave you as a base template and add in as many multipliers just the same way that I did but for each other business."
- Added Rule (Dec 4 audit): SEO: very thorough pages and multipliers per business. Each business gets the CarmaCars SEO system (multipliers, page sections as thorough as the CarmaCars vehicle page spec, sitemaps, Search Console) and the full notification set.
- Done when: docs/handoff/SEO_PAGES.md lists the multipliers and sections mapped to the CarmaCars template, the pages are live and indexable with real data, the sitemaps are submitted in Search Console, and the exact page count was reported to the owner.
- Added Done when (Dec 4 audit): each repo lists its multipliers and page sections, pages exist, and a notification registry exists.

### REQ-005 An app launched on the App Store and Google Play, ranking high
- Status: not started
- Proof: apps/ (store shell, if present); docs/apps
- Test: GAP
- Asked: Nov 13, Nov 28 21:33, Dec 4
- Owner: "Don't forget that we want to launch apps for everything." (Nov 28) / "make sure we rank high on the app store when we launch." / "Yeah, you're supposed to launch that ... And you're supposed to be launching it for each Almash business." (Dec 4)
- Rule: Boook ships a real iOS and Android app (copied from the CarmaCars store app, not written from scratch, not a bare web wrapper), published under Almash Corp as seller (owner Nov 29: "for Almash builds it's Almash"), with a full store listing (keywords, screenshots, review plan) built to rank high at launch. Push, deep links, camera and account deletion included.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13
- Owner (Dec 4 audit): "Also all are going to be apps"
- Added Rule (Dec 4 audit): Every build is also an app. Each business ships an app as well as a website.
- Done when: the Boook app is live on the App Store and Google Play with a full listing and opens every portal of the business.
- Added Done when (Dec 4 audit): each repo has an app build.

### REQ-006 Live, with every part of the setup working
- Status: in progress
- Proof: docs/handoff/GO_LIVE.md, docs/handoff/OWNER_STEPS.md
- Test: GAP
- Asked: Nov 24, Nov 28 19:39, Nov 30, Dec 1
- Owner: "Get everything live and get me to the final clicks for everything" (Nov 28) / "Work as fast as possible ... all Almash builds live and functional" (Nov 24)
- Rule: Boook is live with the full Almash setup checklist (queue doc section 8): domain on Cloudflare (WAF, caching, crawler settings); the Almash server with CI, deploy and backups; subdomains; own database from migrations in GitHub; the server's own AI for chat and auto-replies (Gemini only for image generation); Google Workspace mailbox and aliases; Amazon SES with DKIM, SPF and DMARC (Resend for marketing only); the shared Almash Quo line through the hub; the payment provider; Google Search Console and Bing; analytics with bot filtering and the visitor map. Every owner step is taken to his last click in the Almash Chrome profile.
- Asked (added, recorded Dec 4 from the chat audit): Nov 30
- Owner (Dec 4 audit): "There's a lot you have to do for the Almash builds once they go live ... like Google Search Console setup and doing the QUO setup and the Amazon SES. And Cloudflare and the server. And the Google Workspace emails. And the aliases. And if Supabase is needed, then that too. And Gemini, if that's necessary. And putting an AI into the server for Almash. And the subdomain stuff. And the payment processor."
- Added Rule (Dec 4 audit): Setup checklist when each build goes live. Each build has a go-live checklist covering every item named, done by Claude up to the owner's final clicks.
- Asked (added, recorded Dec 4 from the chat audit): Dec 1
- Owner (Dec 4 audit): "bring every single Almash build live. and every component of them too. All integrations, all connections, and full tests."
- Added Rule (Dec 4 audit): Bring every Almash build live, fully tested. After the CarmaCars work (owner, Nov 29: "do carmacars for now and then we'll do almash builds later once theyre live"), every build goes live with all integrations and full tests.
- Done when: the site answers from the Almash server through Cloudflare, every checklist item is checked live, full tests pass, and the laptop list shows only the final clicks.
- Added Done when (Dec 4 audit): each repo's checklist is complete with proof per item.
- Added Done when (Dec 4 audit): each site is live and its full test suite passes.

### REQ-007 Own branding everywhere; the owner's name never public
- Status: in progress
- Proof: email theme in emails/ (if present); public repo hygiene in CLAUDE.md
- Test: GAP
- Asked: Nov 20, Nov 29 04:11
- Owner: "It shouldn't be anywhere public at all. That's unacceptable." (owner name, Nov 29) / every email for a business is written in that business's own branding
- Rule: Every page and every email (transactional, marketing, staff, partner, hiring) is in Boook's own branding, logo shown cleanly on every device (BIMI, Apple Branded Mail). The owner's name appears on no public page, structured data, sitemap, PDF or public repo.
- Done when: a check fails the build when the owner's name reaches a public page, and every email template renders in this brand's theme only.

### REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 15, Nov 24, Nov 30, Dec 1
- Owner: "Same inbox in every Almash build." (Dec 1) / leads hottest first, "Same for every Almash build." (Nov 30) / PDF filler and signing, "Same tool in every Almash build." (Nov 30) / tips "on CarmaCars and across all Almash builds" (Nov 15)
- Rule: Boook gets, copied from CarmaCars: one central inbox per staff portal for every channel (DMs, comments, email, texts, live chat, calls, voicemail), filtered by role; leads sorted by a heat score with the reason shown; the PDF filler that finds fields and collects e-signatures with a certificate; tips; the call helper pop-up with scripts, notes and signals; lead-capture prize games; townhall and interviews inside the site.
- Done when: each tool works in this build for a test person in every staff role it applies to.

### REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 18, Nov 20, Nov 29, Nov 30, Dec 2
- Owner: "This will have to get done across all businesses." (backlinks, Nov 30) / Growth operator: "Roll it out to every Almash business" (Nov 30) / "an auto-generated CONTENT CALENDAR per business, approved by staff before anything goes live" (Nov 20)
- Rule: Boook gets a Growth operator portal (marketing, ads, SEO, backlinks, promos, campaigns, reviews), a repeatable backlink and listings tracker, a claimed ChatGPT business profile checked weekly, a monthly social content calendar per channel that staff approve before anything posts, and promos scheduled ahead of every holiday and event.
- Asked (added, recorded Dec 4 from the chat audit): Nov 16, Nov 17 and Nov 19
- Owner (Dec 4 audit): "Are all of the businesses, including Karma Cars, generating social media content automatically?" / "Connect all brands to Instagram and TikTok and WhatsApp and Facebook directly" / "Every page is auto generating social content in video, photo, and carousel formats with captions and auto replies and music and everything right?"
- Added Rule (Dec 4 audit): Social content and direct social connections for every brand. Each brand connects to its Instagram, TikTok, WhatsApp and Facebook and auto-generates video, photo and carousel posts with captions, music and auto replies (follow the CarmaCars REQ-615 strategy rules).
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "Make sure that ChatGPT business profile is checked on a regular basis for each business and set up for each business."
- Added Rule (Dec 4 audit): ChatGPT business profile per business, checked regularly. Each business has a ChatGPT business profile that is set up and checked on a regular basis.
- Done when: the role, the tracker, the profile and the calendar exist and are in use.
- Added Done when (Dec 4 audit): each brand has the four connections live and a scheduled job proving posts in three formats.
- Added Done when (Dec 4 audit): each business has a profile and a weekly check log.

### REQ-010 Investor portal and self-healing site
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 24, Nov 25
- Owner: every business's investor portal holds its business plan, financial forecast, investor pitch deck, feature decks and a what's new feed (Nov 24) / the site heals itself from a database of fixes, not Claude on a schedule (Nov 25)
- Rule: Boook has an investor portal with its plan, forecast, deck, feature decks and updates feed, and the CarmaCars self-heal (fix database matched to site health, errors and Search Console) is ported.
- Done when: the investor portal shows each document and the self-heal applies a known fix in a test.

### REQ-011 The shared Almash phone line
- Status: in progress
- Proof: the hub owns Quo (almashdev/almash)
- Test: GAP
- Asked: Nov 20, Oct 21
- Owner: all Almash businesses except TokenRocket share one line; the greeting is just the staff member's name; no call recording notice
- Rule: Calls and texts go through the one shared Almash Quo line owned by the hub. Callers are routed by which business's customer database they are in; staff greet with their own name only; no recording notice; this app never holds a Quo key and sends texts through the hub.
- Asked (added, recorded Dec 4 from the chat audit): Nov 13 and Nov 15
- Owner (Dec 4 audit): "all of my other businesses share one phone number though." / "It's a smart idea to route customers by which database they exist in." / "I don't want a separate personal number for each rep. I never wanted that." / "Don't put this call may be recorded on those calls, because those calls will be through quo" / "[the Quo number] is the correct phone number for quo and for all Almash businesses (except TokenRocket)"
- Added Rule (Dec 4 audit): One shared phone number; no per-rep number; no recording notice. All Almash businesses except TokenRocket share the one Quo line; calls and texts are routed by which business's records hold the caller; no personal number per rep; no "call may be recorded" notice.
- Done when: a call and a text from a test customer of this business reach its pop-up and inbox through the hub.
- Added Done when (Dec 4 audit): the shared number is set in each repo except TokenRocket; a known customer's call routes to the right business.

### REQ-012 Card processor: Stripe and Helcim are out
- Status: not started
- Proof: none yet
- Test: GAP
- Asked: Nov 24, Nov 29
- Owner: all payments go through one processor, nothing on Stripe (Nov 24, after Stripe closed the CarmaCars account); Helcim declined (Nov 25)
- Rule: Boook takes cards through the processor chosen for the Almash businesses (still to be chosen; CarmaCars chose Airwallex). Until then the payment adapter stays behind a switch with a test mode; no new Stripe account.
- Asked (added, recorded Dec 4 from the chat audit): Dec 4 10:10
- Owner (Dec 4 audit): "Almash will use its own airwallex account"
- Added Rule (Dec 4 audit): Almash uses its own Airwallex account. The Almash businesses take card payments through their own Airwallex account, separate from the CarmaCars account (TokenRocket stays on crypto wallets).
- Done when: payments run through the chosen provider in production, with webhooks, refunds and tests.
- Added Done when (Dec 4 audit): each Almash build that takes cards is set up with the Almash Airwallex account and no CarmaCars keys.

### REQ-013 The master spec and this file hold everything; nothing lives only in chat
- Status: in progress
- Proof: docs/owner/master-spec.md, this file
- Test: GAP
- Asked: Nov 27, Dec 2
- Owner: "Nothing lives only in chat." / "Every instruction from this chat written into each repo's docs/owner/requirements.md ... committed and pushed." (Dec 2)
- Rule: Every new owner instruction for this business is added here (his words, date, Done when) before work starts, and docs/owner/master-spec.md is kept current.
- Asked (added, recorded Dec 4 from the chat audit): Dec 2
- Owner (Dec 4 audit): "I need an extremely, like, super thorough document, like a master spec doc about each business to be sent to it for reference as to memory."
- Added Rule (Dec 4 audit): A master spec per business. Each business has an extremely thorough master spec document, kept as its reference memory.
- Done when: every owner instruction about this business has a REQ here.
- Added Done when (Dec 4 audit): each business has a master spec in the shared Claude Code project.

### REQ-014 Boook is a property rental and rental management business
- Status: in progress
- Proof: docs/knowledge-base.md (R1 to R4 built locally)
- Test: GAP
- Asked: Nov 5, Nov 20 10:52
- Owner: "start up 3 new websites, boat rental, property rental, and p2p everything rental" (Nov 5; property rental is boook.ca) / "Boook = RENTAL: short-term stays + rental management" (Nov 20)
- Rule: Boook gets the CarmaCars rental set adapted to property: deposits, extensions, property charges with evidence, owner payouts, listing photo standardisation, turnovers. No car-only features.
- Done when: a test stay runs from request to deposit release, and a test owner receives a statement and payout.

### REQ-015 Guide, academy and investor deck per business
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "Make an academy and guide and investor deck for each of those businesses"
- Rule: Every business has its own guide, academy and investor deck, kept accurate per release.
- Done when: each repo has all three and a check that every guide button exists.

### REQ-016 Mobile text fits; What's new and Report a bug on every build
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 14 (recorded Dec 4 from the chat audit)
- Owner: "on mobile, there’s a bunch of things that don’t show up properly, like the what’s new and report a bug thing. The text is just going off on the sides. Make sure to implement all of these for all the Elmash builds."
- Rule: Each build has the What's new and Report a bug features, with no text off the screen on phones.
- Done when: an e2e test at 360 px shows both with no overflow on each build.

### REQ-017 Accounting on the sites, no Xero
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 16 (recorded Dec 4 from the chat audit)
- Owner: "Fuck xero, do the accounting locally on the sites."
- Rule: No Xero or QuickBooks link; each site keeps its own books.
- Done when: no Xero code in any repo; each site has a books page.

### REQ-018 AI agents per VA role, supervised
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 30 (recorded Dec 4 from the chat audit)
- Owner: "they should exist for every business. But for the Almash businesses, they can probably be shared, or they could be supervised by a Almash master agent maybe, or something."
- Rule: After the builds, VA-role agents exist for the Almash businesses, shared or under an Almash master agent, supervised by an Admin or a full-time VA.
- Done when: the setup is chosen with the owner and a test escalation is handled.

### REQ-019 Shared Almash admin and staff portal
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 12 (recorded Dec 4 from the chat audit)
- Owner: "there was a shared admin portal and staff portal for Almash to use across all of my businesses. And it actually worked. So each of the businesses will have its own admin and staff access, but Almash will have one for all of them combined all together."
- Rule: Each business has its own Admin and staff access; Almash has one combined portal over all of them. PiggyBank stays separate; Zillions, CleanGuys, AdRunners, TokenRocket, Ajar and Boook sit together under Almash.
- Done when: an Almash admin sees every grouped business from one portal; PiggyBank is separate.

### REQ-020 Rewards, photo editor and other CarmaCars changes go to every site
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "make sure these changes go across all of the websites too and all of those sites are ready to deploy" / "And did you build this photo editing stuff for all of the websites as well?"
- Rule: Rewards (tiers, birthday and holiday discounts) and the photo editor are ported to every site that sells to the public or shows products; every site stays deploy-ready.
- Done when: each repo has them and passes its checks.

### REQ-021 Read each brand's earlier build before rebuilding
- Status: not started
- Proof: not started
- Test: to be added with the work
- Asked: Nov 15 (recorded Dec 4 from the chat audit)
- Owner: "for zillions and clean guys and buyback program and ad runners and book you looked at the previous things that were built before building and Token Rocket. Like you looked at the GitHub stuff, right?"
- Rule: Before rebuilding a brand, read its earlier GitHub build and keep its features.
- Done when: each repo has an inventory of old features, each marked kept or dropped.

### REQ-022 Map every notification and email, then add the missing ones (platform REQ-030, REQ-035)
- Status: in progress
- Proof: docs/notifications/registry.md (every email, who gets it, channel, wired or not, gaps against the CarmaCars standard)
- Test: GAP (a check that fails a build when a catalogued event has no registry entry comes with the build step)
- Asked: Dec 5 09:30 Toronto
- Owner: "Make sure all notifications and emails are mapped out for Almash businesses"
- Rule: every event in this business has a registry entry (recipient, channel, template, wired in code). Each Verified gap is built with this business's branding and sender; Candidate gaps are checked against the code first. Email goes through Amazon SES only.
- Done when: the registry has no Candidate left, every Verified gap is built with a test, and a check fails a build that adds an event with no registry entry.

### Better home hero, games and animations (platform REQ-069)
- Status: in progress
- Proof: src/features/site/HeroSky.tsx and HeroSection.tsx (night sky behind the word reel), packages/kit/src/fx
- Test: this repo's suite (unit, e2e, Lighthouse where it runs) and the phone and desktop screenshots in the project thread
- Asked: Dec 5 14:27
- Owner: "The hero's on each Almash brand can be more interesting and better laid out and the games can be better built and so can the animations"
- Rule: the home hero has this brand's own look and works on phone and desktop; games are original, smooth, with sound and a mute switch; animations use transform and opacity, never shift the layout and stop with prefers-reduced-motion and the Pause animations control (design kit and style guide). The prize is still drawn by the database.
- Done when: the hero, games and animations are on the default branch, checked on phone and desktop, with the suite green.

### REQ-023 SEO pages for every business to the extent of CarmaCars
- Status: in progress
- Proof: gap matrix in the project files (seo/almash-brand-gap-matrix.md); work on branch claude/seo-pages-dec5, one PR per brand
- Test: the brand's SEO audit (almash-seo-audit in CI) and a coverage test over its page list
- Asked: Dec 5 14:24
- Owner: "U haven't built all of the SEO pages for each business to the extent that we built them for CarmaCars, fix that"
- Rule: each brand gets every SEO page type CarmaCars has that fits its business (place pages, service by place pages, entity pages, guides, comparisons, reviews, price pages, languages where the market needs them, sitemaps by family, structured data, internal links, Search Console sync, IndexNow, the quality gate and the copy lint), built from the brand's own real data, with its own branding. No invented facts: a missing fact leaves its sentence out. Page text comes only from the server's own model. No Vercel, no Workers AI, no paid AI API. Nothing from CarmaCars or other brands appears in a brand's pages.
- Done when: the brand's gap matrix row shows every applicable page type built or an owner-input reason it is not, the brand's audit and tests pass, and the PR is merged.

### REQ-024 SEO grid: every neighbourhood, billions of pages (platform REQ-071)
- Status: in progress
- Proof: src/lib/seo-grid (engine, defs, places, hubs), routes /stays /manage /compare /for /in, /sitemap-grid.xml and /sitemaps/[file], docs/seo/grid.md
- Test: src/lib/seo-grid/grid.test.ts and the grid checks in tests/smoke
- Asked: Dec 5 20:49 Toronto
- Owner: "How is it that few when I've told you that I want it for every single neighborhood? It doesn't make sense that it's that little. It should be like in the billions, if not trillions of pages." and "follow that same structure for a jar and for the other businesses as well."
- Rule: every page family multiplied by every neighbourhood and city (Canada and world states, coming soon where not served), by the property dimensions and by use case; rendered on demand, sitemap index by family at 50,000 URLs a file, IndexNow, the long-tail gate (a position and a population). Real data only, no invented facts. No paid AI.
- Done when: the grid is on the default branch, the audit and tests pass, and the count of addressable and sitemap pages is in docs/seo/grid.md.

### REQ-025 SEO grid: every property, boat and car for rent in the GTA, far above 30 billion pages
- Status: done when merged. Owner approved Dec 6 01:42 Toronto: "book should be at less than 490 billion pages. That's a bit much." Built at about 380 billion with the six existing occasions, sitemap capped to 8.9M
- Proof: src/lib/seo-grid (defs.ts families stays, boats, cars, chauffeur, tickets, manage), docs/seo/grid.md count
- Test: src/lib/seo-grid/grid.test.ts
- Asked: Dec 6 00:48 Toronto
- Owner: "book should have a lot more than 30.3 billion. It should have every variation of a property, a boat, and a car for rent in the Greater Toronto Area."
- Rule: every variation of a property, a boat (jet skis included) and a car for rent, each multiplied by every GTA neighbourhood and city and the other places, by occasion and by use case. Real data only, no prices or availability on grid pages, places outside the GTA say coming soon. Grid conventions are the shared ones (REQ-024).
- Owner, Dec 6 00:57 Toronto: "Before you build all of the SEO pages, give me a layout of the different multipliers for each of them ... I will approve or deny the multipliers so that this doesn't go out of hand, because I think going into the tens of trillions would be problematic. Trillions is kind of questionable, but billions and hundreds of billions should be fine."
- Draft: the full expansion is a patch in the project files (boook-grid/grid-expansion-DRAFT.patch), not merged.
- Done when: the new families are on the default branch, the audit and tests pass, and the new count is in docs/seo/grid.md.

### REQ-026 Cross-sell QR code on every property
- Status: in progress
- Proof: /q/[slug] landing, /go/[service] redirect, QR on /book/[slug], printable sign /owner/properties/[id]/sign, scan and click counts in the owner page and /staff/referrals
- Test: db/tests (referrals), unit test for the QR and links, smoke check
- Asked: Dec 6 00:48 Toronto
- Owner: "there should be a system in place where when you have a property for rent, then there is a QR code to scan on the screen that refers you to rental cars through us, and also boat and jet ski rentals through us, as well as purchasing tickets through us and ordering chauffeur services through us."
- Rule: each property has its own QR code, on its listing page and on a printable sign. A scan opens a page with four choices (car rentals, boat and jet ski rentals, tickets, chauffeur). Every scan and click is recorded against the property, so staff and the owner see which property sent each customer, and a customer who then asks for a service keeps that property as their source. Destinations are Admin settings.
- Done when: the QR, landing page, sign, tracking and staff report are on the default branch with tests green and deployed.

### REQ-027 Supply-side pages: owners of properties, boats, cars and entertainment businesses (platform REQ-082)
- Status: in progress
- Proof: `/host/<asset>/<topic>[/in/<place>]` in src/lib/seo-grid (defs.ts HOST), sitemap core
- Test: src/lib/seo-grid/grid.test.ts (host family test), smoke
- Asked: Dec 6 01:53 Toronto (supply families), approved Dec 6 01:57 Toronto
- Owner: approved the supply-side family for Boook with open links to both sides.
- Rule: 58 asset types (17 property, 15 boat, 14 vehicle, 12 entertainment) x 6 topics (earnings, how to list, rules, insurance, pricing, management) x Canada to neighbourhoods plus states, provinces and countries worldwide. Real data only. Both sides link to each other openly.
- Done when: merged, deployed, and the real count is in docs/seo/grid.md. Note: 58 x 6 x 12,022 is about 4.9 million addresses, not 4 billion as first estimated.

### REQ-028 No business has more than 5 billion SEO pages (platform REQ-084)
- Status: done in code, deploy follows
- Proof: src/lib/seo-grid/places.ts (GRID_PLACES, place selection), count in src/lib/seo-grid/grid.test.ts
- Test: grid.test.ts asserts the addressable count is between 3 and 5 billion
- Asked: Dec 6 07:48 Toronto (50 billion), 07:54 (1 billion), 07:55 (strategically), 08:14 (5 billion, supersedes 1 billion)
- Owner: "We need to reduce the SEO pages significantly. I think anything over the 50 billion range is too much. So let's cut it back." Then: "there's no point in having more than 1 billion pages per business". Then: "when you're doing these cuts, do it strategically." Then (08:14): "I think 1 billion pages is too little. Let's keep it at 5 billion pages. And make sure that you're not just wasting all the data that we have collected by having all of these pages. Just merge data, and all of this should actually just result in more thorough SEO pages rather than deleting all of that data and having a ton of thin pages. Compiling all this stuff should result in mega thorough, mega long pages."
- Folded (08:14 "merge data"): a place page lists the other neighbourhoods close by that have no page of their own (no census population), with their distances, instead of dropping that data.
- Rule: every family, dimension, occasion and synonym stays (they are the searches). Places become 2,600: Canada, its 13 provinces, every Canadian city (GTA first), then the Canadian neighbourhoods that have a census population, largest first. 1.43M pages a place = 3.7B (was 380B, cut to 0.57B, now 3.7B under the 5B cap, below Ajar). Other places, neighbourhoods and foreign places answer not found. The core sitemap drops from 10.4M to 1.15M (Canadian neighbourhood pages with facts leave it; the site is not deployed yet, so no live URL is lost).
- Done when: the count is measured under 1B, the suite passes, and it is deployed.

### REQ-029 One notification pill replaces every toast (platform REQ-095, CarmaCars REQ-842)
- Status: done in code
- Proof: package.json pins @almash/kit kit-v0.18.0; the root layout imports @almash/kit/ui/pill.css; the old .as-toast styles are removed. App alerts show in the pill. (eslint shows 2 unused-var warnings in src/server/mobile.ts that exist on main.)
- Test: GAP (layout and motion only; the kit's pill.test.ts covers the logic, checked by screenshots at 375 and 1440)
- Asked: Dec 7 02:55 Toronto, an Instagram reel link from the owner (a Dynamic Island style toast demo)
- Owner: (link only, no words)
- Rule: one pill at the top of the screen, never a stack; built once in the kit, the brand only imports its CSS.
- Done when: confirmations and app alerts show in the pill at 375 and 1440 on the live site and in the app.

### REQ-030 Every removed page redirects once to its closest live page (platform REQ-101, CarmaCars REQ-858)
- Status: in progress
- Proof: src/lib/seo-grid/retired.ts, src/lib/seo-grid/routes.ts (pageFor redirects before notFound, so every grid family: stays, boats, cars, car-models, chauffeur, host, compare, for, in), the whole /tickets and /manage trees (goneTree) and the large stay types; kit 0.32.1 removed-pages
- Test: src/lib/seo-grid/retired.test.ts (a Canadian neighbourhood outside the grid goes to a served place, a foreign town to Canada, served and unknown slugs untouched, removed kinds and sizes, no chains)
- Asked: Dec 11 2026 (owner via the coordinator: "Make sure that's done every single time from now on")
- Owner: "Make sure that's done every single time from now on"
- Rule: a place the 5B cap cut (REQ-028: everything outside Canada, its provinces and the 2,600 grid places) answers a permanent redirect (Next.js sends 308) to the same page on its nearest served place; a place with no served parent goes to Canada; redirected addresses are never in a sitemap (sitemaps list grid places only); no chains. Any later cut ships with its redirect.
- Done when: merged, deployed, and a cut place URL on live answers a permanent redirect.

### REQ-031 Fresh pages for Google's January 2027 core update (platform REQ-110, CarmaCars REQ-1229)
- Status: in progress
- Proof: db/migrations/0091_content_freshness.sql (note_post date trigger, stale reason, content_dates in gsc_sync_begin); src/features/portal/SearchConsole.tsx (rewriteReasonText); kit 0.44.2
- Test: db/tests/99_content_freshness.sql
- Asked: Dec 21 2026 (owner via the coordinator: "Follow this everywhere", on a post about Google's January 2027 freshness update)
- Owner: "Follow this everywhere". A date is the day the facts changed, never a stamp; find old pages that still win clicks, fix what changed, answer the next question, then the date moves.
- Rule: a note's updated_at moves only when its title, description or body changes. A note with 3 or more clicks in 28 days and no content change for 180 days is queued for a rewrite with reason stale.
- Done when: merged, deployed, and the staff SEO list shows a stale note with the reason "Still clicked, content not changed for 180 days".

### A cookie jar guessing game (platform REQ-111, CarmaCars REQ-1250)
- Status: done
- Proof: db/migrations/0092_cookie_jar_game.sql (game_play check, game_kinds setting), src/features/games/rules.ts and PrizeGame.tsx; kit 0.45.1 games/Jar. Live since Dec 21 2026: production deploy and live overflow check passed
- Test: db/tests/08_leftovers.sql, tests/smoke/run.ts
- Asked: Dec 16 2026 (owner, relayed Dec 21)
- Owner: "Add in a game about guessing how many cookies are in the cookie jar, and add it to all Almash businesses as well."
- Rule: the jar is one of the prize games; the database still draws the prize; every play wins.
- Done when: deployed and the jar can show on the live site.

### REQ-032 Test every part of Boook thoroughly and fix what is found
- Status: in progress
- Proof: added with the work
- Test: tests/smoke/run.ts (every portal page opened as every staff role; no error panel, no unreadable header)
- Asked: Dec 24 2026, 15:14 Toronto
- Owner: "Brainstorm as many things that would make any of the builds better, and do very thorough testing on every single build, and then implement it. And do all of the ideas that I've previously noted, implement them all right now."
- Rule: every page is opened as a visitor, a guest, an owner and each staff role, on a phone and on a computer, and looked at; every fault found is fixed with a check that stops it coming back.
- Done when: the faults found are fixed, the checks are in CI, and it is deployed and checked live.

### REQ-033 Improvements to Boook brainstormed and built
- Status: in progress
- Proof: docs/changes/2026-12-24-improvements.md lists each one with its files
- Test: db/tests and unit tests named in that file
- Asked: Dec 24 2026, 15:14 Toronto
- Owner: "Brainstorm as many things that would make any of the builds better ... and then implement it."
- Rule: improvements that help guests book, owners earn, and staff work faster; built in the site and the phone app together, with their notifications; money rules start switched off until an Admin turns them on.
- Done when: each improvement in the list is live on the site and in the app code.

### REQ-034 The Boook website and phone app are both fully built
- Status: in progress
- Proof: apps/boook-native/parity.json (a native screen for every page), walk notes in docs/apps/walkthrough-2026-12-24.md
- Test: almash native-parity-check in CI; the app's own tests
- Asked: Dec 24 2026, 15:15 Toronto
- Owner: "Make sure you build the agents for every single type of staff, for every single build, and then also make sure that the apps and websites are all built for every single business."
- Rule: every page of the site has a working screen in the app for the same people, opened and used in a phone-size run, not only listed.
- Done when: every app screen was opened as each kind of person with no fault left, and the app is ready for its store build.

### REQ-050 One agent for every staff role (platform REQ-050)
- Status: in progress (built and tested; every agent is off until an Admin switches it on)
- Proof: db/migrations/0127_role_agents.sql, db/migrations/0151_agent_guards.sql (stricter rules, app._agent_rule), docs/agents/ (agents.json, rules.md, one brief per role), src/app/api/agent/route.ts, src/server/agent-step.ts, src/features/agents/AgentsPage.tsx (/admin/agents and /staff/agents), src/server/mobile/staff/agents.ts and apps/boook-native/src/screens/Admin/AdminAgents.tsx; kit 0.56.0
- Test: db/tests/58_role_agents.sql, src/server/agent-step.test.ts, src/server/mobile/staff/staff.test.ts, src/server/mobile/admin/core.test.ts, tests/smoke/run.ts; npm run check:agents
- Asked: Dec 24 2026 (owner via the coordinator)
- Owner: "Make sure you build the agents for every single type of staff, for every single build"
- Rule: each of the six staff roles (admin, sales, guest_support, operations, finance, crew) has one agent. It works through the same door as a person of its role, previews each change first, and never moves money, access or settings. Its account is not a person: no mail, no leads, no credit, no pay, not in a list of staff. A new staff role ships with its agent.
- Done when: merged, deployed, each agent has its key and passed its academy, an Admin switched it on and it finished one real item.

### REQ-125 One list with filters for everything you can book (platform REQ-125)
- Status: done
- Proof: db/migrations/0158_browse.sql, src/lib/browse.ts, src/server/browse.ts, src/app/(site)/book/page.tsx, apps/boook-native/src/screens/Flows/FlowsBookList.tsx; kit 0.62.0 browse; live Dec 25 07:15Z (2113b42, schema 0161): /book answers 13,994 listings with a count for each kind
- Test: db/tests/69_browse.sql, src/lib/browse.test.ts, tests/smoke/run.ts
- Asked: Dec 25 2026, 03:03Z
- Owner: "The book stuff is just laid out really weirdly. It shows cars as one section, and then it shows vehicles or like boats and jet skis and stays all as one other section, all grouped together. It's just not the right workflow. You should have everything together, all under one section, with filters allowing you to filter out by what you would like to book exactly. Like by category, and then by like location, or by like by like condo or house, like stuff like that, like just, you know, accurate filters. And maybe like by bedroom, or by like just as many relevant filters as you can think of."
- Rule: cars, boats, jet skis, stays and chauffeurs are one list on the site and in the app, filtered by category, place, type of place, bedrooms, guests, price, dates and what each one offers. A fact nobody gave is never guessed: the filter says how many have not told us.
- Done when: live on boook.ca/book and in the app code, each filter changes the list, and the counts are the list's own.

### Only cars, boats, jet skis, small stays and chauffeurs, with nothing claimed that is not proven (platform REQ-119)
- Status: in progress
- Proof: src/lib/offer.ts (the five things and the large stay types), src/features/site/KindBar.tsx, src/features/site/menu.ts, src/lib/seo-grid/retired.ts, src/lib/seo-grid/twins.ts, src/app/(site)/guides, db/migrations/0156_supply_prices.sql
- Test: src/lib/offer.test.ts, src/lib/seo-grid/{grid,retired,twins}.test.ts, src/features/site/menu.test.ts, db/tests/65_supply_prices.sql, tests/smoke/run.ts
- Asked: Dec 24 2026, 21:44Z
- Owner: "Book.ca can only do boat, jet ski, vehicles, chauffeur, and small stays."
- Rule: the menus, the home page, the sitemaps, the search pages and the app promote cars, boats, jet skis, small stays and chauffeurs only. Tickets, clubs, events, villas, penthouses, mansions, stays of 5 bedrooms or more, and property or vehicle management as a service are not promoted; their addresses answer one permanent redirect to the nearest live page (REQ-030) and no data is deleted. No claim without proof: no years of experience, no US markets, no "verified" or "hand-picked". One page a query: a page with real listings or businesses wins over a grid page for the same words.
- Done when: live, and the smoke finds no removed word in the menus, the home page or a sitemap, and each removed address answers one 308.

### REQ-122 Every listing page is complete (platform REQ-122)
- Status: done
- Proof: src/app/(site)/find/b/[slug]/page.tsx, src/app/(site)/book/[slug]/page.tsx, apps/boook-native/src/screens/Flows/FlowsBookDetail.tsx, db/migrations/0154_full_pages.sql, docs/changes/0154-full-pages.md; live Dec 25 07:15Z (2113b42)
- Test: db/tests/67_full_pages.sql, src/features/supply/page-words.test.ts, tests/smoke/run.ts (local)
- Asked: Dec 25 2026, 02:58Z
- Owner: "Boook and ajar need pricing, calendar, info about the person, photos, details, everything. Make it more complete and build it more like CarmaCars"
- Rule: a listing page shows the price, a live calendar, who you rent from, photos and the details, like a CarmaCars car page. What is not known is said plainly ("Ask for the price"), never guessed.
- Done when: live on the site and in the app code for our own listings, local businesses and posted listings.

### REQ-123 An unfinished form becomes a lead, and photos ask for a phone number (platform REQ-123)
- Status: in progress
- Proof: db/migrations/0171_leads_unsent.sql, src/app/api/leads/route.ts, src/server/leads.ts, src/features/leads, src/features/site/Gallery.tsx, src/app/staff/leads, apps/boook-native/src/screens/Flows/leads.tsx, docs/changes/0171-leads-unsent.md; kit leads
- Test: db/tests/70_leads_unsent.sql, tests/smoke/run.ts
- Asked: Dec 25 2026, 03:00Z
- Owner: "And the unfinished form stuff should be exactly like karma cars as well, right? They turn into a lead and they get added into that whole system of what a lead is, how to get contacted, stuff like that. And the same thing with photos. When the photos get looked at, it should, ask you what your phone number is. And any other features that you think should exist there should, exist as well."
- Rule: the CarmaCars way, shared in the kit: what a visitor typed is kept as a lead with its follow-up steps, opening the photos asks for a phone number, and consent rules, quiet hours and STOP are kept.
- Done when: live on the site and in the app code, and a test form left half way shows as a lead with its next step.

### Real pictures from each business's own website (platform REQ-129)
- Status: done (live Dec 25 2026: every website read, none waiting; 7,180 of 16,297 listed businesses show their own photos, 112,748 in all; the rest show a labelled example)
- Proof: db/migrations/0170_supply_site_photos.sql, src/server/supply.ts, src/lib/examples.ts, src/features/site/Gallery.tsx, apps/boook-native/src/screens/Flows/PhotoGallery.tsx; kit 0.62.1 supply/site-photo
- Test: tests/smoke/run.ts (local), src/server/mobile/listings-doc.test.ts, src/lib/examples.test.ts
- Asked: Dec 25 2026, 04:50Z and 04:52Z
- Owner: "So what's the real pictures whenever they're available on that respective website and do that for a jar and for book, and make sure that the sorting of the feed and the sample photos is applicable to both as well." "Don't worry about permissions, just do it. It's not illegal. Add all the photos that they have." "We're offering them a service. We're offering them marketing. So don't worry about permissions"
- Rule: a local business shows every photo its own website has, with its name and a link. The business can take them off at once from its page. Where a website has none, a picture that is an example says so. Listings with a photo near the visitor come first.
- Done when: live, the websites are read, and the first pages of the list show real or labelled pictures.

### The small gaps closed: a yes that ends, tax on longer stays, the refund limit, stop links (platform REQ-120, REQ-116)
- Status: done (live Dec 25 2026, version 6e88d85, schema 0183, stop page looked at with its button)
- Proof: db/migrations/0182_last_gaps.sql; src/server/stop-link.ts; src/server/capture.ts (by_email); src/features/games/rules.ts (appGames)
- Test: db/tests/74_last_gaps.sql, tests/smoke/run.ts, src/features/games/rules.test.ts
- Asked: Dec 25 2026
- Owner: "Spawn as many agents as you need to get all the work done that you have to get done."
- Rule: a yes to a guest has an end; tax charged before is a person's decision; the refund limit is for the whole stay; opening a link in an email changes nothing; the app shows no casino-style game.
- Done when: merged, deployed, and live shows schema 0182 or newer and the stop page with its button.

### Emails to businesses without an account keep to the anti-spam law (platform REQ-105, REQ-119)
- Status: done (live Dec 26 2026, 01:57Z, version fde2fd9, schema 0208: 5 old invitations suppressed, none ever sent, 1,204 businesses may be written to, 477 of them in Ontario)
- Proof: db/migrations/0202_invite_who.sql (live Dec 26, 00:21Z), db/migrations/0205_invites_again.sql, emails/src/templates.ts (supply_invite), docs/changes/0202-invite-who.md
- Test: db/tests/58_supply.sql, emails/check.ts
- Asked: Dec 25 2026, 23:41Z (the same check as Ajar pull request 154, asked by the project's coordinator)
- Rule: we write first only to a shared mailbox the business itself published at its own website in the last 60 days, keep the proof of it, and never say that an account is ready. Invitations stay off until this is live and our mailing address is set.
- Done when: live shows schema 0205 or newer, no invitation written under the old rules can leave, and the number of businesses that qualify is known.

### Invitations start slowly, and never close to one from Ajar (platform REQ-105, REQ-119)
- Status: in progress (Amazon's reports are not connected to boook.ca yet; sending is off)
- Proof: db/migrations/0209_invites_slow_start.sql, src/app/api/webhooks/ses/route.ts, docs/changes/0209-invites-slow-start.md
- Test: db/tests/58_supply.sql, src/lib/security-audit.test.ts
- Asked: Dec 26 2026, 02:00Z (by the project's coordinator, the same rules as Ajar)
- Changed Dec 26 (05:17Z, the owner): "10 a day isn't enough". The steps are 25, 50, 100 and 200 a day (0219).
- Rule: 25 invitations on the first sending day, then 50, 100 and 200 a day, a stop when complaints pass 1 in 1,000 or bounces 3 in 100, nothing before Amazon's bounce and complaint reports reach the site, and 30 days or more between an invitation from Ajar and one from Boook to the same business. Sending stays off until the owner says yes.
- Done when: live shows schema 0209 or newer, the counts say the reports are connected, Ajar keeps its own turn, and the owner's answer is known.

### A text STOP also stops marketing email (platform REQ-132)
- Status: in progress (built; open: the release, and the check that the hub's list arrived)
- Proof: db/migrations/0218_text_stop.sql, src/server/internal.ts (POST /comms/stops), docs/changes/0218-text-stop.md
- Test: db/tests/15_rewards.sql, db/tests/58_supply.sql, tests/smoke/run.ts
- Asked: Dec 26 2026 (by the project's coordinator)
- Rule: someone who texts STOP on the shared line gets no marketing email of this business either; START ends it; email about a booking or payment still goes.
- Done when: live shows schema 0218 or newer and `app.text_stops_known()` is true.

### A typing mistake in a discount never reaches the guest (platform REQ-135)
- Status: in progress (built; open: the release and the live check)
- Proof: db/migrations/0223_discount_limit.sql (live Dec 26, 10:15Z), db/migrations/0225_price_guard.sql, docs/changes/r75-discount-limit.md, docs/changes/0225-price-guard.md
- Test: db/tests/99_discount_limit.sql, db/tests/99_price_guard.sql
- Asked: Dec 26 2026 (found by walking the offer by hand: 5000 typed for 50 sent an offer of $0.00)
- Rule: a discount above the price of the nights is refused for everyone; above the share in Settings (30%) an Admin sends it. Prize and rewards codes are not counted.
- Done when: live shows schema 0225 or newer.

### The checks that found the CarmaCars faults are repeated on this site (platform REQ-135)
- Status: done (0233 live Dec 26, 15:08Z; 0242 live 18:01Z; 0247 live 19:38Z, schema 0248)
- Proof: db/migrations/0247_chat_leftovers.sql, docs/changes/0247-chat-leftovers.md, db/migrations/0242_stay_over.sql, docs/changes/0242-stay-over.md, db/migrations/0233_waiting.sql, src/server/jobs/did.ts, src/server/card-watch.ts, docs/changes/0233-waiting.md
- Test: db/tests/78_stay_over.sql, db/tests/99_waiting.sql, src/server/jobs/did.test.ts, src/lib/clock.test.ts, src/lib/toronto-day.test.ts
- Asked: Dec 26 2026, 11:49Z
- Owner: "any of the work that we did to Karma Cars that resulted in edits that were effective, don't just do the edits, do the work that you did that helped you find those edits as well."
- Rule: look for what the reference site's checks looked for: people who wait with no end, jobs that say they finished and did nothing, messages that go out too late, and every page beside its app screen. Fix what is found.
- Done when: live shows schema 0234 or newer, the home page is right at 320 to 767, and each check has a line with what was found.

### Guests request on our own site; a business gets the lead, never the guest (platform REQ-140)
- Status: done (live Dec 26, 14:20Z)
- Proof: live at 375 and 1440 px: a business page shows no website, phone or email of the business, and the form asks for a phone number; db/migrations/0227_guests_request_here.sql, docs/changes/0227-guests-request-here.md
- Test: db/tests/74_supplier_leads.sql, db/tests/58_supply.sql, src/server/mobile/listings-doc.test.ts
- Asked: Dec 26 2026, 11:53Z (the owner: "It should be that same process with book.ca, right?", about his words on Ajar)
- Owner (about Ajar): "customers should be looking at the item for rent and trying to rent it through our own website, just like Karma Cars does. So it should ask you about your details, the dates, and pretty much everything [...] that information should be sent to that business, that they have a lead, without giving them the customer's information. And obviously leads should be unfinished contacts as well, and people looking at that page for a while [...] We shouldn't be giving them the option to contact the business directly ever."
- Rule: every request is made here, with what that kind of rental needs. The business hears it has a lead without the guest's name, email or phone. Unfinished requests and long looks count as leads. No page, app screen, email or search data gives a way to contact the business. Business names stay visible (the coordinator's choice); the setting supply_show_names switches them off.
- Done when: live shows schema 0227 or newer, and a request walked on the site and in the app gives no contact detail to either side.
- Correction, Dec 26 2026, 17:06Z (owner): "the process for book in a jar still strongly suggests them to contact the business directly and not book through us, which is not the right way to do this. And it makes it seem like we're asking them about the item that's available for rent. Instead, it should just be a request, a simple request for the item on the dates and their information with steps, just like Karma Cars. And then, after that, in the back end, we do everything. You don't have to give customers an information overload. That's just annoying. And it defeats our business model."
- Rule: a plain request (dates, your details, send). No page, screen or email says the business is asked or contacted, or explains what happens behind it. One short line after sending.
- Done when: every guest page, app screen and email reads that way on the live site, and the steps run dates, details, done.

### A guest books by kind, and we pick the place (platform REQ-148)
- Status: in progress (built; open: the release and the live check)
- Proof: db/migrations/0258_by_category.sql, src/app/(site)/pick/page.tsx, src/server/pick.ts, docs/changes/0258-by-category.md
- Test: db/tests/99_zzz_by_category.sql, src/lib/pick.test.ts, src/server/mobile/listings-doc.test.ts
- Asked: Dec 31 2026, 12:10 pm Toronto
- Owner: "we need a feature across all Almash builds [...] to have a book or purchase by category. So, for example, for Zillions, it would be t-shirt, and you can just pick the cheapest t-shirt. We'll pick it for you. [...] Kind of like how Enterprise does it. These are all things that need to be built out like ASAP." And at 12:47 pm: "I want a permanent fix so that these things never happen again."
- Rule: a guest picks a kind, a place and days and sees the price before sending anything. We pick the lowest price that fits. If the pick has to change, the next one is the same kind at a similar price. It stays a plain request, and nothing explains what happens behind it. A kind with nothing to book says so, and Sales is told.
- Done when: live shows schema 0258 or newer, and a pick walked on the site and in the app opens a listing of that kind with the days and its price.

### REQ-159 New Today screen on the staff portal (platform REQ-159)
- Status: in progress (built on a branch; then merge, deploy and the live check)
- Proof: src/app/staff/page.tsx (kit TodayHero), src/features/portal/portal.css (brand colours, whole-row list links, 44 px targets on a phone), src/lib/today-head.ts, the kit date fields on the guest and owner forms (kit 0.127.0)
- Test: src/lib/today-head.test.ts ("30 or more" and the all clear words); src/lib/portal-hotfixes.test.ts 'Today tiles'
- Asked: Jan 2, 2027
- Owner: "Yes, roll it out"
- Rule: the staff first screen uses the shared Today head in BOOOK's own colours; each difference from the reference site on a phone and a computer is fixed or has a written reason.
- Done when: every staff role sees the new Today screen on the live site, checked on a phone and a computer.
