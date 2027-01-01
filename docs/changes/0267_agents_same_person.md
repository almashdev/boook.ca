# An agent is silent about a booking when a colleague just wrote to that person (platform REQ-142, REQ-145)

Before: an agent did not write to a lead for two hours after a colleague wrote to them. About a record of the same person it still could, because the record's id was not matched to the person.

Now (0267):

- The record's id leads to its person, and a text conversation leads to the leads with that number. A colleague's message counts for all of them, until the person writes again.
- A note for the team is no message, so it stays possible.
- A follow-up goes only while our last message is less than a week old. Switching the agents off and on sends nobody a late one.

Test: `db/tests/*_follow_ups.sql` and `db/tests/*_agents_learn.sql`.
