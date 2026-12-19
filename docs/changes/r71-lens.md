# Change record: Lens (REQ-103 in almash, reference platform REQ-1096 and REQ-1097, 2026-12-19)

| Migration | What | Source |
|---|---|---|
| 0084 lens | `app.lens_setting`, `app.lens_session`, `app.lens_view`, `app.lens_click`, `app.lens_recording`, `app.lens_watch`, `app.lens_frame`; `app.lens_ingest`, `app.lens_read`, `app.lens_do`, `app.lens_housekeeping` | kit `sql/lens.sql.tmpl` 0.41.1 (copy caps, a tab id owned by its visitor, staff reads need aal2) |
| 0085 public lens keep days | `app.public_settings()` adds `lens_keep_days` (patch_fn), read by the privacy page | new |
| 0086 learn content | Admin guide section Lens, staff guide Visitors line | `npm run learn:migration` |

Code: recorder on the public pages after the cookie notice's "all" (`src/features/site/Lens.tsx`, private pages in `src/lib/lens-skip.ts`), `/api/lens` and `/api/staff/lens` (`src/server/lens.ts`), Admin > Lens (`src/app/admin/lens`), Lens on Visitors for Admin and Sales, app screen Admin > Lens (overview), job `lens` every hour, privacy policy line (what is kept for a signed-in person, keep days read from `app.lens_setting`). Roles: Admin (all tabs and Settings), Sales (Overview, Recordings, Heat maps, Live). A signed-in guest, owner, investor or staff member keeps clicks only.
