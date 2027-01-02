# The held deposit on an invoice, and two days between marketing emails (platform REQ-150, 0305)

**An invoice can use the deposit hold of a stay.** Finance picks the stay and ticks "Use the held deposit". Sending the invoice sets the amount: what is held or what the invoice asks, the lower one. The hold on the card stays as it is until Finance presses "Take it from the deposit". Then only that amount is taken, and what is left over is held again on the same card.

Worked by hand, a hold of $500.00:

| Invoice | From the deposit | Left to pay | Held after |
|---|---|---|---|
| $300.00 + 13% = $339.00 | $339.00 | $0.00 | $161.00 |
| $600.00 + 13% = $678.00 | $500.00 | $178.00 | $0.00 |

- The database refuses: a stay of somebody else, a deposit that is not held, a second invoice on the same deposit, a second press, and giving the hold back or charging damage from it while an invoice uses it (an Admin too). Over the limit for taking from a deposit, only an Admin takes it.
- Void before it is taken: the hold is as it was. After it is taken the invoice is paid and cannot be voided: money goes back with "Write down money you sent back".
- The card refused: nothing moved, Finance gets an alert. No answer: the same press works again after two minutes and takes the same hold once. The bank let the hold go first: the whole amount is open again and Finance gets a To do. The rest could not be held again: a To do says so.
- The invoice, its email, the stay page of the guest and of the team, and the app show the amount. In the books it comes in through the card account with its fee.
- Income of an invoice is BOOOK's own. Damage at the property of an owner still goes through Charges after the stay.

**Two days between two marketing emails to one address.** Campaigns, new places, "come back", "stay again", holiday greetings, "finish your request", the list of quiet leads and invitations to businesses ask one rule, `app.marketing_rested` of the kit. Booking and account emails are never held.

**Holiday greetings for who we work with.** Partners, owners of properties and businesses that run their page here get the words of the day: no code, no points and no button to book. A no to our emails, or "Rewards and news" switched off, still counts. Somebody who is a guest too gets the one for guests only.

Kit 0.132.0 to 0.136.0 comes with it, for the site and the phone app.

- Test: `db/tests/80_deposit_on_invoice.sql` (two sessions at the same moment too), `db/tests/78_signing_chased.sql`, `src/lib/invoice.test.ts`, `src/lib/greetings.test.ts`, `src/server/mobile/staff/money-pages.test.ts`

Migration: 0305_deposit_on_invoice

## For Admins and Finance
- An invoice for a stay can use its held deposit: pick the stay, tick "Use the held deposit", send it, then press "Take it from the deposit"
- Partners and owners get the words of a holiday, without a code. One person gets at least two days between two marketing emails

## For guests
- An invoice, its email and the stay page say how much comes from the deposit
