# 0176: the photo of the place on the phone widget, and faults found by looking at every app screen (REQ-120)

- Uses kit 0.70. The Home Screen widget shows the public photo of the place beside a stay (guest), an arrival or departure (owner) and a turnover (crew). The Lock Screen, the card and the Dynamic Island never show a photo.
- `app.glance_photo` gives the address of a photo only when the place is on the site and the photo is stored there. `/api/photos/<id>?small=1` is that photo at 256 px, only for a place on the site.
- Found on 446 app pictures of every role, on the iPhone Simulator and in the browser preview, and fixed: local businesses on the app's home had no card, photo or space between words; a switch stood above its label on an iPhone; an automatic chat answer carried the visitor's name; Logs said "staff do"; links in a row ran together; a title stood alone over another title.
- Website with text at 200%: the request form of a local business and the list of provinces keep to the screen. The last line of the footer scrolls clear of the prize game.

Migration: db/migrations/0176_glance_photo.sql (0177 publishes the guides). Test: db/tests/72_glance.sql, src/features/mobile/glance-view.test.ts, src/features/mobile/blocks.test.ts. Schema marker 0177. Rollback: the older site keeps working on this schema.

## For guests
- Phone app: the widget shows the photo of your place.

## For property owners
- Phone app: the widget shows the photo of the place of the next arrival or departure.

## For staff
- Crew: the widget shows the photo of the place of the next turnover.
