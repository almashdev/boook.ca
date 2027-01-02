# A visitor's request reaches the business (almash REQ-157)

A business with no account was emailed about a request only while the bulk invitations were on. They are off, so a real
request became a call To do that nobody could make.

- Request emails have their own switch, **Email a business when a visitor asks it for dates** (on), and a limit for the
  whole site (50 a day) besides 5 a day for one business. The invitations stay as they were.
- Who may be written to is unchanged: a shared mailbox at the business's own website, read in the last 60 days, not
  Quebec, never one that said no. Anyone else stays a To do.
- The email names the dates and the place, never the visitor's contact details. The business says yes or no after it
  claims its page.
- Amazon's bounce and complaint reports are not connected, so a bad address is not seen here.

Only the business the visitor chose is written to. Passing the ask on to a similar business nearby is unchanged.

Test: `db/tests/58_supply.sql`
