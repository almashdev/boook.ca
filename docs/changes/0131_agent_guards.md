# Change record: stricter rules for the agents (REQ-050, 2026-12-25)

| Migration | What | Source |
|---|---|---|
| 0131 agent guards | the changed functions of the kit's `role-agents.sql.tmpl`; BOOOK's `app._agent_rule`, called before every tool; new briefs and tools from `docs/agents/` | kit engine, own rules |

- Every agent is still off. Nothing changes for a person: the rules sit in front of the agents' calls only.
- Amounts: an amount or a percent in a message must be one a record of the same run shows. An offer goes out at the site's price, for a request that fits the place, when no offer is open, and twice at most for a stay.
- No follow-up to somebody who unsubscribed or whose address does not take our email. A person who waits still gets the answer.
- In an answer to a person the agent sees that person's records only. A site visitor who is not signed in has none: the agent asks them to sign in.
- To dos: an agent closes or gives away only an open one of its own role that nobody has. Approvals, money, access, repairs and what an agent asked a person to do stay with people.
- Limits: 14 blocked nights for a place, with an open repair and no stay or request on them; two repairs for an item and three a week for a place; three reminders to an owner; statuses move forward only; a repair is never cancelled; one item reaches one person in an answer, three in a round.
- What an owner reads about a repair is chosen from a list. A note on a charge is checked as a message, because the guest can read it.
- Tools: `read_review` is new, `claim_draft` is gone (the site drafts the rest of a charge as a claim when a person decides the charge), `charge_note` takes the stay too.
- A message links to boook.ca only. The agent and its log never see the key of a guest's link; the site still gets it for the email (`after` in the answer, taken out in `src/server/agent-step.ts`).
- Backward compatible for people. The previous image sends an agent's offer email without its link, so switch an agent on only after this image is live.
- Test: db/tests/58_role_agents.sql, src/server/agent-step.test.ts. Schema marker 0131.

## For staff
- An agent now hands back more: a longer block, a cancelled repair, a low review, a second change to an offer. Take over the To dos that say "needs a person".
