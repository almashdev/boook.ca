# 0287: nights kept for cleaning, a step put right, and the cover picked (REQ-150)

- **Nights kept for cleaning.** Setting `turnover_buffer_nights`, default 0, so nothing changes by itself. Above 0, `date_conflicts`, `listing_taken`, `gap_length` and the staff free-places list keep that many nights before and after each stay and block. A stay that left early counts to the day it left (`stay_left`). A clash of this kind has the kind `buffer`. `staff_do:buffer_override {id, reason}` is for an Admin: it lets one stay use them, kept in `app.buffer_override`, the activity and the audit log. A night that another stay or a block uses is never let through.
- **Outside calendars.** `ical_export` is not changed. The listing sites have a preparation time of their own, and our kept nights read back from them would count twice.
- **A step put right.** `staff_do:step_fix {id, step, op, day, time, reason}` for Operations, Guest support and Admin: the time a check-in or check-out happened, or the step taken back. A reason is needed. Nothing is written to anyone while it runs, and a check-out time that has passed marks the late notice, the late fee and the check-out reminder as done. A check-out is not taken back once the place is cleaned, the stay is closed or the owner has the statement: then only its time changes. A draft statement is built again.
- **The cover.** The photo job measures each photo (shape, size, sharpness, light, contrast: `coverScore`) and `app.cover_pick` makes the best one the cover once every photo of the place is ready. It knows nothing of what is on the photo, and no background is removed. Staff or the owner choosing a cover ends it (`listing.cover_kept`); **Pick the cover for me** hands it back. Places that had photos keep the cover they have. Setting `photo_standard.cover`, on.

Patched functions: `date_conflicts`, `s_availability`, `listing_taken`, `gap_length`, `notice_add`, `stay_ops`, `photo_std_done`, `photo_change`, `owner_property`, `s_listing_review`, `door`.

Safe with the image before it: new columns may be empty, and the new answers are extra keys.

- Test: `db/tests/99_zzzzzzz_carry_jan2_4.sql`, `src/server/stay-set.test.ts`, `src/lib/stay-steps.test.ts`
