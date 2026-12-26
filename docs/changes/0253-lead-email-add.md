# 0253: staff add the email address of a lead who left none

- Somebody who called leaves a phone number only. A quote goes by email, and the lead page had no place to type the address they said, so the lead could not get one.
- The lead page now has a field for it, on the website and in the app: **Their email address**, then **Save email address**. A note says who added it. An address with a mistake, or one that email does not reach, is refused. An address that is there never changes.
- Who may add it: the people who may write to the lead.
- Migrations 0253 (the address, kit 0.115.0) and 0254 (the staff guide).
- Test: db/tests/59_kit_050.sql

REQ-136. Requested by the owner.
