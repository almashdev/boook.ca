# Change record: photo edits (REQ-056, 2026-12-24)

| Migration | What | Source |
|---|---|---|
| 0096 photo edit | `app.listing_photo.edit_key`; `app.owner_photo_edit(_source)`, `app.d_photo_edit(_source)`; `undo` in `app.photo_change`; the shown file, image list and door follow the edit | the approach of BuyBack's photo touch-ups (plain sharp on the server, the original kept), new tables none |
| 0097 learn content | owner and staff guide lines for Edit and Undo edit | `npm run learn:migration` |

Under each property photo, on the owner's page, the staff listing page and both app desks: turn left or right, brighten, crop to 4:3 (keep top or left, centre, bottom or right) and Undo edit. The uploaded file is never changed. An edit is a new file; Undo drops it and shows the photo as before. Use the original and Standardise again drop it too. Roles: the property's owner, Operations and Admin.
- One edit runs at a time and pictures over 50 megapixels are refused, so a large photo cannot use up the server's memory. Removing a photo deletes the uploaded file, its standardised copy and its edit. The staff app shows photos of places that are not live yet.
