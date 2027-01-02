# Who was asked to sign is reminded by itself (almash REQ-150, 0301)

- **Documents and management agreements**: a person who did not sign gets a reminder after 3 days and one more 3 days later, between 9 a.m. and 8 p.m. Then one To do says who to call. It closes by itself once they sign. Settings, "Reminders to sign", changes the days and the number, or switches it off. Before, only a person could send a reminder. What was sent more than 60 days ago is left alone.
- **Holiday greetings** go to partners too, only after a yes to our emails. Nobody gets a greeting within two days of another marketing email, and the email "stay again" waits when another one went out lately.
- **Sign-in**: checked that a sign-in under way at the moment the hub ended somebody opens nothing (test added).

Looked at and fine already: a deposit hold is given back once only (the row must still be held), and an invoice here is never for a stay, so no held deposit belongs on it. The word "free" stands only for what costs nothing.

- Test: `db/tests/78_signing_chased.sql`

Migration: 0301_signing_chased

## For Admins, Sales, Guest support and Operations
- Who was asked to sign a document or a management agreement is reminded after 3 and 6 days; then a To do says who to call
