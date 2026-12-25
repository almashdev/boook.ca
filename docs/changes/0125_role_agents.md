# Change record: an agent for every staff role (REQ-050, 2026-12-24)

| Migration | What | Source |
|---|---|---|
| 0125 role agents | the kit's `role-agents.sql.tmpl` (tables `app.agent_*`, `app.agent_op`, `app.agent_overview`, `app.agent_desk_do`); BOOOK's `app._agent_waits`, `app._agent_work`, `app._agent_own`, `app.is_agent`; six agents from `docs/agents/` | kit 0.56.0 |
| 0126 learn content | guide sections "Agents" (Admin), "The agent of your role" (staff), "The Crew agent" (crew) | `npm run learn:migration` |

- Agents: admin (19 tools, previews only), sales (25), guest_support (24), operations (25), finance (19), crew (14). All start off, with no key and no account.
- Who answers: a site visitor and a new lead, Sales; a guest in the house or arriving by tomorrow, and a reported problem, Operations; every other guest and a new stay request, Guest support. A missed call, an ID, a cancellation, a contract and money stay with people.
- An agent's account is left out of alerts, staff mail, lead, To do and turnover assignment, sales credit, commissions, pay, scorecards, the staff lists, the hub's staff list, academy progress and the tip invite. A guest reads "BOOOK" as the writer of its messages.
- New email `lead_reply`: the Sales agent answers a lead by email, in our own look. People use the Email button of 0122 on the lead.
- Repairs found on the way: the crew's Check-ins and My pay pages were refused by `app.door`; blocking nights for an unknown place answered with a database error.
- Backward compatible: the previous image runs on this schema.
- An agent's message goes only to somebody its item or a read of that item names, and no agent closes a payout, refund or deposit To do. A role sees what its own agent handed back.
- Needs 0122 to 0124. The kit goes to 0.56.0 in the site and in the native app.
- The alert and the To do of a card payment that cannot open (0122) go to people only.
- Seen on the page and repaired in every staff page: the Report a bug icon was 64 px wide, the assistant's Ask button sat at the left edge below the page instead of in the bottom right corner, and the What's new button had white words on gold.
- Test: db/tests/58_role_agents.sql. Schema marker 0126.

## For staff
- Agents is a new page. Ask the agent of your role, and take over the To dos that say "needs a person".
