# Every lead is followed up, up to four messages in all (platform REQ-145)

Before: one check of a lead after two days, once. The agent's own limit was two agent emails ever. Nobody was told when follow-ups ran late.

Now (0257): when somebody does not answer, the Sales agent writes again about 1, 2 and 4 days after our last message, between 9 am and 8 pm in Toronto. With the first answer that makes four messages. The count starts again when they write to us.

It stops when they answer by email, form or chat, buy, have a request open, say no or unsubscribe, when a person takes the lead, while an open To do about one of their leads or chats waits for a person, and for two days after an email that a person of ours wrote. A look at a lead that ends without a message ends that round. Two leads of one address count as one person, and a reminder that the site sent counts as a message. Each message is a new one, about what they asked: the rules are in `docs/agents/sales.md`.

When more than three are late by a day, or one by two days, one To do tells it. It closes itself when none is late.

Email only: no marketing text goes out on the phone line.

Test: `db/tests/58_zzz_follow_ups.sql` and `58_role_agents.sql`.
