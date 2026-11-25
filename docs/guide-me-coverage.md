# Guide me coverage

Guide me (kit `guide-me`, migration `0051_guide_me.sql`) is in the staff header for every role and on the guest's account page. Step files are `src/features/guide-me/flows/*.json`; `src/features/guide-me/flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Sales, Guest support | Answer a stay request with an offer | `bk-send-offer.json` |
| Admin, Operations, Crew | Do a turnover (start, tick each item) | `bk-turnover.json` |
| Every staff role | Report a problem with a page | `bk-report-problem.json` |
| Guest | Find your stay and its check-in details | `bk-guest-stay.json` |

Not covered yet: the property owner portal (`/owner`: statements, payouts) and Finance's money pages; they need their `data-guide` anchors next.
