# Boook master spec

What Boook is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ ids below). Build detail: `CLAUDE.md`, `docs/handoff/` (BUILD_PLAN, OPEN_QUESTIONS, SEO_PAGES, GO_LIVE, OWNER_STEPS), the knowledge base and `docs/releases/`. Rules for every Almash business: almashdev/almash `docs/owner/requirements.md` and its master spec. Never write account, card or ID numbers, keys or personal details here.

## 1. What it is

A property rental business: short-term and monthly stays, plus rental management for property owners. Guests find a property, request dates, get an offer, sign and pay; owners are managed and paid out; crews turn properties over between stays. Domain: boook.ca.

## 2. Offerings

- Short-term stays and monthly stays
- Rental management for property owners (Boook manages other owners' properties and lists its own)
- Turnovers by crews between stays
- Referral partners

## 3. Pricing and fees

Every price and fee is a setting an Admin can change, never a constant in code. Values marked OPEN_QUESTIONS are working defaults the owner has not confirmed.

- Per-property rates; HST plus each city's municipal accommodation tax as a per-city setting (OPEN_QUESTIONS 3)
- Refundable damage deposit as a card hold per property, released after the check-out photos are reviewed (OPEN_QUESTIONS 5)
- Owner statements and payouts; partner commissions; refunds above a limit need a second Admin

## 4. Roles and portals

| Role | Does |
|---|---|
| Admin | Everything |
| Sales | Requests, offers, leads |
| Guest support | Guests during stays |
| Operations | Turnovers, crews, maintenance |
| Finance | Statements, payouts, refunds |
| Property owner | Properties, statements, payouts |
| Guest | Stays, documents, payments |

Staff sign in through the Almash hub (single sign-on). Every Admin upgrade also goes to each relevant staff portal. Hiring pages feed the central Almash careers page.

## 5. Workflows

- Request dates > offer > sign and pay > guest ID > check-in details only inside the window > stay > check-out photos > deposit review
- Two-way iCal sync with Airbnb and VRBO feeds
- Owner statements and payouts through the payout queue

## 6. Integrations and accounts

| Service | Use |
|---|---|
| Almash OVH server | App container behind Caddy, Postgres from migrations, storage, scheduler |
| Cloudflare | DNS, proxy, WAF, Turnstile |
| GitHub | Source of truth for code and database; CI |
| Amazon SES | All transactional and staff email; Resend for marketing only |
| Phone | the shared Almash Quo line through the hub |
| Payments | Processor still to be chosen; Stripe and Helcim are out |
| Google | Workspace mailbox and aliases, Search Console |
| Server AI | Live chat and auto-replies; Gemini only for image generation |
| App stores | Almash Corp Apple and Google developer accounts |
| Almash hub | Single sign-on, shared phone line, lead inbox, internal API `/internal/v1` |

## 7. The owner's rules (summary; full wording in the REQs)

- REQ-001 Port the CarmaCars Nov 28 hotfixes (done on the rebuilt app; design kit guard open)
- REQ-002 One infrastructure like CarmaCars; OpenClaw removed (in progress)
- REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code (in progress)
- REQ-004 SEO pages built from the CarmaCars SEO spec as the template (not started)
- REQ-005 An app launched on the App Store and Google Play, ranking high (not started)
- REQ-006 Live, with every part of the setup working (in progress)
- REQ-007 Own branding everywhere; the owner's name never public (in progress)
- REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper (not started)
- REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos (not started)
- REQ-010 Investor portal and self-healing site (not started)
- REQ-011 The shared Almash phone line (in progress)
- REQ-012 Card processor: Stripe and Helcim are out (not started)
- REQ-013 The master spec and this file hold everything; nothing lives only in chat (in progress)
- REQ-014 Boook is a property rental and rental management business (in progress)

Also from the shared working rules (CLAUDE.md): output is final; answer, next steps, validation, edge cases; one combined CI run per release; fixes to a live site ship as hotfixes; push finished work without asking; plain short English, no em dashes; never guess a value.

## 8. What is done

R1, R1.1, R2, R2a, R3 (part) and R4 are built and checked locally (docs/KNOWLEDGE_BASE.md). The Nov 28 hotfixes are ported on main. Not deployed.

Done REQs: none fully done with a test yet.

## 9. What is open, in order

1. Go live on the server with every setup item working (the "Live" REQ above); owner clicks taken to the last step.
2. Port the CarmaCars releases and hotfixes since Nov 28 by copying the code.
3. SEO pages rebuilt against the CarmaCars template, with the exact page count first.
4. The app on the App Store and Google Play.
5. Shared staff tools, growth and investor items.
6. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- The old site's WhatsApp number differs by one digit from the shared line (OPEN_QUESTIONS 7).
- Still open from R3: self check-in, claims, maintenance, reviews and chat.
- Nothing is deployed on the Almash server yet, so no live check has been run.
