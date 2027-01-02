# 0284: four tries by phone, and owners a partner hands in (REQ-150)

- **Only a phone number.** After a call nobody answered the next try comes 20, 44 and 92 hours later, four in all. Each is a To do to call. With `phone_step_texts` on (off as it ships) a step is a text, and only when this site has its hub key, the list of people who said stop is known and it is between 9:00 and 19:00. `lead_phone_follow` runs every 5 minutes before `lead_follow`, which opens the To do for who is left. A step nobody did for a day opens one To do for an Admin.
- **Hand-ins** (setting `partner_leads`, on, 20 a day). A partner with a signed agreement hands in an owner on the partner page, after the owner agreed. The lead is the partner's, open to Sales. The page shows the name they typed, the stage and the fee; never a contact. A person we already talk to is not added.
- **The fee** is the partner's own reward for a new owner, recorded when the first property goes live. For a hand-in no job ever pays it: after Finance approves, the payout waits "Paid by hand" and Finance records the bank reference (`payout_manual`). It cannot be let go to the payout job.
- No agent makes the first contact with a person a partner handed in.
- Patched: `lead_outcome`, `lead_follow`, `s_lead_followups`, `partner_portal`, `d_commission_decide`, `payout_hold`, `s_owners`, `lead_heat`, `dash_leads`, `_agent_waits`, `_agent_own`, `account_delete`.
- Undo: `partner_leads` off hides the form. Safe with the image before it.
