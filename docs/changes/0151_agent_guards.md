# Change record: stricter rules for the agents (REQ-050, 2026-12-25)

| Migration | What | Source |
|---|---|---|
| 0151 agent guards | the changed functions of the kit's `role-agents.sql.tmpl`; BOOOK's `app._agent_people` (whose record is this) and `app._agent_rule`, called before every tool; `app._agent_work` with one daily item for each person; new briefs and tools from `docs/agents/` | kit engine, own rules |

- Every agent is still off. Nothing changes for a person: the rules sit in front of the agents' calls only.
- One person per item: a To do and a daily check are about one guest, one owner or the writer of one review. The agent cannot open or write to anybody else in it. Each lead, owner, review, waiting request, visit, hold, statement, commission, refund and offline request to check is its own item now, with a cap for a day. Turnovers and repairs stay in one round, because they name nobody.
- A record is opened by its id with its own read tool; a list or a search opens nothing. New: `read_todo`, `read_person`, `read_job`, `read_details`, `read_review`. A list of many people is only for a question of a colleague.
- Amounts: every number in a message is one that a record of the same run shows, in digits, also with no currency sign. An amount must be an amount of ours and a percent a percent of ours. `150,00` is read as 150.00. "Free" only when our facts say it: nights are "open".
- An offer goes out at the site's price, for a request that fits the place, when no offer is open, and twice at most for a stay.
- No follow-up to somebody who unsubscribed or whose address does not take our email. A person who waits still gets the answer.
- In an answer to a person the agent sees that person's records only. A site visitor who is not signed in has none: the agent asks them to sign in.
- To dos: an agent closes or gives away only an open one of its own role that nobody has. Approvals, money, access, repairs and what an agent asked a person to do stay with people. The To do of a month's statements is for a person; the agent checks each draft as its own item.
- Limits: 14 blocked nights for a place, with an open repair and no stay or request on them; two repairs for an item and three a week for a place; three reminders to an owner; statuses move forward only; a repair is never cancelled.
- What an owner reads about a repair is chosen from a list. A note on a charge and the reason for blocked nights are checked as messages.
- A message links to boook.ca only, by its name. The agent and its log never see the key of a guest's link; the site still gets it for the email (`after` in the answer, taken out in `src/server/agent-step.ts`).
- `claim_draft` is gone: the site drafts the rest of a charge as a claim when a person decides the charge. `charge_note` takes the stay too.
- Backward compatible for people. The previous image sends an agent's offer email without its link, so switch an agent on only after this image is live.
- Test: db/tests/58_role_agents.sql, src/server/agent-step.test.ts. Schema marker 0151.

## For staff
- An agent now hands back more, each about one record: a longer block, a cancelled repair, a low review, a second change to an offer, a hold that is ready to release. Take over the To dos that say "needs a person".
