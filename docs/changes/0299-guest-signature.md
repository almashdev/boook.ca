# 0299: a guest sees the signature they drew (REQ-186)

A guest signs the stay agreement by drawing. The drawing was kept since 0061, but `app.account_stay` never returned it, so the guest's stay page and the PDF showed only the name and the time. Owners saw theirs.

- `app.account_stay` returns `drawn_png` with the agreement. It answers only the session of the guest whose stay it is; anyone else gets nothing.
- The stay page shows the drawing under the text, with the component the owner's agreement page uses. The PDF holds it above "Signed by".
- The app gets the same answer: its PDF has the drawing at once, the stay screen with the next app build. The copy kept on the phone leaves the agreement out, as before.
- A signature recorded on paper has no drawing, so nothing shows. A drawing that cannot be read is left out of the PDF and the PDF still opens.
- Staff see who signed and when, as before, not the drawing.

Migration: 0299_guest_signature
Test: `db/tests/09_r2_stays.sql`, `tests/smoke/run.ts`
