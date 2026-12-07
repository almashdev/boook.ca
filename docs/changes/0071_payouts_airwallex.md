# Change record: owner payouts through Airwallex (migration 0071, REQ-088)

| Migration | What | Source |
|---|---|---|
| 0071_payouts_airwallex | The kit's `sql/airwallex-payout.sql.tmpl` (kit 0.16): `app.payout_bank` (an owner's Canadian bank account, number encrypted by the server with the kit's field-crypto), `app.payout_approve`, claim under a row lock with the payout's own request id, `app.payout_awx_result`, a switch. Boook's parts: `app.owner_bank`, `app.owner_bank_save`, the Admin view and actions `payout_approvals`, `payout_bank_verify`, `payout_approve`, `payout_switch` on the door, and the owner home counting a verified bank as a ready payout account. | Ported from CarmaCars 6060 via the kit; new here: the owner bank form and `/admin/payouts` |

An owner adds a bank account on `/owner/payouts`; an Admin verifies it and approves each payout on `/admin/payouts`; the minute tick sends it through Airwallex. An owner with no verified account, a payout nobody approved, or the switch off keeps the manual e-Transfer To do (0049). Referral partners stay on the manual path. Owner step: none for the key (`almash up boook` makes `FIELD_KEY_1`); Airwallex keys are already used for cards, and the key must also have Payouts permissions.

0072_learn_content: the regenerated guides and academy (an Admin chapter "Owner payouts", the owner money chapter).
