# 0192: a card payment the guest was sent to is kept until it is answered (REQ-1309)

- `app.payment_start` uses the pending payment of a stay again at any age, as long as the same amount is owed. Before, a guest who came back after an hour got a second payment beside the first, and one the bank had already taken could be paid twice.
- `app.account_tip_start` keeps a tip payment that is at the card processor. Before, it was deleted after an hour, and a late "paid" matched nothing.
- `app.tip_paid`: a second paid tip on one stay is recorded and gives Finance one To do to refund it. Before, the message was refused each time and the money was never recorded.

What was already right: since 0144 a stay's payment that is at the processor is not deleted, and a late "paid" for it is recorded.

Backward compatible: the site before this one works on this schema. Test: db/tests/59_card_money.sql, db/tests/18_stay_set.sql. Schema marker 0192.
